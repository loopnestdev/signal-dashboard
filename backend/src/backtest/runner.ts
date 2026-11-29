import { getSettings } from '../lib/settings.js';
import { loadMarketData } from './data.js';
import { runBacktest, type BacktestResult } from './engine.js';
import { summarize, type Summary } from './metrics.js';
import type { RunRequest } from './report.js';
import { saveRun } from './store.js';

// One replay of the requested books with the saved settings (npm run backtest).

export interface BookOutcome {
  result: BacktestResult;
  summary: Summary;
  runId: string | null;
}

export async function replay(req: RunRequest, save: boolean, onBook?: (book: string) => void): Promise<{ sessions: string[]; outcomes: BookOutcome[] }> {
  const { settings } = await getSettings();
  const data = await loadMarketData(req.from, req.to);
  const spy = await data.bars('SPY');
  const outcomes: BookOutcome[] = [];
  for (const book of req.books) {
    onBook?.(book);
    const result = await runBacktest(data, book, settings);
    const summary = summarize(result, spy);
    const runId = save ? await saveRun(result, summary, settings) : null;
    outcomes.push({ result, summary, runId });
  }
  return { sessions: data.days, outcomes };
}
