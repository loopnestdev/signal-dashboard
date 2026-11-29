// Pure: one company's SEC quarters + a price -> the Dashboard Fundamentals tab (TTM figures, growth, margins, valuation).

import { daysBetween } from './parse.js';

export interface SnapshotQuarter {
  period_end: string;
  fiscal_year: number | null;
  fiscal_period: string | null;
  revenue: number | string | null;
  operating_income: number | string | null;
  net_income: number | string | null;
  operating_cash_flow: number | string | null;
  capex: number | string | null;
  cash: number | string | null;
  diluted_shares: number | string | null;
  derived?: boolean;
}

export interface QuarterLine {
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
  quarters: QuarterLine[];  // newest first, up to 8
}

export const SNAPSHOT_STALE_DAYS = 150;

const num = (v: number | string | null | undefined): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const ratio = (a: number | null, b: number | null) => (a != null && b != null && b !== 0 ? a / b : null);
const growth = (now: number | null, then: number | null) => (now != null && then != null && then > 0 ? now / then - 1 : null);

function fcfOf(q: SnapshotQuarter): number | null {
  const ocf = num(q.operating_cash_flow);
  const capex = num(q.capex);
  return ocf != null && capex != null ? ocf - capex : null;
}

// Last 4 quarters, each 75-120 days after the one before (a 16-week retail Q4 is ~112); null when the run is broken or a value is missing.
function ttmOf(sorted: SnapshotQuarter[], pick: (q: SnapshotQuarter) => number | null): number | null {
  if (sorted.length < 4) return null;
  const last4 = sorted.slice(-4);
  for (let i = 1; i < 4; i++) {
    const gap = daysBetween(last4[i - 1].period_end, last4[i].period_end);
    if (gap < 75 || gap > 120) return null;
  }
  let sum = 0;
  for (const q of last4) {
    const v = pick(q);
    if (v == null) return null;
    sum += v;
  }
  return sum;
}

export function secSnapshot(quarters: SnapshotQuarter[], price: number | null, splitFactor: number, today: string): SecSnapshot {
  const sorted = [...quarters].sort((a, b) => a.period_end.localeCompare(b.period_end));
  const latest = sorted.at(-1) ?? null;
  const yearAgo = latest
    ? [...sorted].reverse().find(q => { const d = daysBetween(q.period_end, latest.period_end); return d >= 350 && d <= 380; }) ?? null
    : null;

  const ttm = sorted.length >= 4
    ? {
        revenue: ttmOf(sorted, q => num(q.revenue)),
        operatingIncome: ttmOf(sorted, q => num(q.operating_income)),
        netIncome: ttmOf(sorted, q => num(q.net_income)),
        fcf: ttmOf(sorted, fcfOf),
      }
    : null;

  const sharesQ = [...sorted].reverse().find(q => (num(q.diluted_shares) ?? 0) > 0) ?? null;
  const shares = sharesQ ? num(sharesQ.diluted_shares)! * splitFactor : null;
  const marketCap = shares != null && price != null ? shares * price : null;
  const cashQ = [...sorted].reverse().find(q => num(q.cash) != null) ?? null;

  return {
    latestPeriodEnd: latest?.period_end ?? null,
    stale: latest ? daysBetween(latest.period_end, today) > SNAPSHOT_STALE_DAYS : true,
    ttm,
    margins: {
      operating: ratio(ttm?.operatingIncome ?? null, ttm?.revenue ?? null),
      net: ratio(ttm?.netIncome ?? null, ttm?.revenue ?? null),
      fcf: ratio(ttm?.fcf ?? null, ttm?.revenue ?? null),
    },
    growth: {
      revenueYoy: latest && yearAgo ? growth(num(latest.revenue), num(yearAgo.revenue)) : null,
      operatingIncomeYoy: latest && yearAgo ? growth(num(latest.operating_income), num(yearAgo.operating_income)) : null,
      netIncomeYoy: latest && yearAgo ? growth(num(latest.net_income), num(yearAgo.net_income)) : null,
    },
    cash: cashQ ? num(cashQ.cash) : null,
    shares,
    marketCap,
    valuation: {
      pe: ttm?.netIncome != null && ttm.netIncome > 0 && marketCap != null ? marketCap / ttm.netIncome : null,
      ps: ratio(marketCap, ttm?.revenue ?? null),
      fcfYield: ratio(ttm?.fcf ?? null, marketCap),
    },
    quarters: sorted.slice(-8).reverse().map(q => {
      const rev = num(q.revenue);
      const op = num(q.operating_income);
      return {
        periodEnd: q.period_end,
        label: q.fiscal_year && q.fiscal_period ? `${q.fiscal_period} FY${String(q.fiscal_year).slice(-2)}` : q.period_end,
        revenue: rev,
        operatingIncome: op,
        netIncome: num(q.net_income),
        fcf: fcfOf(q),
        operatingMargin: ratio(op, rev),
        derived: Boolean(q.derived),
      };
    }),
  };
}
