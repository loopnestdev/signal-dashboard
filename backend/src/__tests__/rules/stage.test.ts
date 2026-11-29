import { describe, it, expect } from 'vitest';
import { mondayOf, stageReport, toWeeks, weinsteinStages, STAGE, STAGE_LABELS, type WeekBar } from '../../rules/stage.js';
import type { DayBar } from '../../rules/regime.js';

const day = (date: string, close: number): DayBar => ({ date, open: close, high: close, low: close, close });

// One Friday bar per week from Friday 2024-01-05
const fridays = (closes: number[]): DayBar[] =>
  closes.map((c, i) => {
    const d = new Date(Date.UTC(2024, 0, 5 + 7 * i));
    return day(d.toISOString().slice(0, 10), c);
  });
const weeks = (closes: number[]): WeekBar[] => toWeeks(fridays(closes));
const stages = (closes: number[]) => weinsteinStages(weeks(closes)).map(r => r.stage);

const rise = (n: number, from = 100, step = 1) => Array.from({ length: n }, (_, i) => from + step * i);

describe('mondayOf / toWeeks', () => {
  it('finds the Monday of any weekday, across a month end', () => {
    expect(mondayOf('2026-11-29')).toBe('2026-11-23'); // Sunday
    expect(mondayOf('2026-11-23')).toBe('2026-11-23');
    expect(mondayOf('2026-12-04')).toBe('2026-11-30');
  });
  it('keeps the last close and session of each week', () => {
    expect(toWeeks([day('2026-11-23', 1), day('2026-11-25', 2), day('2026-11-30', 3)])).toEqual([
      { week: '2026-11-23', lastDate: '2026-11-25', close: 2 },
      { week: '2026-11-30', lastDate: '2026-11-30', close: 3 },
    ]);
  });
});

describe('weinsteinStages', () => {
  it('needs the 30-week MA plus the slope window before naming a stage', () => {
    const s = stages(rise(40));
    const firstKnown = STAGE.maWeeks - 1 + STAGE.slopeWeeks;
    expect(s.slice(0, firstKnown).every(x => x === null)).toBe(true);
    expect(s[firstKnown]).toBe(2);
  });

  it('names a steady rise Stage 2 and a steady fall Stage 4', () => {
    expect(stages(rise(40)).at(-1)).toBe(2);
    expect(stages(rise(40, 200, -1)).at(-1)).toBe(4);
  });

  it('calls a dip below a rising MA after Stage 2 a top (Stage 3), not Stage 4', () => {
    const s = stages([...rise(40), 100]);
    expect(s.at(-1)).toBe(3);
  });

  it('calls a flat stretch after Stage 4 a base (Stage 1)', () => {
    const fall = rise(40, 200, -1);
    const flat = Array.from({ length: 40 }, () => 161);
    expect(stages([...fall, ...flat]).at(-1)).toBe(1);
  });

  it('reports the MA slope in % and labels every stage', () => {
    const r = weinsteinStages(weeks(rise(40))).at(-1)!;
    expect(r.ma).toBeCloseTo(124.5, 6);
    expect(r.slopePct).toBeCloseTo((124.5 / 119.5 - 1) * 100, 1);
    expect(STAGE_LABELS[4]).toBe('Declining');
  });
});

describe('stageReport', () => {
  const days = fridays(rise(40)); // last Friday: 2024-10-04

  it('treats the current week as provisional on a weekday', () => {
    const r = stageReport([...days, day('2024-10-08', 50)], '2024-10-08');
    expect(r.confirmed?.week).toBe('2024-09-30');
    expect(r.provisional?.week).toBe('2024-10-07');
    expect(r.provisional?.stage).toBe(3);
  });

  it('confirms the week on its weekend', () => {
    const r = stageReport(days, '2024-10-05');
    expect(r.confirmed?.lastDate).toBe('2024-10-04');
    expect(r.provisional).toBeNull();
  });

  it('counts the weeks in the current stage run', () => {
    const r = stageReport(days, '2024-10-05');
    expect(r.confirmed?.stage).toBe(2);
    expect(r.weeks).toBe(40 - (STAGE.maWeeks - 1 + STAGE.slopeWeeks));
    expect(r.since).toBe(weeks(rise(40))[STAGE.maWeeks - 1 + STAGE.slopeWeeks].week);
  });

  it('returns no stage without enough history', () => {
    const r = stageReport(fridays(rise(10)), '2024-03-16');
    expect(r.confirmed?.stage).toBeNull();
    expect(r.since).toBeNull();
    expect(r.weeks).toBe(0);
  });
});
