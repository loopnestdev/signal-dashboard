import { Router } from 'express';
import { moatTickers } from '../fundamentals/sync.js';
import { LEAPS_UNIVERSE } from '../leaps/universe.js';
import { getFromCache, setToCache } from '../lib/cache.js';
import { toEtClock } from '../lib/marketCalendar.js';
import { isSupabaseAdminConfigured } from '../lib/supabaseRest.js';
import { loadStocks, type Stock } from '../swing/data.js';
import { loadRates, loadShares, marketCapOf } from '../swing/marketCap.js';
import { SYMBOL, parseSymbols } from '../swing/screen.js';
import { mergeLists, zoneDetail, zoneRow, type ZoneRow } from '../swing/zones.js';

const router = Router();
const MAX_EXTRA = 60;
// The DCA rule needs 7 finished months, so recent IPOs can join earlier than in the Swing Planner
const MIN_BARS = 120;
const STALE_DAYS = 7;

const today = () => toEtClock(new Date()).date;

// A row only changes when its bars are refetched or the date does
const rows = new WeakMap<Stock, { today: string; row: ZoneRow | null }>();
function rowOf(symbol: string, stock: Stock, date: string): ZoneRow | null {
  const known = rows.get(stock);
  if (known?.today === date) return known.row;
  const row = zoneRow(symbol, stock, date);
  rows.set(stock, { today: date, row });
  return row;
}

// Exchanges have different holidays, so a few days without a bar is fine; a delisted stock is not
function isStale(stock: Stock, date: string): boolean {
  const last = stock.forming?.date ?? stock.series.date[stock.series.n - 1];
  return Date.parse(date) - Date.parse(last) > STALE_DAYS * 86_400_000;
}

async function moatList(): Promise<{ tickers: string[]; note: string | null }> {
  if (!isSupabaseAdminConfigured()) return { tickers: [], note: 'The moat-finder list is not connected on this server, so only the Swing Planner stocks are shown.' };
  try {
    const tickers = getFromCache<string[]>('fundamentals-moat') ?? await moatTickers();
    setToCache('fundamentals-moat', tickers, 60);
    return { tickers, note: null };
  } catch (err) {
    console.warn('[zones] moat-finder list failed:', err instanceof Error ? err.message : err);
    return { tickers: [], note: 'The moat-finder list could not be loaded, so only the Swing Planner stocks are shown.' };
  }
}

router.get('/zones', async (req, res) => {
  try {
    const moat = await moatList();
    const lists = mergeLists({ swing: LEAPS_UNIVERSE, moat: moat.tickers.filter(t => SYMBOL.test(t.trim().toUpperCase())), mine: parseSymbols(req.query.extra, MAX_EXTRA) });
    const symbols = [...lists.keys()];
    const [stocks] = await Promise.all([loadStocks(symbols, MIN_BARS), loadShares(symbols)]);
    await loadRates([...stocks.values()].map(s => s.currency));
    const date = today();
    const out: (ZoneRow & { lists: string[]; marketCap: number | null })[] = [];
    const missing: string[] = [];
    for (const [symbol, on] of lists) {
      const stock = stocks.get(symbol);
      const row = stock && !isStale(stock, date) ? rowOf(symbol, stock, date) : null;
      if (stock && row) out.push({ ...row, lists: on, marketCap: marketCapOf(symbol, stock) }); else missing.push(symbol);
      // About 3 ms a stock: let other requests in between
      await new Promise(resolve => setImmediate(resolve));
    }
    res.json({ asOf: new Date().toISOString(), note: moat.note, rows: out, missing });
  } catch (err) {
    console.warn('[zones] table failed:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'table failed' });
  }
});

router.get('/zones/:symbol', async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  if (!SYMBOL.test(symbol)) return res.status(400).json({ error: 'invalid ticker' });
  try {
    const stock = (await loadStocks([symbol], MIN_BARS)).get(symbol);
    const detail = stock ? zoneDetail(symbol, stock, today()) : null;
    if (!detail) return res.status(404).json({ error: `Not enough price history for ${symbol} (needs 7 finished months)` });
    res.json(detail);
  } catch (err) {
    console.warn('[zones] detail failed:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'detail failed' });
  }
});

export default router;
