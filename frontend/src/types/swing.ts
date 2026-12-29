export type SwingState = 'BUY' | 'WATCH' | 'BLOCKED' | 'WAIT';
export type Direction = 'long' | 'short';
export type Sample = 'any' | 'signal';

export interface TrackRecord { trades: number; winPct: number | null; profitFactor: number | null; avgR: number | null }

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

export interface SwingRule { trendMin: number; stopAtr: number; maxStopPct: number; maxStops: number[]; maxBars: number; rewardRisks: number[]; minTrades: number }

export interface SwingResponse {
  asOf: string;
  session: string;
  nextSession: string;
  market: { ok: boolean; close: number; sma: number };
  rule: SwingRule;
  rows: SwingRow[];
  missing: string[];
}

export interface Odds { entries: number; targetPct: number; stopPct: number; timePct: number; winPct: number; avgR: number; medianBars: number }

export interface SwingPlanResponse {
  symbol: string;
  session: string;
  close: number;
  price: number;
  atr: number;
  sample: Sample;
  stopAtr: number;
  targetAtr: number;
  own: Odds | null;
  all: Odds | null;
  compare: { rewardRisk: number; target: number; own: Odds | null; all: Odds | null }[] | null;
  range: { low: number; high: number } | null;
  rangeBars: number;
  chart: { date: string; close: number }[];
}
