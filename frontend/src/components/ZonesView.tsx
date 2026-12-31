import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fetchZones } from '../lib/api';
import { C } from '../lib/colors';
import { fmtMoneyOrDash } from '../lib/fundamentals';
import { fmtSignedPct, tierTone, type Tone } from '../lib/rules';
import { loadPrefs } from '../lib/swing';
import { cycleBadge, fmtLocal, inRange, ofSize, onList, searchTickers, sortZones, zonePlace, type CapSize, type Range, type ZoneSort } from '../lib/zones';
import type { CycleNow, ListId, ZoneListRow, ZonesResponse } from '../types/zones';
import { InfoTip } from './InfoTip';
import { Segments } from './SwingPlanner';
import { ZonePanel } from './ZonePanel';

const head = { fontSize: '10px', letterSpacing: '0.08em', fontWeight: 600, color: C.inkMute, textTransform: 'uppercase' as const, padding: '8px 6px', borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap' as const };
const cell = { padding: '9px 6px', borderBottom: `1px solid ${C.border}`, fontSize: '13px', color: C.inkSec, whiteSpace: 'nowrap' as const };
const card = { background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 14, padding: '18px 20px', boxShadow: C.s1 };
const NARROW = '(max-width: 1240px)';

const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span style={{ fontSize: '11px', fontWeight: 600, padding: '3px 10px', borderRadius: 9999, color: tone.color, background: tone.bg, border: `1px solid ${tone.border}` }}>{children}</span>
);

function Cycle({ c, unit }: { c: CycleNow | null; unit: 'week' | 'day' }) {
  const badge = cycleBadge(c, unit);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <Pill tone={badge.tone}>{badge.text}</Pill>
      {c && <span className="tnum" style={{ fontSize: '11px', color: C.inkMute }}>{unit === 'week' ? 'W' : 'D'}{c.age} of {c.from}-{c.to}</span>}
    </span>
  );
}

interface Column { key: string; name: string; sort: ZoneSort; compact?: boolean; left?: boolean; tip?: string; show: (r: ZoneListRow) => ReactNode }

const CYCLE_TIP = "Low range: the cycle is old enough for its next low, judged by this stock's own past cycles.\n\nOverdue: past that range without a confirmed low. Neither good nor bad by itself: in past data these stocks did about as well as the others, with somewhat more big falls.\n\nW23 of 15-29: week 23 now, next low likely in weeks 15 to 29.\n\nA map, not a buy signal.";

export function ZonesView({ watchlist, onAnalyze }: { watchlist: string[]; onAnalyze: (ticker: string) => void }) {
  const [added] = useState(() => loadPrefs().added);
  const [data, setData] = useState<ZonesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<{ key: ZoneSort; desc: boolean }>({ key: 'distPct', desc: false });
  const [range, setRange] = useState<Range>('all');
  const [list, setList] = useState<ListId | 'all'>('all');
  const [size, setSize] = useState<CapSize>('any');
  const [search, setSearch] = useState('');
  const [looked, setLooked] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const latest = useRef(0);

  // A string key, because the watchlist prop is a new array on every render of App
  const extraKey = [...new Set([...looked, ...added, ...watchlist].map(t => t.toUpperCase()))].join(',');
  const load = useCallback(async () => {
    const id = ++latest.current;
    setLoading(true);
    try {
      const next = await fetchZones(extraKey);
      if (id !== latest.current) return;
      setData(next);
      setError(null);
    } catch (err) {
      if (id === latest.current) setError(err instanceof Error ? err.message : 'Failed to load the table');
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [extraKey]);
  useEffect(() => { void load(); }, [load]);

  const pick = (symbol: string) => {
    setPicked(symbol);
    if (window.matchMedia(NARROW).matches) setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const typed = search.trim().toUpperCase();
  // Enter opens the best match, or loads a stock that is on none of the lists
  const submitSearch = () => {
    const best = searchTickers(data?.rows ?? [], typed)[0];
    if (!typed) return;
    if (best) pick(best.symbol);
    else if (/^[A-Z0-9.^=-]{1,12}$/.test(typed)) { setLooked(old => [typed, ...old.filter(t => t !== typed)].slice(0, 20)); pick(typed); }
  };

  const columns: Column[] = [
    { key: 'symbol', name: 'Stock', sort: 'symbol', compact: true, left: true, show: r => <button type="button" onClick={e => { e.stopPropagation(); pick(r.symbol); }} style={{ background: 'none', border: 'none', padding: 0, color: C.primary, fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>{r.symbol}</button> },
    { key: 'price', name: 'Price', sort: 'price', show: r => fmtLocal(r.symbol, r.price) },
    { key: 'cap', name: 'Market cap', sort: 'marketCap', tip: 'Newest share count times the price, in US dollars. Can be off by a few percent when a company has just issued shares.', show: r => fmtMoneyOrDash(r.marketCap) },
    { key: 'tier', name: 'DCA', sort: 'tier', left: true, tip: "This month's DCA Zones verdict, from 1X (hold) to 4X (strongest buy), or a trim.", show: r => <Pill tone={tierTone(r.tier)}>{r.tier > 0 ? `${r.tier}X` : r.verdict}</Pill> },
    { key: 'x4', name: '4X line', sort: 'x4', tip: "This month's order price for the 4X tier. Sorts by how far the price is above it.", show: r => fmtLocal(r.symbol, r.x4) },
    { key: 'smart', name: 'Smart Money Zone', sort: 'smartTop', tip: '0.70 to 0.76 retracement of the swing from the 24-month low to the high since. Sorts by how far the price is above its top.', show: r => `${fmtLocal(r.symbol, r.smartBottom)} - ${fmtLocal(r.symbol, r.smartTop)}` },
    {
      key: 'dist', name: 'To lower zone', sort: 'distPct', compact: true,
      tip: 'How far the price is above the lower of the 4X line and the top of the Smart Money Zone. Negative means it is already below that level.\n\nThe lower one is the Smart Money Zone for nearly every stock.',
      show: r => <span title={`${r.targetIs === '4x' ? '4X line' : 'Smart Money Zone'} at ${fmtLocal(r.symbol, r.target)}${zonePlace(r) === 'below' ? '; price is below the whole zone' : ''}`} style={{ color: r.distPct <= 0 ? C.bull : C.inkSec, fontWeight: r.distPct <= 0 ? 600 : 400 }}>{fmtSignedPct(r.distPct)}</span>,
    },
    { key: 'weekly', name: 'Weekly cycle', sort: 'weekly', compact: true, left: true, tip: CYCLE_TIP, show: r => <Cycle c={r.weekly} unit="week" /> },
    { key: 'daily', name: 'Daily cycle', sort: 'daily', compact: true, left: true, tip: CYCLE_TIP.replace('W23 of 15-29: week 23 now, next low likely in weeks 15 to 29.', 'D35 of 30-43: day 35 now, next low likely on days 30 to 43.'), show: r => <Cycle c={r.daily} unit="day" /> },
  ];
  const open = picked !== null;
  const visible = open ? columns.filter(c => c.compact || c.sort === sort.key) : columns;
  const listed = useMemo(() => (data?.rows ?? []).filter(r => onList(r, list) && ofSize(r, size)), [data, list, size]);
  // A search looks through every stock, whatever filters are on
  const rows = useMemo(() => {
    if (typed) return searchTickers(sortZones(data?.rows ?? [], sort.key, sort.desc), typed);
    return sortZones(listed.filter(r => inRange(r, range)), sort.key, sort.desc);
  }, [data, listed, range, sort, typed]);
  const count = (x: Range) => listed.filter(r => inRange(r, x)).length;
  const row = data?.rows.find(r => r.symbol === picked) ?? null;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <p style={{ fontSize: '13px', color: C.inkMute, margin: 0 }}>Stocks furthest below their deepest buy zone come first, then the closest ones above it. Pick one to see its levels and cycles.</p>
        <form role="search" onSubmit={e => { e.preventDefault(); submitSearch(); }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Find a ticker" placeholder="Find a ticker" style={{ width: 160, padding: '7px 12px', borderRadius: 9999, border: `1px solid ${C.borderInput}`, background: C.canvas, color: C.ink, fontSize: '13px' }} />
          <button type="button" onClick={() => { void load(); }} disabled={loading} style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 9999, padding: '7px 14px', fontSize: '12px', color: C.inkMute, cursor: loading ? 'default' : 'pointer' }}>{loading ? 'Loading...' : 'Refresh'}</button>
        </form>
      </div>

      {error && <div role="alert" style={{ background: C.bearBg, border: `1px solid ${C.bearBorder}`, borderRadius: 10, padding: '10px 14px', color: C.bear, fontSize: '13px', marginBottom: 16 }}>{error}</div>}
      {data?.note && <div style={{ background: C.warnBg, border: `1px solid ${C.warnBorder}`, borderRadius: 10, padding: '10px 14px', color: C.warn, fontSize: '13px', marginBottom: 16 }}>{data.note}</div>}
      {loading && !data && <div style={{ padding: '40px 0', textAlign: 'center', color: C.inkMute, fontSize: '13px' }}>Loading 10 years of prices for about 250 stocks. The first load takes about 15 seconds.</div>}

      {data && (
        <div className={`swing-grid${open ? ' open' : ''}`}>
          <div style={{ ...card, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <Segments<Range> label="Cycle low range" value={range} options={[{ id: 'all', text: `All (${count('all')})` }, { id: 'weekly', text: `Weekly low range (${count('weekly')})` }, { id: 'daily', text: `Daily low range (${count('daily')})` }, { id: 'both', text: `Both (${count('both')})` }]} onChange={setRange} />
              <Segments<ListId | 'all'> label="Stock list" value={list} options={[{ id: 'all', text: 'All lists' }, { id: 'swing', text: 'Swing Planner' }, { id: 'moat', text: 'moat-finder' }, { id: 'mine', text: 'My stocks' }]} onChange={setList} />
              <Segments<CapSize> label="Market cap" value={size} options={[{ id: 'any', text: 'Any size' }, { id: 'large', text: 'Over $10B' }, { id: 'mid', text: '$2B to $10B' }, { id: 'small', text: 'Under $2B' }]} onChange={setSize} />
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {visible.map(c => {
                      const on = c.sort === sort.key;
                      return (
                        <th key={c.key} aria-sort={on ? (sort.desc ? 'descending' : 'ascending') : undefined} style={{ ...head, textAlign: c.left ? 'left' : 'right' }}>
                          <button type="button" onClick={() => setSort({ key: c.sort, desc: on ? !sort.desc : c.sort === 'tier' || c.sort === 'price' || c.sort === 'marketCap' })} style={{ font: 'inherit', letterSpacing: 'inherit', textTransform: 'inherit', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: on ? C.primary : C.inkMute }}>
                            {c.name}{on ? (sort.desc ? ' ↓' : ' ↑') : ''}
                          </button>
                          {c.tip && <InfoTip tip={c.tip} />}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.symbol} className="swing-row" onClick={() => pick(r.symbol)} style={picked === r.symbol ? { background: C.primaryBg } : undefined}>
                      {visible.map(c => <td key={c.key} className={c.left ? undefined : 'tnum'} style={{ ...cell, textAlign: c.left ? 'left' : 'right' }}>{c.show(r)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 0 && <div style={{ padding: '24px 0', textAlign: 'center', color: C.inkMute, fontSize: '13px' }}>{typed ? (data.missing.includes(typed) ? `No usable prices for ${typed}.` : `${typed} is on none of these lists. Press Enter to load it.`) : list === 'mine' && !extraKey ? 'Your watchlist is empty. Add stocks in the sidebar.' : 'No stock matches these filters.'}</div>}
            {data.missing.length > 0 && <div style={{ fontSize: '12px', color: C.inkMute, marginTop: 10, lineHeight: 1.5 }}>Left out, no price data or under 7 finished months: {data.missing.join(', ')}.</div>}
            <p style={{ fontSize: '12px', color: C.inkMute, lineHeight: 1.6, margin: '10px 0 0', maxWidth: 760 }}>
              A stock far below its zone has usually broken down, so the top of the list is not a ranking of the best buys. In the cycle study, buying these lows did no better than an average day. Prices: Yahoo Finance.
            </p>
          </div>
          {open && (
            <div className="swing-planner" ref={panel}>
              {row ? <ZonePanel key={row.symbol} row={row} onClose={() => setPicked(null)} onAnalyze={onAnalyze} /> : (
                <div style={{ ...card, fontSize: '13px', color: C.inkSec, lineHeight: 1.5 }}>
                  {loading ? `Loading ${picked}...` : `No levels for ${picked}. It needs 7 finished months of prices on Yahoo Finance.`}
                  {!loading && <button type="button" onClick={() => setPicked(null)} style={{ display: 'block', marginTop: 10, background: 'none', border: 'none', padding: 0, color: C.primary, fontSize: '13px', cursor: 'pointer' }}>Close</button>}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
