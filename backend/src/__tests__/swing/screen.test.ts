import { describe, expect, it } from 'vitest';
import { marketFilter } from '../../swing/data.js';
import { toSeries, type Bar } from '../../swing/engine.js';
import { likelyRange, oddsFor, parseMaxStop, parsePlan, parseSymbols, quantile, ratioPlans, rowFor, stateOf } from '../../swing/screen.js';

const day = (i: number) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
const make = (n: number, f: (i: number) => number): Bar[] => Array.from({ length: n }, (_, i) => { const c = f(i); return { date: day(i), open: c, high: c * 1.01, low: c * 0.99, close: c }; });
const wave = make(500, i => 100 * Math.exp(0.002 * i + 0.03 * Math.sin(i / 4)));

describe('stateOf', () => {
  it('needs a rise and a dip, and an open market filter to buy', () => {
    expect(stateOf(1.5, 1.2, true)).toBe('BUY');
    expect(stateOf(1.5, 1.2, false)).toBe('BLOCKED');
    expect(stateOf(1.5, 0.7, false)).toBe('WATCH');
    expect(stateOf(1.5, 0.2, true)).toBe('WAIT');
    expect(stateOf(0.9, 2, true)).toBe('WAIT');
    expect(stateOf(NaN, 2, true)).toBe('WAIT');
  });
});

describe('rowFor', () => {
  it('keeps the finished close for levels and the latest price for display', () => {
    const row = rowFor(toSeries('T', wave), 999, true)!;
    expect(row.close).toBe(wave[499].close);
    expect(row.price).toBe(999);
    expect(row.mom12).toBeCloseTo((wave[478].close / wave[247].close - 1) * 100, 10);
    expect(row.mom6).toBeCloseTo((wave[499].close / wave[373].close - 1) * 100, 10);
    expect(Object.keys(row.records).sort()).toEqual(['0.5', '0.75', '1', '1.5', '2', '3']);
  });
  it('is null with too little history, and blank for a missing 12 months', () => {
    expect(rowFor(toSeries('T', wave.slice(0, 40)), 1, true)).toBeNull();
    expect(rowFor(toSeries('T', wave.slice(0, 200)), 1, true)!.mom12).toBeNull();
  });
});

describe('oddsFor', () => {
  const s = toSeries('T', wave);
  const shape = { dir: 1 as const, stopAtr: 4, targetAtr: 2, maxBars: 40 };
  it('splits every start into target, stop or time', () => {
    const o = oddsFor([s], shape, 'any', 1, new Set())!;
    expect(o.targetPct + o.stopPct + o.timePct).toBeCloseTo(100, 10);
    expect(o.targetPct).toBeGreaterThan(90);
    expect(o.entries).toBeGreaterThan(oddsFor([s], shape, 'any', 5, new Set())!.entries * 4);
  });
  it('uses only buy days with the market filter open', () => {
    const all = oddsFor([s], shape, 'signal', 1, new Set(s.date))!;
    expect(all.entries).toBeLessThan(oddsFor([s], shape, 'any', 1, new Set())!.entries);
    expect(oddsFor([s], shape, 'signal', 1, new Set())).toBeNull();
  });
});

describe('likelyRange / quantile', () => {
  it('interpolates and handles an empty list', () => {
    expect(quantile([4, 1, 3, 2], 0.5)).toBe(2.5);
    expect(quantile([], 0.5)).toBeNull();
  });
  it('brackets the usual move', () => {
    const r = likelyRange(toSeries('T', wave), 200, 10)!;
    expect(r.low).toBeLessThan(200);
    expect(r.high).toBeGreaterThan(200);
  });
});

describe('marketFilter', () => {
  it('is open only after a close above the 200-day average', () => {
    const up = marketFilter(toSeries('SPY', make(300, i => 100 + i)));
    expect(up.ok).toBe(true);
    expect(up.sma).toBeCloseTo(299.5, 8);
    expect(up.open.has(day(198))).toBe(false);
    expect(up.open.has(day(199))).toBe(true);
    expect(marketFilter(toSeries('SPY', make(300, i => 400 - i))).ok).toBe(false);
  });
});

describe('parsePlan', () => {
  const q = { symbol: 'aapl', entry: '100', stop: '90', target: '120', bars: '40' };
  it('accepts a long plan and a mirrored short', () => {
    expect(parsePlan({ ...q, sample: 'signal' }).plan).toEqual({ symbol: 'AAPL', dir: 1, entry: 100, stop: 90, target: 120, maxBars: 40, sample: 'signal' });
    expect(parsePlan({ ...q, dir: 'short', stop: '110', target: '80', sample: 'signal' }).plan).toMatchObject({ dir: -1, sample: 'any' });
  });
  it('explains levels on the wrong side and bad values', () => {
    expect(parsePlan({ ...q, stop: '101' }).error).toMatch(/below the entry/);
    expect(parsePlan({ ...q, target: '99' }).error).toMatch(/above the entry/);
    expect(parsePlan({ ...q, dir: 'short' }).error).toMatch(/above the entry on a short/);
    expect(parsePlan({ ...q, entry: 'x' }).error).toMatch(/above 0/);
    expect(parsePlan({ ...q, bars: '400' }).error).toMatch(/5 to 120/);
    expect(parsePlan({ ...q, symbol: '../x' }).error).toBe('invalid ticker');
  });
});

describe('ratioPlans / parseMaxStop', () => {
  it('moves only the target, and drops a short target at or below zero', () => {
    expect(ratioPlans({ dir: 1, entry: 100, stop: 90 }).map(x => x.target)).toEqual([105, 107.5, 110, 115, 120, 130]);
    expect(ratioPlans({ dir: -1, entry: 100, stop: 150 }).map(x => x.rewardRisk)).toEqual([0.5, 0.75, 1, 1.5]);
  });
  it('accepts only the offered limits', () => {
    expect(parseMaxStop('15')).toBe(15);
    expect(parseMaxStop('100')).toBe(100);
    expect(parseMaxStop('7')).toBe(100);
    expect(parseMaxStop(undefined)).toBe(100);
  });
});

describe('parseSymbols', () => {
  it('cleans, de-duplicates and caps the list', () => {
    expect(parseSymbols('aapl, msft,AAPL,bad ticker,', 5)).toEqual(['AAPL', 'MSFT']);
    expect(parseSymbols('A,B,C', 2)).toEqual(['A', 'B']);
    expect(parseSymbols(undefined, 5)).toEqual([]);
  });
});
