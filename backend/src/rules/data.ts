// Free data for the Rules page: Yahoo daily bars (indices, yields, tickers), the BLS unemployment rate and the Treasury's 10y-3m curve.

import { getDailyBars } from '../lib/yahooClient.js';
import { isSupabaseAdminConfigured, selectRows, upsertRows } from '../lib/supabaseRest.js';
import type { DatedValue, DayBar } from './regime.js';

const BLS_URL = 'https://api.bls.gov/publicAPI/v1/timeseries/data/LNS14000000';
const BLS_TTL_MS = 12 * 3_600_000;

let blsCache: { at: number; rates: Map<string, number> } | null = null;

interface BlsPayload {
  status?: string;
  Results?: { series?: Array<{ data?: Array<{ year: string; period: string; value: string }> }> };
}

export function parseBls(payload: unknown): Map<string, number> {
  const rates = new Map<string, number>();
  const data = (payload as BlsPayload)?.Results?.series?.[0]?.data ?? [];
  for (const o of data) {
    if (!/^M(0[1-9]|1[0-2])$/.test(o.period)) continue;
    const v = Number(o.value);
    if (Number.isFinite(v)) rates.set(`${o.year}-${o.period.slice(1)}`, v);
  }
  return rates;
}

// unemploymentRates:
//   - BLS v1 needs no key but allows ~25 requests a day per IP, so a good answer is kept for 12 hours
//   - A failed request keeps serving the last good answer; null when there has never been one
export async function unemploymentRates(): Promise<Map<string, number> | null> {
  if (blsCache && Date.now() - blsCache.at < BLS_TTL_MS) return blsCache.rates;
  try {
    const res = await fetch(BLS_URL, { headers: { 'User-Agent': 'signal-dashboard' }, signal: AbortSignal.timeout(15_000) });
    const rates = parseBls(await res.json());
    if (rates.size >= 12) {
      blsCache = { at: Date.now(), rates };
      return rates;
    }
  } catch (err) {
    console.warn('[rules] BLS unemployment fetch failed:', err instanceof Error ? err.message : err);
  }
  return blsCache?.rates ?? null;
}

// ── 10y-3m curve (US Treasury par yields, the numbers behind FRED T10Y3M) ──

const TREASURY_TTL_MS = 12 * 3_600_000;
const treasuryCache = new Map<number, { at: number; days: DatedValue[] }>();

const treasuryUrl = (year: number) =>
  `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${year}&page&_format=csv`;

// parseTreasuryCsv:
//   - One year of daily par yields -> 10-year minus 3-month per day; columns are found by name because the Treasury adds maturities over time
//   - null when the text is not that CSV (error page), an empty list for a year with no rows yet
export function parseTreasuryCsv(csv: string): DatedValue[] | null {
  const [head, ...lines] = csv.trim().split(/\r?\n/).map(l => l.replace(/"/g, '').split(','));
  const m3 = head.indexOf('3 Mo');
  const y10 = head.indexOf('10 Yr');
  if (head[0] !== 'Date' || m3 < 0 || y10 < 0) return null;
  const out: DatedValue[] = [];
  for (const r of lines) {
    const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(r[0]);
    if (!d || !r[m3] || !r[y10]) continue;
    const value = Math.round((Number(r[y10]) - Number(r[m3])) * 100) / 100;
    if (Number.isFinite(value)) out.push({ date: `${d[3]}-${d[1]}-${d[2]}`, value });
  }
  return out;
}

// treasuryCurve:
//   - Daily 10y-3m spread for the given years, one request per year
//   - The two newest years are refreshed every 12 hours (December's last days arrive in January); older years never change, so they are fetched once
//   - A failed year keeps its last good answer; `complete` is false when a year has none, so the caller can fall back
export async function treasuryCurve(fromYear: number, toYear: number): Promise<{ days: DatedValue[]; complete: boolean }> {
  const years = Array.from({ length: toYear - fromYear + 1 }, (_, i) => fromYear + i);
  await Promise.all(years.map(async year => {
    const hit = treasuryCache.get(year);
    if (hit && (year < toYear - 1 || Date.now() - hit.at < TREASURY_TTL_MS)) return;
    try {
      const res = await fetch(treasuryUrl(year), { headers: { 'User-Agent': 'signal-dashboard' }, signal: AbortSignal.timeout(15_000) });
      const days = res.ok ? parseTreasuryCsv(await res.text()) : null;
      if (!days) throw new Error(`unexpected answer (HTTP ${res.status})`);
      treasuryCache.set(year, { at: Date.now(), days });
    } catch (err) {
      console.warn(`[rules] Treasury yields ${year} fetch failed:`, err instanceof Error ? err.message : err);
    }
  }));
  return { days: years.flatMap(y => treasuryCache.get(y)?.days ?? []), complete: years.every(y => treasuryCache.has(y)) };
}

export async function dailyBars(symbol: string, range: '5y' | '10y'): Promise<DayBar[]> {
  return (await getDailyBars(symbol, range)).map(b => ({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close }));
}

// ── Ticker list (signal.app_settings key 'rules') ──

export const DEFAULT_RULE_TICKERS = ['SPY', 'QQQ'];
const MAX_TICKERS = 30;

export function validateTickers(input: unknown): { tickers: string[] | null; error: string | null } {
  if (!Array.isArray(input)) return { tickers: null, error: 'tickers must be an array' };
  const out: string[] = [];
  for (const raw of input) {
    const t = String(raw ?? '').trim().toUpperCase();
    if (!t) continue;
    if (!/^[A-Z0-9.^=-]{1,12}$/.test(t)) return { tickers: null, error: `invalid ticker: ${t}` };
    if (!out.includes(t)) out.push(t);
  }
  if (out.length === 0) return { tickers: null, error: 'add at least one ticker' };
  if (out.length > MAX_TICKERS) return { tickers: null, error: `at most ${MAX_TICKERS} tickers` };
  return { tickers: out, error: null };
}

export async function getRuleTickers(): Promise<string[]> {
  if (!isSupabaseAdminConfigured()) return DEFAULT_RULE_TICKERS;
  try {
    const [row] = await selectRows<{ value: { tickers?: unknown } }>('app_settings', 'select=value&key=eq.rules');
    const { tickers } = validateTickers(row?.value?.tickers);
    return tickers ?? DEFAULT_RULE_TICKERS;
  } catch (err) {
    console.warn('[rules] ticker list read failed, using defaults:', err instanceof Error ? err.message : err);
    return DEFAULT_RULE_TICKERS;
  }
}

export async function saveRuleTickers(tickers: string[], updatedBy: string): Promise<void> {
  await upsertRows('app_settings', [{ key: 'rules', value: { tickers }, updated_at: new Date().toISOString(), updated_by: updatedBy }], 'merge', 'key');
}
