import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { C } from '../lib/colors';
import { fetchRules, saveRuleTickers } from '../lib/api';
import { fmtDay, fmtMonth, fmtPrice, fmtSignedPct, fmtStage, parseTickerInput, regimeTone, stageTone, tierTone, type Tone } from '../lib/rules';
import { supabase } from '../lib/supabase';
import type { RegimeReport, RegimeRow, RulesResponse, StageReport } from '../types/rules';
import { InfoTip } from './InfoTip';

const label = { fontSize: '11px', letterSpacing: '0.08em', fontWeight: 600, color: C.inkMute, textTransform: 'uppercase' as const };
const head = { ...label, fontSize: '10px', textAlign: 'left' as const, padding: '8px 10px', borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap' as const };
const cell = { padding: '9px 10px', borderBottom: `1px solid ${C.border}`, fontSize: '13px', color: C.inkSec, whiteSpace: 'nowrap' as const };
const token = async () => (supabase ? (await supabase.auth.getSession()).data.session?.access_token ?? null : null);

function Card({ title, tip, children }: { title: string; tip?: string; children: ReactNode }) {
  return (
    <div style={{ background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 14, padding: '18px 20px', boxShadow: C.s1 }}>
      <div style={{ ...label, marginBottom: 14 }}>{title}{tip && <InfoTip tip={tip} />}</div>
      {children}
    </div>
  );
}

function Badge({ text, tone }: { text: string; tone: Tone }) {
  return (
    <span style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em', padding: '3px 10px', borderRadius: 9999, color: tone.color, background: tone.bg, border: `1px solid ${tone.border}` }}>
      {text}
    </span>
  );
}

function Line({ name, value, tip }: { name: string; value: ReactNode; tip?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 0', borderTop: `1px solid ${C.border}`, fontSize: '13px' }}>
      <span style={{ color: C.inkMute }}>{name}{tip && <InfoTip tip={tip} />}</span>
      <span className="tnum" style={{ color: C.ink, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function trendText(r: RegimeRow | null) {
  if (!r || r.sma == null) return '-';
  return `${r.close.toLocaleString(undefined, { maximumFractionDigits: 0 })} vs ${r.sma.toLocaleString(undefined, { maximumFractionDigits: 0 })} (${fmtSignedPct((r.close / r.sma - 1) * 100)})`;
}

const STAGE_TIP = 'Weinstein weekly stage, info only: 30-week average of weekly closes. Stage 2 = close above a rising average, Stage 4 = below a falling one; a flat average reads Stage 1 after a decline (base) and Stage 3 after an advance (top). Not part of the rule: as a sell signal it trailed Bear Market Radar (more trades, later exits; study 2026-11-29). Stage 4 weeks have had twice the usual chance of a further 15%+ drop within a year.';

function StageLines({ s }: { s: StageReport }) {
  const c = s.confirmed;
  const p = s.provisional;
  return (
    <>
      <Line
        name="Weinstein stage (weekly)"
        tip={STAGE_TIP}
        value={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <Badge text={fmtStage(c?.stage)} tone={stageTone(c?.stage)} />
            {c?.stage != null && <span style={{ color: C.inkMute }}>since {fmtDay(s.since)} ({s.weeks} wk)</span>}
            {p?.stage != null && p.stage !== c?.stage && <span style={{ color: C.inkMute }}>this week: Stage {p.stage}</span>}
          </span>
        }
      />
      <Line
        name="Close vs 30-week average"
        value={c?.ma != null ? `${c.close.toLocaleString(undefined, { maximumFractionDigits: 0 })} vs ${c.ma.toLocaleString(undefined, { maximumFractionDigits: 0 })} (${fmtSignedPct((c.close / c.ma - 1) * 100)}), slope ${fmtSignedPct(c.slopePct, 2)} / 5 wk` : '-'}
        tip={c ? `Week ending ${fmtDay(c.lastDate)}. Slope inside ±0.5% over 5 weeks counts as flat.` : undefined}
      />
    </>
  );
}

const TICKER_STAGE_TIP = 'Weinstein weekly stage of the ticker, info only (30-week average of weekly closes). In the 2026-11-29 study, DCA fills made in Stage 4 did as well as the rest over 24 months, and waiting for the stock to leave Stage 4 cost about 7% a fill, so the limit lines stand whatever the stage.';

function stageTitle(s: StageReport | undefined): string | undefined {
  const c = s?.confirmed;
  if (!s || c?.ma == null) return undefined;
  const parts = [`Week ending ${fmtDay(c.lastDate)}`, `close ${fmtPrice(c.close)} vs 30-week average ${fmtPrice(c.ma)} (${fmtSignedPct((c.close / c.ma - 1) * 100)})`, `slope ${fmtSignedPct(c.slopePct, 2)} / 5 wk`];
  if (s.provisional?.stage != null && s.provisional.stage !== c.stage) parts.push(`this week so far: Stage ${s.provisional.stage}`);
  return parts.join(' · ');
}

function RegimeCard({ r }: { r: RegimeReport }) {
  const live = r.provisional ?? r.confirmed;
  return (
    <Card
      title={r.index}
      tip="Bear Market Radar: BEAR after 2 month-ends in a row below the 10-month average while unemployment is above its 12-month average or the 10y-3m curve was inverted in the last 24 months. It clears only on a month-end at or above the average, even if the economy check clears first."
    >
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 12 }}>
        <div>
          <div style={{ ...label, fontSize: '10px', marginBottom: 5 }}>Last month-end ({fmtMonth(r.confirmed?.month)})</div>
          <Badge text={r.confirmed?.state ?? 'NO DATA'} tone={regimeTone(r.confirmed?.state)} />
        </div>
        {r.provisional && (
          <div>
            <div style={{ ...label, fontSize: '10px', marginBottom: 5 }}>If {fmtMonth(r.provisional.month)} closed today</div>
            <Badge text={r.provisional.state} tone={regimeTone(r.provisional.state)} />
          </div>
        )}
      </div>
      <Line name="Close vs 10-month average" value={trendText(live)} />
      <Line
        name="Unemployment vs 12-month avg"
        value={live?.unemployment != null && live.unemploymentAvg != null ? `${live.unemployment.toFixed(1)}% vs ${live.unemploymentAvg.toFixed(2)}%` : '-'}
        tip="The month's decision uses the previous month's rate (BLS publishes it early in the month)."
      />
      <Line name="10y - 3m curve" value={live?.curve != null ? `${live.curve.toFixed(2)} pts` : '-'} tip="US Treasury 10-year minus 3-month yield on the last day of the month (latest day for the current month). Below 0 = inverted." />
      <Line name="Last inverted" value={r.lastInversion ? `${fmtMonth(r.lastInversion)}${live?.invertedRecently ? ' (within 24 months)' : ''}` : 'none in data'} />
      <Line name="Economy weak" value={live ? (live.economyWeak ? 'yes' : 'no') : '-'} />
      {r.stage && <StageLines s={r.stage} />}
      <div style={{ display: 'flex', gap: 3, marginTop: 12, flexWrap: 'wrap' }} aria-label="Last 24 months">
        {r.history.map(h => {
          const tone = regimeTone(h.state);
          return <span key={h.month} title={`${fmtMonth(h.month)}: ${h.state}`} style={{ width: 12, height: 12, borderRadius: 3, background: tone.color, opacity: h.state === 'NORMAL' ? 0.45 : 1 }} />;
        })}
      </div>
      <div style={{ fontSize: '11px', color: C.inkMute, marginTop: 6 }}>Last 24 months, oldest first</div>
    </Card>
  );
}

export function RulesView({ canEdit, onAnalyze }: { canEdit: boolean; onAnalyze: (ticker: string) => void }) {
  const [data, setData] = useState<RulesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchRules());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load rules');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      setData(await saveRuleTickers(parseTickerInput(draft), await token()));
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 600, color: C.ink, margin: 0, letterSpacing: '-0.02em' }}>Rules</h2>
          <p style={{ fontSize: '13px', color: C.inkMute, marginTop: 3, marginBottom: 0 }}>
            Bear Market Radar, the bear-market top-up and DCA Zones on free data{data ? ` · ${new Date(data.asOf).toLocaleString()}` : ''}
          </p>
        </div>
        <button
          onClick={() => { void load(); }}
          disabled={loading}
          style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 9999, padding: '7px 14px', fontSize: '12px', color: C.inkMute, cursor: loading ? 'default' : 'pointer' }}
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div style={{ background: C.bearBg, border: `1px solid ${C.bearBorder}`, borderRadius: 10, padding: '10px 14px', color: C.bear, fontSize: '13px', marginBottom: 16 }}>{error}</div>
      )}
      {loading && !data && <div style={{ padding: '40px 0', textAlign: 'center', color: C.inkMute, fontSize: '13px' }}>Checking the rules...</div>}

      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card title="What the rules say now" tip="Confirmed regime changes act at a month-end close. A 'would turn' line is a heads-up for the coming month-end. Orders are yours to place.">
            <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {data.actions.map(a => <li key={a} style={{ fontSize: '13px', color: C.ink, lineHeight: 1.5 }}>{a}</li>)}
            </ul>
          </Card>

          <div className="collector-grid">
            {data.regimes.map(r => <RegimeCard key={r.symbol} r={r} />)}
          </div>

          <Card
            title="Bear-market top-up"
            tip="Extra 1/6 of a stock's allocation at the next open after a close at or below its 2X line while the S&P 500 closes 20%+ below its 52-week high; at most once every 21 trading days."
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <Badge text={data.topUp.active ? 'ON' : 'OFF'} tone={data.topUp.active ? regimeTone('NORMAL') : regimeTone('NO_DATA')} />
              <span className="tnum" style={{ fontSize: '13px', color: C.inkSec }}>
                {data.topUp.index} {fmtSignedPct(data.topUp.drawdownPct)} from its 52-week high (needs -{data.topUp.thresholdPct}%)
              </span>
            </div>
          </Card>

          <Card
            title="DCA Zones (this month)"
            tip="Verdict = the deeper of the trend score (price vs 12-month EMA, in 6-month ATR %) and the Fib thirds of the 24-month swing. 2X / 3X / 4X are this month's limit-order lines; trims come from the score only."
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <span style={{ fontSize: '12px', color: C.inkMute }}>Tickers: {data.tickerList.join(', ')}</span>
              {canEdit && !editing && (
                <button
                  onClick={() => { setDraft(data.tickerList.join(', ')); setEditing(true); }}
                  style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 9999, padding: '5px 12px', fontSize: '12px', color: C.inkMute, cursor: 'pointer' }}
                >
                  Edit tickers
                </button>
              )}
            </div>
            {editing && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <input
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  aria-label="Tickers"
                  placeholder="SPY, QQQ, AAPL"
                  style={{ flex: '1 1 260px', padding: '7px 10px', borderRadius: 8, border: `1px solid ${C.borderInput}`, background: C.canvas, color: C.ink, fontSize: '13px' }}
                />
                <button
                  onClick={() => { void save(); }}
                  disabled={saving}
                  style={{ background: C.primary, color: C.onPrimary, border: 'none', borderRadius: 9999, padding: '7px 16px', fontSize: '13px', fontWeight: 600, cursor: saving ? 'default' : 'pointer' }}
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
                <button
                  onClick={() => setEditing(false)}
                  style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 9999, padding: '7px 14px', fontSize: '12px', color: C.inkMute, cursor: 'pointer' }}
                >
                  Cancel
                </button>
              </div>
            )}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
                <thead>
                  <tr>
                    <th style={head}>Ticker</th>
                    <th style={{ ...head, textAlign: 'right' }}>Price</th>
                    <th style={head}>Verdict</th>
                    <th style={head}>Stage<InfoTip tip={TICKER_STAGE_TIP} /></th>
                    <th style={{ ...head, textAlign: 'right' }}>2X</th>
                    <th style={{ ...head, textAlign: 'right' }}>3X</th>
                    <th style={{ ...head, textAlign: 'right' }}>4X</th>
                    <th style={{ ...head, textAlign: 'right' }}>Light trim</th>
                    <th style={{ ...head, textAlign: 'right' }}>Strong trim</th>
                    <th style={{ ...head, textAlign: 'right' }}>vs 2X</th>
                    <th style={head}>Top-up</th>
                  </tr>
                </thead>
                <tbody>
                  {data.tickers.map(t => (
                    <tr key={t.symbol}>
                      <td style={cell}>
                        <button onClick={() => onAnalyze(t.symbol)} style={{ background: 'none', border: 'none', padding: 0, color: C.primary, fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>
                          {t.symbol}
                        </button>
                      </td>
                      <td className="tnum" style={{ ...cell, textAlign: 'right', color: C.ink }}>{fmtPrice(t.price)}</td>
                      <td style={cell} title={t.score != null ? `Score ${t.score.toFixed(2)}` : undefined}><Badge text={t.label} tone={tierTone(t.tier)} /></td>
                      <td style={cell} title={stageTitle(t.stage)}>
                        <Badge text={fmtStage(t.stage?.confirmed?.stage)} tone={stageTone(t.stage?.confirmed?.stage)} />
                        {t.stage?.confirmed?.stage != null && <span className="tnum" style={{ marginLeft: 6, fontSize: '11px', color: C.inkMute }}>{t.stage.weeks} wk</span>}
                      </td>
                      <td className="tnum" style={{ ...cell, textAlign: 'right' }}>{fmtPrice(t.lines?.x2)}</td>
                      <td className="tnum" style={{ ...cell, textAlign: 'right' }}>{fmtPrice(t.lines?.x3)}</td>
                      <td className="tnum" style={{ ...cell, textAlign: 'right' }}>{fmtPrice(t.lines?.x4)}</td>
                      <td className="tnum" style={{ ...cell, textAlign: 'right' }}>{fmtPrice(t.lines?.lightTrim)}</td>
                      <td className="tnum" style={{ ...cell, textAlign: 'right' }}>{fmtPrice(t.lines?.strongTrim)}</td>
                      <td className="tnum" style={{ ...cell, textAlign: 'right' }}>{fmtSignedPct(t.pctTo2x)}</td>
                      <td style={cell}>{t.topUpDue ? <Badge text="DUE" tone={regimeTone('NORMAL')} /> : <span style={{ color: C.inkMute }}>-</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div style={{ fontSize: '12px', color: C.inkMute, lineHeight: 1.6 }}>
            {data.notes.map(n => <div key={n}>{n}</div>)}
            <div>Not checked here: the Zweig breadth-thrust buy-back (needs daily NYSE breadth, which TradingView's Bear Market Radar reads) and which DCA tiers you already bought this cycle.</div>
            <div>Data: Yahoo Finance (indices, yields, prices) and the BLS unemployment rate. Refreshed every 30 minutes.</div>
          </div>
        </div>
      )}
    </div>
  );
}
