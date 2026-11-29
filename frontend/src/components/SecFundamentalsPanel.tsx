import { useEffect, useState, type ReactNode } from 'react';
import { C } from '../lib/colors';
import { fetchSecSnapshot } from '../lib/api';
import { fmtMargin, fmtMoneyOrDash, fmtMultiple, fmtRatioPct } from '../lib/fundamentals';
import type { SecResponse } from '../types/sec';
import { InfoTip } from './InfoTip';

const label = { fontSize: '11px', letterSpacing: '0.08em', fontWeight: 600, color: C.inkMute, textTransform: 'uppercase' as const };
const head = { ...label, fontSize: '10px', textAlign: 'right' as const, padding: '7px 10px', borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap' as const };
const cell = { padding: '8px 10px', borderBottom: `1px solid ${C.border}`, fontSize: '13px', color: C.inkSec, textAlign: 'right' as const, whiteSpace: 'nowrap' as const };

function Metric({ name, value, tip, tone }: { name: string; value: string; tip?: string; tone?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '6px 0', borderTop: `1px solid ${C.border}` }}>
      <span style={{ fontSize: '12px', color: C.inkMute }}>{name}{tip && <InfoTip tip={tip} />}</span>
      <span className="tnum" style={{ fontSize: '13px', color: tone ?? C.ink }}>{value}</span>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ background: C.canvasSoft, border: `1px solid ${C.border}`, borderRadius: 10, padding: '12px 14px' }}>
      <div style={{ ...label, fontSize: '10px', marginBottom: 6 }}>{title}</div>
      {children}
    </div>
  );
}

const signTone = (n: number | null) => (n == null ? undefined : n >= 0 ? C.bull : C.bear);

export function SecFundamentalsPanel({ ticker }: { ticker: string }) {
  const [data, setData] = useState<SecResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    setData(null);
    fetchSecSnapshot(ticker)
      .then(d => { if (live) setData(d); })
      .catch(err => { if (live) setError(err instanceof Error ? err.message : 'SEC lookup failed'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [ticker]);

  const s = data?.snapshot;
  return (
    <div style={{ background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 12, boxShadow: C.s1, padding: '20px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={label}>
          Fundamentals (SEC filings)
          <InfoTip tip="From the company's own 10-Q / 10-K XBRL data at SEC EDGAR. TTM = last 4 quarters. Market cap = newest filed share count x the latest price. Companies that file 20-F / 40-F (most ADRs) are not covered." />
        </div>
        {s && (
          <span style={{ fontSize: '12px', color: s.stale ? C.warn : C.inkMute }}>
            Latest quarter ends {s.latestPeriodEnd}{s.stale ? ' (stale: older than 150 days)' : ''}{data?.source === 'live' ? ' · fetched live from SEC' : ''}
          </span>
        )}
      </div>

      {loading && <div style={{ padding: '24px 0', textAlign: 'center', color: C.inkMute, fontSize: '13px' }}>Reading SEC filings...</div>}
      {error && <div style={{ color: C.bear, fontSize: '13px' }}>{error}</div>}
      {data && !s && <div style={{ color: C.inkMute, fontSize: '13px' }}>{data.reason ?? 'No SEC figures for this ticker.'}</div>}

      {s && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 16 }}>
            <Group title="Valuation">
              <Metric name="Market cap" value={fmtMoneyOrDash(s.marketCap)} />
              <Metric name="P/E (TTM)" value={fmtMultiple(s.valuation.pe)} />
              <Metric name="Price / sales (TTM)" value={fmtMultiple(s.valuation.ps)} />
              <Metric name="FCF yield (TTM)" value={fmtRatioPct(s.valuation.fcfYield)} tone={signTone(s.valuation.fcfYield)} />
            </Group>
            <Group title="Growth (latest quarter vs a year ago)">
              <Metric name="Revenue" value={fmtRatioPct(s.growth.revenueYoy, true)} tone={signTone(s.growth.revenueYoy)} />
              <Metric name="Operating income" value={fmtRatioPct(s.growth.operatingIncomeYoy, true)} tone={signTone(s.growth.operatingIncomeYoy)} />
              <Metric name="Net income" value={fmtRatioPct(s.growth.netIncomeYoy, true)} tone={signTone(s.growth.netIncomeYoy)} />
            </Group>
            <Group title="TTM and margins">
              <Metric name="Revenue" value={fmtMoneyOrDash(s.ttm?.revenue ?? null)} />
              <Metric name="Operating margin" value={fmtMargin(s.margins.operating)} />
              <Metric name="Net margin" value={fmtMargin(s.margins.net)} />
              <Metric name="FCF margin" value={fmtMargin(s.margins.fcf)} tip="Free cash flow = operating cash flow minus capital expenditure." />
              <Metric name="Cash & equivalents" value={fmtMoneyOrDash(s.cash)} />
            </Group>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
              <thead>
                <tr>
                  <th style={{ ...head, textAlign: 'left' }}>Quarter</th>
                  <th style={head}>Revenue</th>
                  <th style={head}>Operating income</th>
                  <th style={head}>Op. margin</th>
                  <th style={head}>Net income</th>
                  <th style={head}>FCF</th>
                </tr>
              </thead>
              <tbody>
                {s.quarters.map(q => (
                  <tr key={q.periodEnd}>
                    <td style={{ ...cell, textAlign: 'left', color: C.ink }} title={`Ends ${q.periodEnd}`}>{q.label}{q.derived ? '*' : ''}</td>
                    <td className="tnum" style={cell}>{fmtMoneyOrDash(q.revenue)}</td>
                    <td className="tnum" style={cell}>{fmtMoneyOrDash(q.operatingIncome)}</td>
                    <td className="tnum" style={cell}>{fmtMargin(q.operatingMargin)}</td>
                    <td className="tnum" style={cell}>{fmtMoneyOrDash(q.netIncome)}</td>
                    <td className="tnum" style={{ ...cell, color: signTone(q.fcf) ?? C.inkSec }}>{fmtMoneyOrDash(q.fcf)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {s.quarters.some(q => q.derived) && (
            <div style={{ fontSize: '11px', color: C.inkMute, marginTop: 6 }}>* Q4 derived as the annual figure minus the three reported quarters.</div>
          )}
        </>
      )}
    </div>
  );
}
