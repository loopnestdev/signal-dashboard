// Direct Yahoo Finance v8 Chart API client
// No API key required; rate limits are generous for non-bot traffic

const YF_BASE = 'https://query1.finance.yahoo.com';
const YF_BASE2 = 'https://query2.finance.yahoo.com';
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
  'Accept': 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
};

export type Range = '5d' | '1mo' | '3mo' | '6mo' | '1y' | '2y' | '5y' | '10y';
// Yahoo returns quarterly bars for range=max, so long daily histories are asked for by start date instead.
type Span = Range | { since: string };

interface ChartResult {
  meta: {
    regularMarketPrice: number;
    chartPreviousClose?: number;
    previousClose?: number;
    regularMarketTime: number;
    symbol: string;
    exchangeTimezoneName?: string;
    currency?: string;
  };
  timestamp: number[];
  events?: { splits?: Record<string, { date: number; numerator: number; denominator: number }> };
  indicators: {
    quote: Array<{
      open: (number | null)[];
      high: (number | null)[];
      low: (number | null)[];
      close: (number | null)[];
      volume: (number | null)[];
    }>;
    adjclose?: Array<{ adjclose: (number | null)[] }>;
  };
}

async function fetchChart(symbol: string, range: Span, base = YF_BASE): Promise<ChartResult> {
  const s = encodeURIComponent(symbol);
  const span = typeof range === 'string'
    ? `range=${range}`
    : `period1=${Math.floor(Date.parse(`${range.since}T00:00:00Z`) / 1000)}&period2=${Math.floor(Date.now() / 1000)}`;
  const url = `${base}/v8/finance/chart/${s}?interval=1d&${span}&includePrePost=false&events=div%2Csplits`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`Yahoo [${res.status}] for ${symbol}`);
  const json = (await res.json()) as { chart: { result: ChartResult[]; error?: unknown } };
  if (json.chart.error) throw new Error(`Yahoo error for ${symbol}: ${JSON.stringify(json.chart.error)}`);
  const result = json.chart.result?.[0];
  if (!result) throw new Error(`No chart data for ${symbol}`);
  return result;
}

async function fetchChartFallback(symbol: string, range: Span): Promise<ChartResult> {
  try {
    return await fetchChart(symbol, range, YF_BASE);
  } catch {
    return await fetchChart(symbol, range, YF_BASE2);
  }
}

export interface TickerQuote {
  symbol: string;
  price: number;
  change1d: number;
  closes: number[];
}

export async function getHistory(symbol: string, range: Range): Promise<number[]> {
  const result = await fetchChartFallback(symbol, range);
  const raw = result.indicators.quote[0]?.close ?? [];
  return raw.filter((c): c is number => typeof c === 'number' && c > 0);
}

export async function getQuote(symbol: string): Promise<TickerQuote> {
  const result = await fetchChartFallback(symbol, '5d');
  const closes = result.indicators.quote[0]?.close ?? [];
  const validCloses = closes.filter((c): c is number => typeof c === 'number' && c > 0);
  const price = result.meta.regularMarketPrice;
  const prevClose = result.meta.chartPreviousClose ?? result.meta.previousClose ?? price;
  const change1d = prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;
  return { symbol, price, change1d, closes: validCloses };
}

export async function getHistoryAndQuote(symbol: string, range: Range): Promise<TickerQuote & { history: number[] }> {
  const result = await fetchChartFallback(symbol, range);
  const closes = result.indicators.quote[0]?.close ?? [];
  const history = closes.filter((c): c is number => typeof c === 'number' && c > 0);
  // Use regularMarketPrice (real-time) vs last historical close (yesterday's EOD)
  const price = result.meta.regularMarketPrice;
  const prevClose = history.length >= 1 ? history[history.length - 1] : price;
  const change1d = prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;
  return { symbol, price, change1d, closes: history.slice(-5), history };
}

export interface StockProfile {
  name: string;
  sector: string | null;
  industry: string | null;
  exchange: string | null;
}

export async function getStockProfile(symbol: string): Promise<StockProfile> {
  const s = encodeURIComponent(symbol);
  try {
    const url = `${YF_BASE}/v11/finance/quoteSummary/${s}?modules=summaryProfile%2Cprice`;
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) throw new Error(`Yahoo quoteSummary [${res.status}]`);
    const json = await res.json() as {
      quoteSummary: {
        result?: Array<{
          summaryProfile?: { sector?: string; industry?: string } | null;
          price?: { shortName?: string; longName?: string; exchangeName?: string } | null;
        }> | null;
        error?: unknown;
      };
    };
    const r = json.quoteSummary?.result?.[0];
    return {
      name: r?.price?.longName ?? r?.price?.shortName ?? symbol,
      sector: r?.summaryProfile?.sector ?? null,
      industry: r?.summaryProfile?.industry ?? null,
      exchange: r?.price?.exchangeName ?? null,
    };
  } catch {
    return { name: symbol, sector: null, industry: null, exchange: null };
  }
}

export interface DailyBar {
  date: string; // US/Eastern session date
  open: number;
  high: number;
  low: number;
  close: number;
  adjClose?: number;  // dividend- and split-adjusted close (total return); only on daily-history requests
}

export interface Split {
  date: string;   // US/Eastern session date
  ratio: number;  // new shares per old share (4 for a 4-for-1)
}

// Daily OHLC bars, oldest first. Sessions with any missing price are dropped rather than guessed.
export async function getDailyBars(symbol: string, range: Range): Promise<DailyBar[]> {
  return (await getDailyBarsWithSplits(symbol, range)).bars;
}

// Bars are split-adjusted by Yahoo; the split events let SEC share counts filed before a split be scaled to match.
// `localDates` dates sessions on the exchange's own calendar: a Monday in Sydney is still Sunday in New York.
export async function getDailyBarsWithSplits(symbol: string, range: Span, localDates = false): Promise<{ bars: DailyBar[]; splits: Split[]; currency: string }> {
  const r = await fetchChartFallback(symbol, range);
  const q = r.indicators.quote[0];
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: (localDates && r.meta.exchangeTimezoneName) || 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  const bars: DailyBar[] = [];
  r.timestamp.forEach((ts, i) => {
    const [open, high, low, close] = [q.open[i], q.high[i], q.low[i], q.close[i]];
    if (open == null || high == null || low == null || close == null) return;
    const adj = r.indicators.adjclose?.[0]?.adjclose[i];
    bars.push({ date: fmt.format(new Date(ts * 1000)), open, high, low, close, ...(adj != null ? { adjClose: adj } : {}) });
  });
  const splits = Object.values(r.events?.splits ?? {})
    .filter(sp => sp.numerator > 0 && sp.denominator > 0)
    .map(sp => ({ date: fmt.format(new Date(sp.date * 1000)), ratio: sp.numerator / sp.denominator }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { bars, splits, currency: r.meta.currency ?? 'USD' };
}

export interface ShareCount { count: number; date: string }

// Newest entry of any share count series in a fundamentals-timeseries answer
export function parseShareCount(payload: unknown): ShareCount | null {
  type Entry = { asOfDate?: string; reportedValue?: { raw?: number } } | null;
  const result = (payload as { timeseries?: { result?: Record<string, unknown>[] } } | null)?.timeseries?.result ?? [];
  let best: ShareCount | null = null;
  for (const series of result) {
    for (const list of [series.quarterlyOrdinarySharesNumber, series.annualOrdinarySharesNumber] as (Entry[] | undefined)[]) {
      for (const e of list ?? []) {
        const count = e?.reportedValue?.raw;
        if (e?.asOfDate && count && count > 0 && (!best || e.asOfDate > best.date)) best = { count, date: e.asOfDate };
      }
    }
  }
  return best;
}

// Keyless, unlike Yahoo's quote endpoint, which now refuses requests for market cap
export async function getShareCount(symbol: string): Promise<ShareCount | null> {
  const s = encodeURIComponent(symbol);
  const now = Math.floor(Date.now() / 1000);
  const url = `${YF_BASE}/ws/fundamentals-timeseries/v1/finance/timeseries/${s}?symbol=${s}&type=quarterlyOrdinarySharesNumber,annualOrdinarySharesNumber&period1=${now - 3 * 365 * 86_400}&period2=${now}`;
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Yahoo shares [${res.status}]`);
  return parseShareCount(await res.json());
}
