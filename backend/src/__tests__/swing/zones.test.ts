import { describe, expect, it } from 'vitest';
import { yahooSymbols, type Stock } from '../../swing/data.js';
import { toSeries, type Bar } from '../../swing/engine.js';
import { mergeLists, zoneDetail, zoneRow } from '../../swing/zones.js';

const START = Date.UTC(2023, 0, 2);
const make = (n: number, f: (i: number) => number): Bar[] => Array.from({ length: n }, (_, i) => {
  const c = f(i);
  return { date: new Date(START + i * 86_400_000).toISOString().slice(0, 10), open: c, high: c * 1.01, low: c * 0.99, close: c };
});
const stock = (bars: Bar[], forming: Bar | null = null): Stock => ({ series: toSeries('T', bars), price: (forming ?? bars[bars.length - 1]).close, at: 0, forming, splits: [], currency: 'USD' });
const bars = make(700, i => 100 * Math.exp(0.001 * i + 0.1 * Math.sin(i / 20)));
const today = bars[699].date;

describe('zoneRow', () => {
  it('measures the price against the lower of the 4X line and the Smart Money Zone', () => {
    const r = zoneRow('T', stock(bars), today)!;
    expect(r.target).toBe(Math.min(r.x4, r.smartTop));
    expect(r.targetIs).toBe(r.x4 < r.smartTop ? '4x' : 'smart');
    expect(r.distPct).toBeCloseTo((r.price / r.target - 1) * 100, 10);
    expect(r.smartBottom).toBeLessThan(r.smartTop);
    expect(r.daily).not.toBeNull();
  });
  it('uses the session in progress for the price and the swing', () => {
    const next = { date: new Date(START + 700 * 86_400_000).toISOString().slice(0, 10), open: 20, high: 21, low: 10, close: 12 };
    const r = zoneRow('T', stock(bars, next), today)!;
    expect(r.price).toBe(12);
    expect(r.swing.low).toBe(10);
    expect(r.daily!.failed).toBe(true);
  });
  it('is null without 7 finished months', () => {
    expect(zoneRow('T', stock(bars.slice(0, 150)), bars[149].date)).toBeNull();
  });
});

describe('zoneDetail', () => {
  it('returns 2 years of closes and the weekly lows inside them', () => {
    const d = zoneDetail('T', stock(bars), today)!;
    expect(d.chart).toHaveLength(504);
    expect(d.weeklyLows.length).toBeGreaterThan(0);
    const dates = new Set(d.chart.map(c => c.date));
    expect(d.weeklyLows.every(l => dates.has(l.date))).toBe(true);
  });
});

describe('mergeLists', () => {
  it('keeps one entry per stock with every list it is on', () => {
    const m = mergeLists({ swing: ['AMD', 'KO'], moat: ['amd ', 'ASTS', ''], mine: ['ASTS'] });
    expect([...m]).toEqual([['AMD', ['swing', 'moat']], ['KO', ['swing']], ['ASTS', ['moat', 'mine']]]);
  });
});

describe('yahooSymbols', () => {
  it('tries the main Korean board first and maps Tokyo', () => {
    expect(yahooSymbols('000660.KQ')).toEqual(['000660.KS', '000660.KQ']);
    expect(yahooSymbols('005930.KR')[0]).toBe('005930.KS');
    expect(yahooSymbols('285A.TK')).toEqual(['285A.T']);
    expect(yahooSymbols('AAPL')).toEqual(['AAPL']);
  });
});
