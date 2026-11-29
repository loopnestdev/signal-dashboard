import { describe, it, expect } from 'vitest';
import { DCA, dcaVerdict, fibTier, splitMonths, tierOf, verdictOf } from '../../rules/dca.js';
import { toMonths, type MonthBar } from '../../rules/regime.js';

describe('tierOf', () => {
  it('maps the score to buy tiers and trims', () => {
    expect(tierOf(0)).toBe(1);
    expect(tierOf(-0.4)).toBe(2);
    expect(tierOf(-0.9)).toBe(3);
    expect(tierOf(-1.6)).toBe(4);
    expect(tierOf(1.5)).toBe(-1);
    expect(tierOf(2)).toBe(-2);
    expect(tierOf(null)).toBe(0);
  });
});

describe('fibTier / verdictOf', () => {
  it('puts 2X at the Buy Zone top and 3X / 4X at its thirds', () => {
    expect(fibTier(0.6)).toBe(1);
    expect(fibTier(0.62)).toBe(2);
    expect(fibTier(0.65)).toBe(3);
    expect(fibTier(0.68)).toBe(4);
  });
  it('takes the deeper buy tier, but trims come from the score only', () => {
    expect(verdictOf(-0.5, 0.69)).toBe(4);
    expect(verdictOf(-1.7, 0.1)).toBe(4);
    expect(verdictOf(1.6, 0.9)).toBe(-1);
    expect(verdictOf(null, 0.9)).toBe(0);
  });
});

const month = (i: number, o: number, h: number, l: number, c: number): MonthBar => ({ month: `2024-${String(i + 1).padStart(2, '0')}`, open: o, high: h, low: l, close: c, lastDate: '' });

describe('dcaVerdict', () => {
  // Flat 100 with a 10-point monthly range: EMA 100, ATR% 10%, swing 95 -> 105.
  const flat = Array.from({ length: 12 }, (_, i) => month(i, 100, 105, 95, 100));

  it('needs 7 completed months', () => {
    expect(dcaVerdict(flat.slice(0, 6), [], 100).tier).toBe(0);
  });

  it('derives the order lines from the EMA, ATR % and last month\'s swing', () => {
    const r = dcaVerdict(flat, [], 100);
    expect(r.score).toBeCloseTo(0);
    expect(r.tier).toBe(1);
    expect(r.lines!.x2).toBeCloseTo(Math.max(100 * Math.exp(DCA.th2 * 0.1), 105 - 0.618 * 10));
    expect(r.lines!.lightTrim).toBeCloseTo(100 * Math.exp(1.5 * 0.1));
    expect(r.zones!.buyTop).toBeCloseTo(105 - 0.618 * 10);
  });

  it('scores the current price and follows a new low into a deeper tier', () => {
    const cur = [{ date: '2025-01-03', open: 100, high: 100, low: 80, close: 82 }];
    const r = dcaVerdict(flat, cur, 100);
    expect(r.price).toBe(82);
    expect(r.score).toBeCloseTo(Math.log(0.82) / 0.1);
    expect(r.tier).toBe(4);
    expect(r.swing).toEqual({ low: 80, high: 100 });
  });
});

describe('splitMonths', () => {
  it('keeps the current month apart from completed months', () => {
    const days = [
      { date: '2026-10-30', open: 1, high: 1, low: 1, close: 1 },
      { date: '2026-11-02', open: 2, high: 2, low: 2, close: 2 },
    ];
    const { completed, current } = splitMonths(days, '2026-11-29', toMonths);
    expect(completed.map(m => m.month)).toEqual(['2026-10']);
    expect(current).toHaveLength(1);
  });
});
