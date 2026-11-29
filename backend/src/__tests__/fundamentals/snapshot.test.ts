import { describe, it, expect } from 'vitest';
import { secSnapshot, type SnapshotQuarter } from '../../fundamentals/snapshot.js';

const q = (period_end: string, revenue: number, op: number, net: number, ocf: number | null, capex: number | null, extra: Partial<SnapshotQuarter> = {}): SnapshotQuarter => ({
  period_end, fiscal_year: 2026, fiscal_period: 'Q1', revenue, operating_income: op, net_income: net,
  operating_cash_flow: ocf, capex, cash: null, diluted_shares: null, ...extra,
});

const quarters = [
  q('2025-09-30', 80, 20, 15, 30, 10),
  q('2025-12-31', 85, 22, 16, 32, 10),
  q('2026-03-31', 90, 24, 18, 34, 12),
  q('2026-06-30', 95, 26, 19, 36, 12),
  q('2026-09-30', '100' as unknown as number, 30, 21, 40, 15, { cash: 50, diluted_shares: 10 }),
];

describe('secSnapshot', () => {
  it('sums the last 4 consecutive quarters and derives margins', () => {
    const s = secSnapshot(quarters, 20, 1, '2026-11-29');
    expect(s.ttm).toEqual({ revenue: 370, operatingIncome: 102, netIncome: 74, fcf: 93 });
    expect(s.margins.operating).toBeCloseTo(102 / 370);
    expect(s.margins.fcf).toBeCloseTo(93 / 370);
    expect(s.stale).toBe(false);
  });

  it('compares the latest quarter with the one a year earlier', () => {
    const s = secSnapshot(quarters, 20, 1, '2026-11-29');
    expect(s.growth.revenueYoy).toBeCloseTo(0.25);
    expect(s.growth.operatingIncomeYoy).toBeCloseTo(0.5);
  });

  it('values the company from the newest share count, scaled by later splits', () => {
    const s = secSnapshot(quarters, 20, 2, '2026-11-29');
    expect(s.shares).toBe(20);
    expect(s.marketCap).toBe(400);
    expect(s.valuation.pe).toBeCloseTo(400 / 74);
    expect(s.valuation.ps).toBeCloseTo(400 / 370);
    expect(s.valuation.fcfYield).toBeCloseTo(93 / 400);
    expect(s.cash).toBe(50);
  });

  it('gives no TTM across a missing quarter or a missing value', () => {
    const gap = [quarters[0], quarters[1], quarters[3], quarters[4], q('2026-12-31', 1, 1, 1, 1, 1)];
    expect(secSnapshot(gap.slice(0, 4), null, 1, '2026-11-29').ttm?.revenue).toBeNull();
    const noCapex = quarters.map((x, i) => (i === 4 ? { ...x, capex: null } : x));
    expect(secSnapshot(noCapex, null, 1, '2026-11-29').ttm?.fcf).toBeNull();
  });

  it('accepts a 16-week retail fourth quarter', () => {
    const retail = [q('2025-11-23', 1, 1, 1, 1, 0), q('2026-02-15', 1, 1, 1, 1, 0), q('2026-05-10', 1, 1, 1, 1, 0), q('2026-08-30', 1, 1, 1, 1, 0)];
    expect(secSnapshot(retail, null, 1, '2026-09-30').ttm?.revenue).toBe(4);
  });

  it('shows no P/E on a loss, flags stale data and lists quarters newest first', () => {
    const loss = quarters.map(x => ({ ...x, net_income: -5 }));
    const s = secSnapshot(loss, 20, 1, '2027-06-01');
    expect(s.valuation.pe).toBeNull();
    expect(s.stale).toBe(true);
    expect(s.quarters[0].periodEnd).toBe('2026-09-30');
    expect(s.quarters[0].fcf).toBe(25);
    expect(s.quarters[0].label).toBe('Q1 FY26');
  });

  it('copes with no quarters', () => {
    const s = secSnapshot([], 10, 1, '2026-11-29');
    expect(s.latestPeriodEnd).toBeNull();
    expect(s.ttm).toBeNull();
    expect(s.marketCap).toBeNull();
  });
});
