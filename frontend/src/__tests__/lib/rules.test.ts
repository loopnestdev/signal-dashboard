import { describe, it, expect } from 'vitest';
import { C } from '../../lib/colors';
import { fmtDay, fmtMonth, fmtPrice, fmtSignedPct, fmtStage, parseTickerInput, regimeTone, stageTone, tierTone } from '../../lib/rules';

describe('regimeTone', () => {
  it('colours BEAR red, WARNING amber, NORMAL green and missing data muted', () => {
    expect(regimeTone('BEAR').color).toBe(C.bear);
    expect(regimeTone('WARNING').color).toBe(C.warn);
    expect(regimeTone('NORMAL').color).toBe(C.bull);
    expect(regimeTone('NO_DATA').color).toBe(C.inkMute);
    expect(regimeTone(null).color).toBe(C.inkMute);
  });
});

describe('tierTone', () => {
  it('separates deep buys, 2X, hold and trims', () => {
    expect(tierTone(4).color).toBe(C.primary);
    expect(tierTone(3).color).toBe(C.primary);
    expect(tierTone(2).color).toBe(C.bull);
    expect(tierTone(1).color).toBe(C.inkMute);
    expect(tierTone(0).color).toBe(C.inkMute);
    expect(tierTone(-1).color).toBe(C.warn);
    expect(tierTone(-2).color).toBe(C.warn);
  });
});

describe('formatters', () => {
  it('formats prices and signed percentages, with a dash for missing values', () => {
    expect(fmtPrice(1234.5)).toBe('$1,234.50');
    expect(fmtPrice(null)).toBe('-');
    expect(fmtSignedPct(2.84)).toBe('+2.8%');
    expect(fmtSignedPct(-34.5)).toBe('-34.5%');
    expect(fmtSignedPct(0)).toBe('0.0%');
    expect(fmtSignedPct(undefined)).toBe('-');
  });
  it('turns YYYY-MM into a short month name', () => {
    expect(fmtMonth('2026-11')).toBe('Nov 2026');
    expect(fmtMonth(null)).toBe('-');
    expect(fmtMonth('bad')).toBe('bad');
  });
});

describe('parseTickerInput', () => {
  it('splits on commas, spaces and new lines, upper-cases and de-duplicates', () => {
    expect(parseTickerInput('spy, qqq\nAAPL  spy;nvda')).toEqual(['SPY', 'QQQ', 'AAPL', 'NVDA']);
    expect(parseTickerInput('   ')).toEqual([]);
  });
});

describe('stageTone / fmtStage', () => {
  it('colours Stage 2 green, 4 red, 3 amber, 1 and missing muted', () => {
    expect(stageTone(2).color).toBe(C.bull);
    expect(stageTone(4).color).toBe(C.bear);
    expect(stageTone(3).color).toBe(C.warn);
    expect(stageTone(1).color).toBe(C.inkMute);
    expect(stageTone(null).color).toBe(C.inkMute);
  });
  it('names each stage', () => {
    expect(fmtStage(3)).toBe('Stage 3 · Topping');
    expect(fmtStage(1)).toBe('Stage 1 · Basing');
    expect(fmtStage(null)).toBe('No data');
  });
});

describe('fmtDay', () => {
  it('formats an ISO date and passes bad input through', () => {
    expect(fmtDay('2026-10-12')).toBe('Oct 12, 2026');
    expect(fmtDay(null)).toBe('-');
    expect(fmtDay('soon')).toBe('soon');
  });
});
