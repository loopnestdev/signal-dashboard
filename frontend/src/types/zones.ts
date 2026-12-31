import type { Tier } from './rules';

export type CycleWindow = 'early' | 'open' | 'over';
export type ListId = 'swing' | 'moat' | 'mine';

export interface CycleNow {
  age: number;
  since: string;
  low: number;
  failed: boolean;
  window: CycleWindow;
  from: number;
  to: number;
  opensIn: number;
  overBy: number;
  ownCycles: number;
  topAge: number;
  possible: { date: string; low: number; confirmAbove: number } | null;
}

export interface ZoneRow {
  symbol: string;
  price: number;
  tier: Tier;
  verdict: string;
  x2: number;
  x3: number;
  x4: number;
  buyTop: number;
  smartTop: number;
  smartBottom: number;
  swing: { low: number; high: number };
  target: number;
  targetIs: '4x' | 'smart';
  distPct: number;
  weekly: CycleNow | null;
  daily: CycleNow | null;
}

export interface ZoneListRow extends ZoneRow { lists: ListId[]; marketCap: number | null }
export interface ZonesResponse { asOf: string; note: string | null; rows: ZoneListRow[]; missing: string[] }
export interface ZoneDetailResponse { row: ZoneRow; chart: { date: string; close: number }[]; weeklyLows: { date: string; low: number }[] }
