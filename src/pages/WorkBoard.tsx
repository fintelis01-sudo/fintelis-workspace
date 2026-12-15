import { useEffect, useState, type ReactNode } from 'react';
import { ExternalLink, RefreshCw, X } from 'lucide-react';
import { useAuth } from '../lib/auth';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
// Stage moves are saved in this browser only until the backend can store them.
const STORE_KEY = 'fintelis:workboard-stages';

type Stage = 'contacted' | 'confirmed' | 'drafted' | 'posted';
type Move = { stage: Stage; by: string; at: string; url?: string };
type Activity = { user_name?: string; residence_name?: string; unit_number?: string; created_at?: unknown };
type Fields = Record<string, unknown>;

type Lead = {
  id: string;
  residence?: { name?: string };
  listing?: string | null;
  status?: string | null;
  remarks?: string | null;
  listingUrl?: string | null;
  createdByName?: string | null;
  property?: Fields | null;
  contact?: { name?: string | null; phone?: string | null; email?: string | null } | null;
  propertyDetails?: { parsed?: unknown };
};

const COLUMNS: { stage: Stage; title: string; note: string; dot: string }[] = [
  { stage: 'contacted', title: 'Contacted', note: 'Details still incomplete', dot: 'bg-sky-400' },
  { stage: 'confirmed', title: 'Confirmed Lead', note: 'All property details filled', dot: 'bg-amber-400' },
  { stage: 'drafted', title: 'Drafted', note: 'Ready to post', dot: 'bg-violet-400' },
  { stage: 'posted', title: 'Posted on PropertyGuru', note: 'Live listings', dot: 'bg-brand-emerald' },
];

const text = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());

// Every item here must be filled before a lead counts as Confirmed.
function details(lead: Lead) {
  const p = (lead.property || {}) as Fields;
  const parsed = (lead.propertyDetails?.parsed || {}) as Fields;
  const i = (parsed.propertyDetails || parsed) as Fields;
  const unit = text(p.unitNumber);
  const rent = text(p.rentalPrice || i.rent_price);
  const sale = text(p.salePrice || i.sell_price);
  const kind = text(lead.listing).toUpperCase();
  const price = [
    sale && !(kind === 'RENT') ? `RM ${sale}` : '',
    rent && !(kind === 'SALE') ? `RM ${rent}/month` : '',
  ].filter(Boolean).join(' · ');
  return {
    unit,
    residence: text(lead.residence?.name),
    values: {
      'Owner name': text(lead.contact?.name),
      'Contact': text(lead.contact?.phone || lead.contact?.email),
      'Address': text(p.address || i.address) || (unit ? `${unit}, ${text(lead.residence?.name)}` : ''),
      'Price': price,
      'Built-up (sqft)': text(p.builtUp || i.built_up),
      'Bedrooms': text(p.bedrooms || i.bedrooms),
      'Bathrooms': text(p.bathrooms || i.bathrooms),
      'Car park': text(p.carparks || i.carparks),
      'Furnishing': text(p.furnishing || i.furnishing),
    } as Record<string, string>,
  };
}

function stageOf(lead: Lead, move?: Move): Stage {
  if (['posted', 'published', 'live'].includes(text(lead.status).toLowerCase())) return 'posted';
  if (move) return move.stage;
  if (text(lead.status).toLowerCase() === 'drafted') return 'drafted';
  return Object.values(details(lead).values).every(Boolean) ? 'confirmed' : 'contacted';
}

function readMoves(): Record<string, Move> {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch { return {}; }
}

function isGuruUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && /(^|\.)propertyguru\.com(\.my)?$/.test(url.hostname);
  } catch { return false; }
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/45 p-0 backdrop-blur-md sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-brand-light/15 bg-brand-dark/80 p-5 shadow-2xl backdrop-blur-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-brand-light/50 hover:bg-brand-light/10"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function WorkBoard() {
  const { user, profile } = useAuth();
  const me = profile?.displayName || user?.displayName || user?.email || 'Unknown user';
  const [leads, setLeads] = useState<Lead[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [moves, setMoves] = useState<Record<string, Move>>(readMoves);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<Lead | null>(null);
  const [linking, setLinking] = useState<Lead | null>(null);
  const [url, setUrl] = useState('');
  const [tab, setTab] = useState<Stage>('contacted');

  async function loadWorkboard() {
    if (!user) { setLeads([]); setLoading(false); setError('Please sign in to view the Workboard.'); return; }
    setLoading(true);
    setError('');
    try {
      const token = await user.getIdToken();
      const options: RequestInit = { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' };
      const response = await fetch(`${API}/api/gateway/v1/workboard`, options);
      const body = await response.json();
      if (!response.ok) {
        const detail = Array.isArray(body.details)
          ? body.details.map((d: { residence?: string; message?: string }) => `${d.residence || 'Residence'}: ${d.message || 'Load failed'}`).join(' | ')
          : '';
        throw new Error(`${body.error || 'Unable to load Workboard data.'} ${detail}`);
      }
      setLeads(body.leads || []);
      // Names are a bonus: the board still loads if history fails.
      fetch(`${API}/api/gateway/v1/activity/history`, options)
        .then((r) => (r.ok ? r.json() : null))
        .then((b) => setActivities(Array.isArray(b?.entries) ? b.entries : []))
        .catch(() => setActivities([]));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load Workboard data.');
      setLeads([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadWorkboard();
    const refresh = () => { void loadWorkboard(); };
    window.addEventListener('fintelis:workboard-refresh', refresh);
    return () => window.removeEventListener('fintelis:workboard-refresh', refresh);
  }, [user]);

  function save(next: Record<string, Move>) {
    setMoves(next);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch { setError('This browser could not save the change.'); }
  }

  const move = (id: string, stage: Stage, link?: string) =>
    save({ ...moves, [id]: { stage, by: me, at: new Date().toISOString(), url: link ?? moves[id]?.url } });

  const undo = (id: string) => {
    const next = { ...moves };
    delete next[id];
    save(next);
  };

  function person(lead: Lead) {
    const moved = moves[lead.id];
    if (moved) return { label: 'Moved by', name: moved.by };
    if (lead.createdByName) return { label: 'Created by', name: lead.createdByName };
    const d = details(lead);
    const entry = activities.find((a) => d.unit && text(a.unit_number) === d.unit && text(a.residence_name) === d.residence);
    return entry?.user_name ? { label: 'Last activity by', name: entry.user_name } : { label: 'Created by', name: 'Not recorded' };
  }

  function card(lead: Lead, stage: Stage) {
    const d = details(lead);
    const missing = Object.keys(d.values).filter((k) => !d.values[k]);
    const who = person(lead);
    const link = moves[lead.id]?.url || lead.listingUrl || '';

    return (
      <article key={lead.id} className="flex min-h-[200px] w-full flex-col md:landscape:aspect-square overflow-hidden rounded-2xl border border-brand-light/10 bg-brand-slate/75 p-3.5 transition-colors hover:border-brand-emerald/30">
        <button type="button" onClick={() => setViewing(lead)} title="View details" className="min-h-0 flex-1 overflow-hidden text-left">
          <h3 className="truncate text-base font-semibold">{d.unit ? `Unit ${d.unit}` : 'Unit not stated'}</h3>
          <p className="truncate text-xs text-brand-light/50">{d.residence || 'Residence not stated'}</p>
          <p className="mt-2 truncate text-lg font-semibold tabular-nums">{d.values.Price || 'Price not stated'}</p>
          <p className="truncate text-xs text-brand-light/60">{d.values['Owner name'] || 'No owner name'} · {d.values.Contact || 'No contact'}</p>
          {stage === 'contacted' && missing.length > 0 && <p className="mt-2 line-clamp-2 text-[11px] text-amber-400">Missing: {missing.join(', ')}</p>}
        </button>

        <div className="mt-2 flex items-center gap-2 rounded-xl bg-brand-light/[0.05] px-2.5 py-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-emerald/20 text-xs font-bold text-brand-emerald">{who.name[0]?.toUpperCase()}</span>
          <div className="min-w-0">
            <p className="text-[10px] leading-tight text-brand-light/45">{who.label}</p>
            <p className="truncate text-xs font-semibold" title={who.name}>{who.name}</p>
          </div>
          {moves[lead.id] && <button type="button" onClick={() => undo(lead.id)} className="ml-auto text-[10px] text-brand-light/40 underline hover:text-brand-light">Undo</button>}
        </div>

        {(stage === 'confirmed' || stage === 'drafted') && (
          <label className="mt-2 flex h-11 cursor-pointer items-center md:h-9 gap-2 text-xs font-medium text-brand-light/75">
            <input type="checkbox" checked={false} onChange={() => (stage === 'confirmed' ? move(lead.id, 'drafted') : (setUrl(link), setLinking(lead)))} className="h-4 w-4 accent-brand-emerald" />
            {stage === 'confirmed' ? 'Mark as drafted' : 'Mark as posted'}
          </label>
        )}
        {stage === 'posted' && (link && /^https?:\/\//.test(link)
          ? <a href={link} target="_blank" rel="noreferrer" className="mt-2 flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-emerald md:h-9 text-xs font-semibold text-brand-dark hover:brightness-110">Open on PropertyGuru <ExternalLink size={13} /></a>
          : <button type="button" onClick={() => { setUrl(''); setLinking(lead); }} className="mt-2 h-11 rounded-xl border border-brand-emerald/30 md:h-9 text-xs font-semibold text-brand-emerald">Add PropertyGuru link</button>)}
      </article>
    );
  }

  const inStage = (stage: Stage) => leads.filter((l) => stageOf(l, moves[l.id]) === stage);

  return (
    <main className="min-h-full bg-brand-dark px-3 pb-10 pt-5 text-brand-light sm:px-6 sm:pt-7 lg:px-8">
      <div className="mx-auto max-w-[1720px]">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">Workboard</h1>
            <p className="mt-1 text-sm text-brand-light/50">Contacted → Confirmed → Drafted → Posted (right to left). Stage moves are saved on this device only.</p>
          </div>
          <button type="button" onClick={() => void loadWorkboard()} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-full border border-brand-light/10 px-4 text-xs font-semibold hover:border-brand-emerald/30 disabled:opacity-40">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> {loading ? 'Loading…' : 'Refresh'}
          </button>
        </header>

        {error && <div role="alert" className="mb-4 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-xs text-red-300">{error}</div>}

        {/* Phones: one stage at a time, contacted on the right */}
        <div role="tablist" className="mb-3 flex gap-2 overflow-x-auto pb-1 [direction:rtl] md:hidden">
          {COLUMNS.map((column) => (
            <button key={column.stage} type="button" role="tab" aria-selected={tab === column.stage} onClick={() => setTab(column.stage)} className={`flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold [direction:ltr] ${tab === column.stage ? 'border-brand-emerald/40 bg-brand-emerald/15 text-brand-emerald' : 'border-brand-light/10 text-brand-light/60'}`}>
              <span className={`h-2 w-2 rounded-full ${column.dot}`} />{column.title}
              <span className="tabular-nums opacity-70">{inStage(column.stage).length}</span>
            </button>
          ))}
        </div>

        {/* Tablet and desktop: right to left, contacted on the right, posted on the left */}
        <div className="grid items-start gap-3 md:grid-cols-2 md:[direction:rtl] xl:grid-cols-4">
          {COLUMNS.map((column) => {
            const items = inStage(column.stage);
            return (
              <section key={column.stage} className={`min-w-0 rounded-2xl border border-brand-light/10 bg-brand-slate/25 p-2.5 [direction:ltr] md:block ${tab === column.stage ? 'block' : 'hidden'}`}>
                <div className="mb-3 flex items-center justify-between gap-2 px-1 pt-1">
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-sm font-semibold"><span className={`h-2 w-2 shrink-0 rounded-full ${column.dot}`} />{column.title}</h2>
                    <p className="mt-0.5 text-[11px] text-brand-light/40">{column.note}</p>
                  </div>
                  <span className="rounded-full border border-brand-light/10 px-2.5 py-1 text-xs font-semibold tabular-nums">{items.length}</span>
                </div>
                <div className="space-y-2.5 md:max-h-[calc(100vh-240px)] overflow-y-auto">
                  {items.length ? items.map((lead) => <div key={lead.id}>{card(lead, column.stage)}</div>) : <p className="rounded-xl border border-dashed border-brand-light/10 p-5 text-center text-xs text-brand-light/40">{loading ? 'Loading…' : 'No leads here.'}</p>}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {viewing && (
        <Modal title={`${details(viewing).residence} · ${details(viewing).unit}`} onClose={() => setViewing(null)}>
          {[...Object.entries(details(viewing).values), ['Status', text(viewing.status)], ['Remarks', text(viewing.remarks)]].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 border-b border-brand-light/[0.07] py-2 text-sm last:border-0">
              <span className="text-brand-light/45">{label}</span>
              <span className="text-right">{value || '—'}</span>
            </div>
          ))}
        </Modal>
      )}

      {linking && (
        <Modal title="Add PropertyGuru link" onClose={() => setLinking(null)}>
          <form onSubmit={(e) => { e.preventDefault(); if (!isGuruUrl(url.trim())) return; move(linking.id, 'posted', url.trim()); setLinking(null); }}>
            <input autoFocus type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.propertyguru.com.my/…" className="h-11 w-full rounded-xl border border-brand-light/15 bg-brand-light/[0.05] px-3 text-sm outline-none focus:border-brand-emerald/70" />
            {url && !isGuruUrl(url.trim()) && <p className="mt-2 text-xs text-red-300">Enter an https PropertyGuru link.</p>}
            <button type="submit" disabled={!isGuruUrl(url.trim())} className="mt-4 h-11 w-full rounded-full bg-brand-emerald text-sm font-semibold text-brand-dark disabled:opacity-40">Move to Posted</button>
          </form>
        </Modal>
      )}
    </main>
  );
}

export default WorkBoard;