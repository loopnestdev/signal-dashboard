// Yahoo daily bars for the Swing Planner and DCA & Cycles tabs, kept in memory per symbol.

import { lastCompleteSession } from '../backtest/report.js';
import { mapLimit } from '../leaps/data.js';
import { toEtClock } from '../lib/marketCalendar.js';
import { getDailyBarsWithSplits, type Split } from '../lib/yahooClient.js';
import { SWING, toSeries, type Bar, type Series } from './engine.js';

// `forming` = the session still trading, null once it has finished
export interface Stock { series: Series; price: number; at: number; forming: Bar | null; splits: Split[]; currency: string }

const REFRESH_MS = 30 * 60_000;
const RETRY_MS = 5 * 60_000;
const MAX_KEPT = 400;
const MIN_BARS = 260;
const MIN_KEPT = 60;

const known = new Map<string, Stock>();
const failedAt = new Map<string, number>();
const loading = new Map<string, Promise<void>>();

const isFresh = (symbol: string) => {
  const k = known.get(symbol);
  return (k && Date.now() - k.at < REFRESH_MS) || Date.now() - (failedAt.get(symbol) ?? 0) < RETRY_MS;
};

// yahooSymbols:
//   - moat-finder writes some foreign listings differently from Yahoo; the first symbol that answers is used
//   - Korean stocks try the main board (.KS) first: Yahoo also answers .KQ for a few of them, with an old, wrong price
export function yahooSymbols(symbol: string): string[] {
  const m = /^(.+)\.(KR|KQ|TK)$/.exec(symbol);
  if (!m) return [symbol];
  return m[2] === 'TK' ? [`${m[1]}.T`] : [`${m[1]}.KS`, `${m[1]}.KQ`];
}

const FOREIGN = /\.(KS|KQ|T|AX|DE|L|PA|AS|TO|HK|SW|MI|ST)$/;

async function fetchBars(symbol: string) {
  let error: unknown;
  for (const s of yahooSymbols(symbol)) {
    try { return await getDailyBarsWithSplits(s, '10y', FOREIGN.test(s)); } catch (err) { error = err; }
  }
  throw error;
}

// Rules read finished sessions only: during market hours today's bar still moves, so it is cut off and kept as the latest price
async function fetchStock(symbol: string): Promise<void> {
  try {
    const { bars, splits, currency } = await fetchBars(symbol);
    const session = lastCompleteSession(toEtClock(new Date()));
    const done = bars.filter(b => b.date <= session);
    if (done.length < MIN_KEPT) throw new Error(`only ${done.length} daily bars`);
    known.delete(symbol);
    known.set(symbol, { series: toSeries(symbol, done), price: bars[bars.length - 1].close, at: Date.now(), forming: bars.length > done.length ? bars[bars.length - 1] : null, splits, currency });
    failedAt.delete(symbol);
    if (known.size > MAX_KEPT) known.delete(known.keys().next().value!);
  } catch (err) {
    console.warn(`[swing] ${symbol}:`, err instanceof Error ? err.message : err);
    failedAt.set(symbol, Date.now());
  }
}

function fetchOnce(symbol: string): Promise<void> {
  const running = loading.get(symbol);
  if (running) return running;
  const p = fetchStock(symbol).finally(() => loading.delete(symbol));
  loading.set(symbol, p);
  return p;
}

// loadStocks:
//   - Waits only for symbols never loaded in this process (about 7 s for the whole list after a restart)
//   - Bars older than 30 minutes are served as they are while a background refresh runs; a failed symbol is retried after 5 minutes
//   - Stocks with fewer than `minBars` finished sessions are left out
export async function loadStocks(symbols: string[], minBars = MIN_BARS): Promise<Map<string, Stock>> {
  const stale = symbols.filter(s => !isFresh(s));
  const missing = stale.filter(s => !known.has(s));
  const old = stale.filter(s => known.has(s));
  await mapLimit(missing, 6, fetchOnce);
  if (old.length) void mapLimit(old, 6, fetchOnce);
  const out = new Map<string, Stock>();
  for (const s of symbols) { const k = known.get(s); if (k && k.series.n >= minBars) out.set(s, k); }
  return out;
}

export interface MarketFilter { ok: boolean; close: number; sma: number; session: string; open: Set<string> }

// Buys are allowed after a session where SPY closed above its 200-day average
export function marketFilter(spy: Series): MarketFilter {
  const open = new Set<string>();
  let sum = 0;
  let sma = NaN;
  for (let i = 0; i < spy.n; i++) {
    sum += spy.c[i] - (i >= SWING.marketSma ? spy.c[i - SWING.marketSma] : 0);
    if (i < SWING.marketSma - 1) continue;
    sma = sum / SWING.marketSma;
    if (spy.c[i] > sma) open.add(spy.date[i]);
  }
  const session = spy.date[spy.n - 1];
  return { ok: open.has(session), close: spy.c[spy.n - 1], sma, session, open };
}
