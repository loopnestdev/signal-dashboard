// Pure assembly of the Rules page: regime per index, the bear-market top-up check, DCA lines per ticker and a to-do list.

import { bearRadar, drawdownFromHigh, lastInversion, toMonths, type DayBar, type RegimeRow } from './regime.js';
import { DCA, dcaVerdict, splitMonths, type DcaResult } from './dca.js';
import { stageReport, type StageReport } from './stage.js';

export const SELL_PCT = 75;

export interface RegimeReport {
  index: string;
  symbol: string;
  confirmed: RegimeRow | null;    // last completed month-end
  provisional: RegimeRow | null;  // the current month as if it closed today (null before its first session)
  history: RegimeRow[];           // last 24 months, oldest first
  lastInversion: string | null;
  stage: StageReport;             // Weinstein weekly stage, info only (not part of the rule or the to-do list)
}

export function regimeReport(index: string, symbol: string, days: DayBar[], today: string, unemployment: Map<string, number>, curve: Map<string, number>): RegimeReport {
  const rows = bearRadar(toMonths(days), unemployment, curve);
  const month = today.slice(0, 7);
  const inProgress = rows.at(-1)?.month === month;
  const completed = inProgress ? rows.slice(0, -1) : rows;
  return {
    index,
    symbol,
    confirmed: completed.at(-1) ?? null,
    provisional: inProgress ? rows.at(-1)! : null,
    history: rows.slice(-24),
    lastInversion: lastInversion(curve),
    stage: stageReport(days, today),
  };
}

export interface TopUpReport {
  index: string;
  drawdownPct: number | null;   // negative, e.g. -6.5
  thresholdPct: number;
  active: boolean;
}

export function topUpReport(index: string, closes: number[]): TopUpReport {
  const dd = drawdownFromHigh(closes);
  return {
    index,
    drawdownPct: dd == null ? null : Math.round(dd * 1000) / 10,
    thresholdPct: DCA.topUpDrawdown * 100,
    active: dd != null && dd <= -DCA.topUpDrawdown + 1e-9,
  };
}

export interface TickerReport extends DcaResult {
  symbol: string;
  pctTo2x: number | null;  // how far the price is above (+) or below (-) the 2X line, %
  topUpDue: boolean;
  stage: StageReport;      // Weinstein weekly stage, info only (waiting out Stage 4 did not improve DCA fills in the 2026-11-29 study)
}

export function tickerReport(symbol: string, days: DayBar[], today: string, topUpActive: boolean): TickerReport {
  const { completed, current } = splitMonths(days, today, toMonths);
  const r = dcaVerdict(completed, current, days.at(-1)?.close ?? NaN);
  const x2 = r.lines?.x2 ?? null;
  return {
    symbol,
    ...r,
    pctTo2x: x2 ? Math.round((r.price / x2 - 1) * 1000) / 10 : null,
    topUpDue: topUpActive && x2 != null && r.price <= x2,
    stage: stageReport(days, today),
  };
}

const money = (n: number) => `$${n.toFixed(2)}`;

// actions:
//   - What the rules say to do now, plain sentences, most important first
//   - Confirmed regime changes act at the month-end close; provisional ones are a heads-up only
export function actions(regimes: RegimeReport[], topUp: TopUpReport, tickers: TickerReport[]): string[] {
  const out: string[] = [];
  for (const r of regimes) {
    const c = r.confirmed?.state;
    const p = r.provisional?.state;
    if (c === 'BEAR') out.push(`${r.index}: BEAR confirmed at the ${r.confirmed!.month} close. Hold ${100 - SELL_PCT}% of the index position and keep ${SELL_PCT}% in cash until a month closes above the 10-month average or the economy check clears.`);
    else if (p === 'BEAR') out.push(`${r.index}: would turn BEAR if the month closed today. Prepare to sell ${SELL_PCT}% of the index position at the month-end close.`);
    else if (c === 'WARNING' || p === 'WARNING') out.push(`${r.index}: below its 10-month average (WARNING). Hold; the sell needs ${2} month-ends below plus a weak economy.`);
  }
  for (const t of tickers.filter(x => x.topUpDue)) {
    out.push(`${t.symbol}: bear-market top-up due (S&P ${Math.abs(topUp.drawdownPct ?? 0)}% below its high, price ${money(t.price)} at or below 2X ${money(t.lines!.x2)}). Buy 1/6 of the allocation at the next open, then wait 21 trading days.`);
  }
  for (const t of tickers.filter(x => x.tier >= 2)) {
    out.push(`${t.symbol}: DCA Zones verdict ${t.label} (price ${money(t.price)}). Your plan buys each tier once per cycle.`);
  }
  for (const t of tickers.filter(x => x.tier < 0)) {
    out.push(`${t.symbol}: ${t.label} zone (price ${money(t.price)}).`);
  }
  if (out.length === 0) out.push('Nothing to do: no bear regime, no top-up, no ticker at a buy tier or trim zone. Keep the monthly DCA going.');
  return out;
}
