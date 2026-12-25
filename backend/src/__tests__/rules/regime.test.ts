import { describe, it, expect } from 'vitest';
import { bearRadar, drawdownFromHigh, billYield, lastInversion, monthEnd, prevMonth, toMonths, yahooCurve, type MonthBar } from '../../rules/regime.js';

const months = (closes: number[], start = 2024): MonthBar[] =>
  closes.map((c, i) => {
    const y = start + Math.floor(i / 12);
    const m = String((i % 12) + 1).padStart(2, '0');
    return { month: `${y}-${m}`, open: c, high: c, low: c, close: c, lastDate: `${y}-${m}-28` };
  });

const flatRates = (ms: MonthBar[], v: number) => new Map([[prevMonth(ms[0].month), v], ...ms.map(m => [m.month, v] as [string, number])]);

describe('toMonths', () => {
  it('builds monthly OHLC from daily bars', () => {
    const out = toMonths([
      { date: '2026-01-02', open: 10, high: 12, low: 9, close: 11 },
      { date: '2026-01-30', open: 11, high: 15, low: 8, close: 14 },
      { date: '2026-02-02', open: 14, high: 14, low: 13, close: 13.5 },
    ]);
    expect(out).toEqual([
      { month: '2026-01', open: 10, high: 15, low: 8, close: 14, lastDate: '2026-01-30' },
      { month: '2026-02', open: 14, high: 14, low: 13, close: 13.5, lastDate: '2026-02-02' },
    ]);
  });
});

describe('monthEnd / yahooCurve / prevMonth', () => {
  it('keeps the last day of each month in any order', () => {
    const m = monthEnd([{ date: '2026-01-30', value: -0.1 }, { date: '2026-01-02', value: 0.4 }, { date: '2026-02-02', value: 1 }]);
    expect([...m]).toEqual([['2026-01', -0.1], ['2026-02', 1]]);
  });
  it('converts the T-bill discount rate to a bond-equivalent yield', () => {
    expect(billYield(0)).toBe(0);
    expect(billYield(4.3)).toBeCloseTo(4.408, 3);
  });
  it('subtracts the bill yield only on days both series have', () => {
    const c = yahooCurve([{ date: '2026-01-29', close: 4.35 }, { date: '2026-01-30', close: 5 }], [{ date: '2026-01-29', close: 4.3 }]);
    expect(c.map(d => d.date)).toEqual(['2026-01-29']);
    expect(c[0].value).toBeCloseTo(-0.058, 3);  // the raw quotes would read +0.05
  });
  it('steps back across a year', () => {
    expect(prevMonth('2026-01')).toBe('2025-12');
    expect(prevMonth('2026-11')).toBe('2026-10');
  });
});

describe('bearRadar', () => {
  const up = Array.from({ length: 12 }, (_, i) => 100 + i);

  it('needs 10 months for the average', () => {
    const rows = bearRadar(months(up.slice(0, 9)), new Map(), new Map());
    expect(rows.every(r => r.state === 'NO_DATA')).toBe(true);
  });

  it('turns BEAR only after 2 month-ends below the average with a weak economy', () => {
    const ms = months([...up, 90, 88, 87]);
    const curve = new Map([[ms[3].month, -0.2]]);
    const rows = bearRadar(ms, flatRates(ms, 4), curve);
    expect(rows[12].state).toBe('WARNING');
    expect(rows[13].state).toBe('BEAR');
    expect(rows[14].state).toBe('BEAR');
  });

  it('stays WARNING while the economy is fine', () => {
    const ms = months([...up, 90, 88, 87]);
    const rows = bearRadar(ms, flatRates(ms, 4), new Map());
    expect(rows.slice(12).map(r => r.state)).toEqual(['WARNING', 'WARNING', 'WARNING']);
  });

  it('clears BEAR when a month closes back above the average', () => {
    const ms = months([...up, 90, 88, 120]);
    const rows = bearRadar(ms, flatRates(ms, 4), new Map([[ms[3].month, -0.2]]));
    expect(rows[13].state).toBe('BEAR');
    expect(rows[14].state).toBe('NORMAL');
  });

  it('stays BEAR below the average when the economy check clears', () => {
    const ms = months([...up, 90, 88, 87]);
    const rates = flatRates(ms, 4);
    rates.set(ms[11].month, 5);  // seen by month 12
    rates.set(ms[12].month, 5);  // seen by month 13
    rates.set(ms[13].month, 3);  // seen by month 14: back under its average
    const rows = bearRadar(ms, rates, new Map());
    expect(rows[13].state).toBe('BEAR');
    expect(rows[14].belowTrend).toBe(true);
    expect(rows[14].economyWeak).toBe(false);
    expect(rows[14].state).toBe('BEAR');
  });

  it('holds BEAR past an expired inversion until price is back above the average', () => {
    const ms = months([...Array.from({ length: 23 }, (_, i) => 100 + i), 90, 88, 87, 140]);
    const rows = bearRadar(ms, flatRates(ms, 4), new Map([[ms[1].month, -0.1]]));
    expect(rows[24].state).toBe('BEAR');
    expect(rows[25].invertedRecently).toBe(false);
    expect(rows.slice(24).map(r => r.state)).toEqual(['BEAR', 'BEAR', 'NORMAL']);
  });

  it('counts a curve inversion for 24 months', () => {
    const ms = months(Array.from({ length: 30 }, (_, i) => 100 + i));
    const rows = bearRadar(ms, new Map(), new Map([[ms[0].month, -0.1]]));
    expect(rows[23].invertedRecently).toBe(true);
    expect(rows[24].invertedRecently).toBe(false);
  });

  it('uses the previous month\'s unemployment rate and its 12-month average', () => {
    const ms = months([...up, 90, 88]);
    const rates = new Map<string, number>();
    for (const m of ms) rates.set(prevMonth(m.month), 4);
    rates.set(ms[12].month, 5);  // published in month 13, so month 13 sees it
    const rows = bearRadar(ms, rates, new Map());
    expect(rows[12].unemployment).toBe(4);
    expect(rows[13].unemployment).toBe(5);
    expect(rows[13].economyWeak).toBe(true);
    expect(rows[13].state).toBe('WARNING');  // first weak month-end below; BEAR needs two in a row
  });

  it('repeats the last published rate for a month BLS skipped', () => {
    const ms = months(up);
    const rates = new Map([[prevMonth(ms[0].month), 4.1]]);
    expect(bearRadar(ms, rates, new Map()).at(-1)!.unemployment).toBe(4.1);
  });
});

describe('lastInversion / drawdownFromHigh', () => {
  it('finds the latest negative curve month', () => {
    expect(lastInversion(new Map([['2024-01', -0.1], ['2024-11', -0.05], ['2025-01', 0.2]]))).toBe('2024-11');
    expect(lastInversion(new Map([['2025-01', 0.2]]))).toBeNull();
  });
  it('measures the close against the highest close in the window', () => {
    expect(drawdownFromHigh([100, 120, 90])).toBeCloseTo(-0.25);
    expect(drawdownFromHigh([200, 100, 110], 2)).toBeCloseTo(0);
    expect(drawdownFromHigh([])).toBeNull();
  });
});
