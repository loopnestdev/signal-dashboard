import { C } from './colors';
import type { Tone } from './rules';
import type { CycleNow, ListId, ZoneListRow } from '../types/zones';

export type Range = 'all' | 'weekly' | 'daily' | 'both';
export type ZoneSort = 'symbol' | 'price' | 'tier' | 'x4' | 'smartTop' | 'distPct' | 'weekly' | 'daily' | 'marketCap';
export type CapSize = 'any' | 'large' | 'mid' | 'small';

// In the low range = old enough for the next low, including cycles that ran past their usual length without one
export const inLowRange = (c: CycleNow | null): boolean => c !== null && c.window !== 'early';

export function inRange(r: Pick<ZoneListRow, 'weekly' | 'daily'>, range: Range): boolean {
  if (range === 'weekly') return inLowRange(r.weekly);
  if (range === 'daily') return inLowRange(r.daily);
  return range === 'all' || (inLowRange(r.weekly) && inLowRange(r.daily));
}

// Large is over $10B, mid $2B to $10B, small under $2B; a stock without a market cap only shows under any size
export function ofSize(r: Pick<ZoneListRow, 'marketCap'>, size: CapSize): boolean {
  if (size === 'any') return true;
  if (r.marketCap === null) return false;
  return size === (r.marketCap > 10e9 ? 'large' : r.marketCap >= 2e9 ? 'mid' : 'small');
}

// Tickers that start with the text come before those that only contain it
export function searchTickers(rows: ZoneListRow[], text: string): ZoneListRow[] {
  const t = text.trim().toUpperCase();
  const hits = rows.filter(r => r.symbol.includes(t));
  return [...hits.filter(r => r.symbol.startsWith(t)), ...hits.filter(r => !r.symbol.startsWith(t))];
}

export const onList = (r: Pick<ZoneListRow, 'lists'>, list: ListId | 'all') => list === 'all' || r.lists.includes(list);

// Bars until the low range opens: 0 while it is open, then overdue cycles, then the soonest to open
function cycleRank(c: CycleNow | null): number | null {
  if (!c) return null;
  return c.window === 'open' ? 0 : c.window === 'over' ? 0.5 : c.opensIn;
}

export function sortValue(r: ZoneListRow, key: ZoneSort): number | string | null {
  if (key === 'weekly' || key === 'daily') return cycleRank(r[key]);
  // Price levels are not comparable between stocks, so their columns sort by how far the price is above them
  if (key === 'x4' || key === 'smartTop') return r.price / r[key];
  return r[key];
}

// Missing values go last both ways; equal rows go by the weekly cycle, then the daily one, then the distance to the zone
export function sortZones(rows: ZoneListRow[], key: ZoneSort, desc: boolean): ZoneListRow[] {
  const compare = (a: ZoneListRow, b: ZoneListRow, k: ZoneSort, down: boolean) => {
    const x = sortValue(a, k);
    const y = sortValue(b, k);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const d = typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y);
    return down ? -d : d;
  };
  return [...rows].sort((a, b) => compare(a, b, key, desc) || compare(a, b, 'weekly', false) || compare(a, b, 'daily', false) || compare(a, b, 'distPct', false) || a.symbol.localeCompare(b.symbol));
}

const BULL: Tone = { color: C.bull, bg: C.bullBg, border: C.bullBorder };
const WARN: Tone = { color: C.warn, bg: C.warnBg, border: C.warnBorder };
const MUTE: Tone = { color: C.inkMute, bg: C.canvasSoft, border: C.border };

export function cycleBadge(c: CycleNow | null, unit: 'week' | 'day'): { text: string; tone: Tone } {
  if (!c) return { text: 'No count yet', tone: MUTE };
  if (c.window === 'open') return { text: 'Low range', tone: BULL };
  if (c.window === 'over') return { text: 'Overdue', tone: WARN };
  return { text: `In ${c.opensIn} ${unit}${c.opensIn === 1 ? '' : 's'}`, tone: MUTE };
}

const CURRENCY: Record<string, string> = { AX: 'A$', KR: '₩', KQ: '₩', KS: '₩', T: '¥', TK: '¥', DE: '€', PA: '€', AS: '€', MI: '€', TO: 'C$', HK: 'HK$', L: 'p ', SW: 'CHF ', ST: 'kr ' };

export function fmtLocal(symbol: string, n: number): string {
  const sign = CURRENCY[/\.([A-Z]+)$/.exec(symbol)?.[1] ?? ''] ?? '$';
  const digits = sign === '₩' || sign === '¥' ? 0 : 2;
  return `${sign}${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function zonePlace(r: Pick<ZoneListRow, 'price' | 'smartTop' | 'smartBottom'>): 'above' | 'inside' | 'below' {
  return r.price > r.smartTop ? 'above' : r.price >= r.smartBottom ? 'inside' : 'below';
}
