import { Router } from 'express';
import { LEAPS_UNIVERSE } from '../leaps/universe.js';
import { getFromCache, setToCache } from '../lib/cache.js';
import { isTradingDay } from '../lib/marketCalendar.js';
import { loadStocks, marketFilter, type Stock } from '../swing/data.js';
import { SWING, type PlanShape, type Series } from '../swing/engine.js';
import { likelyRange, oddsFor, parseMaxStop, parsePlan, parseSymbols, ratioPlans, rowFor, type Odds, type Sample, type SwingRow } from '../swing/screen.js';

const router = Router();
const SPY = 'SPY';
const MAX_EXTRA = 60;
const RANGE_BARS = 10;
const CHART_BARS = 126;
const ALL_STEP = 5;

// One stock's row only changes when its bars are refetched or the market filter flips
const rows = new WeakMap<Stock, Map<string, SwingRow | null>>();
function rowOf(stock: Stock, marketOk: boolean, maxStopPct: number): SwingRow | null {
  const known = rows.get(stock) ?? new Map<string, SwingRow | null>();
  rows.set(stock, known);
  const key = `${marketOk}:${maxStopPct}`;
  if (!known.has(key)) known.set(key, rowFor(stock.series, stock.price, marketOk, maxStopPct));
  return known.get(key) ?? null;
}

// Every listed stock is replayed once per plan shape and day; the answer is the same for every ticker
function allStocksOdds(stocks: Map<string, Stock>, shape: PlanShape, sample: Sample, session: string, open: Set<string>): Odds | null {
  const key = ['swing-odds', session, shape.dir, shape.stopAtr, shape.targetAtr, shape.maxBars, sample].join(':');
  let all = getFromCache<Odds | null>(key);
  if (all === undefined) {
    const list: Series[] = LEAPS_UNIVERSE.flatMap(x => stocks.get(x)?.series ?? []);
    all = oddsFor(list, shape, sample, ALL_STEP, open);
    setToCache(key, all, 3600);
  }
  return all;
}

function nextSession(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1); while (!isTradingDay(d.toISOString().slice(0, 10)));
  return d.toISOString().slice(0, 10);
}

router.get('/swing', async (req, res) => {
  try {
    const extra = parseSymbols(req.query.extra, MAX_EXTRA);
    const maxStopPct = parseMaxStop(req.query.maxStop);
    const symbols = [...new Set([...LEAPS_UNIVERSE, ...extra])];
    const stocks = await loadStocks([SPY, ...symbols]);
    const spy = stocks.get(SPY);
    if (!spy) return res.status(502).json({ error: 'Yahoo did not return SPY prices, so the market filter cannot be checked' });
    const market = marketFilter(spy.series);
    const out: SwingRow[] = [];
    const missing: string[] = [];
    for (const symbol of symbols) {
      const stock = stocks.get(symbol);
      // A stock without the latest session (halted, delisted, late data) would show an old signal as today's
      const current = stock && stock.series.date[stock.series.n - 1] === market.session;
      const row = current ? rowOf(stock, market.ok, maxStopPct) : null;
      if (row) out.push(row); else missing.push(symbol);
    }
    res.json({
      asOf: new Date(spy.at).toISOString(),
      session: market.session,
      nextSession: nextSession(market.session),
      market: { ok: market.ok, close: market.close, sma: market.sma },
      rule: { trendMin: SWING.trendMin, stopAtr: SWING.stopAtr, maxStopPct, maxStops: SWING.maxStops, maxBars: SWING.maxBars, rewardRisks: SWING.rewardRisks, minTrades: SWING.minTrades },
      rows: out,
      missing,
    });
  } catch (err) {
    console.warn('[swing] screen failed:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'screen failed' });
  }
});

router.get('/swing/plan', async (req, res) => {
  const { plan, error } = parsePlan(req.query);
  if (!plan) return res.status(400).json({ error });
  try {
    const stocks = await loadStocks([SPY, plan.symbol, ...LEAPS_UNIVERSE]);
    const stock = stocks.get(plan.symbol);
    const spy = stocks.get(SPY);
    if (!stock) return res.status(404).json({ error: `No price history for ${plan.symbol} (needs about a year of daily prices)` });
    if (!spy) return res.status(502).json({ error: 'Yahoo did not return SPY prices' });
    const market = marketFilter(spy.series);
    const s = stock.series;
    const atr = s.atr[s.n - 1];
    const round = (x: number) => Math.round(x * 20) / 20;
    const shapeFor = (target: number): PlanShape => ({
      dir: plan.dir,
      stopAtr: Math.max(0.05, round(Math.abs(plan.entry - plan.stop) / atr)),
      targetAtr: Math.max(0.05, round(Math.abs(target - plan.entry) / atr)),
      maxBars: plan.maxBars,
    });
    const oddsAt = (target: number) => {
      const shape = shapeFor(target);
      return { own: oddsFor([s], shape, plan.sample, 1, market.open), all: allStocksOdds(stocks, shape, plan.sample, market.session, market.open) };
    };
    const shape = shapeFor(plan.target);
    res.json({
      symbol: plan.symbol,
      session: s.date[s.n - 1],
      close: s.c[s.n - 1],
      price: stock.price,
      atr,
      sample: plan.sample,
      stopAtr: shape.stopAtr,
      targetAtr: shape.targetAtr,
      ...oddsAt(plan.target),
      compare: req.query.compare === '1' ? ratioPlans(plan).map(x => ({ ...x, ...oddsAt(x.target) })) : null,
      range: likelyRange(s, stock.price, RANGE_BARS),
      rangeBars: RANGE_BARS,
      chart: s.date.slice(-CHART_BARS).map((date, k) => ({ date, close: s.c[Math.max(0, s.n - CHART_BARS) + k] })),
    });
  } catch (err) {
    console.warn('[swing] plan failed:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'plan failed' });
  }
});

export default router;
