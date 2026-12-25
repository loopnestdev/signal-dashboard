import { describe, it, expect } from 'vitest';
import { actions, regimeReport, tickerReport, topUpReport, type RegimeReport, type TopUpReport } from '../../rules/report.js';
import { parseBls, parseTreasuryCsv, validateTickers } from '../../rules/data.js';
import type { DayBar, RegimeRow } from '../../rules/regime.js';

function days(closes: number[], startMonth = 1, year = 2025): DayBar[] {
  return closes.map((c, i) => {
    const m = startMonth + i;
    const y = year + Math.floor((m - 1) / 12);
    const mm = String(((m - 1) % 12) + 1).padStart(2, '0');
    return { date: `${y}-${mm}-15`, open: c, high: c * 1.05, low: c * 0.95, close: c };
  });
}

describe('regimeReport', () => {
  it('splits the confirmed month-end from the month in progress', () => {
    const d = days(Array.from({ length: 14 }, (_, i) => 100 + i));
    const r = regimeReport('S&P 500', '^GSPC', d, '2026-02-20', new Map(), new Map());
    expect(r.confirmed!.month).toBe('2026-01');
    expect(r.provisional!.month).toBe('2026-02');
    expect(r.history.length).toBe(14);
  });
  it('has no provisional row before the month\'s first session', () => {
    const d = days(Array.from({ length: 13 }, (_, i) => 100 + i));
    const r = regimeReport('S&P 500', '^GSPC', d, '2026-02-01', new Map(), new Map());
    expect(r.confirmed!.month).toBe('2026-01');
    expect(r.provisional).toBeNull();
  });
  it('carries the weekly stage (13 monthly bars are too few weeks for one)', () => {
    const d = days(Array.from({ length: 13 }, (_, i) => 100 + i));
    const r = regimeReport('S&P 500', '^GSPC', d, '2026-02-01', new Map(), new Map());
    expect(r.stage.confirmed?.stage).toBeNull();
    expect(r.stage.weeks).toBe(0);
  });
  it('leaves the to-do list alone whatever the stage says', () => {
    const r = regimeReport('S&P 500', '^GSPC', days([100]), '2026-02-01', new Map(), new Map());
    const declining = { ...r, stage: { ...r.stage, confirmed: { week: '2026-01-26', lastDate: '2026-01-30', close: 1, ma: 2, slopePct: -3, stage: 4 as const } } };
    expect(actions([declining], { index: 'S&P 500', drawdownPct: -5, thresholdPct: 20, active: false }, [])).toEqual([expect.stringContaining('Nothing to do')]);
  });
});

describe('topUpReport', () => {
  it('turns on at 20% below the 52-week closing high', () => {
    expect(topUpReport('S&P 500', [100, 81]).active).toBe(false);
    expect(topUpReport('S&P 500', [100, 80])).toEqual({ index: 'S&P 500', drawdownPct: -20, thresholdPct: 20, active: true });
  });
});

describe('tickerReport', () => {
  const d: DayBar[] = [...days(Array(12).fill(100)), { date: '2026-01-05', open: 100, high: 100, low: 80, close: 82 }];
  it('flags a top-up only while the index is in a bear and the price is at or below 2X', () => {
    expect(tickerReport('X', d, '2026-01-20', true).topUpDue).toBe(true);
    expect(tickerReport('X', d, '2026-01-20', false).topUpDue).toBe(false);
  });
  it('reports the distance to the 2X line', () => {
    const r = tickerReport('X', d, '2026-01-20', false);
    expect(r.pctTo2x).toBeLessThan(0);
  });
  it('carries the weekly stage of the ticker', () => {
    const weekly: DayBar[] = Array.from({ length: 60 }, (_, i) => {
      const date = new Date(Date.UTC(2025, 0, 3 + 7 * i)).toISOString().slice(0, 10);
      const c = 100 + i;
      return { date, open: c, high: c, low: c, close: c };
    });
    const r = tickerReport('X', weekly, '2026-03-01', false);
    expect(r.stage.confirmed?.stage).toBe(2);
    expect(r.stage.weeks).toBeGreaterThan(0);
  });
});

const row = (state: RegimeRow['state'], month = '2026-10'): RegimeRow => ({
  month, close: 1, sma: 1, belowTrend: state !== 'NORMAL', unemployment: 4, unemploymentAvg: 4, curve: 1, invertedRecently: false, economyWeak: true, state,
});
const regime = (confirmed: RegimeRow['state'], provisional: RegimeRow['state'] | null): RegimeReport => ({
  index: 'S&P 500', symbol: '^GSPC', confirmed: row(confirmed), provisional: provisional ? row(provisional, '2026-11') : null, history: [], lastInversion: null,
  stage: { confirmed: null, provisional: null, since: null, weeks: 0 },
});
const noTopUp: TopUpReport = { index: 'S&P 500', drawdownPct: -5, thresholdPct: 20, active: false };

describe('actions', () => {
  it('says nothing to do when every check is quiet', () => {
    expect(actions([regime('NORMAL', 'NORMAL')], noTopUp, [])).toEqual([expect.stringContaining('Nothing to do')]);
  });
  it('leads with a confirmed bear and warns ahead of a month-end', () => {
    expect(actions([regime('BEAR', 'BEAR')], noTopUp, [])[0]).toContain('BEAR confirmed');
    expect(actions([regime('NORMAL', 'BEAR')], noTopUp, [])[0]).toContain('would turn BEAR');
    expect(actions([regime('NORMAL', 'WARNING')], noTopUp, [])[0]).toContain('WARNING');
  });
});

describe('parseBls', () => {
  it('keeps monthly values and drops the annual average', () => {
    const rates = parseBls({ Results: { series: [{ data: [
      { year: '2026', period: 'M10', value: '4.1' },
      { year: '2025', period: 'M13', value: '4.0' },
      { year: '2025', period: 'M01', value: 'x' },
    ] }] } });
    expect([...rates]).toEqual([['2026-10', 4.1]]);
    expect(parseBls(null).size).toBe(0);
  });
});

describe('parseTreasuryCsv', () => {
  it('finds the maturities by name, skips blanks and rejects other text', () => {
    const csv = 'Date,"1 Mo","1.5 Month","3 Mo","10 Yr"\n07/31/2025,4.49,4.46,4.41,4.37\n07/30/2025,4.4,4.4,,4.38\n';
    expect(parseTreasuryCsv(csv)).toEqual([{ date: '2025-07-31', value: -0.04 }]);
    expect(parseTreasuryCsv('Date,"3 Mo","10 Yr"')).toEqual([]);
    expect(parseTreasuryCsv('<html>busy</html>')).toBeNull();
  });
});

describe('validateTickers', () => {
  it('normalises, dedupes and caps the list', () => {
    expect(validateTickers([' spy', 'QQQ', 'spy', '^GSPC']).tickers).toEqual(['SPY', 'QQQ', '^GSPC']);
    expect(validateTickers([]).error).toBe('add at least one ticker');
    expect(validateTickers(['BAD TICKER']).error).toContain('invalid');
    expect(validateTickers('SPY').error).toContain('array');
    expect(validateTickers(Array.from({ length: 31 }, (_, i) => `T${i}`)).error).toContain('at most');
  });
});
