export type RegimeState = 'BEAR' | 'WARNING' | 'NORMAL' | 'NO_DATA';
export type Tier = 4 | 3 | 2 | 1 | 0 | -1 | -2;

export interface RegimeRow {
  month: string;
  close: number;
  sma: number | null;
  belowTrend: boolean;
  unemployment: number | null;
  unemploymentAvg: number | null;
  curve: number | null;
  invertedRecently: boolean;
  economyWeak: boolean;
  state: RegimeState;
}

export type Stage = 1 | 2 | 3 | 4;

export interface StageRow {
  week: string;
  lastDate: string;
  close: number;
  ma: number | null;
  slopePct: number | null;
  stage: Stage | null;
}

export interface StageReport {
  confirmed: StageRow | null;
  provisional: StageRow | null;
  since: string | null;
  weeks: number;
}

export interface RegimeReport {
  index: string;
  symbol: string;
  confirmed: RegimeRow | null;
  provisional: RegimeRow | null;
  history: RegimeRow[];
  lastInversion: string | null;
  stage?: StageReport;
}

export interface TopUpReport {
  index: string;
  drawdownPct: number | null;
  thresholdPct: number;
  active: boolean;
}

export interface TickerReport {
  symbol: string;
  price: number;
  score: number | null;
  tier: Tier;
  label: string;
  lines: { x2: number; x3: number; x4: number; lightTrim: number; strongTrim: number } | null;
  zones: { buyTop: number; buyBottom: number; smartBottom: number } | null;
  swing: { low: number; high: number } | null;
  pctTo2x: number | null;
  topUpDue: boolean;
  stage?: StageReport;
}

export interface RulesResponse {
  asOf: string;
  today: string;
  regimes: RegimeReport[];
  topUp: TopUpReport;
  tickers: TickerReport[];
  tickerList: string[];
  actions: string[];
  notes: string[];
}
