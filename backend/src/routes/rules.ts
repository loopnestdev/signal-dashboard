import { Router } from 'express';
import { requireAdmin } from '../lib/adminAuth.js';
import { getFromCache, setToCache } from '../lib/cache.js';
import { toEtClock } from '../lib/marketCalendar.js';
import { isSupabaseAdminConfigured } from '../lib/supabaseRest.js';
import { monthEnd, yahooCurve } from '../rules/regime.js';
import { actions, regimeReport, tickerReport, topUpReport, type TickerReport } from '../rules/report.js';
import { dailyBars, getRuleTickers, saveRuleTickers, treasuryCurve, unemploymentRates, validateTickers } from '../rules/data.js';

const router = Router();
const CACHE_KEY = 'rules';
const CACHE_SECONDS = 30 * 60;

const INDICES = [
  { index: 'S&P 500', symbol: '^GSPC' },
  { index: 'Nasdaq 100', symbol: '^NDX' },
];

async function buildRules() {
  const today = toEtClock(new Date()).date;
  const notes: string[] = [];
  const year = Number(today.slice(0, 4));
  const [rates, treasury, tnx, irx, tickers] = await Promise.all([
    unemploymentRates(),
    treasuryCurve(year - 5, year),
    dailyBars('^TNX', '5y').catch(() => []),
    dailyBars('^IRX', '5y').catch(() => []),
    getRuleTickers(),
  ]);
  if (!rates) notes.push('Unemployment rate unavailable (BLS did not answer), so the economy check uses the yield curve only.');
  // Treasury month-ends win; Yahoo fills months the Treasury did not answer for
  const curve = new Map([...monthEnd(yahooCurve(tnx, irx)), ...monthEnd(treasury.days)]);
  if (curve.size === 0) notes.push('Yield curve unavailable (neither the US Treasury nor Yahoo answered).');
  else if (!treasury.complete) notes.push('Some US Treasury yields are unavailable, so part of the 10y-3m curve comes from Yahoo and can miss an inversion close to zero.');

  const indexDays = await Promise.all(INDICES.map(x => dailyBars(x.symbol, '5y').catch(() => [])));
  const regimes = INDICES.map((x, k) => regimeReport(x.index, x.symbol, indexDays[k], today, rates ?? new Map(), curve));
  const topUp = topUpReport('S&P 500', indexDays[0].map(d => d.close));

  const tickerRows: TickerReport[] = [];
  const failed: string[] = [];
  for (const symbol of tickers) {
    try {
      const days = await dailyBars(symbol, '10y');
      if (days.length === 0) throw new Error('no bars');
      tickerRows.push(tickerReport(symbol, days, today, topUp.active));
    } catch {
      failed.push(symbol);
    }
  }
  if (failed.length) notes.push(`No price history for ${failed.join(', ')}.`);

  return {
    asOf: new Date().toISOString(),
    today,
    regimes,
    topUp,
    tickers: tickerRows,
    tickerList: tickers,
    actions: actions(regimes, topUp, tickerRows),
    notes,
  };
}

router.get('/rules', async (_req, res) => {
  const cached = getFromCache<object>(CACHE_KEY);
  if (cached) return res.json(cached);
  try {
    const payload = await buildRules();
    setToCache(CACHE_KEY, payload, CACHE_SECONDS);
    res.json(payload);
  } catch (err) {
    console.warn('[rules] build failed:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'rules failed' });
  }
});

router.put('/rules/tickers', requireAdmin, async (req, res) => {
  if (!isSupabaseAdminConfigured()) {
    return res.status(503).json({ error: 'Settings storage not configured - set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY' });
  }
  const { tickers, error } = validateTickers((req.body as { tickers?: unknown })?.tickers);
  if (!tickers) return res.status(400).json({ error });
  try {
    await saveRuleTickers(tickers, String(res.locals.adminEmail ?? 'unknown'));
    setToCache(CACHE_KEY, null, 1);
    res.json(await buildRules().then(p => { setToCache(CACHE_KEY, p, CACHE_SECONDS); return p; }));
  } catch (err) {
    console.warn('[rules] ticker save failed:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'save failed' });
  }
});

export default router;
