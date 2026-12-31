import { describe, expect, it } from 'vitest';
import { bandsFor, countCycles, cycleNow, nextLowWindow, weeksOf, type CycleBar } from '../../rules/cycles.js';

const day = (i: number) => new Date(Date.UTC(2020, 0, 6 + i)).toISOString().slice(0, 10);
// A clean wave with a sharp low at bar 20 and every 39 bars after it, the length the daily rule prefers
const wave = (n: number): CycleBar[] => Array.from({ length: n }, (_, i) => {
  const c = 100 - 10 * Math.cos((2 * Math.PI * (i - 20)) / 39);
  return { date: day(i), high: c + 0.5, low: c - ((i - 20) % 39 === 0 ? 5 : 0.5), close: c };
});
const band = bandsFor('AAPL').daily;

describe('countCycles', () => {
  it('finds the lows of a clean wave', () => {
    const { lows, start } = countCycles(wave(400), band);
    expect(lows.slice(-5)).toEqual([215, 254, 293, 332, 371]);
    expect(start).toBe(371);
  });
  it('never uses later bars: an unconfirmed low is only a candidate', () => {
    const c = countCycles(wave(372), band);
    expect(c.start).toBe(332);
    expect(c.candidate).toBe(371);
  });
});

describe('cycleNow', () => {
  it('counts the low as bar 1 and adds the bar in progress', () => {
    const bars = wave(387);
    expect(cycleNow(bars, band, null)).toMatchObject({ age: 16, since: day(371), window: 'early', failed: false, possible: null });
    const live = cycleNow(bars, band, { date: day(387), high: 90, low: 80, close: 85 })!;
    expect(live).toMatchObject({ age: 17, failed: true });
  });
  it('opens the window, then calls the cycle overdue', () => {
    const at = (age: number) => cycleNow(wave(371 + age), band, null, { lows: [0, 332, 371], start: 371, candidate: null, shown: 2 })!;
    expect(at(36)).toMatchObject({ from: 37, to: 43, window: 'early', opensIn: 1 });
    expect(at(37).window).toBe('open');
    expect(at(45)).toMatchObject({ window: 'over', overBy: 2 });
  });
  it('is null without enough history', () => {
    expect(cycleNow(wave(9), band, null)).toBeNull();
    expect(cycleNow([], band, null)).toBeNull();
  });
});

describe('nextLowWindow', () => {
  it('uses the market band until there are 8 own cycles', () => {
    expect(nextLowWindow([0, 30, 70, 110], band)).toEqual({ lo: 36, hi: 42, own: 2 });
    const lows = [0, 10];
    for (const len of [30, 31, 32, 33, 34, 35, 36, 37, 38, 39]) lows.push(lows[lows.length - 1] + len);
    expect(nextLowWindow(lows, band)).toEqual({ lo: 31, hi: 38, own: 10 });
  });
});

describe('weeksOf', () => {
  const bars = (dates: string[]): CycleBar[] => dates.map((date, i) => ({ date, high: 10 + i, low: 9 - i, close: 9.5 }));
  it('finishes a week at its Friday close', () => {
    const w = weeksOf(bars(['2026-12-14', '2026-12-18']), null);
    expect(w).toEqual({ done: [{ date: '2026-12-18', high: 11, low: 8, close: 9.5 }], forming: null });
  });
  it('keeps an unfinished week, and today, out of the count', () => {
    const w = weeksOf(bars(['2026-12-18', '2026-12-21']), { date: '2026-12-22', high: 50, low: 1, close: 20 });
    expect(w.done).toHaveLength(1);
    expect(w.forming).toEqual({ date: '2026-12-22', high: 50, low: 1, close: 20 });
  });
  it('ends a holiday week when the next one starts', () => {
    const days = bars(['2026-12-30', '2026-12-31']);
    expect(weeksOf(days, null).done).toHaveLength(0);
    expect(weeksOf(days, { date: '2027-01-04', high: 1, low: 1, close: 1 }).done).toHaveLength(1);
  });
});
