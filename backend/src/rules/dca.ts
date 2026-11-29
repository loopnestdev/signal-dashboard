// DCA Zones 1X-4X (trading-scripts pine-scripts/dca/dca-zones.pine v0.3.6), default "Deeper of both" rule with limit-order lines.
// Pure: completed months plus the current month's bars in, this month's verdict and order lines out.

import type { DayBar, MonthBar } from './regime.js';

export const DCA = {
  emaMonths: 12,
  volMonths: 6,
  th2: -0.39,
  th3: -0.85,
  th4: -1.59,
  lightTrim: 1.5,
  strongTrim: 1.9,
  swingMonths: 24,
  fibTop: 0.618,
  fibMid: 0.7,
  fibBottom: 0.76,
  topUpDrawdown: 0.2,
} as const;

const F3 = DCA.fibTop + (DCA.fibMid - DCA.fibTop) / 3;
const F4 = DCA.fibTop + (2 * (DCA.fibMid - DCA.fibTop)) / 3;

// 4 / 3 / 2 / 1 = buy tiers, -1 = Light Trim, -2 = Strong Trim, 0 = not enough history
export type Tier = 4 | 3 | 2 | 1 | 0 | -1 | -2;

export function tierOf(score: number | null): Tier {
  if (score == null || !Number.isFinite(score)) return 0;
  if (score >= DCA.strongTrim) return -2;
  if (score >= DCA.lightTrim) return -1;
  if (score < DCA.th4) return 4;
  if (score < DCA.th3) return 3;
  if (score < DCA.th2) return 2;
  return 1;
}

export function fibTier(depth: number | null): Tier {
  if (depth == null || !Number.isFinite(depth)) return 0;
  if (depth >= F4) return 4;
  if (depth >= F3) return 3;
  if (depth >= DCA.fibTop) return 2;
  return 1;
}

// Deeper of both: the stronger buy tier of the trend score and the Fib thirds; trims come from the score only.
export function verdictOf(score: number | null, depth: number | null): Tier {
  const ts = tierOf(score);
  if (ts <= 0) return ts;
  return Math.max(ts, fibTier(depth)) as Tier;
}

export const TIER_LABELS: Record<Tier, string> = {
  4: '4X DCA · Buy', 3: '3X DCA · Buy', 2: '2X DCA · Buy', 1: '1X DCA · Hold', 0: 'Not enough history', [-1]: 'Light Trim', [-2]: 'Strong Trim',
};

export interface DcaResult {
  price: number;
  score: number | null;
  tier: Tier;
  label: string;
  lines: { x2: number; x3: number; x4: number; lightTrim: number; strongTrim: number } | null;
  zones: { buyTop: number; buyBottom: number; smartBottom: number } | null;
  swing: { low: number; high: number } | null;
}

// baseline:
//   - Pine ta.ema seeds with the first close; ATR % = true range / previous close, averaged over 6 months (needs 6 full values)
//   - Swing = lowest low of the last 23 completed months and the highest high since that low (swingBefore(24 - 1) in the script)
function baseline(months: MonthBar[]): { ema: number; vol: number; low: number; high: number } | null {
  const n = months.length;
  if (n < DCA.volMonths + 1) return null;
  const alpha = 2 / (DCA.emaMonths + 1);
  let ema = months[0].close;
  for (let i = 1; i < n; i++) ema = alpha * months[i].close + (1 - alpha) * ema;

  let volSum = 0;
  for (let i = n - DCA.volMonths; i < n; i++) {
    const m = months[i];
    const pc = months[i - 1].close;
    const tr = Math.max(m.high - m.low, Math.abs(m.high - pc), Math.abs(m.low - pc));
    volSum += tr / pc;
  }
  const vol = volSum / DCA.volMonths;

  const len = Math.min(DCA.swingMonths - 1, n);
  let lowIdx = n - len;
  for (let i = n - len; i < n; i++) if (months[i].low <= months[lowIdx].low) lowIdx = i;
  let high = -Infinity;
  for (let i = lowIdx; i < n; i++) high = Math.max(high, months[i].high);
  return { ema, vol, low: months[lowIdx].low, high };
}

export function dcaVerdict(completed: MonthBar[], current: DayBar[], lastClose: number): DcaResult {
  const price = current.at(-1)?.close ?? lastClose;
  const base = baseline(completed);
  if (!base || base.vol <= 0) {
    return { price, score: null, tier: 0, label: TIER_LABELS[0], lines: null, zones: null, swing: null };
  }
  const curHi = current.length ? Math.max(...current.map(d => d.high)) : price;
  const curLo = current.length ? Math.min(...current.map(d => d.low)) : price;
  const score = Math.log(price / base.ema) / base.vol;

  const swLo = Math.min(base.low, curLo);
  const swHi = curLo < base.low ? curHi : Math.max(base.high, curHi);
  const depth = swHi > swLo ? (swHi - price) / (swHi - swLo) : null;
  const tier = verdictOf(score, depth);

  const lvl = (th: number) => base.ema * Math.exp(th * base.vol);
  const fibPrev = (f: number) => base.high - f * (base.high - base.low);
  const fibNow = (f: number) => swHi - f * (swHi - swLo);
  return {
    price,
    score,
    tier,
    label: TIER_LABELS[tier],
    lines: {
      x2: Math.max(lvl(DCA.th2), fibPrev(DCA.fibTop)),
      x3: Math.max(lvl(DCA.th3), fibPrev(F3)),
      x4: Math.max(lvl(DCA.th4), fibPrev(F4)),
      lightTrim: lvl(DCA.lightTrim),
      strongTrim: lvl(DCA.strongTrim),
    },
    zones: { buyTop: fibNow(DCA.fibTop), buyBottom: fibNow(DCA.fibMid), smartBottom: fibNow(DCA.fibBottom) },
    swing: { low: swLo, high: swHi },
  };
}

// Splits daily bars into completed months and the current month (by the session month of `today`, YYYY-MM-DD).
export function splitMonths(days: DayBar[], today: string, toMonthsFn: (d: DayBar[]) => MonthBar[]): { completed: MonthBar[]; current: DayBar[] } {
  const month = today.slice(0, 7);
  const before = days.filter(d => d.date.slice(0, 7) < month);
  return { completed: toMonthsFn(before), current: days.filter(d => d.date.slice(0, 7) === month) };
}
