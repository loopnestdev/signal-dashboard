# Signal Dashboard

A Stripe-inspired market environment dashboard for swing traders, with light and dark mode support. Pulls live market data, computes a weighted **Market Quality Score**, and outputs a clear trading signal. Includes Signa.ai stock signals with entry/stop/target, options intelligence, fundamentals, Fibonacci levels, moving average heat bars, and structured AI market analysis.

Auto-refreshes every 45 seconds. No brokerage account or paid data subscription required.

---

## Layout

```text
+- SIGNAL DASHBOARD --------------------------------------------- [◐ Dark] -+
|  ● LIVE  SPY 739.17 ▲  QQQ 708.93 ▲  VIX 18.43  TNX 4.59%  XLF ▲ ...        |
+---------------------------------------------------------------------------+
|  WATCHLIST  [Default]  [AI-MEM x]  [+ New list]                           |
|  [Search ticker...]  [Analyze -->]    AAPL x  NVDA x                          |
|                                                                           |
|  AAPL  BULLISH                                        $358.54  -0.08%   |
|  [Technical]  [Moat]  [Fundamentals]                                     |
|                                                                           |
|  +- MOVING AVERAGES --------------------------------------------------+   |
|  |  EMA5   ████████████▌---------  +1.2%  $180.12                     |   |
|  |  EMA21  -----------▌████████    -0.8%  $183.80                     |   |
|  +--------------------------------------------------------------------+   |
|                                                                           |
|  +- FUNDAMENTALS -----------------------------------------------------+   |
|  |  P/E 24.1  Fwd P/E 21.8  Revenue +18%  Margin 26%  ROE 38%         |   |
|  +--------------------------------------------------------------------+   |
|                                                                           |
|  +- SECTOR PERFORMANCE -----------------------------------------------+   |
|  |  ▸ QQQ Nasdaq 100  ████████  +2.1%  ▲50d                           |   |
|  |      SMH Semiconductors  ██████  +3.4%  ▲50d                       |   |
|  |    XLF Financials  ██████    +1.4%  ▲50d                           |   |
|  +--------------------------------------------------------------------+   |
|                                                                           |
|  +- Market Analysis -------------------------------------------------+   |
|  |  ENVIRONMENT: Bull trend | VIX 18.4                                |   |
|  |  --> SPY above all major MAs  [OK] Breadth expanding  [WARN] FOMC in 3d      |   |
|  +--------------------------------------------------------------------+   |
+---------------------------------------------------------------------------+
```

---

## Features

| Feature | Detail |
| --- | --- |
| Rules (home page) | Your own rules on free data: Bear Market Radar for the S&P 500 and Nasdaq 100 (10-month average + unemployment / 10y-3m curve, confirmed state at the last month-end and what this month would be if it closed today, last 24 months, plus the Weinstein weekly stage as an info row), the bear-market top-up check (S&P 500 20%+ below its 52-week high), DCA Zones 1X-4X verdict and this month's 2X / 3X / 4X and trim lines for an editable ticker list with each ticker's Weinstein weekly stage, and a plain to-do list. Ports of the trading-scripts Pine indicators; the Zweig thrust buy-back stays in TradingView |
| Playbook | Monthly routine, each rule with its backtest results, what was tested and dropped (Signa, whale flow, LEAPS stock books, chart indicators, paid calls), Australian tax notes |
| Light / Dark mode | Header toggle persists preference to localStorage; zero-flicker init via inline script |
| Invite-only access | When Supabase is configured, users must sign in with Google and be approved by an admin before gaining access |
| Admin approval panel | Admin sees pending access requests in-app and approves with one click; new users see "Access Pending" until approved |
| Google Sign-In | Supabase Google OAuth - watchlist syncs across devices when signed in; localStorage fallback when unconfigured |
| Stock watchlist - named groups | Create named watchlist groups; syncs to Supabase when signed in, localStorage otherwise |
| Fundamentals tab (Dashboard) | From SEC 10-Q / 10-K data: market cap, P/E, price / sales and FCF yield (TTM), revenue / operating / net income growth vs a year ago, TTM margins, cash, last 8 quarters. Stored `sec_quarters` when the ticker is in the SEC set, otherwise SEC companyfacts fetched on demand; 20-F / 40-F filers (most ADRs) are not covered |
| Fibonacci levels | 9 auto-computed retracement + extension levels from 52-week high/low |
| Moving averages - heat bars | EMA5, EMA21, EMA55, SMA200; centered heat bar (green right if above, red left if below) |
| Sector heatmap - accordion | 14 sectors incl. Aerospace & Defense; click ▸ to expand sub-sectors (SMH, IGV, AI Power, AI Memory, AI Photonics, XBI, TAN, Gold, Silver, Crude Oil, Space, and more) |
| Market Quality Score | Weighted 0-100 across 5 categories (Volatility 20%, Trend 25%, Breadth 20%, Momentum 25%, Macro 10%) |
| Execution Window Score | Separate 0-100 evaluating near-term setup follow-through |
| Live ticker bar | SPY, QQQ, IWM, VIX, TNX, all sector ETFs scrolling |
| Structured terminal analysis | Signa output parsed into sections; plain text for Gemini/template fallback |
| Alert banner | FOMC event (within 72h), VIX spike (>30) warnings |
| Auto-refresh | Every 45 seconds with manual refresh and "updated Xs ago" counter |
| Data collection | Scheduled recorder (US trading days, ET). Always: SEC fundamentals (07:00) and the Nasdaq earnings calendar (08:30). Only while `SIGNA_API_KEY` is set: Signa signals, scan, dark pool, flow, GEX and the flow scanner. The LEAPS screen is paused (Cboe refuses option-quote requests since 2026-11-20; run it by hand). Data Collection view shows each job's state, last run and stored history |
| Fundamentals (operating leverage) | For every US-listed stock researched in moat-finder: latest quarter's operating income, operating margin vs a year ago, revenue growth, incremental margin, degree of operating leverage (DOL), a leverage rank, market cap and FCF yield, from SEC 10-Q/10-K filings. New moat-finder research is added when the page is opened; new filings are picked up daily at 07:00 ET. Non-US listings and ADRs (20-F/40-F filers) are left out. Column tooltips say whether higher or lower is better; sort by Leverage rank (1 = best) to find the strongest names |
| Fundamentals (free cash flow) | Second tab: latest quarter's free cash flow (operating cash flow minus capex) vs the quarter before and a year earlier, how many quarters in a row it has risen, FCF margin, cash & equivalents, market cap and FCF yield (last 4 quarters of FCF / market cap). Filtered to companies whose FCF grew quarter on quarter (or 2+ / 3+ quarters in a row, or all); every column sorts. Same moat-finder universe and SEC data as the operating leverage tab. Column tooltips say whether higher or lower is better; for the strongest names use 2+ quarters sorted by FCF yield |
| LEAPS | Index books IS (SPY) and IQ (QQQ): each always holds one deep ITM LEAPS on its index (30% of the book, rolled yearly, rest in T-bills), compared with that index. Stock books: long-dated calls (15-27 months) on large, profitable US companies, bought only when SPY is in a pullback or correction (`docs/leaps-rules.md`). Daily screen with the contract each strike book would buy (deep ITM / ATM / OTM), its break-even and +100% stock prices (today, in 6 months, at expiry) and the sell-limit price for the half sale; Signa dark pool / flow / LEAPS-print confirmation; three paper books; 10-year backtest on modeled prices compared against SPY |

---

## Scoring System

```text
Market Quality Score = Volatilityx20% + Trendx25% + Breadthx20% + Momentumx25% + Macrox10%
```

| Score | Decision | Guidance |
| --- | --- | --- |
| 80-100 | YES BUY / YES SELL | Full position sizing |
| 60-79 | CAUTION | Half size, A+ setups only |
| < 60 | NO | Avoid trading, preserve capital |

### Category Inputs

**Volatility (20%)** - VIX level (tiered), VIX 5d slope, VIX 1yr percentile rank

**Trend (25%)** - SPY vs 20/50/200d MA - QQQ vs 50d MA - SPY RSI(14) - regime (uptrend / downtrend / chop)

**Breadth (20%)** - % of 11 sector ETFs above 50d MA - IWM vs SPY 5d relative return

**Momentum (25%)** - Sectors outperforming SPY (5d) - leadership quality (growth vs defensive rotation)

**Macro (10%)** - 10Y Treasury level + 30d trend - Dollar Index slope - Fed stance - FOMC proximity (-15 pts within 72h)

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18 + Vite 8 + Tailwind CSS v4 |
| Backend | Node.js 20 + Express 4 + TypeScript 5 |
| Data | Yahoo Finance v8 Chart API (free, no key) |
| Stock signals + AI | Signa.ai API (optional `SIGNA_API_KEY`) |
| AI analysis fallback | Google Gemini 1.5 Flash (optional `GEMINI_API_KEY`) |
| Auth + watchlist sync | Supabase (optional - Google OAuth + Postgres) |
| Caching | NodeCache, 30-second TTL |
| Frontend hosting | Cloudflare Pages |
| Backend hosting | Railway (Node.js) |

---

## Project Structure

```text
signal-dashboard/
+-- frontend/
|   +-- src/
|   |   +-- App.tsx                    # Main layout, polling, theme, auth
|   |   +-- components/
|   |   |   +-- AdminPanel.tsx         # Admin: pending access requests + approve button
|   |   |   +-- AlertBanner.tsx        # FOMC / VIX spike alerts
|   |   |   +-- AuthButton.tsx         # Google sign-in / sign-out pill + pending badge
|   |   |   +-- FundamentalsView.tsx   # SEC operating leverage + free cash flow tabs for moat-finder tickers
|   |   |   +-- TradesView.tsx         # Trades page: one tab per strategy
|   |   |   +-- SwingView.tsx          # Swing Planner tab: screener table and study results
|   |   |   +-- SwingPlanner.tsx       # Trade planner for the picked stock
|   |   |   +-- ZonesView.tsx          # DCA & Cycles tab: buy zones and cycle lows per stock
|   |   |   +-- ZonePanel.tsx          # Levels, chart and cycle details for the picked stock
|   |   |   +-- RulesView.tsx          # Rules home page: regime, top-up, DCA lines, to-do list
|   |   |   +-- SecFundamentalsPanel.tsx # Dashboard Fundamentals tab from SEC filings
|   |   |   +-- SectorHeatmap.tsx      # Sectors + accordion sub-sectors
|   |   |   +-- Skeleton.tsx           # Loading shimmer skeletons
|   |   |   +-- StockPanel.tsx         # Full stock analysis panel
|   |   |   +-- StockSearch.tsx        # Search bar + named watchlist groups
|   |   |   +-- TerminalAnalysis.tsx   # Structured AI market analysis
|   |   |   +-- TickerBar.tsx          # Scrolling live ticker
|   |   +-- hooks/
|   |   |   +-- useAuth.ts             # Supabase session + Google OAuth
|   |   |   +-- useMarketData.ts       # 45s polling + secondsAgo counter
|   |   |   +-- useStockData.ts        # Stock/Signa data fetch on ticker change
|   |   |   +-- useTheme.ts            # Light/dark mode toggle (localStorage)
|   |   |   +-- useWatchlist.ts        # Named watchlist groups (Supabase or localStorage)
|   |   +-- lib/
|   |   |   +-- api.ts                 # fetch wrappers for backend routes
|   |   |   +-- colors.ts              # CSS custom property design tokens
|   |   |   +-- priceLevels.ts         # validatePriceLevels() - stop/target directional validation
|   |   |   +-- stockApi.ts            # Stock-specific API client
|   |   |   +-- supabase.ts            # Typed Supabase client (null when unconfigured)
|   |   +-- types/
|   |       +-- market.ts              # MarketResponse, SectorData, etc.
|   |       +-- stock.ts               # StockResponse, SignaData, OptionsInsight, FundamentalsData, etc.
|   +-- index.html
|   +-- vite.config.ts                 # /api proxy to :3001
|   +-- package.json
|
+-- backend/
|   +-- src/
|   |   +-- index.ts                   # Express entry point
|   |   +-- routes/
|   |   |   +-- market.ts              # GET /api/market-data, POST /api/refresh
|   |   |   +-- stock.ts               # GET /api/stock/:symbol
|   |   |   +-- swing.ts               # GET /api/swing, GET /api/swing/plan
|   |   |   +-- zones.ts               # GET /api/zones, GET /api/zones/:symbol
|   |   |   +-- rules.ts               # GET /api/rules, PUT /api/rules/tickers (admin)
|   |   |   +-- sec.ts                 # GET /api/sec/:ticker
|   |   +-- rules/                     # Bear Market Radar, DCA Zones, top-up (pure) + free data loaders
|   |   +-- services/
|   |   |   +-- ai.ts                  # Signa --> Gemini --> template priority chain
|   |   |   +-- marketData.ts          # Parallel data fetch orchestration
|   |   |   +-- scoring.ts             # 5 market scoring functions
|   |   |   +-- stockScoring.ts        # Stock score + Fibonacci + Moving Averages
|   |   +-- lib/
|   |       +-- cache.ts               # NodeCache wrapper (30s TTL)
|   |       +-- fomc.ts                # FOMC calendar + Fed stance (update annually)
|   |       +-- signaClient.ts         # Signa.ai API client
|   |       +-- technical.ts           # SMA, EMA, RSI, slope, percentile utils
|   |       +-- yahooClient.ts         # Yahoo Finance v8 Chart API client
|   +-- .env.example
|   +-- package.json
|
+-- package.json      # Root: concurrently dev, install:all
+-- DESIGN.md         # Stripe-inspired design tokens (source of truth)
+-- CLAUDE.md         # AI assistant onboarding guide
+-- CHANGELOG.md      # Version history
+-- PROMPT.md         # Full reconstruction specification
+-- README.md         # This file
```

---

## Local Development

### Prerequisites

- Node.js 20+
- npm 10+

### Setup

```bash
# 1. Clone
git clone https://github.com/loopnestdev/signal-dashboard.git
cd signal-dashboard

# 2. Install all dependencies (root + frontend + backend)
npm run install:all

# 3. Configure backend environment
cp backend/.env.example backend/.env
# Edit backend/.env - see Environment Variables below

# 4. (Optional) Configure Supabase for Google auth + cross-device watchlist sync
cp frontend/.env.example frontend/.env
# Edit frontend/.env - add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
# Leave blank to run in localStorage-only mode (no sign-in required)

# 5. Start both servers
npm run dev
```

Frontend: [Signal Dashboard Frontend](http://localhost:5173)
Backend: [Signal Dashboard Backend](http://localhost:3001)

The frontend proxies `/api/*` to `:3001` via Vite's dev proxy - no CORS config needed locally.

### Environment Variables

**`backend/.env`**

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `3001` | Backend HTTP port |
| `FRONTEND_URL` | No | `http://localhost:5173` | CORS allowed origin |
| `SIGNA_API_KEY` | No | - | Signa.ai API key - enables Signa market analysis, the Dashboard header's Signa direction and the Signa collector jobs (signals, scan, dark pool, flow, GEX, flow scanner). Without it the collector still runs SEC fundamentals and the earnings calendar |
| `GEMINI_API_KEY` | No | - | Google AI Studio key - used as AI analysis fallback when `SIGNA_API_KEY` is absent |
| `ANTHROPIC_API_KEY` | No | - | Anthropic key - enables Claude as the AI provider (chosen in the app's Settings page) |
| `AI_PROVIDER` | No | - | Set to `none` to always use template analysis, whatever Settings says |
| `SUPABASE_URL` | For data collection | - | coredb project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | For data collection | - | Service role key - the backend writes collector tables (RLS has no client policies). Never expose it to the frontend |
| `COLLECTOR_ENABLED` | No | `false` | `true` starts the scheduled data collector (needs `SUPABASE_SERVICE_ROLE_KEY`; a Signa key is optional). Enable on **one** deployment only (Railway); a second collector doubles API usage |
| `SIGNA_DAILY_LIMIT` | No | `1000` | Your Signa plan's daily call quota (REST + MCP share it) |
| `SIGNA_RESERVE_CALLS` | No | `200` | Calls kept free for dashboard browsing; collector jobs are skipped once usage reaches `limit - reserve` |
| `SEC_USER_AGENT` | For Fundamentals | - | `<app name> <contact email>` sent with every SEC EDGAR request (SEC requires it). Without it the Fundamentals view shows stored quarters but cannot fetch new filings |
| `ORIGIN_AUTH_SECRET` | No | - | When set, every request except `/health` must carry `X-Origin-Auth` with this value (403 otherwise). A Cloudflare Transform Rule adds the header on the proxied API domain, so requests that skip Cloudflare's WAF are refused |
| `SCANNER_PROMOTE_SCORE` | No | `45` | (Signa key only) Flow Scanner score (0-100) needed to add a symbol to data collection (not a trade signal) |
| `SCANNER_MAX_PROMOTED` | No | `12` | Cap on scanner-added symbols (each costs ~22 Signa calls per trading day) |
| `SCANNER_DP_LOOKUPS` | No | `10` | Live dark pool pulls per scanner run for untracked candidates |

**Priority chain for AI market analysis:** Signa.ai --> the AI provider chosen in **Settings** (Gemini Flash-Lite by default, or Claude Opus 5.5) --> built-in template

- With `SIGNA_API_KEY`: Signa provides analysis; Gemini is not called.
- With `GEMINI_API_KEY` only: Gemini generates analysis.
- With neither key: a built-in template is used.
- `AI_PROVIDER=none`: forces template regardless of keys.

All scoring, market data, Fibonacci, and moving averages work fully without any API keys.

**`frontend/.env`**

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_API_URL` | **Production only** | Railway backend public URL - required in Cloudflare Pages; leave blank locally (Vite proxy covers it) |
| `VITE_SUPABASE_URL` | No | Your Supabase project URL - from Dashboard --> Settings --> API |
| `VITE_SUPABASE_ANON_KEY` | No | Your Supabase anon/public key - same location |
| `VITE_SUPABASE_REDIRECT_URL` | **Required if using auth** | Your exact production domain (e.g. `https://signal.ailab.build`). Must match one of the URLs added to Supabase --> Authentication --> URL Configuration --> Redirect URLs. Without this, Google sign-in redirects to `localhost:3000` after OAuth |

Leave `VITE_SUPABASE_*` blank (or omit the file entirely) to run in localStorage-only mode with no authentication.

---

## Deployment

### Overview

```text
User --> Cloudflare (WAF + CDN) --> Cloudflare Pages (React SPA)
                                        v /api/*
                               Railway (Express backend)
                                        v
                               Yahoo Finance API (free)
                               Signa.ai API (optional)
                               Google Gemini API (optional)
```

### GitHub Deployment Environments

When both services are connected to your GitHub repo, you will see multiple entries under the **Deployments** tab:

| GitHub environment name | Service | Trigger |
| --- | --- | --- |
| **Production** | Cloudflare Pages - frontend | Push to main branch |
| **Preview** | Cloudflare Pages - frontend | Every pull request |
| **`{project}` / production** | Railway - backend | Push to main branch |

> Railway names its GitHub deployment environment after your Railway project name (e.g., `moat-finder / production`). Cloudflare Pages always uses `Production` and `Preview`.

---

### Supabase - Access Control, Google Auth + Watchlist Sync

When Supabase is configured the app becomes **invite-only**: anonymous users can sign in with Google to request access, but a human admin must approve each account before it gains access. Without Supabase the app is open (suitable for local development).

> **loopnestdev shared database:** This project uses the centralised **coredb** Supabase project - the same instance used by moat-finder and folio-app. One Google sign-in works across all apps. Each app is isolated in its own PostgreSQL schema within coredb (signal-dashboard --> `signal`, moat-finder --> `moat`, folio-app --> `folio`). If you are setting up a fresh deployment for your own use, follow Steps 1-6 below. If you are a loopnestdev contributor, skip to **Step 2** (coredb exists - expose the `signal` schema and run the DDL if not already done).

#### Step 1 - Create a Supabase project

1. Go to [supabase.com](https://supabase.com) --> **New project**
2. Note your **Project URL** and **anon/public key** from **Settings --> API**

#### Step 2 - Expose the `signal` schema via Supabase API settings

Before creating tables, tell PostgREST to expose the `signal` schema:

1. Supabase Dashboard --> **Settings --> API**
2. Under **"Exposed schemas"**, add `signal` to the list (alongside `public`)
3. Click **Save** - the API restarts automatically

> This is required once per Supabase project. Without it, PostgREST returns a 404 for every `signal.*` table query even if the tables exist.

#### Step 3 - Create tables

In **SQL Editor**, run the full schema:

```sql
-- --- signal schema ----------------------------------------------------------
create schema if not exists signal;

-- Grant PostgREST access (anon + authenticated roles)
grant usage on schema signal to anon, authenticated, service_role;
alter default privileges in schema signal
  grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema signal
  grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema signal
  grant all on routines  to anon, authenticated, service_role;

-- Watchlists (cross-device sync)
create table signal.watchlists (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  tickers    text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table signal.watchlists enable row level security;
create policy "Users manage their own watchlists"
  on signal.watchlists for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- User access approval
create table signal.user_profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  display_name text,
  status       text not null default 'pending' check (status in ('pending', 'approved')),
  is_admin     boolean not null default false,
  requested_at timestamptz not null default now(),
  approved_at  timestamptz
);
alter table signal.user_profiles enable row level security;

-- is_admin reads from the JWT app_metadata claim (set via Step 4 below).
-- Using a table lookup here causes infinite recursion in PostgreSQL RLS.
create or replace function signal.is_admin()
returns boolean as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean, false);
$$ language sql stable security definer;

create policy "Users or admin read profiles"
  on signal.user_profiles for select
  using (auth.uid() = id or signal.is_admin());
create policy "Admins approve profiles"
  on signal.user_profiles for update
  using (signal.is_admin());
create policy "Insert own profile"
  on signal.user_profiles for insert
  with check (auth.uid() = id);

-- Auto-create profile on first sign-in
create or replace function signal.handle_new_user()
returns trigger as $$
begin
  insert into signal.user_profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.email)
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure signal.handle_new_user();
```

#### Step 3a - Create data collection tables

Run [`supabase/migrations/20261004_data_collector.sql`](supabase/migrations/20261004_data_collector.sql) in the SQL Editor. It creates the history tables used for backtesting (dark pool prints + daily rollups, options flow alerts, curated flow, GEX snapshots, Signa signal snapshots, option quotes), the `tracked_symbols` universe (seeded with the permanent core: SPY, QQQ, IWM, SMH, MU, AMZN, SPCX, AAPL, NVDA, META, GOOGL, AVGO, MSFT, TSLA), and the `collector_runs` / `api_usage` bookkeeping tables. The script is idempotent.

Then run [`supabase/migrations/20261005_flow_scanner.sql`](supabase/migrations/20261005_flow_scanner.sql) for the Flow Scanner (`raw_flow`, `signa_scans`, `scanner_candidates`, and `source` / `expires_at` columns on `tracked_symbols`). Choose **Run and enable RLS** if Supabase asks.

Then run [`supabase/migrations/20261006_cboe_option_quotes.sql`](supabase/migrations/20261006_cboe_option_quotes.sql): Greek columns on `option_quotes` and the `iv_daily` table (history from the retired option-chain job).

Then run [`supabase/migrations/20261007_app_settings.sql`](supabase/migrations/20261007_app_settings.sql): the `app_settings` table behind the Settings page (only admins can save).

Then run [`supabase/migrations/20261007_backtest_runs.sql`](supabase/migrations/20261007_backtest_runs.sql): stored replay results (`backtest_runs`, `backtest_trades`, `backtest_equity`). Run a replay with `cd backend && npm run backtest -- --from 2026-10-05 --to 2026-11-20 --trades` (add `--save` to store it). Then run [`supabase/migrations/20261008_flow_daily.sql`](supabase/migrations/20261008_flow_daily.sql): the `flow_daily` view (flow alert premium per ticker-day). The Performance page was removed in 1.14.0; saved runs stay in the tables.

Then run [`supabase/migrations/20261021_sec_fundamentals.sql`](supabase/migrations/20261021_sec_fundamentals.sql): `sec_companies` (each moat-finder ticker's SEC classification and newest filing) and `sec_quarters` (permanent quarterly revenue + operating income history) behind the **Fundamentals** view. Load everything once with `cd backend && npm run fundamentals -- full` (about 200 SEC requests, ~1 minute) or the page's **Re-download all** button (admins).

Then run [`supabase/migrations/20261025_leaps.sql`](supabase/migrations/20261025_leaps.sql): the **LEAPS** tab's tables (Trades page) (`leaps_market`, `leaps_screen`, `leaps_quotes`, `leaps_positions`, `leaps_runs`, `leaps_trades`, `leaps_equity`) plus `net_income` and `diluted_shares` columns on `sec_quarters`, then [`supabase/migrations/20261025_leaps_index_book.sql`](supabase/migrations/20261025_leaps_index_book.sql) (index book, `leaps_interest`, and the `grid` flag for the daily LEAPS research quotes), then [`supabase/migrations/20261025_leaps_split_index_books.sql`](supabase/migrations/20261025_leaps_split_index_books.sql) (index books IS / IQ). The SEC sync now also covers the LEAPS candidate list (`backend/src/leaps/universe.ts`, ~120 large caps), so run `npm run fundamentals -- full` once more to load their history and the new columns. The collector's `leaps` job screens the list, records real Cboe LEAPS quotes and runs the paper books. It is paused (not scheduled) because Cboe has refused option-quote requests since 2026-11-20; run it by hand with `npm run collect -- leaps`. Backtest: `npm run leaps -- [--from 2016-10-25] [--to YYYY-MM-DD] [--book L1|L2|L3|IS|IQ|all] [--save] [--trades]`, or **Run backtest** on the LEAPS page (admins).

Then run [`supabase/migrations/20261026_dp_ext_hours.sql`](supabase/migrations/20261026_dp_ext_hours.sql): the `is_ext_hours` column on `dp_prints` for Signa's extended-hours flag on dark pool prints.

Then run [`supabase/migrations/20261031_sec_cash_flow.sql`](supabase/migrations/20261031_sec_cash_flow.sql): `operating_cash_flow`, `capex` and `cash` columns on `sec_quarters` for the Fundamentals **Free cash flow** tab, then load them once with `npm run fundamentals -- full` or **Re-download all**. Until the migration runs, the tab says so and the operating leverage tab and daily sync keep working.

Then run [`supabase/migrations/20261007_earnings_calendar.sql`](supabase/migrations/20261007_earnings_calendar.sql): the `earnings_calendar` table, refreshed daily at 08:30 ET from the free Nasdaq earnings calendar.

To change the permanent core later, edit `signal.tracked_symbols` rows with `source = 'core'` (set `active = false` to pause a symbol). Rows with `source = 'scanner'` are managed by the scanner.

#### Step 4 - Grant yourself admin access

After your first sign-in, run both statements in the SQL Editor (replace with your email).

The first updates your profile row (what the app reads). The second adds `is_admin: true` to your JWT `app_metadata` (what the RLS `signal.is_admin()` function reads - required because a table lookup would cause infinite recursion).

```sql
-- Approve in the profile table
update signal.user_profiles
set status = 'approved', is_admin = true
where email = 'you@example.com';

-- Set is_admin in JWT claims (sign out and back in after running this)
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"is_admin": true}'::jsonb
where email = 'you@example.com';
```

After running both, **sign out and sign back in** so your browser gets a fresh JWT that includes `app_metadata.is_admin: true`.

From that point you can approve other users directly in the app.

#### Step 5 - Enable Google OAuth

1. Supabase Dashboard --> **Authentication --> Providers --> Google --> Enable**
2. Go to [console.cloud.google.com](https://console.cloud.google.com) --> **APIs & Services --> Credentials --> Create OAuth 2.0 Client ID**
3. Application type: **Web application**
4. Authorised redirect URI (in Google Console): `https://<your-project-ref>.supabase.co/auth/v1/callback`
5. Copy the **Client ID** and **Client Secret** back into Supabase --> Google provider settings

#### Step 5a - Configure Supabase redirect URLs (REQUIRED - fixes localhost:3000 redirect)

> **Why this matters:** Every Supabase project defaults "Site URL" to `http://localhost:3000`. After Google OAuth completes, Supabase redirects the user to the `redirectTo` URL only if it appears in the approved list below. If it does not appear there, Supabase silently falls back to "Site URL" - sending the user to `localhost:3000` regardless of where the app is deployed. This is the most common cause of a broken sign-in flow.

In Supabase Dashboard --> **Authentication --> URL Configuration**, make these two changes:

1. **Site URL** - change from `http://localhost:3000` to your production domain: `https://signal.ailab.build`

2. **Redirect URLs** - add each of the following (one per line, click **Add URL** for each): `https://signal.ailab.build` and `http://localhost:5173`

   Use the exact origin (no trailing slash, no wildcard). These must match the value you will set in `VITE_SUPABASE_REDIRECT_URL` in Step 5.

#### Step 6 - Add env vars to Cloudflare Pages

In Cloudflare Pages --> **Settings --> Environment Variables**, add:

| Variable | Environment | Value |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Production | `https://<your-project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Production | Your anon/public key |
| `VITE_SUPABASE_REDIRECT_URL` | Production | `https://signal.ailab.build` (your exact production domain) |

> **`VITE_SUPABASE_REDIRECT_URL` is the value the app sends to Supabase as the post-OAuth destination. It must exactly match one of the URLs you added in Step 4a. After adding or changing this variable, trigger a new Cloudflare Pages deployment** (`VITE_*` vars are baked in at build time).

For local development, copy `frontend/.env.example` to `frontend/.env`. Leave `VITE_SUPABASE_REDIRECT_URL` blank locally - the app falls back to `window.location.origin` (`http://localhost:5173`).

---

### Backend - Railway

Railway auto-detects Node.js, runs `npm start`, and provides HTTPS out of the box.

#### Step 1 - Create Railway project

1. Go to [railway.app](https://railway.app) --> **New Project** --> **Deploy from GitHub repo**
2. Select your repository
3. Set the **Root Directory** to `backend` in **Settings --> Source** (Railway may not auto-detect this)

#### Step 2 - Set environment variables

In Railway --> your service --> **Variables**, add:

| Key | Value |
| --- | --- |
| `PORT` | `3001` |
| `FRONTEND_URL` | `https://your-app.pages.dev` (your Cloudflare Pages URL - fill in after the next section) |
| `SIGNA_API_KEY` | Your Signa.ai API key (get it from [app.getsigna.ai](https://app.getsigna.ai)) |
| `GEMINI_API_KEY` | Your key from [aistudio.google.com](https://aistudio.google.com) *(optional - only needed if you don't have a Signa key)* |
| `SUPABASE_URL` | `https://lcqsatefkutiakhgexue.supabase.co` *(data collection)* |
| `SUPABASE_SERVICE_ROLE_KEY` | coredb service role key *(data collection)* |
| `COLLECTOR_ENABLED` | `true` *(only on this one deployment)* |
| `SEC_USER_AGENT` | `signal-dashboard you@example.com` *(Fundamentals view - your contact email, required by SEC)* |
| `ORIGIN_AUTH_SECRET` | Same value as the Cloudflare Transform Rule's `X-Origin-Auth` header *(set only after that rule exists - see Cloudflare origin lock below)* |

> `AI_PROVIDER` and `PORT` have sensible defaults - only add them if you want to override.

#### Step 3 - Configure start command

Railway should pick up `"start": "tsx src/index.ts"` from `backend/package.json` automatically.  
If not, set **Start Command** to `npm start`.

`backend/railway.json` starts the server with `./node_modules/.bin/tsx src/index.ts` rather than `npm start`: no npm wrapper process (Railway's stop signal reaches Node directly) and no `npm warn config production` notice from Railpack's runtime npm settings.

`backend/railway.json` selects the **Railpack** builder. Railpack passes service variables to the build as BuildKit secrets, so API keys are never written into image layers or build logs. The older Nixpacks builder passed them as Dockerfile `ARG`/`ENV` instructions (Docker's `SecretsUsedInArgOrEnv` warning), which stores them in the image.

#### Step 4 - Get your Railway URL

After deploy, Railway gives you a public URL like:

```url
https://signal-dashboard-production.up.railway.app
```

Copy this - you'll need it for Cloudflare Pages.

---

### Frontend - Cloudflare Pages

#### Step 1 - Create a Pages project

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com) --> **Workers & Pages** --> **Create** --> **Pages** --> **Connect to Git**
2. Select your repository

#### Step 2 - Build settings

| Setting | Value |
| --- | --- |
| Framework preset | Vite |
| Root directory | `frontend` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node.js version | `20` |

> **Deployed as a Worker (Workers Builds)?** The deploy command is `npx wrangler deploy` and the build variables live under **Settings --> Build --> Variables and secrets**. `frontend/wrangler.jsonc` must stay in the repo: without it, wrangler's auto-setup npm-installs `wrangler` + `@cloudflare/vite-plugin` and fails with `npm error Cannot read properties of null (reading 'edgesOut')` because of the `overrides` block in `frontend/package.json`.

> **Custom domain only.** `wrangler.jsonc` sets `workers_dev: false` and `preview_urls: false` and routes the Worker to `signal.ailab.build`, so the app is never served on a `*.workers.dev` address that would bypass the zone's WAF rules (IP / country blocks). Leave these set: a deploy without them turns the `workers.dev` address back on.

#### Cloudflare origin lock (API domain)

The browser calls the backend at `signal-api.ailab.build`, a proxied Cloudflare record pointing at the Railway service, so the zone's WAF rules (IP / country) cover the API too:

1. **Railway --> service --> Settings --> Networking --> Custom Domain:** `signal-api.ailab.build`; add the CNAME (proxied) and TXT records it shows in Cloudflare DNS. SSL/TLS mode must be Full or Full (strict), never Flexible.
2. **Cloudflare --> Rules --> Transform Rules --> Modify Request Header:** for `http.host eq "signal-api.ailab.build"`, set `X-Origin-Auth` to a random secret (`openssl rand -hex 32`).
3. **Railway variable** `ORIGIN_AUTH_SECRET` = the same secret. From then on, requests that reach Railway without passing Cloudflare get 403 (`/health` stays open for Railway's health check).
4. **Frontend build variable** `VITE_API_URL=https://signal-api.ailab.build`, then remove the Railway-generated `*.up.railway.app` domain.

`frontend/public/_headers` allows `https://signal-api.ailab.build` in `connect-src`.

#### Step 3 - Environment variables

In **Settings --> Environment Variables**, add:

| Variable | Environment | Value |
| --- | --- | --- |
| `VITE_API_URL` | Production | `https://signal-dashboard-production.up.railway.app` |
| `VITE_SUPABASE_URL` | Production | Your Supabase project URL *(optional - only if using auth)* |
| `VITE_SUPABASE_ANON_KEY` | Production | Your Supabase anon key *(optional - only if using auth)* |

Replace `VITE_API_URL` with your actual Railway URL.

> **`VITE_API_URL` is required.** Without it, the frontend falls back to relative `/api/*` URLs that hit the Cloudflare Pages static host instead of the Railway backend - resulting in a "Unexpected token '<'" JSON parse error on every API call. The Vite dev proxy that handles this automatically in local development is not active in production builds.

#### Step 4 - Deploy

Click **Save and Deploy**. Your frontend will be live at:

```text
https://signal-dashboard.pages.dev
```

#### Step 5 - Update CORS on Railway

Go back to Railway --> Variables and update `FRONTEND_URL` to your Cloudflare Pages URL:

```text
FRONTEND_URL=https://signal-dashboard.pages.dev
```

Railway redeploys automatically on variable changes.

---

### Troubleshooting

#### Sign-in with Google redirects to `localhost:3000`

Two things must be true simultaneously or the redirect fails:

1. **Supabase dashboard** - `Authentication --> URL Configuration`:
   - **Site URL** must be your production domain (e.g. `https://signal.ailab.build`), not `localhost:3000`
   - **Redirect URLs** must include `https://signal.ailab.build` and `http://localhost:5173` (exact origins, no wildcards)

2. **Cloudflare Pages env vars** - `VITE_SUPABASE_REDIRECT_URL` must be set to `https://signal.ailab.build` (the same value as the Supabase Redirect URL entry). After adding this variable, trigger a new deployment - `VITE_*` vars are baked in at build time.

If either is missing, Supabase falls back to its "Site URL" default (`localhost:3000`) regardless of what the app sends.

#### "Unexpected token '<', '<!doctype'... is not valid JSON"

The frontend is making API requests to the Cloudflare Pages static host instead of Railway. This happens when `VITE_API_URL` is missing from Cloudflare Pages environment variables.

**Fix:** In Cloudflare Pages --> **Settings --> Environment Variables**, set `VITE_API_URL` to your Railway backend URL, then trigger a new deployment. `VITE_*` variables are baked into the bundle at build time - changing them requires a redeploy.

#### "CORS policy: No 'Access-Control-Allow-Origin' header"

The Railway backend is rejecting requests from your production domain. This happens when `FRONTEND_URL` is not set to the live frontend URL.

**Fix:** In Railway --> Variables, set `FRONTEND_URL` to your exact production URL (e.g. `https://signal.ailab.build`). Railway redeploys automatically.

#### Connection error persists after setting env vars

Cloudflare Pages caches the old build. After adding `VITE_API_URL`, go to **Deployments** and click **Retry deployment** on the latest build to force a fresh compile with the new variable.

---

### Custom Domain (Optional)

**Cloudflare Pages custom domain:**

1. Pages project --> **Custom domains** --> Add domain
2. Cloudflare DNS: CNAME pointing to `signal-dashboard.pages.dev`

**Railway custom domain:**

1. Railway service --> **Settings --> Networking** --> **Add Custom Domain**
2. Cloudflare DNS: CNAME pointing to Railway's provided target
3. Update `VITE_API_URL` in Cloudflare Pages env vars to your custom API domain

---

### Cloudflare WAF / Security (Optional)

Cloudflare Pages is automatically behind Cloudflare's WAF. For additional protection:

1. **Rate limiting** - Security --> WAF --> Rate Limiting Rules: `(http.request.uri.path contains "/api")` --> max 60 req/min
2. **Bot Fight Mode** - Security --> Bots --> **Bot Fight Mode: On**

---

### Testing

The project includes a Vitest test suite covering all business-critical logic. Run tests before pushing changes.

```bash
# Run all backend tests (568 tests)
cd backend && npm test

# Run all frontend tests (121 tests)
cd frontend && npm test

# Watch mode during development
cd backend && npm run test:watch
cd frontend && npm run test:watch
```

Test files live alongside source under `src/__tests__/`:

| Package | File | What it tests |
| --- | --- | --- |
| backend | `__tests__/lib/technical.test.ts` | `sma`, `ema`, `rsi`, `pctReturn`, `linearSlope`, `percentileRank`, `clamp` |
| backend | `__tests__/services/stockScoring.test.ts` | `getStockDecision` (both BULLISH/LONG vocabs), `computeStockTechnicalScore`, `computeSectorETFScore`, `computeFibonacci`, `computeMovingAverages` |
| backend | `__tests__/services/scoring.test.ts` | `scoreVolatility`, `scoreTrend`, `computeMarketQualityScore`, `getDecision` - all weights |
| frontend | `__tests__/lib/priceLevels.test.ts` | `validatePriceLevels` - LONG/SHORT validation, ASTS inverted-level regression |
| frontend | `__tests__/hooks/useWatchlist.test.ts` | `useWatchlist` localStorage path - all CRUD operations, persistence, migration |

---

### CI / CD

Both Railway and Cloudflare Pages auto-deploy on every push to the main branch. No additional CI configuration needed.

- **Cloudflare Pages** builds a preview deployment for every PR (visible as `Preview` in GitHub Deployments)
- **Railway** deploys from the configured branch via **Settings --> Source --> Branch**

---

## API Reference

### `GET /api/market-data`

Returns the full market data payload. Cached 30 seconds server-side.

| Field | Type | Description |
| --- | --- | --- |
| `decision` | `YES_BUY \| YES_SELL \| CAUTION \| NO` | Trading signal |
| `marketQualityScore` | `number` | Weighted 0-100 |
| `executionWindowScore` | `number` | Separate 0-100 |
| `categories` | `object` | Scores + metrics for each of 5 categories |
| `sectors` | `array` | 14 sector ETFs with 1d/5d/20d returns and MA flags |
| `subsectors` | `array` | 19 sub-sector ETFs with same fields |
| `regime` | `uptrend \| downtrend \| chop` | Market regime |
| `analysis` | `string` | AI-generated or template analysis |
| `ticker` | `array` | Ticker bar items |
| `alerts` | `array` | Active alerts (FOMC, VIX spike) |
| `fromCache` | `boolean` | Whether from 30s cache |
| `timestamp` | `string` | ISO timestamp of last fetch |

### `POST /api/refresh`

Invalidates the cache. Next `GET /api/market-data` fetches fresh data.

### `GET /api/stock/:symbol`

Returns stock analysis for a symbol. Includes technical score, sector ETF score, composite score, Signa.ai signal, Fibonacci levels, moving averages, options intelligence, and fundamentals.

### `GET /api/collector/status`

Data collector health for the Data Collection view: whether recording is enabled on this server, tracked symbols, Signa calls used today vs `SIGNA_DAILY_LIMIT`, each job's ET schedule, state (`scheduled`, `paused`, or `needs-signa` when no Signa key is set) and last run, stored row counts per table, rows collected per trading day, and recent failed/partial runs. Cached 60 seconds. Returns 503 when `SUPABASE_SERVICE_ROLE_KEY` is unset or the migration has not been run.

### `GET /api/rules`

The Rules page: `regimes` (S&P 500 and Nasdaq 100: `confirmed` row for the last month-end, `provisional` row for the current month as if it closed today, last 24 months of `history`, `lastInversion`, `stage`: Weinstein weekly stage from the 30-week average - `confirmed` last completed week and `provisional` this week with close, average, 5-week slope % and stage 1-4, plus `since` / `weeks` of the current run; info only), `topUp` (S&P 500 drawdown from its 52-week closing high vs the 20% trigger), `tickers` (DCA Zones per ticker: price, score, tier, verdict label, 2X / 3X / 4X / trim lines, Buy Zone / Smart Money prices, distance to 2X, `topUpDue`, `stage`: the same Weinstein weekly stage report as the indices), `tickerList`, `actions` (plain to-do sentences) and data `notes`. Data: Yahoo daily bars (`^GSPC`, `^NDX`, `^TNX`, `^IRX`, tickers), the BLS unemployment rate (v1 API, no key, cached 12 hours) and the US Treasury's daily par yields for the month-end 10y-3m curve (no key, cached 12 hours; `^TNX` / `^IRX` only fill months it did not answer for). BEAR clears only on a month-end close at or above the 10-month average. Cached 30 minutes.

### `GET /api/swing`

The Swing Planner screener: one row per stock (about 120 large US stocks, plus `?extra=TER,ASML` for up to 60 more) with `state` (BUY / WATCH / BLOCKED / WAIT), price, ATR, 12-1 and 6 month return, trend, dip and the past record per reward vs risk (0.5 to 3), with stops held to `?maxStop=15|20|25|100` % of the price (default 100 = no limit); the SPY 200-day filter; and `missing` tickers. Signals use the last finished session. Data: Yahoo daily bars, 10 years, kept in memory and refreshed every 30 minutes; the first request after a restart takes about 5 seconds.

### `GET /api/swing/plan`

Past odds of one plan: `symbol`, `dir` (long / short), `entry`, `stop`, `target`, `bars` (5-120), `sample` (`any` day or buy `signal` days). Returns how often the target or the stop came first, the winning %, the average result in R after costs and typical days held, for the stock and for the whole list, plus the likely 10-day range and 6 months of closes. `compare=1` adds `compare`: the same entry and stop with the target at every reward vs risk. 400 when a level is on the wrong side of the entry, 404 without price history.

### `GET /api/zones`

The DCA & Cycles table: one row per stock on the Swing Planner list, in moat-finder, or in `?extra=TER,ASML` (up to 60), with `lists` naming where it came from. Each row has the price, DCA Zones verdict, 2X / 3X / 4X lines, Smart Money Zone, `target` (the lower of the 4X line and the top of the Smart Money Zone), `distPct` (price above it in %), `marketCap` in US dollars (Yahoo share count x price, null when unknown), and the `weekly` and `daily` cycle: age, next-low window, `window` (`early` / `open` / `over`), last low and any possible new low. `missing` lists stocks without a price or 7 finished months; `note` says when the moat-finder list was not available. The first request after a restart takes about 15 seconds.

### `GET /api/zones/:symbol`

The same row for one stock, plus 2 years of closes and its weekly cycle lows. 404 without 7 finished months of prices.

### `PUT /api/rules/tickers` (admin)

`{ tickers: string[] }` (1-30 symbols) - saves the DCA ticker list in `signal.app_settings` (key `rules`, default SPY, QQQ) and returns the rebuilt Rules payload.

### `GET /api/sec/:ticker`

Dashboard Fundamentals tab: `{ ticker, name, source: 'stored' | 'live' | null, reason, snapshot }`. `snapshot` has TTM revenue / operating income / net income / FCF, margins, year-on-year growth of the latest quarter, cash, share count, market cap (newest filed shares x latest Yahoo price, split-adjusted), P/E, price / sales, FCF yield and the last 8 quarters. Reads `sec_quarters` first; other US filers are fetched from SEC companyfacts when `SEC_USER_AGENT` is set. Cached 6 hours per ticker.

### `GET /api/fundamentals/leverage`

Both Fundamentals tabs, read only from the stored `sec_*` tables: `rows` - one operating leverage row per eligible moat-finder ticker (latest quarter's operating income, margin now and a year ago, revenue YoY, incremental margin, DOL, rank, last 8 quarters); `fcf` - one free cash flow row per ticker (latest quarter's FCF, previous quarter, QoQ and YoY change, rising-quarter streak, FCF margin, cash & equivalents, last 8 quarters), with market cap (newest SEC share count x current Yahoo price, refreshed every 15 minutes) and FCF yield on both row types; the tickers left out with a reason, and the current sync job. If moat-finder has tickers never classified yet, the request starts a background sync for just those (the page polls while it runs). Returns 503 when the service role key or the migration is missing.

### `POST /api/fundamentals/sync` (admin)

Body `{ "mode": "daily" | "full" }`. `daily` re-checks every moat-finder ticker's newest SEC filing and downloads figures only where a new 10-Q/10-K appeared; `full` re-downloads every company's history. Runs in the background (202); 409 while a sync is running. SEC requests are spaced ~250 ms apart (about 4 per second, under SEC's 10 per second limit).

### `GET /api/leaps`

Latest LEAPS screen: market state (SPY off its 52-week high, VIX, Market Quality Score), every candidate-list name with its quality checks, the contract each book would buy with break-even / +100% stock prices and sell limit, Signa confirmation; paper positions (with price levels from their actual fill) and each book's cash and equity. 503 without the service role key or migration `20261025_leaps.sql`.

### `GET /api/leaps/runs`, `GET /api/leaps/runs/:id`, `POST /api/leaps/run` (admin), `DELETE /api/leaps/runs/:id` (admin)

Saved LEAPS backtests (the newest set of L1/L2/L3 runs, the running job), one run's trades, equity curve and SPY benchmark; start a background backtest with `{ "from", "to" }` (202; 409 while one runs; from 2012 onward).

### `GET /health`

Health check. Returns `{ status: "ok", ts: "..." }`.

---

## Data Sources

| Metric | Source | Notes |
| --- | --- | --- |
| SPY, QQQ, IWM prices + history | Yahoo Finance v8 Chart API | Free, no key |
| VIX (^VIX) | Yahoo Finance | 2-year history for percentile |
| 10Y Treasury (^TNX) | Yahoo Finance | Level + 20d slope |
| 10y-3m yield curve (Rules page) | US Treasury daily par yields | Month-end value; Yahoo `^TNX` - `^IRX` as fallback |
| Dollar Index (UUP) | Yahoo Finance | UUP ETF as DXY proxy |
| Sector ETFs | Yahoo Finance | QQQ, XLF, XLE, XLV, XLI, XLY, XLP, XLU, XLB, XLRE, XLC, ITA, SPY, PDBC |
| Sub-sector ETFs | Yahoo Finance | SMH, IGV, AIPO, AIS, DRAM, EUV, XBI, IHI, URA, XOP, KRE, ICLN, TAN, FCG, GC=F, SI=F, COPX, CL=F, NASA |
| FOMC dates | Hardcoded | `backend/src/lib/fomc.ts` - update annually |
| Fed stance | Hardcoded | `backend/src/lib/fomc.ts` - update as conditions change |
| Stock signals | Signa.ai API | Entry/stop/target, triggers, risk, EMAs (requires `SIGNA_API_KEY`) |
| Options flow + dark pool + gamma | Signa.ai API | Synthesized into directional assessment (requires `SIGNA_API_KEY`) |
| Fundamentals | Signa.ai API | Valuation, growth, margins, health, analyst data (requires `SIGNA_API_KEY`) |
| Terminal analysis | Signa.ai --> Gemini 1.5 Flash --> template | Priority chain; template is the built-in fallback |

> **Breadth note:** True market breadth requires paid data. This dashboard approximates breadth using 11 S&P sector ETFs and IWM vs SPY relative performance - directionally accurate but not identical to full-universe breadth.

---

## Configuration & Customisation

### Adjusting scoring thresholds

Edit `backend/src/services/scoring.ts` - each `score*` function is self-contained. Decision thresholds live in `backend/src/routes/market.ts`.

### Switching AI provider

Set `AI_PROVIDER=none` in `.env` to disable Gemini and always use template analysis.

### Refreshing the FOMC calendar

Edit `backend/src/lib/fomc.ts` - update `FOMC_DATES` annually when the Fed publishes its schedule, and update `getFedStance()` to reflect current monetary policy.

---

## Design System

The UI uses a Stripe-inspired design system defined in `frontend/src/lib/colors.ts` as CSS custom properties. Toggle between light and dark mode with the **◐ Dark / ◑ Light** button in the header.

Key tokens (light mode --> dark mode):

- **Ink (text):** `#0d253d` --> `#e2e8f0`
- **Canvas:** `#ffffff` --> `#0d1b2e`
- **Border:** `#e3e8ee` --> `#253a55`
- **Primary:** `#533afd` --> `#7c6dff`
- **Bull:** `#059669` --> `#10b981`
- **Bear:** `#ea2261` --> `#f43f6e`
- **Warn:** `#d97706` --> `#f59e0b`

All tokens are CSS custom properties in `frontend/src/index.css` under `:root` (light) and `[data-theme="dark"]` (dark). Components never need per-component dark mode code.

---

## Limitations & Disclaimers

- **Not financial advice.** Educational and informational purposes only.
- Market data is delayed or end-of-day depending on Yahoo Finance's cache. Real-time accuracy is not guaranteed.
- Breadth metrics approximate from sector ETFs. Full NYSE/Nasdaq breadth requires a paid subscription.
- The FOMC calendar and Fed stance in `fomc.ts` are hardcoded. Keep them updated.
- Yahoo Finance's unofficial API has no SLA. If it goes down, the app shows an error state with retry.

---

## License

MIT - see [LICENSE](LICENSE).
