import { useEffect, useState } from 'react';
import { Check, RefreshCw, Save } from 'lucide-react';
import { useAuth } from '../lib/auth';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const TARGETS = [
  'loges6888@gmail.com',
  'sarasarash76@gmail.com',
  'baskar6399@gmail.com',
];

type UserRow = { id: string; email?: string; displayName?: string; name?: string };

export function AdminUserNames() {
  const { user } = useAuth();
  const [rows, setRows] = useState<UserRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [message, setMessage] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    if (!user) return;
    setLoading(true); setError('');
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${API}/api/admin/users`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Unable to load users.');
      const filtered: UserRow[] = (Array.isArray(body.users) ? body.users : [])
        .filter((row: UserRow) => TARGETS.includes(String(row.email || row.id).toLowerCase()))
        .map((row: UserRow) => ({ ...row, email: String(row.email || row.id).toLowerCase() }));
      setRows(filtered);
      setNames(Object.fromEntries(filtered.map((row) => [row.email!, row.displayName || row.name || ''])));
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load users.'); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      if (!user) return;
      try { const token = await user.getIdTokenResult(); if (active && token.claims.admin === true) { setAuthorized(true); void load(); } else if (active) { setAuthorized(false); setLoading(false); } }
      catch { if (active) { setAuthorized(false); setLoading(false); } }
    }
    void init();
    return () => { active = false; };
  }, [user]);

  async function save(email: string) {
    if (!user) return;
    setSaving(email); setError(''); setMessage('');
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${API}/api/admin/users/${encodeURIComponent(email)}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: (names[email] || '').trim() }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Unable to save display name.');
      setMessage(`Display name updated for ${email}.`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save display name.'); }
    finally { setSaving(''); }
  }

  if (!authorized && !loading) return <main className="mx-auto max-w-4xl px-5 py-16 text-sm text-subtle">Administrator access required.</main>;

  return <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
    <div className="mb-7 flex items-center justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-brand-emerald">ADMIN</p><h1 className="mt-2 text-2xl font-semibold">Display names</h1><p className="mt-2 text-sm text-subtle">Edit the names shown in Fintelis Workspace. Account roles and approval status are not changed.</p></div>
      <button onClick={() => void load()} className="btn-sm btn-outline"><RefreshCw size={14}/> Refresh</button>
    </div>
    {error && <p role="alert" className="mb-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
    {message && <p role="status" className="mb-4 rounded-xl border border-brand-emerald/20 bg-brand-emerald/10 p-3 text-sm text-brand-emerald"><Check size={14} className="mr-2 inline"/>{message}</p>}
    <div className="space-y-3">
      {loading ? <p className="py-8 text-sm text-subtle">Loading users…</p> : TARGETS.map((email) => <section key={email} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1 text-xs font-medium text-subtle">{email}<input value={names[email] ?? ''} onChange={(e) => setNames((old) => ({ ...old, [email]: e.target.value }))} placeholder="Display name" className="workspace-control mt-2 h-11 w-full rounded-xl px-3 text-sm"/></label>
        <button disabled={saving === email || !(names[email] || '').trim()} onClick={() => void save(email)} className="btn-sm btn-primary"><Save size={14}/>{saving === email ? 'Saving…' : 'Save name'}</button>
      </section>)}
      {!loading && rows.length === 0 && <p className="text-sm text-subtle">No matching user profiles were found. Confirm these accounts have documents in the users collection.</p>}
    </div>
  </main>;
}
