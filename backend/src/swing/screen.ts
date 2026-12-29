// Swing Planner screen rows and past odds for one plan. Pure: the route passes in finished daily bars.

import { SWING, isSignal, pastTrades, simulate, trackRecord, type PlanShape, type Series, type TrackRecord } from './engine.js';

export type SwingState = 'BUY' | 'WATCH' | 'BLOCKED' | 'WAIT';
export type Sample = 'any' | 'signal';

export interface SwingRow {
  symbol: string;
  close: number;
  price: number;
  atr: number;
  state: SwingState;
  trend: number;
  dip: number;
  mom12: number | null;
  mom6: number | null;
  records: Record<string, TrackRecord>;
}

export function stateOf(trend: number, dip: number, marketOk: boolean): SwingState {
  if (!(trend > SWING.trendMin)) return 'WAIT';
  if (dip > SWING.dipBuy) return marketOk ? 'BUY' : 'BLOCKED';
  return dip > SWING.dipWatch ? 'WATCH' : 'WAIT';
}

const pctChange = (now: number | undefined, then: number | undefined) => (now && then ? (now / then - 1) * 100 : null);

// rowFor:
//   - `maxStopPct` 100 = no limit, the original rule
//   - Signals and levels come from the last finished session; `price` is the latest trade, which only moves the display
//   - null when the stock has too little history for the rule
export function rowFor(s: Series, price: number, marketOk: boolean, maxStopPct: number = SWING.maxStopDefault): SwingRow | null {
  const i = s.n - 1;
  if (!Number.isFinite(s.trend[i]) || !Number.isFinite(s.dip[i]) || !(s.atr[i] > 0)) return null;
  const records: Record<string, TrackRecord> = {};
  for (const rr of SWING.rewardRisks) {
    records[String(rr)] = trackRecord(pastTrades(s, { dir: 1, stopAtr: SWING.stopAtr, targetAtr: SWING.stopAtr * rr, maxBars: SWING.maxBars, maxStopPct: maxStopPct < 100 ? maxStopPct : undefined }));
  }
  return {
    symbol: s.symbol,
    close: s.c[i],
    price,
    atr: s.atr[i],
    state: stateOf(s.trend[i], s.dip[i], marketOk),
    trend: s.trend[i],
    dip: s.dip[i],
    mom12: pctChange(s.c[i - 21], s.c[i - 252]),
    mom6: pctChange(s.c[i], s.c[i - 126]),
    records,
  };
}

export function quantile(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const x = [...values].sort((a, b) => a - b);
  const p = (x.length - 1) * q;
  const k = Math.floor(p);
  return x[k] + (p - k) * ((x[k + 1] ?? x[k]) - x[k]);
}

export interface Odds {
  entries: number;
  targetPct: number;
  stopPct: number;
  timePct: number;
  winPct: number;
  avgR: number;
  medianBars: number;
}

// oddsFor:
//   - What happened to the same plan (stop and target as multiples of ATR) when it was started on past days
//   - 'any' starts it every `step` bars; 'signal' only on Stat Swing buy days while the market filter was open
//   - Starts overlap, so entries are not independent; trades still open at the end of the data are left out
export function oddsFor(list: Series[], plan: PlanShape, sample: Sample, step: number, marketOpen: Set<string>): Odds | null {
  const bars: number[] = [];
  let target = 0;
  let stop = 0;
  let wins = 0;
  let sum = 0;
  for (const s of list) {
    for (let i = SWING.marketSma; i < s.n - 1; i += sample === 'any' ? step : 1) {
      if (sample === 'signal' && !(isSignal(s, i) && marketOpen.has(s.date[i]))) continue;
      const t = simulate(s, i, plan);
      if (!t) continue;
      bars.push(t.bars);
      if (t.why === 'target') target++;
      if (t.why === 'stop') stop++;
      if (t.r > 0) wins++;
      sum += t.r;
    }
  }
  const n = bars.length;
  if (n === 0) return null;
  const pct = (k: number) => (100 * k) / n;
  return { entries: n, targetPct: pct(target), stopPct: pct(stop), timePct: pct(n - target - stop), winPct: pct(wins), avgR: sum / n, medianBars: quantile(bars, 0.5)! };
}

// Where 8 in 10 past closes landed `ahead` bars later, scaled by ATR so quiet and wild years compare
export function likelyRange(s: Series, price: number, ahead: number): { low: number; high: number } | null {
  const moves: number[] = [];
  for (let i = SWING.marketSma; i + ahead < s.n; i++) if (s.atr[i] > 0) moves.push((s.c[i + ahead] - s.c[i]) / s.atr[i]);
  const lo = quantile(moves, 0.1);
  const hi = quantile(moves, 0.9);
  const atr = s.atr[s.n - 1];
  return lo === null || hi === null || !(atr > 0) ? null : { low: Math.max(0, price + lo * atr), high: price + hi * atr };
}

export interface PlanRequest { symbol: string; dir: 1 | -1; entry: number; stop: number; target: number; maxBars: number; sample: Sample }

export const SYMBOL = /^[A-Z0-9.^=-]{1,12}$/;

export function parsePlan(q: Record<string, unknown>): { plan: PlanRequest | null; error: string | null } {
  const fail = (error: string) => ({ plan: null, error });
  const symbol = String(q.symbol ?? '').trim().toUpperCase();
  if (!SYMBOL.test(symbol)) return fail('invalid ticker');
  const [entry, stop, target, maxBars] = [q.entry, q.stop, q.target, q.bars].map(Number);
  if (![entry, stop, target].every(x => Number.isFinite(x) && x > 0)) return fail('entry, stop and target must be above 0');
  if (!Number.isInteger(maxBars) || maxBars < 5 || maxBars > 120) return fail('days to wait must be 5 to 120');
  const dir = q.dir === 'short' ? -1 : 1;
  if (dir * (entry - stop) <= 0) return fail(dir > 0 ? 'the stop must be below the entry' : 'the stop must be above the entry on a short');
  if (dir * (target - entry) <= 0) return fail(dir > 0 ? 'the target must be above the entry' : 'the target must be below the entry on a short');
  // Buy signals say nothing about shorts, so a short is always compared with any day
  return { plan: { symbol, dir, entry, stop, target, maxBars, sample: q.sample === 'signal' && dir > 0 ? 'signal' : 'any' }, error: null };
}

// ratioPlans: the same entry and stop with the target at each reward vs risk; a short cannot have a target at or below zero
export function ratioPlans(plan: Pick<PlanRequest, 'dir' | 'entry' | 'stop'>): { rewardRisk: number; target: number }[] {
  const risk = Math.abs(plan.entry - plan.stop);
  return SWING.rewardRisks.map(rewardRisk => ({ rewardRisk, target: plan.entry + plan.dir * risk * rewardRisk })).filter(x => x.target > 0);
}

export function parseMaxStop(input: unknown): number {
  const n = Number(input);
  return (SWING.maxStops as readonly number[]).includes(n) ? n : SWING.maxStopDefault;
}

export function parseSymbols(input: unknown, max: number): string[] {
  const out = new Set<string>();
  for (const raw of String(input ?? '').split(',')) {
    const t = raw.trim().toUpperCase();
    if (SYMBOL.test(t)) out.add(t);
  }
  return [...out].slice(0, max);
}
