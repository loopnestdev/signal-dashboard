// Market caps in US dollars for the DCA & Cycles table: Yahoo's newest share count x price. Covers foreign listings, which SEC filings do not.

import { mapLimit } from '../leaps/data.js';
import { splitFactorSince } from '../leaps/market.js';
import { getQuote, getShareCount, type ShareCount, type Split } from '../lib/yahooClient.js';
import { yahooSymbols, type Stock } from './data.js';

const SHARES_MS = 24 * 3_600_000;
const FX_MS = 12 * 3_600_000;
const RETRY_MS = 10 * 60_000;

// Ordinary shares in one US-listed ADS: Yahoo counts ordinary shares but quotes the price of the ADS
const ADS_RATIO: Record<string, number> = { SIMO: 4, TSM: 5, UMC: 5, BABA: 8, BIDU: 8, PDD: 4, JD: 2, ASX: 2 };

export function capUsd(symbol: string, price: number, shares: ShareCount | null, splits: Split[], perUsd: number | null): number | null {
  if (!shares || !perUsd) return null;
  return (shares.count * splitFactorSince(splits, shares.date) * price) / (ADS_RATIO[symbol] ?? 1) / perUsd;
}

interface Kept<T> { value: T | null; at: number }
const shares = new Map<string, Kept<ShareCount>>();
const rates = new Map<string, Kept<number>>();
const fresh = (k: Kept<unknown> | undefined, ttl: number) => k !== undefined && Date.now() - k.at < (k.value === null ? RETRY_MS : ttl);

async function keep<T>(store: Map<string, Kept<T>>, key: string, load: () => Promise<T | null>): Promise<void> {
  try {
    store.set(key, { value: await load(), at: Date.now() });
  } catch (err) {
    console.warn(`[zones] market cap ${key}:`, err instanceof Error ? err.message : err);
    // A failed refresh keeps the last good answer and tries again in 10 minutes
    const old = store.get(key)?.value ?? null;
    store.set(key, { value: old, at: old === null ? Date.now() : Date.now() - SHARES_MS + RETRY_MS });
  }
}

async function sharesFor(symbol: string): Promise<ShareCount | null> {
  for (const s of yahooSymbols(symbol)) {
    const found = await getShareCount(s);
    if (found) return found;
  }
  return null;
}

// loadShares: waits only for symbols never asked for in this process (about 5 s for the whole list); older counts refresh in the background
export async function loadShares(symbols: string[]): Promise<void> {
  const stale = symbols.filter(s => !fresh(shares.get(s), SHARES_MS));
  const load = (list: string[]) => mapLimit(list, 6, s => keep(shares, s, () => sharesFor(s)));
  const old = stale.filter(s => shares.has(s));
  if (old.length) void load(old);
  await load(stale.filter(s => !shares.has(s)));
}

// Units of each currency per US dollar
export async function loadRates(currencies: string[]): Promise<void> {
  const due = [...new Set(currencies)].filter(c => c !== 'USD' && !fresh(rates.get(c), FX_MS));
  await mapLimit(due, 4, c => keep(rates, c, async () => (await getQuote(`${c}=X`)).price || null));
}

export function marketCapOf(symbol: string, stock: Stock): number | null {
  const perUsd = stock.currency === 'USD' ? 1 : rates.get(stock.currency)?.value ?? null;
  return capUsd(symbol, stock.price, shares.get(symbol)?.value ?? null, stock.splits, perUsd);
}
