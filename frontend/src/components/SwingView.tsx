import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fetchSwing } from '../lib/api';
import { C } from '../lib/colors';
import { fmtDay, fmtPrice, fmtSignedPct } from '../lib/rules';
import { fmtR, loadPrefs, recordOf, ruleLevels, savePrefs, shown, sizeTrade, sortRows, STUDY, stateTone, type Show, type SortKey, type SwingPrefs } from '../lib/swing';
import type { SwingResponse, SwingRow } from '../types/swing';
import { InfoTip } from './InfoTip';
import { Segments, SwingPlanner } from './SwingPlanner';

const label = { fontSize: '11px', letterSpacing: '0.08em', fontWeight: 600, color: C.inkMute, textTransform: 'uppercase' as const };
const head = { ...label, fontSize: '10px', padding: '8px 10px', borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap' as const };
const cell = { padding: '9px 10px', borderBottom: `1px solid ${C.border}`, fontSize: '13px', color: C.inkSec, whiteSpace: 'nowrap' as const, textAlign: 'right' as const };
const card = { background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 14, padding: '18px 20px', boxShadow: C.s1 };
const STOP_TIP = 'The stop sits 4 average daily moves away. On a very jumpy stock that can be half the price, so this holds it closer and moves the target in with it.\n\nYour loss in dollars at the stop stays about the same, because a closer stop buys more shares. A closer stop is hit more often.';
const NARROW = '(max-width: 1240px)';

interface Column { key: string; name: string; sort?: SortKey; compact?: boolean; left?: boolean; tip?: string; ratio?: number; show: (r: SwingRow) => ReactNode }
type List = 'all' | 'mine';

function NumberField({ name, value, min, max, step, onChange, tip, width = 92 }: { name: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; tip?: string; width?: number }) {
  const [text, setText] = useState(String(value));
  const valid = (t: string) => t.trim() !== '' && Number(t) >= min && Number(t) <= max;
  const ok = valid(text);
  return (
    <div>
      <div style={{ fontSize: '12px', color: C.inkMute, marginBottom: 4 }}>{name}{tip && <InfoTip tip={tip} />}</div>
      <input
        className="tnum" type="number" aria-label={name} aria-invalid={!ok} min={min} max={max} step={step} value={text}
        onChange={e => { setText(e.target.value); if (valid(e.target.value)) onChange(Number(e.target.value)); }}
        onBlur={() => { if (!ok) setText(String(value)); }}
        style={{ width, boxSizing: 'border-box', padding: '6px 9px', borderRadius: 8, border: `1px solid ${ok ? C.borderInput : C.bear}`, background: C.canvas, color: C.ink, fontSize: '13px' }}
      />
    </div>
  );
}

export function SwingView({ watchlist, onAnalyze }: { watchlist: string[]; onAnalyze: (ticker: string) => void }) {
  const [prefs, setPrefs] = useState<SwingPrefs>(loadPrefs);
  const [data, setData] = useState<SwingResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean; ratio?: number }>({ key: 'mom12', desc: true });
  const [pin, setPin] = useState(true);
  const [show, setShow] = useState<Show>('all');
  const [list, setList] = useState<List>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const latest = useRef(0);

  useEffect(() => savePrefs(prefs), [prefs]);
  const update = (p: Partial<SwingPrefs>) => setPrefs(old => ({ ...old, ...p }));
  // A string key, because the watchlist prop is a new array on every render of App
  const extraKey = [...new Set([...prefs.added, ...watchlist].map(t => t.toUpperCase()))].join(',');
  const mine = useMemo(() => new Set(extraKey.split(',').filter(Boolean)), [extraKey]);

  const load = useCallback(async () => {
    const id = ++latest.current;
    setLoading(true);
    try {
      const next = await fetchSwing([...mine], prefs.maxStopPct);
      if (id !== latest.current) return;
      setData(next);
      setError(null);
    } catch (err) {
      if (id === latest.current) setError(err instanceof Error ? err.message : 'Failed to load the screener');
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [mine, prefs.maxStopPct]);
  useEffect(() => { void load(); }, [load]);

  const pick = (symbol: string) => {
    setPicked(symbol);
    if (window.matchMedia(NARROW).matches) setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const planTyped = () => {
    const t = typed.trim().toUpperCase();
    if (!/^[A-Z0-9.^=-]{1,12}$/.test(t)) return;
    if (!data?.rows.some(r => r.symbol === t) && !prefs.added.includes(t)) update({ added: [t, ...prefs.added].slice(0, 20) });
    pick(t);
    setTyped('');
  };

  const { compare } = prefs;
  const rr = !compare && data?.rule.rewardRisks.includes(prefs.rewardRisk) ? prefs.rewardRisk : 2;
  // The All view has one profit factor column per ratio and no win % or average trade to sort by
  const sortKey: SortKey = compare && (sort.key === 'winPct' || sort.key === 'avgR') ? 'mom12' : sort.key;
  const sortRatio = compare ? sort.ratio ?? 2 : rr;
  const open = picked !== null;
  const row = data?.rows.find(r => r.symbol === picked) ?? null;
  const levels = (r: SwingRow) => ruleLevels(r.price, r.atr, 'long', rr, data!.rule);
  const awayPct = (r: SwingRow, level: number) => fmtSignedPct((level / r.price - 1) * 100);

  const columns: Column[] = [
    {
      key: 'symbol', name: 'Stock', sort: 'symbol', compact: true, left: true,
      show: r => <button type="button" onClick={e => { e.stopPropagation(); pick(r.symbol); }} style={{ background: 'none', border: 'none', padding: 0, color: C.primary, fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>{r.symbol}</button>,
    },
    {
      key: 'state', name: 'Signal', sort: 'state', compact: true, left: true,
      tip: 'BUY: rising over 60 days, dipped below its 10-day average, and SPY above its 200-day average.\n\nWATCH: rising and starting to dip.\n\nBLOCKED: a buy, but SPY is below its 200-day average.\n\nWAIT: none of these.',
      show: r => {
        const t = stateTone(r.state);
        return <span style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em', padding: '3px 10px', borderRadius: 9999, color: t.color, background: t.bg, border: `1px solid ${t.border}` }}>{r.state}</span>;
      },
    },
    { key: 'price', name: 'Price', sort: 'price', compact: !compare, show: r => fmtPrice(r.price) },
    { key: 'stop', name: 'Stop', sort: 'stopPct', tip: '4 times the average daily move below the price, held to your widest stop. Sorts by how much the stock moves.', show: r => <span title={awayPct(r, levels(r).stop)}>{fmtPrice(levels(r).stop)}</span> },
    ...(compare ? [] : [{ key: 'target', name: 'Target', tip: 'The stop distance times the reward vs risk you chose.', show: (r: SwingRow) => <span title={awayPct(r, levels(r).target)}>{fmtPrice(levels(r).target)}</span> }]),
    { key: 'shares', name: 'Shares', tip: 'Whole shares that keep the loss at the stop within your risk per trade, and the position within your per-stock limit.', show: r => sizeTrade(prefs, r.price, r.price - levels(r).stop).shares.toLocaleString() },
    { key: 'mom12', name: '12-1 mo', sort: 'mom12', compact: !compare && show !== 'rising', tip: 'Price change over the past year, skipping the latest month. It came closest to beating a random order in the backtest, but not reliably.', show: r => fmtSignedPct(r.mom12, 0) },
    { key: 'mom6', name: '6 mo', sort: 'mom6', show: r => fmtSignedPct(r.mom6, 0) },
    { key: 'trend', name: 'Trend', sort: 'trend', compact: show === 'rising' && !compare, tip: '60-day rise compared with how much the stock normally moves. Above 1 counts as rising.', show: r => r.trend.toFixed(2) },
    { key: 'dip', name: 'Dip', sort: 'dip', compact: show === 'rising' && !compare, tip: 'How far the close is below its 10-day average, in standard deviations. Above 1 is a buy, above 0.5 is a watch. Negative means above the average.', show: r => r.dip.toFixed(2) },
    ...(compare ? data?.rule.rewardRisks.map((x): Column => ({
      key: `pf${x}`, name: `PF ${x}`, sort: 'profitFactor', ratio: x, compact: true,
      tip: `Profit factor with reward vs risk ${x}: money won divided by money lost on this stock's past signals (10 years, after costs).`,
      show: r => recordOf(r, x).profitFactor?.toFixed(2) ?? '-',
    })) ?? [] : [
    { key: 'pf', name: 'Profit factor', sort: 'profitFactor', compact: true, tip: "Money won divided by money lost on this stock's past signals (10 years, after costs). Higher is better, but in the backtest it said nothing about the next trade.", show: (r: SwingRow) => recordOf(r, rr).profitFactor?.toFixed(2) ?? '-' },
    {
      key: 'win', name: 'Win %', sort: 'winPct', compact: true,
      tip: 'Share of past signals on this stock that ended in profit, and how many there were. Sorting by it did no better than chance.',
      show: r => { const t = recordOf(r, rr); return <>{t.winPct !== null ? `${t.winPct.toFixed(0)}%` : '-'} <span style={{ color: C.inkMute, fontSize: '11px' }}>of {t.trades}</span></>; },
    },
    { key: 'avgR', name: 'Avg trade', sort: 'avgR', tip: 'Average past result after costs. 1 R is the money lost at the stop.', show: r => fmtR(recordOf(r, rr).avgR) },
    ] satisfies Column[]),
  ];
  const visible = open ? columns.filter(c => c.compact || (c.sort && c.sort === sortKey)) : columns;

  const rows = useMemo(() => {
    const kept = (data?.rows ?? []).filter(r => (list === 'all' || mine.has(r.symbol)) && shown(r, show, data!.rule.trendMin));
    return sortRows(kept, sortKey, sort.desc, sortRatio, pin);
  }, [data, list, show, sortKey, sort.desc, sortRatio, pin, mine]);
  const count = (s: SwingRow['state']) => data?.rows.filter(r => r.state === s).length ?? 0;
  const risingCount = data?.rows.filter(r => shown(r, 'rising', data.rule.trendMin)).length ?? 0;
  // Rising opens with the deepest dip first: those stocks are the closest to a buy signal
  const pickShow = (s: Show) => { setShow(s); if (s === 'rising') setSort({ key: 'dip', desc: true }); };
  const isSorted = (c: Column) => c.sort !== undefined && c.sort === sortKey && (c.ratio === undefined || c.ratio === sortRatio);
  const clickSort = (c: Column) => setSort({ key: c.sort!, ratio: c.ratio, desc: isSorted(c) ? !sort.desc : c.sort !== 'symbol' });

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <p style={{ fontSize: '13px', color: C.inkMute, margin: 0 }}>
          {data ? `Signals from the ${fmtDay(data.session)} close. Pick a stock to plan the trade.` : 'Large US stocks, checked on daily prices'}
        </p>
        <form onSubmit={e => { e.preventDefault(); planTyped(); }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input value={typed} onChange={e => setTyped(e.target.value)} aria-label="Plan another ticker" placeholder="Plan another ticker" style={{ width: 160, padding: '7px 12px', borderRadius: 9999, border: `1px solid ${C.borderInput}`, background: C.canvas, color: C.ink, fontSize: '13px' }} />
          <button type="submit" disabled={!typed.trim()} style={{ background: C.primary, color: C.onPrimary, border: 'none', borderRadius: 9999, padding: '7px 16px', fontSize: '13px', fontWeight: 600, cursor: typed.trim() ? 'pointer' : 'default', opacity: typed.trim() ? 1 : 0.5 }}>Plan</button>
          <button type="button" onClick={() => { void load(); }} disabled={loading} style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 9999, padding: '7px 14px', fontSize: '12px', color: C.inkMute, cursor: loading ? 'default' : 'pointer' }}>{loading ? 'Loading...' : 'Refresh'}</button>
        </form>
      </div>

      {error && <div role="alert" style={{ background: C.bearBg, border: `1px solid ${C.bearBorder}`, borderRadius: 10, padding: '10px 14px', color: C.bear, fontSize: '13px', marginBottom: 16 }}>{error}</div>}
      {loading && !data && <div style={{ padding: '40px 0', textAlign: 'center', color: C.inkMute, fontSize: '13px' }}>Loading 10 years of prices for about 120 stocks. The first load takes several seconds.</div>}

      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!data.market.ok && (
            <div style={{ background: C.warnBg, border: `1px solid ${C.warnBorder}`, borderRadius: 10, padding: '10px 14px', color: C.warn, fontSize: '13px', lineHeight: 1.5 }}>
              SPY closed at {fmtPrice(data.market.close)}, below its 200-day average of {fmtPrice(data.market.sma)}. The rule makes no new buys until it closes above.
            </div>
          )}

          <div style={{ ...card, padding: '14px 20px', display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div>
              <div style={{ fontSize: '12px', color: C.inkMute, marginBottom: 4 }}>Reward vs risk<InfoTip tip="How far the target is compared with the stop. 2 means the target is twice as far away as the stop. Below 1 the stop is further away than the target: more winners, but each loss costs more than a win makes.\n\nAll puts every ratio side by side." /></div>
              <Segments<number> label="Reward vs risk" value={compare ? 0 : rr} options={[...data.rule.rewardRisks.map(x => ({ id: x, text: String(x) })), { id: 0, text: 'All' }]} onChange={v => update(v === 0 ? { compare: true } : { compare: false, rewardRisk: v })} />
            </div>
            <div>
              <div style={{ fontSize: '12px', color: C.inkMute, marginBottom: 4 }}>Widest stop<InfoTip tip={STOP_TIP} /></div>
              <Segments<number> label="Widest stop" value={data.rule.maxStopPct} options={data.rule.maxStops.map(x => ({ id: x, text: x < 100 ? `${x}%` : 'No limit' }))} onChange={v => update({ maxStopPct: v })} />
            </div>
            <NumberField name="Account ($)" value={prefs.account} min={1} max={1e9} step={500} width={110} onChange={account => update({ account })} />
            <NumberField name="Risk per trade (%)" value={prefs.riskPct} min={0.1} max={10} step={0.1} onChange={riskPct => update({ riskPct })} tip="Share of the account you accept losing if the stop is hit." />
            <NumberField name="Most in one stock (%)" value={prefs.maxPct} min={1} max={100} step={5} onChange={maxPct => update({ maxPct })} tip="Caps the position. 20% leaves room for 5 stocks at once, as in the backtest." />
          </div>

          <div className={`swing-grid${open ? ' open' : ''}`}>
            <div style={{ ...card, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <Segments<Show> label="Signals to show" value={show} options={[{ id: 'all', text: 'All' }, { id: 'rising', text: `Rising (${risingCount})` }, { id: 'watch', text: `Buy and watch (${count('BUY') + count('WATCH')})` }, { id: 'buy', text: `Buy (${count('BUY')})` }]} onChange={pickShow} />
                <Segments<List> label="Stocks to show" value={list} options={[{ id: 'all', text: 'All stocks' }, { id: 'mine', text: 'My stocks' }]} onChange={setList} />
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '12px', color: C.inkMute, cursor: 'pointer' }}>
                  <input type="checkbox" checked={pin} onChange={e => setPin(e.target.checked)} /> Signals on top
                </label>
              </div>
              {show === 'rising' && (
                <p style={{ fontSize: '12px', color: C.inkMute, lineHeight: 1.5, margin: '0 0 8px' }}>
                  Stocks rising over 60 days, closest to a buy first. A dip above 0.5 is a WATCH, above 1 a BUY. Below 0 the stock is still above its 10-day average.
                </p>
              )}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {visible.map(c => {
                        const on = isSorted(c);
                        return (
                          <th key={c.key} aria-sort={on ? (sort.desc ? 'descending' : 'ascending') : undefined} style={{ ...head, textAlign: c.left ? 'left' : 'right' }}>
                            {c.sort ? (
                              <button type="button" onClick={() => clickSort(c)} style={{ font: 'inherit', letterSpacing: 'inherit', textTransform: 'inherit', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: on ? C.primary : C.inkMute }}>
                                {c.name}{on ? (sort.desc ? ' ↓' : ' ↑') : ''}
                              </button>
                            ) : c.name}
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
              {rows.length === 0 && (
                <div style={{ padding: '24px 0', textAlign: 'center', color: C.inkMute, fontSize: '13px' }}>
                  {list === 'mine' && mine.size === 0 ? 'Your watchlist is empty. Add stocks in the sidebar, or type one above.' : 'No stock matches. Days without a buy signal are normal.'}
                </div>
              )}
              {data.missing.length > 0 && <div style={{ fontSize: '12px', color: C.inkMute, marginTop: 10 }}>No usable price history for {data.missing.join(', ')}.</div>}
            </div>

            {open && (
              <div className="swing-planner" ref={panel}>
                {row ? (
                  <SwingPlanner key={`${row.symbol}-${rr}-${data.rule.maxStopPct}`} row={row} data={data} rewardRisk={rr} compare={compare} money={prefs} onClose={() => setPicked(null)} onAnalyze={onAnalyze} />
                ) : (
                  <div style={{ ...card, fontSize: '13px', color: C.inkSec, lineHeight: 1.5 }}>
                    {loading ? `Loading ${picked}...` : `No usable price history for ${picked}. It needs about a year of daily prices on Yahoo Finance.`}
                    {!loading && (
                      <button type="button" onClick={() => { update({ added: prefs.added.filter(t => t !== picked) }); setPicked(null); }} style={{ display: 'block', marginTop: 10, background: 'none', border: 'none', padding: 0, color: C.primary, fontSize: '13px', cursor: 'pointer' }}>
                        Close
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={card}>
            <div style={{ ...label, marginBottom: 8 }}>What the backtest says</div>
            <p style={{ fontSize: '13px', color: C.inkSec, lineHeight: 1.6, margin: '0 0 12px', maxWidth: 760 }}>
              A further target made more per trade, but the account grew about the same, because each trade ties up money for longer. Holding the whole list made more than every plan below, with deeper falls (35 to 59%, against 19 to 30%).
            </p>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
                <thead>
                  <tr>
                    <th style={{ ...head, textAlign: 'left' }}>Reward vs risk</th>
                    <th style={{ ...head, textAlign: 'right' }}>Target hit<InfoTip tip="Today's large caps, 2018-2026. The rest hit the stop or were sold after 40 days." /></th>
                    <th style={{ ...head, textAlign: 'right' }}>Avg trade<InfoTip tip="Today's large caps, 2018-2026, after costs. 1 R is the money lost at the stop." /></th>
                    <th style={{ ...head, textAlign: 'right' }}>Today's list 2006-17</th>
                    <th style={{ ...head, textAlign: 'right' }}>Today's list 2018-26</th>
                    <th style={{ ...head, textAlign: 'right' }}>2006 list 2006-17<InfoTip tip="Companies that were already big in 2006. Trust these two columns more: today's list was picked knowing who did well." /></th>
                    <th style={{ ...head, textAlign: 'right' }}>2006 list 2018-26</th>
                  </tr>
                </thead>
                <tbody>
                  {STUDY.map(s => (
                    <tr key={s.plan} style={!compare && Number(s.plan) === rr ? { background: C.primaryBg } : undefined}>
                      <td style={{ ...cell, textAlign: 'left' }}>{s.plan}</td>
                      <td className="tnum" style={cell}>{s.hit !== null ? `${s.hit}%` : '-'}</td>
                      <td className="tnum" style={cell}>{fmtR(s.avgR)}</td>
                      {s.cagr.map((x, i) => <td key={i} className="tnum" style={cell}>{x.toFixed(1)}%</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: '13px', color: C.inkSec, lineHeight: 1.6, margin: '12px 0 0', maxWidth: 760 }}>
              Widest stop: holding stops to 25% or 20% left account growth about the same, since few signals on large companies need a wider one. On the jumpiest stocks a limit is hit more often and the average trade makes less. A closer stop for every stock (2 average daily moves instead of 4) grew less in all 8 tests.
            </p>
            <p style={{ fontSize: '12px', color: C.inkMute, lineHeight: 1.6, margin: '10px 0 0' }}>
              List columns show growth per year (CAGR) before tax with 5 stocks at once. The table has no widest stop. Past results, not a forecast. This page does not track open trades. Prices: Yahoo Finance.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
