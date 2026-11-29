export interface SecQuarterLine {
  periodEnd: string;
  label: string;
  revenue: number | null;
  operatingIncome: number | null;
  netIncome: number | null;
  fcf: number | null;
  operatingMargin: number | null;
  derived: boolean;
}

export interface SecSnapshot {
  latestPeriodEnd: string | null;
  stale: boolean;
  ttm: { revenue: number | null; operatingIncome: number | null; netIncome: number | null; fcf: number | null } | null;
  margins: { operating: number | null; net: number | null; fcf: number | null };
  growth: { revenueYoy: number | null; operatingIncomeYoy: number | null; netIncomeYoy: number | null };
  cash: number | null;
  shares: number | null;
  marketCap: number | null;
  valuation: { pe: number | null; ps: number | null; fcfYield: number | null };
  quarters: SecQuarterLine[];
}

export interface SecResponse {
  ticker: string;
  name: string | null;
  source: 'stored' | 'live' | null;
  reason: string | null;
  snapshot: SecSnapshot | null;
}
