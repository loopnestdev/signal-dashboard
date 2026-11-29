import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { C } from '../lib/colors';
import { fetchSettings, saveSettings, SettingsSaveError } from '../lib/api';
import { supabase } from '../lib/supabase';
import type { AiProvider, SettingsResponse, TradingSettings } from '../types/market';
import { InfoTip } from './InfoTip';

const label = { fontSize: '11px', letterSpacing: '0.08em', fontWeight: 600, color: C.inkMute, textTransform: 'uppercase' as const };

// Form values are kept as strings so a half-typed number ("1.", "") doesn't snap back while editing.
type Path = string;
type FieldSpec = { path: Path; label: string; tip: string; prefix?: string; suffix?: string; step?: number };

const getAt = (o: unknown, path: Path): unknown => path.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown>)?.[k], o);

function setAt<T>(o: T, path: Path, value: unknown): T {
  const copy = structuredClone(o) as Record<string, unknown>;
  const parts = path.split('.');
  let cur = copy;
  for (const p of parts.slice(0, -1)) cur = cur[p] as Record<string, unknown>;
  cur[parts[parts.length - 1]] = value;
  return copy as T;
}

const SECTIONS: Array<{ title: string; tip: string; fields: FieldSpec[] }> = [
  {
    title: 'LEAPS books (LEAPS rules 5)',
    tip: 'The three LEAPS paper books (deep ITM, ATM, OTM) and their backtests each start with this balance. Position size, limits and exits are fixed by the LEAPS rules.',
    fields: [
      { path: 'leaps.startingBalance', label: 'Starting balance per LEAPS book', prefix: '$', step: 5000, tip: 'Each position is up to 10% of the book (5% in a pullback) and needs at least 2 contracts, so this decides which strikes are affordable. You planned $25k-$50k.' },
    ],
  },
];

const ALL_FIELDS = SECTIONS.flatMap(s => s.fields);

const PROVIDERS: Array<{ id: AiProvider; name: string; key?: 'gemini' | 'claude'; envVar?: string; note: string }> = [
  { id: 'gemini', name: 'Gemini (default)', key: 'gemini', envVar: 'GEMINI_API_KEY', note: 'Google Gemini Flash-Lite. Lowest cost.' },
  { id: 'claude', name: 'Claude', key: 'claude', envVar: 'ANTHROPIC_API_KEY', note: 'Anthropic Claude Opus 5.5 at low effort.' },
  { id: 'none', name: 'None', note: 'Built-in template text only; no AI calls.' },
];


function toForm(s: TradingSettings): Record<Path, string> {
  return Object.fromEntries(ALL_FIELDS.map(f => [f.path, String(getAt(s, f.path))]));
}

function fromForm(base: TradingSettings, form: Record<Path, string>, provider: AiProvider): TradingSettings {
  let out = setAt(base, 'ai.provider', provider);
  for (const f of ALL_FIELDS) out = setAt(out, f.path, form[f.path].trim() === '' ? Number.NaN : Number(form[f.path]));
  return out;
}

function Card({ title, tip, children }: { title: string; tip?: string; children: ReactNode }) {
  return (
    <div style={{ background: C.canvas, border: `1px solid ${C.border}`, borderRadius: 14, padding: '18px 20px', boxShadow: C.s1 }}>
      <div style={{ ...label, marginBottom: 14 }}>{title}{tip && <InfoTip tip={tip} />}</div>
      {children}
    </div>
  );
}

export function SettingsView({ canEdit, signedIn }: { canEdit: boolean; signedIn: boolean }) {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [form, setForm] = useState<Record<Path, string>>({});
  const [provider, setProvider] = useState<AiProvider>('gemini');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const apply = useCallback((d: SettingsResponse) => {
    setData(d);
    setForm(toForm(d.settings));
    setProvider(d.settings.ai.provider);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        apply(await fetchSettings());
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load settings');
      } finally {
        setLoading(false);
      }
    })();
  }, [apply]);

  const draft = useMemo(() => (data ? fromForm(data.settings, form, provider) : null), [data, form, provider]);
  const dirty = Boolean(data && draft && JSON.stringify(draft) !== JSON.stringify(data.settings));

  const save = async () => {
    if (!draft) return;
    setSaving(true); setError(null); setDetails([]); setSaved(false);
    try {
      const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token ?? null : null;
      apply(await saveSettings(draft, token));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
      if (e instanceof SettingsSaveError) setDetails(e.details);
    } finally {
      setSaving(false);
    }
  };

  const input = { width: 120, padding: '7px 10px', borderRadius: 8, border: `1px solid ${C.borderInput}`, background: C.canvas, color: C.ink, fontSize: '13px' };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 600, color: C.ink, margin: 0, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 10 }}>
            Settings
          </h2>
          <p style={{ fontSize: '13px', color: C.inkMute, marginTop: 3, marginBottom: 0 }}>
            LEAPS book balance and the AI provider for written summaries. Strategy rules are fixed in code.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => data && (setForm(toForm(data.defaults)), setProvider(data.defaults.ai.provider))}
            disabled={!data || !canEdit || saving}
            style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 9999, padding: '7px 14px', fontSize: '12px', color: C.inkMute, cursor: canEdit ? 'pointer' : 'default', opacity: canEdit ? 1 : 0.5 }}
          >
            Reset to defaults
          </button>
          <button
            onClick={() => { void save(); }}
            disabled={!dirty || !canEdit || saving}
            style={{
              background: dirty && canEdit ? C.primary : C.canvasSoft, color: dirty && canEdit ? C.onPrimary : C.inkMute,
              border: 'none', borderRadius: 9999, padding: '7px 18px', fontSize: '13px', fontWeight: 600,
              cursor: dirty && canEdit && !saving ? 'pointer' : 'default',
            }}
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>

      {!canEdit && (
        <div style={{ background: C.warnBg, border: `1px solid ${C.warnBorder}`, borderRadius: 10, padding: '10px 14px', color: C.warn, fontSize: '13px', marginBottom: 16 }}>
          {signedIn ? 'Only admins can change settings. You can view them here.' : 'Sign in as an admin to change settings.'}
        </div>
      )}
      {error && (
        <div style={{ background: C.bearBg, border: `1px solid ${C.bearBorder}`, borderRadius: 10, padding: '10px 14px', color: C.bear, fontSize: '13px', marginBottom: 16 }}>
          {error}
          {details.length > 0 && <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{details.map(d => <li key={d}>{d}</li>)}</ul>}
        </div>
      )}
      {saved && !dirty && (
        <div style={{ background: C.bullBg, border: `1px solid ${C.bullBorder}`, borderRadius: 10, padding: '10px 14px', color: C.bull, fontSize: '13px', marginBottom: 16 }}>
          Settings saved.
        </div>
      )}

      {loading && <div style={{ padding: '40px 0', textAlign: 'center', color: C.inkMute, fontSize: '13px' }}>Loading settings...</div>}

      {data && draft && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="collector-grid">
            {SECTIONS.map(section => (
              <Card key={section.title} title={section.title} tip={section.tip}>
                {section.fields.map(f => (
                  <div key={f.path} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '6px 0', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '13px', color: C.inkSec }}>{f.label}<InfoTip tip={f.tip} /></span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {f.prefix && <span className="tnum" style={{ fontSize: '12px', color: C.inkMute }}>{f.prefix}</span>}
                      <input
                        className="tnum"
                        type="number"
                        inputMode="decimal"
                        step={f.step}
                        disabled={!canEdit}
                        value={form[f.path] ?? ''}
                        onChange={e => { setSaved(false); setForm(prev => ({ ...prev, [f.path]: e.target.value })); }}
                        style={{ ...input, opacity: canEdit ? 1 : 0.7 }}
                        aria-label={f.label}
                      />
                      {f.suffix && <span style={{ fontSize: '12px', color: C.inkMute, minWidth: 0 }}>{f.suffix}</span>}
                    </span>
                  </div>
                ))}
              </Card>
            ))}
          </div>

          <Card
            title="AI provider for written summaries"
            tip="Writes the market briefing and, later, plain-English trade explanations and weekly summaries. It never decides trades: entries and exits come only from the frozen rules."
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {PROVIDERS.map(p => {
                const hasKey = p.key ? data.aiKeys[p.key] : true;
                return (
                  <label key={p.id} style={{
                    display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, flexWrap: 'wrap',
                    border: `1px solid ${provider === p.id ? C.primaryBorder : C.border}`, background: provider === p.id ? C.primaryBg : 'transparent',
                    cursor: canEdit ? 'pointer' : 'default',
                  }}>
                    <input type="radio" name="ai-provider" checked={provider === p.id} disabled={!canEdit} onChange={() => { setSaved(false); setProvider(p.id); }} />
                    <span style={{ fontSize: '13px', fontWeight: 600, color: C.ink, minWidth: 120 }}>{p.name}</span>
                    <span style={{ fontSize: '12px', color: C.inkSec, flex: 1, minWidth: 180 }}>{p.note}</span>
                    {p.key && (
                      <span style={{ fontSize: '11px', fontWeight: 600, color: hasKey ? C.bull : C.warn }}>
                        {hasKey ? 'Key set on server' : `No key - add ${p.envVar} in Railway`}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
            {provider !== 'none' && !data.aiKeys[provider] && (
              <div style={{ fontSize: '12px', color: C.warn, marginTop: 10 }}>
                Without a key the app falls back to the built-in template text.
              </div>
            )}
          </Card>

          {data.updatedAt && (
            <div style={{ fontSize: '12px', color: C.inkMute }}>Last saved {new Date(data.updatedAt).toLocaleString()}</div>
          )}
        </div>
      )}
    </div>
  );
}
