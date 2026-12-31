import { describe, expect, it } from 'vitest';
import { cycleBadge, fmtLocal, inRange, ofSize, onList, searchTickers, sortZones, zonePlace } from '../../lib/zones';
import type { CycleNow, CycleWindow, ZoneListRow } from '../../types/zones';

const cycle = (window: CycleWindow, opensIn = 0): CycleNow => ({ age: 20, since: '2026-08-03', low: 90, failed: false, window, from: 16, to: 28, opensIn, overBy: 0, ownCycles: 12, topAge: 5, possible: null });
const row = (symbol: string, p: Partial<ZoneListRow> = {}): ZoneListRow => ({ symbol, price: 100, tier: 1, verdict: '', x2: 95, x3: 92, x4: 90, buyTop: 95, smartTop: 85, smartBottom: 80, swing: { low: 50, high: 150 }, target: 85, targetIs: 'smart', distPct: 17, weekly: cycle('early', 5), daily: cycle('early', 5), lists: ['swing'], marketCap: 5e9, ...p });
const names = (r: ZoneListRow[]) => r.map(x => x.symbol).join('');

describe('sortZones', () => {
  it('puts the price furthest below its lower zone first', () => {
    expect(names(sortZones([row('A', { distPct: 12 }), row('B', { distPct: -4 }), row('C', { distPct: 0 })], 'distPct', false))).toBe('BCA');
  });
  it('orders cycles open, overdue, then soonest, with missing counts last both ways', () => {
    const rows = [row('A', { weekly: cycle('early', 3) }), row('B', { weekly: null }), row('C', { weekly: cycle('over') }), row('D', { weekly: cycle('open') })];
    expect(names(sortZones(rows, 'weekly', false))).toBe('DCAB');
    expect(names(sortZones(rows, 'weekly', true))).toBe('ACDB');
  });
  it('breaks ties by the weekly cycle before the daily one', () => {
    const rows = [row('A', { daily: cycle('open') }), row('B', { weekly: cycle('open') })];
    expect(names(sortZones(rows, 'distPct', false))).toBe('BA');
  });
  it('compares price levels by distance, not by price', () => {
    expect(names(sortZones([row('A', { price: 1000, x4: 500 }), row('B', { price: 10, x4: 9 })], 'x4', false))).toBe('BA');
  });
});

describe('filters', () => {
  it('counts overdue cycles as in the low range', () => {
    const r = row('A', { weekly: cycle('over') });
    expect([inRange(r, 'all'), inRange(r, 'weekly'), inRange(r, 'daily'), inRange(r, 'both')]).toEqual([true, true, false, false]);
    expect(inRange(row('B', { weekly: null }), 'weekly')).toBe(false);
  });
  it('splits by market cap and leaves unknown caps out', () => {
    const sizes = (marketCap: number | null) => (['any', 'large', 'mid', 'small'] as const).filter(s => ofSize(row('A', { marketCap }), s));
    expect(sizes(50e9)).toEqual(['any', 'large']);
    expect(sizes(10e9)).toEqual(['any', 'mid']);
    expect(sizes(1.9e9)).toEqual(['any', 'small']);
    expect(sizes(null)).toEqual(['any']);
  });
  it('finds tickers in any case, best match first', () => {
    const rows = [row('TEAM'), row('AMD'), row('KO')];
    expect(searchTickers(rows, ' am').map(r => r.symbol)).toEqual(['AMD', 'TEAM']);
    expect(searchTickers(rows, 'zz')).toEqual([]);
  });
  it('filters by list', () => {
    expect([onList(row('A'), 'all'), onList(row('A'), 'swing'), onList(row('A'), 'moat')]).toEqual([true, true, false]);
  });
});

describe('labels', () => {
  it('names the cycle state', () => {
    expect(cycleBadge(cycle('open'), 'week').text).toBe('Low range');
    expect(cycleBadge(cycle('over'), 'week').text).toBe('Overdue');
    expect(cycleBadge(cycle('early', 1), 'day').text).toBe('In 1 day');
    expect(cycleBadge(null, 'day').text).toBe('No count yet');
  });
  it('shows foreign listings in their own currency', () => {
    expect(fmtLocal('AAPL', 1234.5)).toBe('$1,234.50');
    expect(fmtLocal('EOS.AX', 7.4)).toBe('A$7.40');
    expect(fmtLocal('000660.KQ', 1124000)).toBe('₩1,124,000');
  });
  it('says where the price is against the zone', () => {
    expect([zonePlace(row('A')), zonePlace(row('A', { price: 82 })), zonePlace(row('A', { price: 79 }))]).toEqual(['above', 'inside', 'below']);
  });
});
