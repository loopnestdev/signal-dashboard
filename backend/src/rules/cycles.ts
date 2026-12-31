// Daily and weekly low-to-low cycles (trading-scripts pine-scripts/cycles/cycle-map.pine v0.1.4). Pure: finished bars in, the live count out.
// A map, not a signal: in the study (backtest/cycles.mjs) buying these lows did no better than an average day.

export interface CycleBar { date: string; high: number; low: number; close: number }
export interface CycleBand { lo: number; hi: number; weekly: boolean }
export interface MarketBands { daily: CycleBand; weekly: CycleBand }

const MIN_CYCLES = 8;
const MA_LEN = 10;
const KEEP = 0.3;
const BASE = 0.3;
const NONE = -1e9;

const bands = (d: [number, number], w: [number, number]): MarketBands => ({
  daily: { lo: d[0], hi: d[1], weekly: false },
  weekly: { lo: w[0], hi: w[1], weekly: true },
});
const STOCKS = bands([36, 42], [16, 26]);
const GOLD = bands([24, 28], [16, 26]);
const BITCOIN = bands([54, 66], [18, 26]);

export function bandsFor(symbol: string): MarketBands {
  if (symbol === 'GLD' || symbol === 'IAU' || symbol === 'GC=F') return GOLD;
  return symbol.endsWith('-USD') ? BITCOIN : STOCKS;
}

export interface CycleCount {
  lows: number[];           // bar index of every counted low; the first entry is only the edge of the history
  start: number;            // low that started the current cycle
  candidate: number | null; // possible next low, not confirmed yet
  shown: number;            // lows shown live so far; 0 = too little history
}

// countCycles:
//   - Port of detect() in trading-scripts backtest/cycles.mjs without its study output; keep the two in step
//   - Picks the set of lows that are the deepest dips and keep the cycle lengths alike, inside a shortest and longest length
//   - A shown low can still move until it is one shortest cycle old, then it is locked
export function countCycles(b: CycleBar[], band: CycleBand): CycleCount {
  const n = b.length;
  const mid = (band.lo + band.hi) / 2;
  const half = Math.round(mid / 2);
  const min = Math.round(band.lo * (band.weekly ? 0.75 : 0.8));
  const max = Math.round(band.hi * (band.weekly ? 1.54 : 1.2));
  const pref = band.weekly ? band.hi : mid;
  const base = band.weekly ? BASE : 0;
  const lc = b.map(x => Math.log(x.close));
  const sumC = [0];
  const sumV = [0];
  const confirmed = new Array<boolean>(n).fill(false);
  const depth = new Array<number>(n).fill(0);
  const best = new Array<number>(n).fill(NONE);
  const prev = new Array<number>(n).fill(-1);
  const locked = [0];
  const seen = new Set<number>();
  let start = 0;
  let end = 0;
  let broken = false;
  let closes = 0;
  const wayFrom = (from: number) => { const w: number[] = []; for (let k = start; k > from; k = prev[k]) w.unshift(k); return w; };

  for (let i = 0; i < n; i++) {
    sumC.push(sumC[i] + lc[i]);
    sumV.push(sumV[i] + (i ? (lc[i] - lc[i - 1]) ** 2 : 0));
    closes += b[i].close - (i >= MA_LEN ? b[i - MA_LEN].close : 0);
    const ma = i >= MA_LEN - 1 ? closes / MA_LEN : Infinity;
    for (let k = Math.max(0, i - max); k <= i; k++) {
      // Depth changes until `half` later bars are known
      if (k >= i - half) {
        const a = Math.max(0, k - half);
        const z = Math.min(i, k + half);
        const v = (sumV[z + 1] - sumV[a]) / (z - a + 1);
        depth[k] = v > 0 ? ((sumC[z + 1] - sumC[a]) / (z - a + 1) - Math.log(b[k].low)) / Math.sqrt(v * mid) : 0;
      }
      if (!confirmed[k] && k < i && b[i].close > b[k].high && b[i].close > ma) confirmed[k] = true;
    }
    const f = locked[locked.length - 1];
    end = f;
    best[f] = 0;
    prev[f] = -1;
    for (let k = f + 1; k <= i; k++) {
      best[k] = NONE;
      prev[k] = -1;
      for (let g = min; g <= max && k - g >= f; g++) {
        if (best[k - g] <= -1e8) continue;
        const x = best[k - g] + depth[k] + (k === start && !broken ? KEEP : 0) - base - ((g - pref) / pref) ** 2;
        if (x > best[k]) { best[k] = x; prev[k] = k - g; }
      }
      if (best[k] > best[end] || (end === f && i - f > max && best[k] > -1e8)) end = k;
    }
    const next = end === f || confirmed[end] || (band.weekly && i - prev[end] > max) ? end : prev[end];
    if (next !== start) {
      seen.add(next);
      start = next;
      broken = b.slice(start + 1, i + 1).some(x => x.low < b[start].low);
    } else if (b[i].low < b[start].low) broken = true;
    for (const k of wayFrom(f)) if (i - k >= min) locked.push(k);
  }
  return { lows: [...locked, ...wayFrom(locked[locked.length - 1])], start, candidate: end > start ? end : null, shown: seen.size };
}

export type CycleWindow = 'early' | 'open' | 'over';

export interface CycleNow {
  age: number;                 // the low's own bar is 1
  since: string;               // date of the low that started this cycle
  low: number;                 // the cycle fails below it
  failed: boolean;
  window: CycleWindow;
  from: number;                // next-low window in the same numbers as `age`
  to: number;
  opensIn: number;             // bars until the window opens, 0 once it has
  overBy: number;              // bars past the window, 0 before that
  ownCycles: number;           // completed cycles; below 8 the window is the market band
  topAge: number;              // bar of the highest price so far
  possible: { date: string; low: number; confirmAbove: number } | null;
}

// nextLowWindow: the range that held the middle 70% of this symbol's own completed cycles, or the market band until there are 8
export function nextLowWindow(lows: number[], band: CycleBand): { lo: number; hi: number; own: number } {
  const z = lows.slice(2).map((x, j) => x - lows[j + 1]).sort((a, b) => a - b);
  const m = z.length;
  if (m < MIN_CYCLES) return { lo: band.lo, hi: band.hi, own: m };
  const lo = z[Math.floor(0.15 * m)];
  return { lo, hi: Math.max(z[Math.min(m - 1, Math.floor(0.85 * m))], lo + 1), own: m };
}

// cycleNow:
//   - `forming` is the bar still in progress: it ages the cycle, can set a new top and can break the low, but never enters the count
//   - null until the first low has been shown
export function cycleNow(b: CycleBar[], band: CycleBand, forming: CycleBar | null, count: CycleCount = countCycles(b, band)): CycleNow | null {
  const { start, candidate, lows, shown } = count;
  const n = b.length - 1;
  if (n < MA_LEN || shown === 0) return null;
  const age = n - start + (forming ? 2 : 1);
  const after = [...b.slice(start + 1), ...(forming ? [forming] : [])];
  const low = b[start].low;
  let top = 0;
  after.forEach((x, k) => { if (x.high > after[top].high) top = k; });
  const { lo, hi, own } = nextLowWindow(lows, band);
  const [from, to] = [lo + 1, hi + 1];
  const recent = b.slice(-(MA_LEN - 1));
  return {
    age,
    since: b[start].date,
    low,
    failed: after.some(x => x.low < low),
    window: age < from ? 'early' : age > to ? 'over' : 'open',
    from,
    to,
    opensIn: Math.max(0, from - age),
    overBy: Math.max(0, age - to),
    ownCycles: own,
    topAge: after.length ? top + 2 : 1,
    possible: candidate === null ? null : {
      date: b[candidate].date,
      low: b[candidate].low,
      confirmAbove: Math.max(b[candidate].high, recent.reduce((s, x) => s + x.close, 0) / recent.length),
    },
  };
}

const DAY_MS = 86_400_000;
// Monday-based week number (1970-01-01 was a Thursday, hence + 3)
const weekKey = (date: string) => Math.floor((Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS) + 3) / 7);
const isFriday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 5;

// weeksOf:
//   - Weekly bars from daily ones; `date` is the day of the week's low, as on the chart
//   - A week is finished at its Friday close, or once a later week has started; until then it is `forming`, together with today's bar
export function weeksOf(days: CycleBar[], today: CycleBar | null): { done: CycleBar[]; forming: CycleBar | null } {
  const done: CycleBar[] = [];
  let key = NaN;
  for (const d of days) {
    const k = weekKey(d.date);
    const w = done[done.length - 1];
    if (k !== key) { done.push({ ...d }); key = k; continue; }
    if (d.low < w.low) { w.low = d.low; w.date = d.date; }
    w.high = Math.max(w.high, d.high);
    w.close = d.close;
  }
  const last = days[days.length - 1];
  if (!last) return { done, forming: today };
  const sameWeek = today !== null && weekKey(today.date) === key;
  if (today && !sameWeek) return { done, forming: today };
  if (!today && isFriday(last.date)) return { done, forming: null };
  const w = done.pop()!;
  if (!today) return { done, forming: w };
  return { done, forming: { date: today.low < w.low ? today.date : w.date, high: Math.max(w.high, today.high), low: Math.min(w.low, today.low), close: today.close } };
}
