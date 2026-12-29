import { describe, expect, it } from 'vitest';
import { C } from '../../lib/colors';
import { DEFAULT_PREFS, fmtR, fmtUsd, planMath, readPrefs, recordOf, ruleLevels, shown, sizeTrade, sortRows, sortValue, stateTone, stopDistance } from '../../lib/swing';
import type { SwingRow } from '../../types/swing';

const row = (symbol: string, p: Partial<SwingRow> = {}): SwingRow => ({ symbol, close: 100, price: 100, atr: 2, state: 'WAIT', trend: 0, dip: 0, mom12: null, mom6: null, records: {}, ...p });
const names = (r: SwingRow[]) => r.map(x => x.symbol).join('');

describe('ruleLevels / planMath', () => {
  it('puts the target at the chosen multiple of the stop distance', () => {
    const l = ruleLevels(200, 5, 'long', 2, { stopAtr: 4, maxStopPct: 100 });
    expect(l).toEqual({ dir: 'long', entry: 200, stop: 180, target: 240 });
    expect(planMath(l).math).toMatchObject({ risk: 20, reward: 40, rewardRisk: 2 });
    expect(planMath(l).math!.breakEvenPct).toBeCloseTo(33.33, 2);
  });
  it('mirrors a short and never puts its target below a cent', () => {
    expect(ruleLevels(200, 5, 'short', 2, { stopAtr: 4, maxStopPct: 100 })).toMatchObject({ stop: 220, target: 160 });
    expect(ruleLevels(10, 2, 'short', 3, { stopAtr: 4, maxStopPct: 100 }).target).toBe(0.01);
  });
  it('holds a very wide stop to the limit and keeps reward vs risk', () => {
    const rule = { stopAtr: 4, maxStopPct: 25 };
    expect(ruleLevels(33.6, 4.225, 'long', 2, rule)).toMatchObject({ stop: 25.2, target: 50.4 });
    expect(stopDistance(33.9, 4.225, rule)).toMatchObject({ wide: 16.9, limited: true });
    expect(stopDistance(200, 5, rule)).toEqual({ dist: 20, wide: 20, limited: false });
    expect(stopDistance(33.9, 4.225, { stopAtr: 4, maxStopPct: 100 }).limited).toBe(false);
  });
  it('explains levels on the wrong side', () => {
    expect(planMath({ dir: 'long', entry: 100, stop: 101, target: 110 }).error).toMatch(/below the entry/);
    expect(planMath({ dir: 'short', entry: 100, stop: 110, target: 101 }).error).toMatch(/below the entry/);
    expect(planMath({ dir: 'long', entry: NaN, stop: 1, target: 2 }).error).toMatch(/Fill in/);
  });
});

describe('sizeTrade', () => {
  const m = { account: 10_000, riskPct: 1, maxPct: 20 };
  it('sizes by risk and rounds down', () => {
    expect(sizeTrade(m, 200, 20)).toEqual({ shares: 5, exact: 5, cost: 1000, loss: 100, capped: false });
    expect(sizeTrade(m, 200, 21).shares).toBe(4);
  });
  it('cuts the position at the per-stock limit', () => {
    expect(sizeTrade(m, 200, 5)).toEqual({ shares: 10, exact: 10, cost: 2000, loss: 50, capped: true });
  });
  it('buys nothing when one share is too much, or on bad input', () => {
    expect(sizeTrade(m, 5000, 400)).toMatchObject({ shares: 0, exact: 0.25, loss: 0 });
    expect(sizeTrade(m, 200, 0).shares).toBe(0);
  });
});

describe('shown', () => {
  it('filters by trend or by signal', () => {
    const rows = [row('A', { trend: 1.2 }), row('B', { trend: 1 }), row('C', { trend: 2, state: 'BLOCKED' }), row('D', { trend: 1.5, state: 'WATCH' }), row('E', { trend: 1.5, state: 'BUY' })];
    const pick = (s: Parameters<typeof shown>[1]) => names(rows.filter(r => shown(r, s, 1)));
    expect([pick('all'), pick('rising'), pick('watch'), pick('buy')]).toEqual(['ABCDE', 'ACDE', 'DE', 'E']);
  });
});

describe('sortRows', () => {
  const rows = [row('A', { mom12: 5 }), row('B', { mom12: null, state: 'WATCH' }), row('C', { mom12: 9 }), row('D', { mom12: 1, state: 'BUY' }), row('E', { state: 'BLOCKED' })];
  it('keeps buys, then watches, on top', () => {
    expect(names(sortRows(rows, 'mom12', true, 2, true))).toBe('DBCAE');
  });
  it('puts missing values last in both directions and does not change the input', () => {
    expect(names(sortRows(rows, 'mom12', true, 2, false))).toBe('CADBE');
    expect(names(sortRows(rows, 'mom12', false, 2, false))).toBe('DACBE');
    expect(names(rows)).toBe('ABCDE');
  });
  it('reads the track record of the chosen reward vs risk', () => {
    const r = row('A', { records: { '2': { trades: 20, winPct: 55, profitFactor: 1.4, avgR: 0.2 } } });
    expect(sortValue(r, 'profitFactor', 2)).toBe(1.4);
    expect(sortValue(r, 'profitFactor', 3)).toBeNull();
    expect(recordOf(r, 3).trades).toBe(0);
  });
});

describe('readPrefs', () => {
  it('falls back per field on missing, damaged or out-of-range values', () => {
    expect(readPrefs(null)).toEqual(DEFAULT_PREFS);
    expect(readPrefs('not json')).toEqual(DEFAULT_PREFS);
    expect(readPrefs('null')).toEqual(DEFAULT_PREFS);
    expect(readPrefs('{"account":5000,"riskPct":50,"added":["TER",3]}')).toEqual({ ...DEFAULT_PREFS, account: 5000, added: ['TER'] });
    expect(readPrefs('{"rewardRisk":0.5,"compare":true,"maxStopPct":20}')).toEqual({ ...DEFAULT_PREFS, rewardRisk: 0.5, compare: true, maxStopPct: 20 });
  });
});

describe('formatters', () => {
  it('signs dollars and R, and colours states', () => {
    expect(fmtUsd(-1234.4)).toBe('-$1,234');
    expect(fmtR(0.2)).toBe('+0.20 R');
    expect(fmtR(-0.001)).toBe('0.00 R');
    expect(fmtR(null)).toBe('-');
    expect(stateTone('BUY').color).toBe(C.bull);
    expect(stateTone('WAIT').color).toBe(C.inkMute);
  });
});
