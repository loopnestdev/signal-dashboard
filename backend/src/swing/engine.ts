// Swing engine: Stat Swing buy rule and one trade with a stop, a target and a bar limit. Pure port of trading-scripts backtest/swing-engine.mjs.

export const SWING = {
  trendBars: 60,
  trendMin: 1,
  dipBars: 10,
  dipBuy: 1,
  dipWatch: 0.5,
  atrBars: 14,
  stopAtr: 4,
  maxBars: 40,
  rewardRisks: [0.5, 0.75, 1, 1.5, 2, 3],
  maxStops: [15, 20, 25, 100],
  maxStopDefault: 100,
  marketSma: 200,
  costPerSide: 0.0005,
  shortCarryPerBar: 0.01 / 252,
  minTrades: 10,
} as const;

export interface Bar { date: string; open: number; high: number; low: number; close: number }

export interface Series {
  symbol: string;
  n: number;
  date: string[];
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  atr: number[];
  trend: number[];
  dip: number[];
}

// `maxStopPct` pulls in a stop further than that % of the signal close, and the target by the same factor, so reward vs risk stays the same
export interface PlanShape { dir: 1 | -1; stopAtr: number; targetAtr: number; maxBars: number; maxStopPct?: number }
export type ExitReason = 'stop' | 'target' | 'time';
export interface Trade { signal: number; exit: number; bars: number; r: number; why: ExitReason }

export function smaSeries(x: number[], len: number): number[] {
  const out = new Array<number>(x.length).fill(NaN);
  let sum = 0;
  let bad = 0;
  for (let i = 0; i < x.length; i++) {
    if (Number.isFinite(x[i])) sum += x[i]; else bad++;
    if (i >= len) { if (Number.isFinite(x[i - len])) sum -= x[i - len]; else bad--; }
    if (i >= len - 1 && bad === 0) out[i] = sum / len;
  }
  return out;
}

export function stdevSeries(x: number[], len: number): number[] {
  const mean = smaSeries(x, len);
  return mean.map((m, i) => {
    if (!Number.isFinite(m)) return NaN;
    let v = 0;
    for (let j = i - len + 1; j <= i; j++) v += (x[j] - m) ** 2;
    return Math.sqrt(v / len);
  });
}

// Wilder's ATR, seeded with a simple average like TradingView's ta.atr
export function atrSeries(h: number[], l: number[], c: number[], len: number): number[] {
  const out = new Array<number>(c.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < c.length; i++) {
    const tr = i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i];
    if (i < len) { sum += tr; if (i === len - 1) out[i] = sum / len; } else out[i] = (out[i - 1] * (len - 1) + tr) / len;
  }
  return out;
}

export function toSeries(symbol: string, bars: Bar[]): Series {
  const c = bars.map(b => b.close);
  const h = bars.map(b => b.high);
  const l = bars.map(b => b.low);
  const lc = c.map(Math.log);
  const vol = stdevSeries(lc.map((x, i) => (i ? x - lc[i - 1] : NaN)), SWING.trendBars);
  const mean = smaSeries(lc, SWING.dipBars);
  const sd = stdevSeries(lc, SWING.dipBars);
  return {
    symbol,
    n: bars.length,
    date: bars.map(b => b.date),
    o: bars.map(b => b.open),
    h, l, c,
    atr: atrSeries(h, l, c, SWING.atrBars),
    trend: lc.map((x, i) => (i >= SWING.trendBars ? (x - lc[i - SWING.trendBars]) / (vol[i] * Math.sqrt(SWING.trendBars)) : NaN)),
    dip: lc.map((x, i) => (mean[i] - x) / sd[i]),
  };
}

export const isSignal = (s: Series, i: number) => s.trend[i] > SWING.trendMin && s.dip[i] > SWING.dipBuy;

// simulate:
//   - One trade decided at bar i's close and filled at the next open; distances are multiples of the ATR at bar i, measured from the fill
//   - A bar that opens beyond the stop or target fills at that open; a bar that touches both counts as a stop
//   - The bar limit is decided at a close and leaves at the next open
//   - r = profit after costs / distance to the stop; null when no trade can be opened, undefined when the data ends before it closes
export function simulate(s: Series, i: number, plan: PlanShape): Trade | null | undefined {
  const e = i + 1;
  const { dir } = plan;
  if (e >= s.n || !(s.atr[i] > 0)) return null;
  const px = s.o[e];
  const wide = plan.stopAtr * s.atr[i];
  const pull = plan.maxStopPct ? Math.min(1, (plan.maxStopPct * s.c[i]) / 100 / wide) : 1;
  const dist = wide * pull;
  if (!(dist > 0) || dist / px > 0.95) return null;
  const sl = px - dir * dist;
  const tp = px + dir * plan.targetAtr * s.atr[i] * pull;
  for (let j = e; j < s.n; j++) {
    const adverse = dir > 0 ? s.l[j] : s.h[j];
    const good = dir > 0 ? s.h[j] : s.l[j];
    let out = NaN;
    let why: ExitReason = 'time';
    let exit = j;
    if (j > e && dir * (s.o[j] - sl) <= 0) { out = s.o[j]; why = 'stop'; }
    else if (j > e && dir * (s.o[j] - tp) >= 0) { out = s.o[j]; why = 'target'; }
    else if (dir * (adverse - sl) <= 0) { out = sl; why = 'stop'; }
    else if (dir * (good - tp) >= 0) { out = tp; why = 'target'; }
    else if (j - e + 1 >= plan.maxBars) {
      if (j + 1 >= s.n) return undefined;
      out = s.o[j + 1];
      exit = j + 1;
    }
    if (!Number.isFinite(out)) continue;
    const bars = j - e + 1;
    const ret = (dir * (out - px)) / px - SWING.costPerSide * (1 + out / px) - (dir < 0 ? SWING.shortCarryPerBar * bars : 0);
    return { signal: i, exit, bars, r: (ret * px) / dist, why };
  }
  return undefined;
}

// Every Stat Swing trade on one stock, one position at a time, as a chart would show it
export function pastTrades(s: Series, plan: PlanShape): Trade[] {
  const out: Trade[] = [];
  for (let i = SWING.trendBars; i < s.n - 1; i++) {
    if (!isSignal(s, i)) continue;
    const t = simulate(s, i, plan);
    if (t === undefined) break;
    if (t) { out.push(t); i = t.exit - 1; }
  }
  return out;
}

export interface TrackRecord { trades: number; winPct: number | null; profitFactor: number | null; avgR: number | null }

export function trackRecord(trades: Trade[]): TrackRecord {
  const n = trades.length;
  if (n < SWING.minTrades) return { trades: n, winPct: null, profitFactor: null, avgR: null };
  let gain = 0;
  let loss = 0;
  let wins = 0;
  for (const t of trades) { if (t.r > 0) { gain += t.r; wins++; } else loss -= t.r; }
  return { trades: n, winPct: (100 * wins) / n, profitFactor: loss > 0 ? gain / loss : null, avgR: (gain - loss) / n };
}
