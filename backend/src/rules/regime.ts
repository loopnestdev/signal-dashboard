// Bear Market Radar (trading-scripts pine-scripts/regime/Bear-Market-Radar.pine v0.8.4, study backtest/bear-market.mjs).
// Pure: monthly closes, unemployment and the 10y-3m curve in, a regime per month out.

export interface DayBar {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface MonthBar {
  month: string; // YYYY-MM
  open: number;
  high: number;
  low: number;
  close: number;
  lastDate: string;
}

export type RegimeState = 'BEAR' | 'WARNING' | 'NORMAL' | 'NO_DATA';

export interface RegimeRow {
  month: string;
  close: number;
  sma: number | null;
  belowTrend: boolean;
  unemployment: number | null;     // previous month's rate, the one published by this month-end
  unemploymentAvg: number | null;  // average of the last 12 such values
  curve: number | null;            // month-end 10-year minus 3-month Treasury yield
  invertedRecently: boolean;       // curve below 0 in any of the last 24 months
  economyWeak: boolean;
  state: RegimeState;
}

export const RADAR = {
  smaMonths: 10,
  unemploymentAvgMonths: 12,
  curveWindowMonths: 24,
  confirmMonths: 2,
} as const;

export function toMonths(days: DayBar[]): MonthBar[] {
  const out: MonthBar[] = [];
  for (const d of days) {
    const month = d.date.slice(0, 7);
    const last = out.at(-1);
    if (!last || last.month !== month) {
      out.push({ month, open: d.open, high: d.high, low: d.low, close: d.close, lastDate: d.date });
    } else {
      last.high = Math.max(last.high, d.high);
      last.low = Math.min(last.low, d.low);
      last.close = d.close;
      last.lastDate = d.date;
    }
  }
  return out;
}

export interface DatedValue {
  date: string; // YYYY-MM-DD
  value: number;
}

// monthEnd: last value of each month, whatever order the days come in
export function monthEnd(days: DatedValue[]): Map<string, number> {
  const last = new Map<string, DatedValue>();
  for (const d of days) {
    const k = d.date.slice(0, 7);
    const e = last.get(k);
    if (!e || d.date >= e.date) last.set(k, d);
  }
  return new Map([...last].map(([k, d]) => [k, d.value]));
}

// billYield: ^IRX quotes the 13-week T-bill's bank discount rate; the curve needs its bond-equivalent yield (4.30 -> 4.41)
export function billYield(discountPct: number): number {
  const d = discountPct / 100;
  return (100 * 365 * d) / (360 - 91 * d);
}

// yahooCurve: daily 10y-3m spread from ^TNX / ^IRX closes, only on days both have a close
export function yahooCurve(tnx: Array<{ date: string; close: number }>, irx: Array<{ date: string; close: number }>): DatedValue[] {
  const bills = new Map(irx.map(d => [d.date, d.close]));
  return tnx.filter(d => bills.has(d.date)).map(d => ({ date: d.date, value: d.close - billYield(bills.get(d.date)!) }));
}

export function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

function sma(values: Array<number | null>, len: number, i: number): number | null {
  if (i < len - 1) return null;
  let sum = 0;
  for (let j = i - len + 1; j <= i; j++) {
    const v = values[j];
    if (v == null) return null;
    sum += v;
  }
  return sum / len;
}

// bearRadar:
//   - BEAR starts when 2 month-ends in a row close below the 10-month SMA while the economy is weak (unemployment above its 12-month average, or the curve inverted in the last 24 months)
//   - BEAR clears only when a month closes at or above the SMA, never because the economy check clears (an old inversion leaving the window says nothing about price)
//   - WARNING = below the SMA without a confirmed BEAR
//   - Month M uses the unemployment rate for M-1 (published early in M); a month BLS skipped repeats the one before
//   - The Zweig breadth-thrust buy-back is not modelled here (no free daily NYSE breadth); TradingView's indicator has it
export function bearRadar(months: MonthBar[], unemployment: Map<string, number>, curve: Map<string, number>): RegimeRow[] {
  const closes = months.map(m => m.close);
  let lastRate: number | null = null;
  const rates = months.map(m => {
    const v = unemployment.get(prevMonth(m.month));
    if (v != null) lastRate = v;
    return lastRate;
  });
  const curves = months.map(m => curve.get(m.month) ?? null);

  const rows: RegimeRow[] = [];
  let bear = false;
  let streak = 0;
  for (let i = 0; i < months.length; i++) {
    const avg = sma(closes, RADAR.smaMonths, i);
    const rate = rates[i];
    const rateAvg = sma(rates, RADAR.unemploymentAvgMonths, i);
    let inverted = false;
    for (let j = Math.max(0, i - RADAR.curveWindowMonths + 1); j <= i; j++) {
      const c = curves[j];
      if (c != null && c < 0) inverted = true;
    }
    const weak = (rate != null && rateAvg != null && rate > rateAvg) || inverted;
    const below = avg != null && closes[i] < avg;

    if (avg == null) {
      bear = false;
      streak = 0;
    } else if (!bear) {
      streak = below && weak ? streak + 1 : 0;
      if (streak >= RADAR.confirmMonths) bear = true;
    } else if (!below) {
      bear = false;
      streak = 0;
    }

    rows.push({
      month: months[i].month,
      close: closes[i],
      sma: avg,
      belowTrend: below,
      unemployment: rate,
      unemploymentAvg: rateAvg,
      curve: curves[i],
      invertedRecently: inverted,
      economyWeak: weak,
      state: avg == null ? 'NO_DATA' : bear ? 'BEAR' : below ? 'WARNING' : 'NORMAL',
    });
  }
  return rows;
}

export function lastInversion(curve: Map<string, number>): string | null {
  const months = [...curve.entries()].filter(([, v]) => v < 0).map(([k]) => k).sort();
  return months.at(-1) ?? null;
}

// Closing drawdown from the highest close of the last `lookback` sessions (252 = one year), as a fraction (-0.2 = 20% below).
export function drawdownFromHigh(closes: number[], lookback = 252): number | null {
  if (closes.length === 0) return null;
  const window = closes.slice(-lookback);
  const high = Math.max(...window);
  return closes[closes.length - 1] / high - 1;
}
