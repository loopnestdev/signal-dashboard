import { describe, expect, it } from 'vitest';
import { parseShareCount } from '../../lib/yahooClient.js';
import { capUsd } from '../../swing/marketCap.js';

const entry = (asOfDate: string, raw: number) => ({ asOfDate, reportedValue: { raw } });

describe('parseShareCount', () => {
  it('takes the newest count from the quarterly and annual series', () => {
    const payload = { timeseries: { result: [
      { quarterlyOrdinarySharesNumber: [null, entry('2026-06-30', 90), entry('2026-09-30', 100)] },
      { annualOrdinarySharesNumber: [entry('2025-12-31', 80)] },
    ] } };
    expect(parseShareCount(payload)).toEqual({ count: 100, date: '2026-09-30' });
  });
  it('is null without a count', () => {
    expect(parseShareCount({ timeseries: { result: [{ meta: {} }] } })).toBeNull();
    expect(parseShareCount(null)).toBeNull();
  });
});

describe('capUsd', () => {
  const shares = { count: 1000, date: '2026-09-30' };
  it('converts to dollars', () => {
    expect(capUsd('AMD', 50, shares, [], 1)).toBe(50_000);
    expect(capUsd('005930.KR', 140_000, shares, [], 1400)).toBe(100_000);
  });
  it('scales by a split after the count, not one before it', () => {
    expect(capUsd('AMD', 25, shares, [{ date: '2026-10-15', ratio: 2 }, { date: '2026-01-15', ratio: 4 }], 1)).toBe(50_000);
  });
  it('counts bundled ADS shares once', () => {
    expect(capUsd('SIMO', 100, shares, [], 1)).toBe(25_000);
  });
  it('is null when the count or the rate is unknown', () => {
    expect(capUsd('AMD', 50, null, [], 1)).toBeNull();
    expect(capUsd('EOS.AX', 50, shares, [], null)).toBeNull();
  });
});
