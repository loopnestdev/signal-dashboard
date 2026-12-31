// DCA & Cycles table: DCA Zones levels and the Cycle Map count for one stock. Pure: the route passes in the loaded bars.

import { bandsFor, countCycles, cycleNow, weeksOf, type CycleBar, type CycleNow } from '../rules/cycles.js';
import { dcaVerdict, splitMonths, type Tier } from '../rules/dca.js';
import { toMonths, type DayBar } from '../rules/regime.js';
import type { Stock } from './data.js';

export interface ZoneRow {
  symbol: string;
  price: number;
  tier: Tier;
  verdict: string;
  x2: number;
  x3: number;
  x4: number;                  // limit-order line, from last month's swing
  buyTop: number;
  smartTop: number;            // Smart Money Zone = 0.70 to 0.76 of the current swing
  smartBottom: number;
  swing: { low: number; high: number };
  target: number;              // the lower of the 4X line and the Smart Money Zone top
  targetIs: '4x' | 'smart';
  distPct: number;             // price above the target in %; negative = already below it
  weekly: CycleNow | null;
  daily: CycleNow | null;
}

export interface ZoneDetail {
  row: ZoneRow;
  chart: { date: string; close: number }[];
  weeklyLows: { date: string; low: number }[];
}

const CHART_BARS = 504;

const barsOf = ({ series: s }: Stock): DayBar[] => s.date.map((date, i) => ({ date, open: s.o[i], high: s.h[i], low: s.l[i], close: s.c[i] }));

function build(symbol: string, stock: Stock, today: string) {
  const done = barsOf(stock);
  const forming = stock.forming;
  const all = forming ? [...done, forming] : done;
  const last = all[all.length - 1];
  // An Asian session can already be in the next month while it is still today in New York
  const { completed, current } = splitMonths(all, last.date > today ? last.date : today, toMonths);
  const dca = dcaVerdict(completed, current, last.close);
  if (!dca.lines || !dca.zones || !dca.swing) return null;
  const band = bandsFor(symbol);
  const weeks = weeksOf(done, forming);
  const weekCount = countCycles(weeks.done, band.weekly);
  const { x2, x3, x4 } = dca.lines;
  const smartTop = dca.zones.buyBottom;
  const target = Math.min(x4, smartTop);
  const row: ZoneRow = {
    symbol,
    price: dca.price,
    tier: dca.tier,
    verdict: dca.label,
    x2, x3, x4,
    buyTop: dca.zones.buyTop,
    smartTop,
    smartBottom: dca.zones.smartBottom,
    swing: dca.swing,
    target,
    targetIs: x4 < smartTop ? '4x' : 'smart',
    distPct: (dca.price / target - 1) * 100,
    weekly: cycleNow(weeks.done, band.weekly, weeks.forming, weekCount),
    daily: cycleNow(done, band.daily, forming),
  };
  return { row, all, weeks: weeks.done, weekCount };
}

// null when the stock has fewer than 7 finished months, which the DCA rule needs
export function zoneRow(symbol: string, stock: Stock, today: string): ZoneRow | null {
  return build(symbol, stock, today)?.row ?? null;
}

export function zoneDetail(symbol: string, stock: Stock, today: string): ZoneDetail | null {
  const x = build(symbol, stock, today);
  if (!x) return null;
  const chart = x.all.slice(-CHART_BARS).map(b => ({ date: b.date, close: b.close }));
  const lows: CycleBar[] = x.weekCount.shown ? x.weekCount.lows.slice(1).map(i => x.weeks[i]) : [];
  return { row: x.row, chart, weeklyLows: lows.filter(b => b.date >= chart[0].date).map(b => ({ date: b.date, low: b.low })) };
}

// mergeLists: one entry per stock with the lists it is on, in list order
export function mergeLists(lists: { swing: readonly string[]; moat: readonly string[]; mine: readonly string[] }): Map<string, ('swing' | 'moat' | 'mine')[]> {
  const out = new Map<string, ('swing' | 'moat' | 'mine')[]>();
  for (const id of ['swing', 'moat', 'mine'] as const) {
    for (const raw of lists[id]) {
      const t = raw.trim().toUpperCase();
      if (!t) continue;
      const on = out.get(t) ?? [];
      if (!on.includes(id)) on.push(id);
      out.set(t, on);
    }
  }
  return out;
}
