import { C } from './colors';
import type { RegimeState, Tier } from '../types/rules';

export interface Tone { color: string; bg: string; border: string }

const BULL: Tone = { color: C.bull, bg: C.bullBg, border: C.bullBorder };
const BEAR: Tone = { color: C.bear, bg: C.bearBg, border: C.bearBorder };
const WARN: Tone = { color: C.warn, bg: C.warnBg, border: C.warnBorder };
const MUTE: Tone = { color: C.inkMute, bg: C.canvasSoft, border: C.border };
const PRIMARY: Tone = { color: C.primary, bg: C.primaryBg, border: C.primaryBorder };

export function regimeTone(state: RegimeState | null | undefined): Tone {
  if (state === 'BEAR') return BEAR;
  if (state === 'WARNING') return WARN;
  if (state === 'NORMAL') return BULL;
  return MUTE;
}

// Buy tiers read as opportunities (green / indigo), trims as caution, hold and no-data as muted.
export function tierTone(tier: Tier): Tone {
  if (tier >= 3) return PRIMARY;
  if (tier === 2) return BULL;
  if (tier < 0) return WARN;
  return MUTE;
}

export function fmtPrice(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '-';
  return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fmtSignedPct(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return '-';
  return `${n > 0 ? '+' : ''}${n.toFixed(digits)}%`;
}

// Free-text ticker list (commas, spaces or new lines) -> upper-case, de-duplicated symbols.
export function parseTickerInput(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const t = raw.trim().toUpperCase();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

// "2026-11" -> "Nov 2026"
export function fmtMonth(month: string | null | undefined): string {
  if (!month) return '-';
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}
