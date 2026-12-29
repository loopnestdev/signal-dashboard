import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { X } from 'lucide-react';
import { fetchSwingPlan } from '../lib/api';
import { C } from '../lib/colors';
import { fmtDay, fmtPrice } from '../lib/rules';
import { fmtR, fmtUsd, planMath, ruleLevels, sizeTrade, stateTone, stopDistance, type Money } from '../lib/swing';
import type { Direction, Odds, Sample, SwingPlanResponse, SwingResponse, SwingRow } from '../types/swing';
import { InfoTip } from './InfoTip';

const small = { fontSize: '11px', letterSpacing: '0.08em', fontWeight: 600, color: C.inkMute, textTransform: 'uppercase' as const };
const input = { width: '100%', boxSizing: 'border-box' as const, padding: '7px 9px', borderRadius: 8, border: `1px solid ${C.borderInput}`, background: C.canvas, color: C.ink, fontSize: '13px' };
const td = { padding: '7px 0 7px 12px', borderTop: `1px solid ${C.border}`, fontSize: '13px', color: C.ink, textAlign: 'right' as const };
const link = { background: 'none', border: 'none', color: C.primary, fontSize: '12px', cursor: 'pointer', padding: 0 };

export function Segments<T extends string | number>({ value, options, onChange, label }: { value: T; options: { id: T; text: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'inline-flex', border: `1px solid ${C.border}`, borderRadius: 9999, overflow: 'hidden' }}>
      {options.map(o => {
        const on = o.id === value;
        return (
          <button
            key={String(o.id)} type="button" aria-pressed={on} onClick={() => onChange(o.id)}
            style={{ border: 'none', background: on ? C.primaryBg : 'transparent', color: on ? C.primary : C.inkMute, fontWeight: on ? 600 : 500, fontSize: '12px', padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
          >
            {o.text}
          </button>
        );
      })}
    </div>
  );
}

function Field({ name, value, onChange, tip }: { name: string; value: string; onChange: (v: string) => void; tip?: string }) {
  return (
    <div>
      <div style={{ fontSize: '12px', color: C.inkMute, marginBottom: 4 }}>{name}{tip && <InfoTip tip={tip} />}</div>
      <input className="tnum" inputMode="decimal" aria-label={name} value={value} onChange={e => onChange(e.target.value)} style={input} />
    </div>
  );
}

function Tile({ name, value, sub, tone, tip }: { name: string; value: string; sub?: string; tone?: string; tip?: string }) {
  return (
    <div style={{ background: C.canvasSoft, borderRadius: 10, padding: '10px 12px' }}>
      <div style={{ fontSize: '12px', color: C.inkMute }}>{name}{tip && <InfoTip tip={tip} />}</div>
      <div className="tnum" style={{ fontSize: '18px', fontWeight: 500, color: tone ?? C.ink, marginTop: 2 }}>{value}</div>
      {sub && <div style={{ fontSize: '11px', color: C.inkMute, marginTop: 2, lineHeight: 1.4 }}>{sub}</div>}
    </div>
  );
}

function signalText(row: SwingRow, data: SwingResponse): string {
  if (row.state === 'BUY') return `Buy signal at the ${fmtDay(data.session)} close. The rule buys at the ${fmtDay(data.nextSession)} open.`;
  if (row.state === 'BLOCKED') return 'The stock gave a buy signal, but SPY is below its 200-day average, so the rule stays out.';
  if (row.state === 'WATCH') return 'Rising and starting to dip. A slightly deeper dip would make it a buy.';
  return 'No buy signal. This is a plan for a trade you choose yourself.';
}

function PlanChart({ plan, entry, stop, target }: { plan: SwingPlanResponse; entry: number; stop: number; target: number }) {
  const mark = (name: string, y: number, color: string) => (
    <ReferenceLine y={y} stroke={color} strokeWidth={1.5} ifOverflow="extendDomain" strokeDasharray={name === 'Entry' ? '4 3' : undefined} label={{ value: name, position: 'insideBottomLeft', fill: C.inkSec, fontSize: 11 }} />
  );
  return (
    <div role="img" aria-label={`${plan.symbol} daily closes for the last 6 months with entry ${fmtPrice(entry)}, stop ${fmtPrice(stop)} and target ${fmtPrice(target)}`}>
      <ResponsiveContainer width="100%" height={210}>
        <LineChart data={plan.chart} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={C.border} vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: C.inkMute }} tickLine={false} axisLine={{ stroke: C.border }} minTickGap={60} tickFormatter={(d: string) => fmtDay(d).replace(/,.*/, '')} />
          <YAxis orientation="right" width={48} domain={['auto', 'auto']} tick={{ fontSize: 11, fill: C.inkMute }} tickLine={false} axisLine={false} tickFormatter={(v: number) => v.toLocaleString('en-US', { maximumFractionDigits: target < 20 ? 2 : 0 })} />
          {plan.range && <ReferenceArea y1={plan.range.low} y2={plan.range.high} ifOverflow="extendDomain" fill={C.primary} fillOpacity={0.08} stroke="none" />}
          {mark('Target', target, C.bull)}
          {mark('Entry', entry, C.inkMute)}
          {mark('Stop', stop, C.bear)}
          <Tooltip
            cursor={{ stroke: C.inkMute, strokeWidth: 1 }}
            contentStyle={{ background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 12, color: C.ink }}
            labelStyle={{ color: C.inkMute }}
            itemStyle={{ color: C.ink }}
            labelFormatter={d => fmtDay(String(d))}
            formatter={v => [fmtPrice(Number(v)), 'Close']}
          />
          <Line dataKey="close" stroke={C.primary} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function OddsTable({ plan, bars, loss }: { plan: SwingPlanResponse; bars: number; loss: number }) {
  const pct = (o: Odds | null, k: 'targetPct' | 'stopPct' | 'timePct' | 'winPct') => (o ? `${o[k].toFixed(0)}%` : '-');
  const rows: { name: string; show: (o: Odds | null) => ReactNode; tip?: string }[] = [
    { name: 'Target first', show: o => pct(o, 'targetPct') },
    { name: 'Stop first', show: o => pct(o, 'stopPct') },
    { name: `Neither within ${bars} days`, show: o => pct(o, 'timePct'), tip: 'Neither level was reached, so the trade is sold at the next open, at a gain or a loss.' },
    { name: 'Ended in profit', show: o => pct(o, 'winPct'), tip: 'After trading costs, including trades sold at the day limit.' },
    { name: 'Average result', show: o => (o ? `${fmtR(o.avgR)}${loss > 0 ? ` (${fmtUsd(Math.round(o.avgR * loss) || 0)})` : ''}` : '-'), tip: 'R = the money you would lose at the stop. +0.20 R means the average trade made 20% of that amount, after costs. The dollar figure uses your position size.' },
    { name: 'Typical days held', show: o => (o ? o.medianBars.toFixed(0) : '-'), tip: 'Half of past trades were over by this many trading days.' },
    { name: 'Past starts counted', show: o => (o ? o.entries.toLocaleString() : '-'), tip: 'Starts overlap, so this is far fewer independent trades than it looks.' },
  ];
  const th = { ...small, fontSize: '10px', textAlign: 'right' as const, padding: '4px 0 6px' };
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th style={{ ...th, textAlign: 'left' }}>Past result</th>
          <th style={th}>{plan.symbol}</th>
          <th style={th}>All stocks<InfoTip tip="The same plan on about 120 large US stocks. Trust this column more: one stock's own past is a small sample. It still flatters, because today's large companies are the ones that did well." /></th>
        </tr>
      </thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.name}>
            <td style={{ ...td, paddingLeft: 0, textAlign: 'left', color: C.inkSec }}>{r.name}{r.tip && <InfoTip tip={r.tip} />}</td>
            <td className="tnum" style={td}>{r.show(plan.own)}</td>
            <td className="tnum" style={td}>{r.show(plan.all)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Every reward vs risk with the same entry and stop; clicking a row loads its target
function CompareTable({ plan, rewardRisk, onPick }: { plan: SwingPlanResponse; rewardRisk: number; onPick: (target: number) => void }) {
  const th = { ...small, fontSize: '10px', textAlign: 'right' as const, padding: '4px 0 6px' };
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ ...small, marginBottom: 6 }}>Every reward vs risk<InfoTip tip="Same entry and stop, only the target moves. Hit = share of past starts that reached the target before the stop. Averages are per trade after costs; 1 R is the money lost at the stop." /></div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: 'left' }}>Ratio</th>
            <th style={th}>Target</th>
            <th style={th}>Hit</th>
            <th style={th}>{plan.symbol}</th>
            <th style={th}>All stocks</th>
          </tr>
        </thead>
        <tbody>
          {(plan.compare ?? []).map(c => (
            <tr key={c.rewardRisk} style={Math.abs(c.rewardRisk - rewardRisk) < 0.01 ? { background: C.primaryBg } : undefined}>
              <td style={{ ...td, paddingLeft: 0, textAlign: 'left' }}>
                <button type="button" aria-label={`Use reward vs risk ${c.rewardRisk}`} onClick={() => onPick(c.target)} className="tnum" style={{ ...link, fontSize: '13px', fontWeight: 600, padding: '0 6px' }}>{c.rewardRisk}</button>
              </td>
              <td className="tnum" style={td}>{fmtPrice(c.target)}</td>
              <td className="tnum" style={td}>{c.own ? `${c.own.targetPct.toFixed(0)}%` : '-'}</td>
              <td className="tnum" style={td}>{fmtR(c.own?.avgR)}</td>
              <td className="tnum" style={td}>{fmtR(c.all?.avgR)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ fontSize: '12px', color: C.inkMute, lineHeight: 1.5, margin: '8px 0 0' }}>Pick a ratio to load its target. A further target wins less often but makes more per win, and holds your money longer.</p>
    </div>
  );
}

interface Props { row: SwingRow; data: SwingResponse; rewardRisk: number; compare: boolean; money: Money; onClose: () => void; onAnalyze: (ticker: string) => void }

export function SwingPlanner({ row, data, rewardRisk, compare, money, onClose, onAnalyze }: Props) {
  const startWith = (dir: Direction) => {
    const l = ruleLevels(row.price, row.atr, dir, rewardRisk, data.rule);
    return { dir, entry: String(l.entry), stop: String(l.stop), target: String(l.target), bars: String(data.rule.maxBars) };
  };
  const [form, setForm] = useState(() => startWith('long'));
  const [sample, setSample] = useState<Sample>(row.state === 'BUY' ? 'signal' : 'any');
  const [plan, setPlan] = useState<SwingPlanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  const levels = useMemo(() => ({ dir: form.dir, entry: Number(form.entry), stop: Number(form.stop), target: Number(form.target) }), [form.dir, form.entry, form.stop, form.target]);
  const { math, error: levelError } = planMath(levels);
  const bars = Number(form.bars);
  const barsOk = Number.isInteger(bars) && bars >= 5 && bars <= 120;
  const problem = levelError ?? (barsOk ? null : 'Days to wait must be a whole number from 5 to 120.');
  const used: Sample = form.dir === 'short' ? 'any' : sample;

  useEffect(() => {
    if (problem) { setBusy(false); return; }
    const stop = new AbortController();
    setBusy(true);
    const timer = setTimeout(() => {
      fetchSwingPlan({ symbol: row.symbol, ...levels, bars, sample: used, ...(compare ? { compare: 1 as const } : {}) }, stop.signal)
        .then(p => { setPlan(p); setError(null); setBusy(false); })
        .catch(err => {
          if (stop.signal.aborted) return;
          setPlan(null);
          setError(err instanceof Error ? err.message : 'Failed to load the past odds');
          setBusy(false);
        });
    }, 300);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [row.symbol, levels, bars, used, problem, compare]);

  const set = (k: 'entry' | 'stop' | 'target' | 'bars') => (v: string) => setForm(f => ({ ...f, [k]: v }));
  const size = math ? sizeTrade(money, levels.entry, math.risk) : null;
  const tone = stateTone(row.state);
  const poor = math !== null && math.rewardRisk < 1;
  const ruleStop = stopDistance(row.price, row.atr, data.rule);

  return (
    <section aria-label={`Plan for ${row.symbol}`} style={{ background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 14, padding: '18px 20px', boxShadow: C.s1 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <span style={{ fontSize: '18px', fontWeight: 600, color: C.ink }}>{row.symbol}</span>
        <span className="tnum" style={{ fontSize: '14px', color: C.inkSec }}>{fmtPrice(row.price)}</span>
        <span style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em', padding: '3px 10px', borderRadius: 9999, color: tone.color, background: tone.bg, border: `1px solid ${tone.border}` }}>{row.state}</span>
        <button type="button" onClick={() => onAnalyze(row.symbol)} style={{ ...link, marginLeft: 'auto' }}>Open in Dashboard</button>
        <button type="button" onClick={onClose} aria-label="Close the planner" style={{ ...link, color: C.inkMute, padding: 2, display: 'flex' }}><X size={16} /></button>
      </div>
      <p style={{ fontSize: '13px', color: C.inkSec, lineHeight: 1.5, margin: '0 0 14px' }}>{signalText(row, data)}</p>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <Segments<Direction> label="Direction" value={form.dir} options={[{ id: 'long', text: 'Buy' }, { id: 'short', text: 'Short' }]} onChange={d => setForm(startWith(d))} />
        <button type="button" onClick={() => setForm(startWith(form.dir))} style={link}>Reset levels</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
        <Field name="Entry" value={form.entry} onChange={set('entry')} />
        <Field name="Stop" value={form.stop} onChange={set('stop')} />
        <Field name="Target" value={form.target} onChange={set('target')} />
        <Field name="Days" value={form.bars} onChange={set('bars')} tip="Trading days to wait. If neither level is reached by then, sell at the next open." />
      </div>
      <p style={{ fontSize: '12px', color: C.inkMute, lineHeight: 1.5, margin: '8px 0 0' }}>
        {row.symbol} moves about {fmtPrice(row.atr)} a day ({((100 * row.atr) / row.price).toFixed(1)}%). The rule puts the stop {data.rule.stopAtr} of those away, {fmtPrice(ruleStop.wide)}
        {ruleStop.limited ? `, but your widest stop holds it to ${data.rule.maxStopPct}% (${fmtPrice(ruleStop.dist)}).` : '.'}
      </p>
      {form.dir === 'short' && <p style={{ fontSize: '12px', color: C.warn, lineHeight: 1.5, margin: '10px 0 0' }}>Shorts lost money as a portfolio in every later-years test of this rule.</p>}
      {problem && <p role="alert" style={{ fontSize: '13px', color: C.bear, margin: '10px 0 0' }}>{problem}</p>}

      {math && size && (
        <>
          {poor && rewardRisk >= 1 && (
            <p role="alert" style={{ background: C.warnBg, border: `1px solid ${C.warnBorder}`, color: C.warn, borderRadius: 10, padding: '9px 12px', fontSize: '13px', lineHeight: 1.5, margin: '12px 0 0' }}>
              This trade risks more than it can make. If you change it, move the target further away rather than the stop closer.
            </p>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, margin: '12px 0 16px' }}>
            <Tile name="Reward vs risk" value={math.rewardRisk.toFixed(2)} tone={poor ? C.warn : undefined} sub={`Needs ${math.breakEvenPct.toFixed(0)}% winners to break even`} tip="Possible gain per share divided by possible loss per share. Break-even assumes every trade ends at the stop or the target, before costs." />
            <Tile name="Shares" value={size.shares.toLocaleString()} sub={size.shares === 0 ? `One share is over your limits; they allow ${size.exact.toFixed(2)}` : `${fmtUsd(size.cost)}${size.capped ? `, held to ${money.maxPct}% of the account` : ''}`} />
            <Tile name="Loss at the stop" value={fmtUsd(-size.loss)} sub={`${((100 * math.risk) / levels.entry).toFixed(1)}% from entry; a gap can cost more`} />
            <Tile name="Gain at the target" value={fmtUsd(size.shares * math.reward)} sub={`${((100 * math.reward) / levels.entry).toFixed(1)}% from entry`} />
          </div>
        </>
      )}

      {error && <p role="alert" style={{ fontSize: '13px', color: C.bear }}>{error}</p>}
      {!plan && busy && <div style={{ padding: '30px 0', textAlign: 'center', color: C.inkMute, fontSize: '13px' }}>Checking past trades...</div>}
      {plan && math && (
        <div style={{ opacity: busy ? 0.55 : 1 }} aria-busy={busy}>
          <PlanChart plan={plan} entry={levels.entry} stop={levels.stop} target={levels.target} />
          {plan.range && (
            <p style={{ fontSize: '12px', color: C.inkSec, lineHeight: 1.5, margin: '6px 0 16px' }}>
              Likely range in {plan.rangeBars} trading days (shaded): <span className="tnum" style={{ color: C.ink }}>{fmtPrice(plan.range.low)} to {fmtPrice(plan.range.high)}</span>
              <InfoTip tip="8 in 10 past 10-day moves of this stock ended inside it, adjusted for how much it moves now. When checked on later years, 77% did." />
            </p>
          )}
          {plan.compare && <CompareTable plan={plan} rewardRisk={math.rewardRisk} onPick={t => set('target')(String(Math.round(t * 100) / 100))} />}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
            <span style={small}>Past odds of this plan</span>
            {form.dir === 'long' && <Segments<Sample> label="Which past days to count" value={sample} options={[{ id: 'signal', text: 'Buy signals' }, { id: 'any', text: 'Any day' }]} onChange={setSample} />}
          </div>
          <OddsTable plan={plan} bars={bars} loss={size?.loss ?? 0} />
        </div>
      )}
    </section>
  );
}
