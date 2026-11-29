// Weinstein weekly stage (study trading-scripts backtest/weinstein.mjs, 2026-11-29). Info only: as a sell or buy rule it trailed Bear Market Radar and the DCA limit lines.
// Pure: daily bars in, Monday-based weeks and a stage per week out.

import type { DayBar } from './regime.js';

export const STAGE = {
  maWeeks: 30,
  slopeWeeks: 5,
  flatBand: 0.005, // MA change over slopeWeeks inside +/-0.5% = flat
} as const;

export type Stage = 1 | 2 | 3 | 4;

export const STAGE_LABELS: Record<Stage, string> = { 1: 'Basing', 2: 'Advancing', 3: 'Topping', 4: 'Declining' };

export interface WeekBar {
  week: string;     // Monday of the week, YYYY-MM-DD
  lastDate: string; // last session in the week
  close: number;
}

export interface StageRow {
  week: string;
  lastDate: string;
  close: number;
  ma: number | null;
  slopePct: number | null; // MA change over the last slopeWeeks, %
  stage: Stage | null;     // null during the MA warm-up
}

export function mondayOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function toWeeks(days: DayBar[]): WeekBar[] {
  const out: WeekBar[] = [];
  for (const d of days) {
    const week = mondayOf(d.date);
    const last = out.at(-1);
    if (!last || last.week !== week) out.push({ week, lastDate: d.date, close: d.close });
    else { last.close = d.close; last.lastDate = d.date; }
  }
  return out;
}

// weinsteinStages:
//   - Stage 2 = close above a rising 30-week SMA; Stage 4 = close below a falling one
//   - A flat MA, or price on the other side of the slope, is Stage 1 when the last trend stage was 4 (base) and Stage 3 when it was 2 (top)
//   - Before any trend stage has shown up, those weeks count as Stage 1
export function weinsteinStages(weeks: WeekBar[]): StageRow[] {
  const closes = weeks.map(w => w.close);
  const ma: Array<number | null> = closes.map((_, i) => {
    if (i < STAGE.maWeeks - 1) return null;
    let sum = 0;
    for (let j = i - STAGE.maWeeks + 1; j <= i; j++) sum += closes[j];
    return sum / STAGE.maWeeks;
  });
  let trend: Stage | null = null;
  return weeks.map((w, i) => {
    const m = ma[i];
    const prev = i >= STAGE.slopeWeeks ? ma[i - STAGE.slopeWeeks] : null;
    if (m == null || prev == null) return { ...w, ma: m, slopePct: null, stage: null };
    const slope = m / prev - 1;
    const above = w.close > m;
    let stage: Stage;
    if (slope > STAGE.flatBand && above) stage = 2;
    else if (slope < -STAGE.flatBand && !above) stage = 4;
    else stage = trend === 2 ? 3 : 1;
    if (stage === 2 || stage === 4) trend = stage;
    return { ...w, ma: m, slopePct: Math.round(slope * 10000) / 100, stage };
  });
}

export interface StageReport {
  confirmed: StageRow | null;   // last completed week
  provisional: StageRow | null; // this week so far (null on weekends and before its first session)
  since: string | null;         // first completed week of the confirmed stage's current run
  weeks: number;                // completed weeks in that run
}

// A week is complete once `today` (ET date) is in a later week, or on its Saturday / Sunday.
export function stageReport(days: DayBar[], today: string): StageReport {
  const rows = weinsteinStages(toWeeks(days));
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const inProgress = rows.at(-1)?.week === mondayOf(today) && weekday >= 1 && weekday <= 5;
  const completed = inProgress ? rows.slice(0, -1) : rows;
  const confirmed = completed.at(-1) ?? null;
  let start = completed.length - 1;
  if (confirmed?.stage != null) while (start > 0 && completed[start - 1].stage === confirmed.stage) start--;
  return {
    confirmed,
    provisional: inProgress ? rows.at(-1)! : null,
    since: confirmed?.stage != null ? completed[start].week : null,
    weeks: confirmed?.stage != null ? completed.length - start : 0,
  };
}
