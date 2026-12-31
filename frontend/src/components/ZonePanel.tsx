import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fetchZoneDetail } from '../lib/api';
import { C } from '../lib/colors';
import { fmtDay, fmtSignedPct, tierTone } from '../lib/rules';
import { cycleBadge, fmtLocal, zonePlace } from '../lib/zones';
import type { CycleNow, ZoneDetailResponse, ZoneListRow } from '../types/zones';
import { InfoTip } from './InfoTip';

const small = { fontSize: '11px', letterSpacing: '0.08em', fontWeight: 600, color: C.inkMute, textTransform: 'uppercase' as const };
const td = { padding: '7px 0', borderBottom: `1px solid ${C.border}`, fontSize: '13px', color: C.ink, textAlign: 'right' as const };
const link = { background: 'none', border: 'none', padding: 0, color: C.primary, fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit' };

function ZoneChart({ data }: { data: ZoneDetailResponse }) {
  const { row, chart, weeklyLows } = data;
  const price = (n: number) => fmtLocal(row.symbol, n);
  return (
    <div role="img" aria-label={`${row.symbol} daily closes for up to 2 years, with the Smart Money Zone from ${price(row.smartBottom)} to ${price(row.smartTop)}, the 4X line at ${price(row.x4)} and the weekly cycle lows`}>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={chart} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={C.border} vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: C.inkMute }} tickLine={false} axisLine={{ stroke: C.border }} minTickGap={60} tickFormatter={(d: string) => fmtDay(d).replace(/ \d+,/, '')} />
          <YAxis orientation="right" width={54} domain={['auto', 'auto']} tick={{ fontSize: 11, fill: C.inkMute }} tickLine={false} axisLine={false} tickFormatter={(v: number) => v.toLocaleString('en-US', { maximumFractionDigits: row.price < 20 ? 2 : 0 })} />
          <ReferenceArea y1={row.smartBottom} y2={row.smartTop} ifOverflow="extendDomain" fill={C.warn} fillOpacity={0.18} stroke="none" />
          <ReferenceLine y={row.x4} stroke={C.primary} strokeWidth={1.5} strokeDasharray="4 3" ifOverflow="extendDomain" label={{ value: '4X', position: 'insideBottomLeft', fill: C.inkSec, fontSize: 11 }} />
          <Tooltip
            cursor={{ stroke: C.inkMute, strokeWidth: 1 }}
            contentStyle={{ background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 12, color: C.ink }}
            labelStyle={{ color: C.inkMute }}
            itemStyle={{ color: C.ink }}
            labelFormatter={d => fmtDay(String(d))}
            formatter={v => [price(Number(v)), 'Close']}
          />
          <Line dataKey="close" stroke={C.primary} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
          {weeklyLows.map(l => <ReferenceDot key={l.date} x={l.date} y={l.low} r={4} fill={C.bull} stroke={C.canvas} strokeWidth={1.5} ifOverflow="extendDomain" />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function CycleTable({ row }: { row: ZoneListRow }) {
  const price = (n: number) => fmtLocal(row.symbol, n);
  const lines: { name: string; tip?: string; show: (c: CycleNow, unit: 'week' | 'day') => string }[] = [
    { name: 'Now', show: (c, unit) => `${unit === 'week' ? 'Week' : 'Day'} ${c.age}` },
    { name: 'Low range', tip: "When the next low is likely: the range that held the middle 70% of this stock's own past cycles. About 3 in 10 lows fall outside it.", show: (c, unit) => `${unit === 'week' ? 'Week' : 'Day'} ${c.from} to ${c.to}` },
    { name: 'Status', show: (c, unit) => c.window === 'over' ? `Over by ${c.overBy}` : c.window === 'open' ? 'Open now' : `Opens in ${c.opensIn} ${unit}${c.opensIn === 1 ? '' : 's'}` },
    { name: 'Last low', show: c => `${price(c.low)}, ${fmtDay(c.since).replace(/, \d+$/, '')}` },
    { name: 'Broke its last low', tip: 'Price fell below the low that started this cycle, so the cycle failed.', show: c => (c.failed ? 'Yes' : 'No') },
    { name: 'Possible low', tip: 'The best place for the next cycle low so far. It can still move.', show: c => (c.possible ? `${price(c.possible.low)}, ${fmtDay(c.possible.date).replace(/, \d+$/, '')}` : 'None yet') },
    { name: 'Confirms above', tip: 'A close above this price confirms the possible low.', show: c => (c.possible ? price(c.possible.confirmAbove) : '-') },
  ];
  const th = { ...small, fontSize: '10px', textAlign: 'right' as const, padding: '4px 0 6px' };
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead><tr><th style={{ ...th, textAlign: 'left' }}>Cycle</th><th style={th}>Weekly</th><th style={th}>Daily</th></tr></thead>
      <tbody>
        {lines.map(l => (
          <tr key={l.name}>
            <td style={{ ...td, textAlign: 'left', color: C.inkSec }}>{l.name}{l.tip && <InfoTip tip={l.tip} />}</td>
            <td className="tnum" style={td}>{row.weekly ? l.show(row.weekly, 'week') : '-'}</td>
            <td className="tnum" style={td}>{row.daily ? l.show(row.daily, 'day') : '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function summary(row: ZoneListRow): string {
  const place = zonePlace(row);
  const zone = place === 'inside' ? 'Price is inside the Smart Money Zone.' : place === 'below' ? 'Price has fallen through the Smart Money Zone.' : `Price is ${(100 * (row.price / row.smartTop - 1)).toFixed(1)}% above the Smart Money Zone.`;
  const parts = [cycleBadge(row.weekly, 'week').text, cycleBadge(row.daily, 'day').text];
  const on = parts.map(t => t === 'Low range' || t === 'Overdue');
  const cycle = on[0] && on[1] ? 'A weekly and a daily low are both due.' : on[0] ? 'A weekly low is due.' : on[1] ? 'A daily low is due.' : 'No cycle low is due yet.';
  return `${zone} ${cycle}`;
}

export function ZonePanel({ row, onClose, onAnalyze }: { row: ZoneListRow; onClose: () => void; onAnalyze: (ticker: string) => void }) {
  const [data, setData] = useState<ZoneDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    fetchZoneDetail(row.symbol, stop.signal)
      .then(d => { setData(d); setError(null); })
      .catch(err => { if (!stop.signal.aborted) setError(err instanceof Error ? err.message : 'Failed to load the chart'); });
    return () => stop.abort();
  }, [row.symbol]);

  const price = (n: number) => fmtLocal(row.symbol, n);
  const away = (level: number) => fmtSignedPct((level / row.price - 1) * 100);
  const tone = tierTone(row.tier);
  const levels: { name: string; value: string; away: string }[] = [
    { name: '2X line', value: price(row.x2), away: away(row.x2) },
    { name: '3X line', value: price(row.x3), away: away(row.x3) },
    { name: '4X line', value: price(row.x4), away: away(row.x4) },
    { name: 'Smart Money Zone', value: `${price(row.smartBottom)} to ${price(row.smartTop)}`, away: away(row.smartTop) },
  ];
  return (
    <section aria-label={`Zones and cycles for ${row.symbol}`} style={{ background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 14, padding: '18px 20px', boxShadow: C.s1 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: '18px', fontWeight: 600, color: C.ink }}>{row.symbol}</span>
        <span className="tnum" style={{ fontSize: '14px', color: C.inkSec }}>{price(row.price)}</span>
        <span style={{ fontSize: '11px', fontWeight: 600, padding: '3px 10px', borderRadius: 9999, color: tone.color, background: tone.bg, border: `1px solid ${tone.border}` }}>{row.verdict}</span>
        <button type="button" onClick={() => onAnalyze(row.symbol)} style={{ ...link, marginLeft: 'auto' }}>Open in Dashboard</button>
        <button type="button" onClick={onClose} aria-label="Close the details" style={{ ...link, color: C.inkMute, padding: 2, display: 'flex' }}><X size={16} /></button>
      </div>
      <p style={{ fontSize: '13px', color: C.inkSec, lineHeight: 1.5, margin: '0 0 14px' }}>{summary(row)}</p>
      {error && <p role="alert" style={{ fontSize: '13px', color: C.bear }}>{error}</p>}
      {data ? <ZoneChart data={data} /> : !error && <div style={{ height: 230, display: 'grid', placeItems: 'center', color: C.inkMute, fontSize: '13px' }}>Loading the chart...</div>}
      <p style={{ fontSize: '12px', color: C.inkMute, lineHeight: 1.5, margin: '6px 0 16px' }}>Shaded: Smart Money Zone. Dashed: 4X line. Green dots: weekly cycle lows; the newest can still move.</p>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 18 }}>
        <thead><tr><th style={{ ...small, fontSize: '10px', textAlign: 'left', padding: '4px 0 6px' }}>Buy level</th><th style={{ ...small, fontSize: '10px', textAlign: 'right' }}>Price</th><th style={{ ...small, fontSize: '10px', textAlign: 'right' }}>From here</th></tr></thead>
        <tbody>
          {levels.map(l => (
            <tr key={l.name}>
              <td style={{ ...td, textAlign: 'left', color: C.inkSec }}>{l.name}</td>
              <td className="tnum" style={td}>{l.value}</td>
              <td className="tnum" style={td}>{l.away}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <CycleTable row={row} />
    </section>
  );
}
