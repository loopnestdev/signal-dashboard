import type { MarketResponse, CollectorStatus, SettingsResponse, TradingSettings, LeverageResponse, FundamentalsSync } from '../types/market';
import type { LeapsJob, LeapsResponse, LeapsRunDetail, LeapsRunsResponse } from '../types/leaps';
import type { RulesResponse } from '../types/rules';
import type { SecResponse } from '../types/sec';
import type { Direction, Sample, SwingPlanResponse, SwingResponse } from '../types/swing';
import type { ZoneDetailResponse, ZonesResponse } from '../types/zones';

const BASE = import.meta.env.VITE_API_URL ?? '';

export async function fetchMarketData(): Promise<MarketResponse> {
  const res = await fetch(`${BASE}/api/market-data`);
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function triggerRefresh(): Promise<void> {
  await fetch(`${BASE}/api/refresh`, { method: 'POST' });
}

export async function fetchCollectorStatus(): Promise<CollectorStatus> {
  const res = await fetch(`${BASE}/api/collector/status`);
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json() as Promise<CollectorStatus>;
}

export async function fetchSettings(): Promise<SettingsResponse> {
  const res = await fetch(`${BASE}/api/settings`);
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json() as Promise<SettingsResponse>;
}

export class SettingsSaveError extends Error {
  constructor(message: string, readonly details: string[]) { super(message); }
}

export async function saveSettings(settings: TradingSettings, accessToken: string | null): Promise<SettingsResponse> {
  const res = await fetch(`${BASE}/api/settings`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(settings),
  });
  const body = await res.json().catch(() => ({})) as { error?: string; details?: string[] };
  if (!res.ok) throw new SettingsSaveError(body.error ?? `API ${res.status}`, body.details ?? []);
  return body as unknown as SettingsResponse;
}

const authHeaders = (accessToken: string | null): Record<string, string> => (accessToken ? { Authorization: `Bearer ${accessToken}` } : {});

export async function fetchLeverage(): Promise<LeverageResponse> {
  const res = await fetch(`${BASE}/api/fundamentals/leverage`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<LeverageResponse>;
}

export async function startFundamentalsSync(mode: 'daily' | 'full', accessToken: string | null): Promise<FundamentalsSync> {
  const res = await fetch(`${BASE}/api/fundamentals/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(accessToken) },
    body: JSON.stringify({ mode }),
  });
  const body = await res.json().catch(() => ({})) as { error?: string; sync?: FundamentalsSync };
  if (!res.ok) throw new Error(body.error ?? `API ${res.status}`);
  return body.sync!;
}

export async function fetchLeaps(): Promise<LeapsResponse> {
  const res = await fetch(`${BASE}/api/leaps`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<LeapsResponse>;
}

export async function fetchLeapsRuns(): Promise<LeapsRunsResponse> {
  const res = await fetch(`${BASE}/api/leaps/runs`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<LeapsRunsResponse>;
}

export async function fetchLeapsRun(id: string): Promise<LeapsRunDetail> {
  const res = await fetch(`${BASE}/api/leaps/runs/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<LeapsRunDetail>;
}

export async function startLeapsBacktest(req: { from: string; to: string }, accessToken: string | null): Promise<LeapsJob> {
  const res = await fetch(`${BASE}/api/leaps/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(accessToken) },
    body: JSON.stringify(req),
  });
  const body = await res.json().catch(() => ({})) as { error?: string; job?: LeapsJob };
  if (!res.ok) throw new Error(body.error ?? `API ${res.status}`);
  return body.job!;
}

export async function fetchRules(): Promise<RulesResponse> {
  const res = await fetch(`${BASE}/api/rules`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<RulesResponse>;
}

export async function saveRuleTickers(tickers: string[], accessToken: string | null): Promise<RulesResponse> {
  const res = await fetch(`${BASE}/api/rules/tickers`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeaders(accessToken) },
    body: JSON.stringify({ tickers }),
  });
  const body = await res.json().catch(() => ({})) as { error?: string };
  if (!res.ok) throw new Error(body.error ?? `API ${res.status}`);
  return body as unknown as RulesResponse;
}

export async function fetchSecSnapshot(ticker: string): Promise<SecResponse> {
  const res = await fetch(`${BASE}/api/sec/${encodeURIComponent(ticker)}`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<SecResponse>;
}

export async function fetchSwing(extra: string[], maxStopPct: number): Promise<SwingResponse> {
  const res = await fetch(`${BASE}/api/swing?maxStop=${maxStopPct}${extra.length ? `&extra=${encodeURIComponent(extra.join(','))}` : ''}`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<SwingResponse>;
}

export async function fetchZones(extra: string): Promise<ZonesResponse> {
  const res = await fetch(`${BASE}/api/zones${extra ? `?extra=${encodeURIComponent(extra)}` : ''}`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<ZonesResponse>;
}

export async function fetchZoneDetail(symbol: string, signal: AbortSignal): Promise<ZoneDetailResponse> {
  const res = await fetch(`${BASE}/api/zones/${encodeURIComponent(symbol)}`, { signal });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<ZoneDetailResponse>;
}

export async function fetchSwingPlan(
  p: { symbol: string; dir: Direction; entry: number; stop: number; target: number; bars: number; sample: Sample; compare?: 1 },
  signal: AbortSignal,
): Promise<SwingPlanResponse> {
  const q = new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)]));
  const res = await fetch(`${BASE}/api/swing/plan?${q}`, { signal });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `API ${res.status}`);
  return res.json() as Promise<SwingPlanResponse>;
}
