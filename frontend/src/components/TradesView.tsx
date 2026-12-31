import { C } from '../lib/colors';
import { LeapsView } from './LeapsView';
import { SwingView } from './SwingView';
import { ZonesView } from './ZonesView';

// One tab per trading strategy: add an entry here and render its view below
export type TradesTab = 'swing' | 'zones' | 'leaps';
const TABS: { id: TradesTab; label: string }[] = [
  { id: 'swing', label: 'Swing Planner' },
  { id: 'zones', label: 'DCA & Cycles' },
  { id: 'leaps', label: 'LEAPS' },
];

interface Props {
  tab: TradesTab;
  onTabChange: (t: TradesTab) => void;
  watchlist: string[];
  canRun: boolean;
  onAnalyze: (ticker: string) => void;
}

export function TradesView({ tab, onTabChange, watchlist, canRun, onAnalyze }: Props) {
  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 600, color: C.ink, margin: '0 0 12px', letterSpacing: '-0.02em' }}>Trades</h2>
      <div style={{ display: 'flex', marginBottom: 16, borderBottom: `1px solid ${C.border}`, overflowX: 'auto' }}>
        {TABS.map(t => {
          const active = t.id === tab;
          return (
            <button key={t.id} type="button" aria-pressed={active} onClick={() => onTabChange(t.id)} style={{
              padding: '9px 16px', border: 'none', borderBottom: `2px solid ${active ? C.primary : 'transparent'}`, background: 'none',
              color: active ? C.primary : C.inkMute, fontSize: '13px', fontWeight: active ? 600 : 400, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
            }}>
              {t.label}
            </button>
          );
        })}
      </div>
      {tab === 'swing' && <SwingView watchlist={watchlist} onAnalyze={onAnalyze} />}
      {tab === 'zones' && <ZonesView watchlist={watchlist} onAnalyze={onAnalyze} />}
      {tab === 'leaps' && <LeapsView canRun={canRun} onAnalyze={onAnalyze} />}
    </div>
  );
}
