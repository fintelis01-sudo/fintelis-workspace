import { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Search, Copy, X, Send, MessageSquare } from 'lucide-react';
import { useAuth } from '../lib/auth';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
type Comment = { id: string; user_name?: string; comment?: string; status?: string; created_at?: unknown };
type Entry = {
  id: string; residence_name?: string; residence_key?: string; unit_number?: string;
  contact_name?: string; contact_id?: string; latest_comment?: string;
  lead_status?: string; latest_status?: string; last_follow_up_at?: unknown; updated_at?: unknown;
};
function dateText(value: unknown) {
  if (!value) return '—';
  const v = value as { _seconds?: number; seconds?: number; toDate?: () => Date };
  const d = typeof v.toDate === 'function' ? v.toDate() : new Date((v._seconds ?? v.seconds ?? 0) * 1000);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-GB');
}
export function PersonalTracker() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<Entry | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [comment, setComment] = useState('');
  const [status, setStatus] = useState('Available for Rent');
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  async function token() { if (!user) throw new Error('Please sign in again.'); return user.getIdToken(); }
  async function load() {
    if (!user) return;
    setLoading(true); setError('');
    try {
      const idToken = await token();
      const response = await fetch(`${API}/api/gateway/v1/personal-tracker`, { headers: { Authorization: `Bearer ${idToken}` }, cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Unable to load tracker.');
      setEntries(Array.isArray(body.entries) ? body.entries : []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load tracker.'); }
    finally { setLoading(false); }
  }
  async function openEntry(entry: Entry) {
    setActive(entry); setComments([]); setComment(''); setModalError(''); setCommentsLoading(true);
    try {
      const idToken = await token();
      const params = new URLSearchParams({ residenceKey: entry.residence_key || '', unitNumber: entry.unit_number || '' });
      const response = await fetch(`${API}/api/gateway/v1/activity/follow-up/comments?${params}`, { headers: { Authorization: `Bearer ${idToken}` }, cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Unable to load comments.');
      setComments(Array.isArray(body.comments) ? body.comments : []);
      setStatus(entry.latest_status || entry.lead_status || 'Available for Rent');
    } catch (e) { setModalError(e instanceof Error ? e.message : 'Unable to load comments.'); }
    finally { setCommentsLoading(false); }
  }
  async function saveComment() {
    if (!active || !comment.trim()) return;
    setSaving(true); setModalError('');
    try {
      const idToken = await token();
      const response = await fetch(`${API}/api/gateway/v1/activity/follow-up`, {
        method: 'POST', headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ residenceKey: active.residence_key, residenceName: active.residence_name, unitNumber: active.unit_number, contactId: active.contact_id, contactName: active.contact_name, status, comment: comment.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Unable to save follow-up.');
      setComment(''); await openEntry({ ...active, latest_status: status }); await load();
    } catch (e) { setModalError(e instanceof Error ? e.message : 'Unable to save follow-up.'); }
    finally { setSaving(false); }
  }
  useEffect(() => { void load(); }, [user]);
  const filtered = useMemo(() => entries.filter(e => [e.residence_name,e.unit_number,e.contact_name,e.contact_id,e.latest_comment,e.latest_status].join(' ').toLowerCase().includes(search.toLowerCase())), [entries, search]);
  const unconfirmed = filtered.filter(e => e.lead_status !== 'CONFIRMED');
  const confirmed = filtered.filter(e => e.lead_status === 'CONFIRMED');
  function printPdf() { window.print(); }
  const section = (title: string, rows: Entry[]) => <section className="mt-7 rounded-2xl border border-brand-light/10 bg-brand-slate/40 p-4 sm:p-5"><h2 className="mb-4 text-sm font-semibold">{title} <span className="ml-2 text-xs text-brand-light/40">{rows.length}</span></h2><div className="overflow-x-auto"><table className="w-full min-w-[900px] border-collapse text-left text-xs"><thead><tr className="border-b border-brand-light/10 text-[10px] uppercase tracking-wider text-brand-light/45">{['No.','Date','Owner name','Contact no.','Unit no.','Residence','Latest update','Details / remarks',''].map(x=><th key={x} className="px-3 py-3">{x}</th>)}</tr></thead><tbody>{rows.map((e,i)=><tr key={e.id} className="border-b border-brand-light/[0.06] align-top hover:bg-brand-light/[0.03]"><td className="px-3 py-3">{i+1}</td><td className="px-3 py-3 whitespace-nowrap">{dateText(e.last_follow_up_at || e.updated_at)}</td><td className="px-3 py-3">{e.contact_name || '—'}</td><td className="px-3 py-3">{e.contact_id || '—'}</td><td className="px-3 py-3 font-semibold">{e.unit_number || '—'}</td><td className="px-3 py-3">{e.residence_name || '—'}</td><td className="px-3 py-3">{e.latest_status || '—'}</td><td className="px-3 py-3 whitespace-pre-wrap">{e.latest_comment || '—'}</td><td className="px-3 py-3"><button type="button" onClick={() => void openEntry(e)} className="inline-flex items-center gap-1 rounded-lg border border-brand-emerald/30 px-2.5 py-2 text-[10px] text-brand-emerald hover:bg-brand-emerald/10"><MessageSquare size={12}/>Follow-up</button></td></tr>)}</tbody></table>{!rows.length && <p className="py-8 text-center text-xs text-brand-light/40">No records yet.</p>}</div></section>;
  return <main className="min-h-full bg-brand-dark px-4 py-7 text-brand-light sm:px-7"><div className="mx-auto max-w-[1500px]"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-brand-emerald">MY WORKSPACE</p><h1 className="mt-2 text-2xl font-semibold">Personal Tracker</h1><p className="mt-1 text-xs text-brand-light/45">Your followed-up properties and confirmed leads. Select a unit to reopen its comments.</p></div><div className="flex gap-2 print:hidden"><button onClick={load} className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-light/10 px-3 text-xs"><RefreshCw size={14}/> Refresh</button><button onClick={printPdf} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-emerald px-4 text-xs font-semibold text-brand-dark"><Download size={14}/> Save PDF</button></div></div><div className="mt-6 flex flex-wrap items-center gap-3 print:hidden"><div className="relative min-w-[240px] flex-1"><Search size={15} className="absolute left-3 top-3 text-brand-light/35"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search owner, unit or residence" className="h-10 w-full rounded-xl border border-brand-light/10 bg-brand-slate pl-9 pr-3 text-xs outline-none"/></div><div className="rounded-xl border border-brand-light/10 px-4 py-2 text-xs">{entries.length} total leads</div></div>{error && <p className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">{error}</p>}{loading ? <p className="py-16 text-center text-sm text-brand-light/45">Loading your tracker…</p> : <>{section('A — NO REPLY / NOT CONFIRMED',unconfirmed)}{section('B — CONFIRMED LEADS',confirmed)}</>}</div>
    {active && <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={e=>{if(e.target===e.currentTarget)setActive(null);}}><section className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-brand-light/15 bg-brand-slate shadow-2xl"><header className="flex items-start justify-between border-b border-brand-light/10 p-5"><div><p className="text-[10px] font-semibold uppercase tracking-wider text-brand-emerald">Personal tracker · Follow-up history</p><h2 className="mt-1 text-lg font-semibold">{active.unit_number}</h2><p className="mt-1 text-xs text-brand-light/50">{active.residence_name} · {active.contact_name || 'Contact unavailable'}</p></div><button onClick={()=>setActive(null)} className="rounded-lg p-2 text-brand-light/60 hover:bg-brand-light/10"><X size={18}/></button></header><div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">{modalError && <p className="rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">{modalError}</p>}<div><h3 className="mb-3 text-xs font-semibold">Comments and updates</h3>{commentsLoading ? <p className="py-6 text-center text-xs text-brand-light/45">Loading comments…</p> : comments.length ? <div className="space-y-3">{comments.map(c=><article key={c.id} className="rounded-xl border border-brand-light/10 bg-brand-dark/35 p-3"><div className="flex justify-between gap-3"><span className="text-xs font-semibold">{c.user_name || 'Team member'}</span><span className="text-[10px] text-brand-light/40">{dateText(c.created_at)}</span></div>{c.status && <p className="mt-1 text-[10px] font-semibold text-brand-emerald">{c.status}</p>}<p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-brand-light/75">{c.comment}</p></article>)}</div> : <p className="rounded-xl border border-dashed border-brand-light/15 p-6 text-center text-xs text-brand-light/40">No comments recorded yet.</p>}</div><div className="border-t border-brand-light/10 pt-4"><h3 className="mb-3 text-xs font-semibold">Add another update</h3><label className="block text-[10px] text-brand-light/55">Latest update<select value={status} onChange={e=>setStatus(e.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-brand-light/15 bg-brand-dark px-3 text-xs text-brand-light"><option>Available for Rent</option><option>Available for Sale</option><option>Available for Rent (Expected)</option><option>Waiting for more details</option><option>Not Available</option><option>No reply / Blank</option></select></label><textarea value={comment} onChange={e=>setComment(e.target.value)} rows={3} placeholder="Write a follow-up comment…" className="mt-3 w-full rounded-xl border border-brand-light/15 bg-brand-dark p-3 text-xs text-brand-light placeholder:text-brand-light/30"/><div className="mt-3 flex justify-end"><button onClick={()=>void saveComment()} disabled={saving || !comment.trim()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-emerald px-4 text-xs font-semibold text-brand-dark disabled:opacity-50">{saving?<RefreshCw size={14} className="animate-spin"/>:<Send size={14}/>} {saving?'Saving…':'Save Follow-up'}</button></div></div></div></section></div>}
    <style>{`@media print { body { background:white!important; } .bg-brand-dark,.bg-brand-slate { background:white!important; color:#111!important; } main { background:white!important; color:#111!important; padding:0!important; } section { break-inside:avoid; border:1px solid #ccc!important; background:white!important; } table { color:#111!important; } th,td { border-color:#ddd!important; } button,input { display:none!important; } }`}</style></main>;
}
