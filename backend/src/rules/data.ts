// Free data for the Rules page: Yahoo daily bars (indices, yields, tickers) and the BLS unemployment rate.

import { getDailyBars } from '../lib/yahooClient.js';
import { isSupabaseAdminConfigured, selectRows, upsertRows } from '../lib/supabaseRest.js';
import type { DayBar } from './regime.js';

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
