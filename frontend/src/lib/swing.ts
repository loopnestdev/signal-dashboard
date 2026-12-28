import { C } from './colors';
import type { Tone } from './rules';
import type { Direction, SwingRow, SwingRule, SwingState, TrackRecord } from '../types/swing';

export interface Money { account: number; riskPct: number; maxPct: number }
export interface SwingPrefs extends Money { rewardRisk: number; added: string[] }

export const DEFAULT_PREFS: SwingPrefs = { account: 10_000, riskPct: 1, maxPct: 20, rewardRisk: 2, added: [] };
const PREFS_KEY = 'signal-swing-v1';

const inRange = (x: unknown, lo: number, hi: number, fallback: number) => (typeof x === 'number' && x >= lo && x <= hi ? x : fallback);

export function readPrefs(raw: string | null): SwingPrefs {
  let p: Partial<Record<keyof SwingPrefs, unknown>> = {};
  try { p = (JSON.parse(raw ?? '{}') ?? {}) as typeof p; } catch { /* damaged storage falls back to the defaults */ }
  return {
    account: inRange(p.account, 1, 1e9, DEFAULT_PREFS.account),
    riskPct: inRange(p.riskPct, 0.1, 10, DEFAULT_PREFS.riskPct),
    maxPct: inRange(p.maxPct, 1, 100, DEFAULT_PREFS.maxPct),
    rewardRisk: inRange(p.rewardRisk, 1, 10, DEFAULT_PREFS.rewardRisk),
    added: Array.isArray(p.added) ? p.added.filter((x): x is string => typeof x === 'string').slice(0, 20) : [],
  };
}
export const loadPrefs = () => readPrefs(localStorage.getItem(PREFS_KEY));
export const savePrefs = (p: SwingPrefs) => localStorage.setItem(PREFS_KEY, JSON.stringify(p));

export interface Levels { dir: Direction; entry: number; stop: number; target: number }

const cents = (x: number) => Math.round(x * 100) / 100;

export function ruleLevels(entry: number, atr: number, dir: Direction, rewardRisk: number, rule: Pick<SwingRule, 'stopAtr'>): Levels {
  const sign = dir === 'long' ? 1 : -1;
  const dist = rule.stopAtr * atr;
  return { dir, entry: cents(entry), stop: cents(entry - sign * dist), target: cents(Math.max(0.01, entry + sign * dist * rewardRisk)) };
}

export interface PlanMath { risk: number; reward: number; rewardRisk: number; breakEvenPct: number }

// Per-share risk and reward, or a sentence saying which level is on the wrong side of the entry
export function planMath({ dir, entry, stop, target }: Levels): { math: PlanMath | null; error: string | null } {
  if (![entry, stop, target].every(x => Number.isFinite(x) && x > 0)) return { math: null, error: 'Fill in entry, stop and target.' };
  const sign = dir === 'long' ? 1 : -1;
  const risk = sign * (entry - stop);
  const reward = sign * (target - entry);
  if (risk <= 0) return { math: null, error: dir === 'long' ? 'The stop must be below the entry.' : 'On a short, the stop must be above the entry.' };
  if (reward <= 0) return { math: null, error: dir === 'long' ? 'The target must be above the entry.' : 'On a short, the target must be below the entry.' };
  return { math: { risk, reward, rewardRisk: reward / risk, breakEvenPct: (100 * risk) / (risk + reward) }, error: null };
}

export interface Size { shares: number; exact: number; cost: number; loss: number; capped: boolean }

// sizeTrade:
//   - Whole shares: the risk budget divided by the loss per share, cut when the position would exceed the per-stock limit
//   - `exact` is the same before rounding down, for brokers that sell fractions of a share
export function sizeTrade(m: Money, entry: number, riskPerShare: number): Size {
  if (!(entry > 0) || !(riskPerShare > 0) || !(m.account > 0)) return { shares: 0, exact: 0, cost: 0, loss: 0, capped: false };
  const byRisk = (m.account * m.riskPct) / 100 / riskPerShare;
  const byCost = (m.account * m.maxPct) / 100 / entry;
  const exact = Math.min(byRisk, byCost);
  const shares = Math.floor(exact + 1e-9);
  return { shares, exact, cost: shares * entry, loss: shares * riskPerShare, capped: shares < Math.floor(byRisk + 1e-9) };
}

export type SortKey = 'symbol' | 'state' | 'price' | 'mom12' | 'mom6' | 'trend' | 'dip' | 'profitFactor' | 'winPct' | 'avgR' | 'stopPct';
const STATE_RANK: Record<SwingState, number> = { BUY: 3, WATCH: 2, BLOCKED: 1, WAIT: 0 };
const NO_RECORD: TrackRecord = { trades: 0, winPct: null, profitFactor: null, avgR: null };

export const recordOf = (r: SwingRow, rewardRisk: number): TrackRecord => r.records[String(rewardRisk)] ?? NO_RECORD;

export function sortValue(r: SwingRow, key: SortKey, rewardRisk: number): number | string | null {
  if (key === 'symbol') return r.symbol;
  if (key === 'state') return STATE_RANK[r.state];
  if (key === 'stopPct') return r.atr / r.price;
  if (key === 'profitFactor' || key === 'winPct' || key === 'avgR') return recordOf(r, rewardRisk)[key];
  return r[key];
}

// Missing values go last in both directions; `pin` keeps BUY, then WATCH, on top of any sort
export function sortRows(rows: SwingRow[], key: SortKey, desc: boolean, rewardRisk: number, pin: boolean): SwingRow[] {
  const top = (r: SwingRow) => (pin && STATE_RANK[r.state] >= 2 ? STATE_RANK[r.state] : 0);
  return [...rows].sort((a, b) => {
    if (top(a) !== top(b)) return top(b) - top(a);
    const x = sortValue(a, key, rewardRisk);
    const y = sortValue(b, key, rewardRisk);
    if (x === null || y === null) return x === y ? a.symbol.localeCompare(b.symbol) : x === null ? 1 : -1;
    const d = typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y);
    return (desc ? -d : d) || a.symbol.localeCompare(b.symbol);
  });
}

export function stateTone(state: SwingState): Tone {
  if (state === 'BUY') return { color: C.bull, bg: C.bullBg, border: C.bullBorder };
  if (state === 'WATCH') return { color: C.warn, bg: C.warnBg, border: C.warnBorder };
  if (state === 'BLOCKED') return { color: C.bear, bg: C.bearBg, border: C.bearBorder };
  return { color: C.inkMute, bg: C.canvasSoft, border: C.border };
}

export const fmtUsd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
export const fmtR = (r: number | null | undefined) => (r == null || !Number.isFinite(r) ? '-' : `${r > 0 ? '+' : ''}${r.toFixed(2)} R`);

// trading-scripts backtest/reward-risk.mjs, run 2026-12-29:
//   - Stat Swing buys, stop 4 ATR, 40-day limit, 5 stocks at once, median of 60 random orders, before tax
//   - cagr = today's large caps 2006-2017 and 2018-2026, then big companies of 2006 for the same years
//   - hit (target reached) and avgR = today's large caps 2018-2026
export const STUDY: { plan: string; hit: number | null; avgR: number | null; cagr: [number, number, number, number] }[] = [
  { plan: '0.5', hit: 70, avgR: 0.10, cagr: [11.5, 14.5, 8.0, 8.3] },
  { plan: '0.75', hit: 58, avgR: 0.14, cagr: [12.9, 14.4, 7.7, 8.5] },
  { plan: '1', hit: 47, avgR: 0.17, cagr: [10.5, 12.2, 7.5, 7.6] },
  { plan: '1.5', hit: 28, avgR: 0.20, cagr: [11.8, 11.8, 7.1, 8.3] },
  { plan: '2', hit: 16, avgR: 0.22, cagr: [12.7, 11.5, 7.9, 9.6] },
  { plan: '3', hit: 5, avgR: 0.24, cagr: [11.8, 13.1, 7.4, 9.8] },
  { plan: 'Hold the whole list', hit: null, avgR: null, cagr: [16.3, 18.1, 11.5, 11.8] },
  { plan: 'Hold SPY', hit: null, avgR: null, cagr: [8.8, 13.5, 8.8, 13.4] },
];
