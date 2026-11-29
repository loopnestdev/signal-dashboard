import { Router } from 'express';
import { getFromCache, setToCache } from '../lib/cache.js';
import { toEtClock } from '../lib/marketCalendar.js';
import { isSupabaseAdminConfigured, selectRows } from '../lib/supabaseRest.js';
import { getDailyBarsWithSplits } from '../lib/yahooClient.js';
import { splitFactorSince } from '../leaps/market.js';
import { isUsTickerFormat, parseQuarters } from '../fundamentals/parse.js';
import { fetchCompanyFacts, fetchTickerMap, secUserAgent } from '../fundamentals/secClient.js';
import { secSnapshot, type SnapshotQuarter } from '../fundamentals/snapshot.js';

// GET /api/sec/:ticker - the Dashboard Fundamentals tab, from stored sec_quarters or (for any other US filer) SEC companyfacts on demand.

const router = Router();
const CACHE_SECONDS = 6 * 3600;
const TICKER_MAP_MS = 24 * 3_600_000;
const COLUMNS = 'period_end,fiscal_year,fiscal_period,revenue,operating_income,net_income,operating_cash_flow,capex,cash,diluted_shares,derived';

let tickerMap: { at: number; map: Map<string, { cik: number; name: string }> } | null = null;

async function secTickerMap() {
  if (!tickerMap || Date.now() - tickerMap.at > TICKER_MAP_MS) tickerMap = { at: Date.now(), map: await fetchTickerMap() };
  return tickerMap.map;
}

async function storedQuarters(ticker: string): Promise<{ name: string | null; quarters: SnapshotQuarter[] }> {
  if (!isSupabaseAdminConfigured()) return { name: null, quarters: [] };
  const [quarters, company] = await Promise.all([
    selectRows<SnapshotQuarter>('sec_quarters', `select=${COLUMNS}&ticker=eq.${encodeURIComponent(ticker)}&order=period_end`),
    selectRows<{ name: string | null }>('sec_companies', `select=name&ticker=eq.${encodeURIComponent(ticker)}`),
  ]);
  return { name: company[0]?.name ?? null, quarters };
}

router.get('/sec/:ticker', async (req, res) => {
  const ticker = String(req.params.ticker ?? '').trim().toUpperCase();
  if (!isUsTickerFormat(ticker)) return res.status(400).json({ error: 'US tickers only' });
  const key = `sec-${ticker}`;
  const cached = getFromCache<object>(key);
  if (cached) return res.json(cached);

  try {
    let { name, quarters } = await storedQuarters(ticker).catch(() => ({ name: null, quarters: [] as SnapshotQuarter[] }));
    let source: 'stored' | 'live' | null = quarters.length ? 'stored' : null;
    let reason: string | null = null;

    if (!quarters.length) {
      if (!secUserAgent()) {
        reason = 'Not in the stored SEC set, and SEC_USER_AGENT is not set for a live lookup.';
      } else {
        const hit = (await secTickerMap()).get(ticker);
        if (!hit) {
          reason = 'Not an SEC filer (non-US listing, fund or ADR without 10-Q/10-K data).';
        } else {
          quarters = parseQuarters(await fetchCompanyFacts(hit.cik));
          name = hit.name;
          source = quarters.length ? 'live' : null;
          if (!quarters.length) reason = 'SEC has no quarterly 10-Q/10-K figures for this company (20-F/40-F filers are not covered).';
        }
      }
    }

    let snapshot = null;
    if (quarters.length) {
      const sharesQ = [...quarters].reverse().find(q => Number(q.diluted_shares) > 0);
      const since = sharesQ?.period_end ?? quarters[quarters.length - 1].period_end;
      const { bars, splits } = await getDailyBarsWithSplits(ticker, { since }).catch(() => ({ bars: [], splits: [] }));
      const price = bars[bars.length - 1]?.close ?? null;
      snapshot = secSnapshot(quarters, price, sharesQ ? splitFactorSince(splits, sharesQ.period_end) : 1, toEtClock(new Date()).date);
    }

    const payload = { ticker, name, source, reason, snapshot };
    setToCache(key, payload, CACHE_SECONDS);
    res.json(payload);
  } catch (err) {
    console.warn(`[sec] ${ticker} failed:`, err);
    res.status(502).json({ error: err instanceof Error ? err.message : 'SEC lookup failed' });
  }
});

export default router;
