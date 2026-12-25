import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { C } from '../lib/colors';

function SRow({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 12, padding: '6px 0', borderBottom: `1px solid ${C.border}` }}>
      <div style={{ fontSize: '11px', fontWeight: 600, color: C.inkMute, letterSpacing: '0.04em', paddingTop: 2 }}>{label}</div>
      <div>
        <div style={{ fontSize: '12px', color: C.inkSec as string, lineHeight: 1.5 }}>{value}</div>
        {sub && <div style={{ fontSize: '11px', color: C.inkMute as string, marginTop: 2, lineHeight: 1.4 }}>{sub}</div>}
      </div>
    </div>
  );
}

function RuleRow({ rule, when }: { rule: string; when: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, padding: '6px 0', borderBottom: `1px solid ${C.border}` }}>
      <div style={{ fontSize: '12px', color: C.inkSec as string }}>{rule}</div>
      <div style={{ fontSize: '11px', color: C.inkMute as string }}>{when}</div>
    </div>
  );
}

function Label({ text }: { text: string }) {
  return (
    <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.08em', color: C.inkMute as string, marginTop: 14, marginBottom: 4 }}>
      {text}
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: '11px', color: C.inkMute as string, background: C.canvasSoft as string, border: `1px solid ${C.border}`, borderRadius: 6, padding: '7px 10px', lineHeight: 1.6, marginTop: 10 }}>
      {children}
    </div>
  );
}

const SECTIONS = [
  {
    id: 'routine',
    title: 'Monthly routine',
    subtitle: 'About 10 minutes after the last close of each month; orders are always placed by hand',
    content: (
      <div>
        <Label text="AFTER THE MONTH'S LAST CLOSE" />
        <RuleRow rule="1. Open Rules and read 'What the rules say now'" when="Uses free data (Yahoo, BLS), refreshed every 30 minutes" />
        <RuleRow rule="2. Bear Market Radar on S&P 500 and Nasdaq 100" when="BEAR confirmed: sell 75% of the index holding at the close. Cleared: buy it back. WARNING: hold" />
        <RuleRow rule="3. DCA Zones per stock: place limit orders at this month's 2X / 3X / 4X lines" when="Each tier buys once per cycle; a Strong Trim re-arms the tiers" />
        <RuleRow rule="4. Trim zones" when="Light / Strong Trim lines come from the trend score only" />
        <RuleRow rule="5. Record fills in folio-app" when="Keeps cost base and CGT parcels right" />
        <Label text="DURING THE MONTH" />
        <RuleRow rule="Bear-market top-up (daily, only while the S&P 500 is 20%+ below its 52-week high)" when="A stock closing at or below its 2X line buys 1/6 of its allocation at the next open, then waits 21 trading days" />
        <RuleRow rule="TradingView alerts (Essential plan)" when="Bear Radar month-end states, DCA tier touches, Zweig breadth thrust (not available on the Rules page)" />
        <Note>The Rules page shows what each rule says; it does not know which tiers you already bought this cycle or whether a Zweig thrust fired. TradingView's indicators have both.</Note>
      </div>
    ),
  },
  {
    id: 'bear-radar',
    title: 'Bear Market Radar',
    subtitle: 'Monthly trend, confirmed by the economy, for multi-year index bears',
    content: (
      <div>
        <Label text="RULE" />
        <SRow label="BEAR" value="2 month-ends in a row below the 10-month average AND (unemployment above its 12-month average OR the 10y-3m curve inverted in the last 24 months)" sub="Month M uses the unemployment rate for M-1, the one published by then" />
        <SRow label="CLEARS" value="A month closes back at or above the average; the economy check clearing alone does not end a BEAR" />
        <SRow label="WARNING" value="Below the average without a confirmed BEAR: hold" />
        <SRow label="SELL SIZE" value="75% of the index holding (25% stays in for whipsaws and early rebounds)" />
        <SRow label="BUY-BACK" value="Month-end at or above the average, or a Zweig breadth thrust during BEAR (TradingView only)" />
        <Label text="EVIDENCE (trading-scripts backtest/bear-market.mjs)" />
        <SRow label="S&P 500 1950-2026" value="Sell 50%: 12.2% a year, max drawdown 30.5% vs buy & hold 11.5% / 50.9%" sub="18 sells in 76 years, 5 since 2000; all 36 nearby settings beat buy & hold" />
        <SRow label="NASDAQ 100 1986-2026" value="15.3% / 59.0% vs 13.8% / 81.1%" />
        <SRow label="LIMITS" value="2016-2026 alone it trailed buy & hold; it sits out short non-recession bears (1962, 1966, 1987, 2022) on purpose; the 2-month wait sold 2020 near the low" />
        <Note>Insurance against long recession bears, not a return booster. Every sale realises gains, so it suits super (15% or 0% tax) far better than a personal account.</Note>
      </div>
    ),
  },
  {
    id: 'dca-zones',
    title: 'DCA Zones 1X-4X',
    subtitle: 'How much of a stock\'s allocation to buy this month',
    content: (
      <div>
        <Label text="VERDICT" />
        <SRow label="TREND SCORE" value="ln(price / 12-month EMA) / 6-month average true range %" sub="2X below -0.39, 3X below -0.85, 4X below -1.59; Light Trim above 1.50, Strong Trim above 1.90" />
        <SRow label="FIB THIRDS" value="2X at the Buy Zone top (0.618 retracement of the 24-month swing), 3X / 4X at its thirds" />
        <SRow label="RULE" value="The deeper buy tier of the two; trims from the score only" />
        <Label text="SIZING (once per tier, per cycle)" />
        <RuleRow rule="2X" when="1/6 of the stock's allocation" />
        <RuleRow rule="3X" when="1/3" />
        <RuleRow rule="4X" when="1/2; below 4X stays 4X" />
        <Label text="ZONES" />
        <SRow label="BUY ZONE" value="0.618 - 0.70 retracement" />
        <SRow label="SMART MONEY" value="0.70 - 0.76 retracement" />
        <Note>The verdict reproduces DCA Optimizer's sample charts only approximately (the trend score matched 88 of 109 labelled candles); the zone prices match exactly.</Note>
      </div>
    ),
  },
  {
    id: 'top-up',
    title: 'Bear-market top-up',
    subtitle: 'Extra buys only when the whole market is in a 20%+ drawdown',
    content: (
      <div>
        <SRow label="TRIGGER" value="S&P 500 closes 20%+ below its 52-week closing high AND the stock closes at or below its 2X line" />
        <SRow label="ORDER" value="1/6 of the allocation at the next open; at most once every 21 trading days" />
        <Label text="EVIDENCE (133 large caps and ETFs, 2008-2026)" />
        <SRow label="MONEY-WEIGHTED RETURN" value="Median 12.9% -> 13.9%; better than spreading the same money monthly on 108 of 133" />
        <SRow label="CASH RESERVE" value="Kept in T-bills until used: 19.4x per $ vs 9.0x spread monthly vs 17.5x invested at the start" />
        <SRow label="LIMITS" value="From 2020 a lump sum at the start won; no 20% S&P close from 2010 to 2019, so a reserve can wait a decade; today's large caps flatter dip buying" />
        <Note>Waiting for a reversal bar, a 90% up day or any other bottom pattern made it worse in every test.</Note>
      </div>
    ),
  },
  {
    id: 'no-edge',
    title: 'Tested and dropped',
    subtitle: 'Paid data and indicators that did not beat a free alternative',
    content: (
      <div>
        <SRow label="SIGNA SIGNAL BOOKS" value="Replay 2026-10-05 -> 11-27: Book A -33%, Book B no trades, Book C -7.7% (20 of 21 stopped out) vs SPY -6%" />
        <SRow label="WHALE FLOW" value="Call-heavy flow days did worse than the average flow day at 5 and 10 sessions; put-heavy no better" />
        <SRow label="SIGNA SCAN LISTS" value="Bullish list beat SPY (+3.6% at 20 sessions), but a free 'lowest-volatility 100' screen did as well (+4.0%)" />
        <SRow label="LEAPS STOCK BOOKS" value="10 years: L1 12.8%, L2 13.1%, L3 3.9% a year vs SPY 15.3%; 432 variants overfit. Only always-on index LEAPS (IS / IQ) kept a small edge" />
        <SRow label="CHART INDICATORS" value="LT Trendline: drawdown filter only. Stoch RSI, BBWP, McClellan, NYSE A/D line, candle patterns, VIX term: no reliable edge" />
        <SRow label="WEINSTEIN STAGES" value="Stage 4 exit: S&P 500 11.4% vs Bear Radar 12.9% a year, 4x the sells. Waiting out Stage 4 before a DCA fill paid ~7% more, same end wealth. Kept as an info row on Rules" />
        <SRow label="PAID CALLS ON X" value="16 'long term' picks (Jun-Nov 2026): -14.4% on average vs QQQ -8.6% over the same dates; 7 of 16 beat it" />
        <Note>Before paying for any new signal, test it against a free replica (index, low-volatility screen, trend filter) over the same dates.</Note>
      </div>
    ),
  },
  {
    id: 'tax',
    title: 'Australian tax notes',
    subtitle: 'General information from the 2026 CGT reform; confirm details with an accountant',
    content: (
      <div>
        <SRow label="INDIVIDUALS FROM 1 JUL 2027" value="The 50% discount is replaced by CPI indexation of the cost base plus a 30% minimum rate on the real gain" sub="Growth up to 30 June 2027 keeps the 50% discount via a valuation on that date" />
        <SRow label="SHORT-TERM TRADES" value="Held under 12 months: never discounted, taxed at the marginal rate before and after the reform" />
        <SRow label="SUPER / SMSF" value="Keeps the one-third discount: about 10% on gains held 12+ months, 15% under 12 months; 0% in pension phase" />
        <SRow label="AFTER-TAX BEAR RADAR" value="S&P 500 with a flat 30% tax: 7.4% vs buy & hold 7.7%; with the 50% discount: 8.4% vs 8.0%" />
        <Note>Rules that sell often belong in super; a personal account is best for holdings you rarely sell.</Note>
      </div>
    ),
  },
];

export function PlaybookView() {
  const [open, setOpen] = useState<Set<string>>(new Set(['routine']));

  const toggle = (id: string) =>
    setOpen(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: '11px', fontWeight: 600, color: C.inkMute as string, letterSpacing: '0.08em', marginBottom: 4 }}>
          PLAYBOOK
        </div>
        <div style={{ fontSize: '22px', fontWeight: 600, color: C.ink as string, letterSpacing: '-0.02em', marginBottom: 4 }}>
          Your rules
        </div>
        <div style={{ fontSize: '13px', color: C.inkMute as string }}>
          The monthly routine, the three rules with their backtests, what was tested and dropped, and tax notes.
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {SECTIONS.map(s => {
          const isOpen = open.has(s.id);
          return (
            <div
              key={s.id}
              style={{
                background: C.canvas as string,
                border: `1px solid ${C.border}`,
                borderRadius: 12,
                overflow: 'hidden',
              }}
            >
              <button
                onClick={() => toggle(s.id)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: 12,
                  padding: '14px 18px', background: 'none', border: 'none',
                  cursor: 'pointer', textAlign: 'left',
                }}
              >
                {isOpen
                  ? <ChevronDown size={15} color={C.primary as string} />
                  : <ChevronRight size={15} color={C.inkMute as string} />}
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: isOpen ? C.primary as string : C.ink as string }}>
                    {s.title}
                  </div>
                  <div style={{ fontSize: '11px', color: C.inkMute as string, marginTop: 2 }}>
                    {s.subtitle}
                  </div>
                </div>
              </button>

              {isOpen && (
                <div style={{ padding: '4px 18px 18px', borderTop: `1px solid ${C.border}` }}>
                  {s.content}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
