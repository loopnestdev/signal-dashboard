import { describe, expect, it } from 'vitest';
import { SWING, atrSeries, isSignal, pastTrades, simulate, smaSeries, stdevSeries, toSeries, trackRecord, type Bar, type Series, type Trade } from '../../swing/engine.js';

const day = (i: number) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);

// Bars after the signal bar 0; ATR is fixed at 1 so distances read as prices
function series(bars: [number, number, number, number][]): Series {
  const col = (k: number) => bars.map(b => b[k]);
  const n = bars.length;
  return { symbol: 'T', n, date: bars.map((_, i) => day(i)), o: col(0), h: col(1), l: col(2), c: col(3), atr: new Array(n).fill(1), trend: new Array(n).fill(0), dip: new Array(n).fill(0) };
}
const flat: [number, number, number, number] = [100, 100.5, 99.5, 100];
const plan = { dir: 1 as const, stopAtr: 2, targetAtr: 4, maxBars: 3 };
const cost = (out: number) => SWING.costPerSide * (1 + out / 100) * 100;

describe('indicators', () => {
  it('averages only full windows and skips missing values', () => {
    expect(smaSeries([1, 2, 3, 4], 2)).toEqual([NaN, 1.5, 2.5, 3.5]);
    expect(smaSeries([NaN, 2, 4, 6], 2)).toEqual([NaN, NaN, 3, 5]);
  });
  it('uses the population standard deviation, like Pine', () => {
    expect(stdevSeries([2, 4], 2)[1]).toBe(1);
  });
  it('seeds ATR with a simple average, then smooths it', () => {
    const a = atrSeries([11, 12, 16], [9, 10, 12], [10, 11, 15], 2);
    expect(a[0]).toBeNaN();
    expect(a[1]).toBe(2);
    expect(a[2]).toBe(3.5);
  });
});

describe('simulate', () => {
  it('fills at the next open and pays the target after costs', () => {
    const t = simulate(series([flat, flat, [101, 104.5, 100, 104]]), 0, plan)!;
    expect(t).toMatchObject({ why: 'target', bars: 2, exit: 2 });
    expect(t.r).toBeCloseTo((4 - cost(104)) / 2, 10);
  });
  it('pulls a stop beyond the widest % in, and the target with it', () => {
    const capped = { ...plan, stopAtr: 40, targetAtr: 80, maxStopPct: 2 };
    expect(simulate(series([flat, flat, [101, 104.5, 100, 104]]), 0, capped)!.r).toBeCloseTo((4 - cost(104)) / 2, 10);
    expect(simulate(series([flat, flat, [101, 104.5, 100, 104]]), 0, { ...plan, maxStopPct: 25 })).toEqual(simulate(series([flat, flat, [101, 104.5, 100, 104]]), 0, plan));
  });
  it('counts a bar that touches both levels as a stop', () => {
    expect(simulate(series([flat, [100, 105, 97, 100]]), 0, plan)).toMatchObject({ why: 'stop', bars: 1 });
  });
  it('fills a gap below the stop at the open, worse than -1R', () => {
    const t = simulate(series([flat, flat, [95, 96, 94, 95]]), 0, plan)!;
    expect(t.why).toBe('stop');
    expect(t.r).toBeCloseTo((-5 - cost(95)) / 2, 10);
  });
  it('leaves at the open after the bar limit', () => {
    expect(simulate(series([flat, flat, flat, flat, [101, 101, 101, 101]]), 0, plan)).toMatchObject({ why: 'time', bars: 3, exit: 4 });
  });
  it('mirrors the levels for a short and charges for holding it', () => {
    const t = simulate(series([flat, [100, 101, 95.5, 96]]), 0, { ...plan, dir: -1 })!;
    expect(t.why).toBe('target');
    expect(t.r).toBeCloseTo((4 - cost(96) - SWING.shortCarryPerBar * 100) / 2, 10);
  });
  it('tells an unfinished trade from one that cannot open', () => {
    expect(simulate(series([flat, flat]), 0, plan)).toBeUndefined();
    expect(simulate(series([flat]), 0, plan)).toBeNull();
    expect(simulate(series([flat, flat]), 0, { ...plan, stopAtr: 99 })).toBeNull();
  });
});

describe('signals and track record', () => {
  const bars: Bar[] = Array.from({ length: 400 }, (_, i) => {
    const c = 100 * Math.exp(0.002 * i + 0.03 * Math.sin(i / 4));
    return { date: day(i), open: c, high: c * 1.01, low: c * 0.99, close: c };
  });
  it('buys dips in a rise and never overlaps trades', () => {
    const s = toSeries('T', bars);
    const trades = pastTrades(s, { dir: 1, stopAtr: 4, targetAtr: 4, maxBars: 40 });
    expect(trades.length).toBeGreaterThan(3);
    trades.forEach((t, k) => {
      expect(isSignal(s, t.signal)).toBe(true);
      if (k) expect(t.signal).toBeGreaterThanOrEqual(trades[k - 1].exit);
    });
  });
  it('needs 10 trades before showing a record', () => {
    const t = (r: number): Trade => ({ signal: 0, exit: 1, bars: 1, r, why: 'time' });
    expect(trackRecord([t(1)])).toEqual({ trades: 1, winPct: null, profitFactor: null, avgR: null });
    const rec = trackRecord([...Array(6).fill(t(2)), ...Array(4).fill(t(-1))]);
    expect(rec).toEqual({ trades: 10, winPct: 60, profitFactor: 3, avgR: 0.8 });
    expect(trackRecord(Array(10).fill(t(1))).profitFactor).toBeNull();
  });
});
