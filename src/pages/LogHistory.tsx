
import { useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../lib/auth';

const API = (
  import.meta.env.VITE_API_URL || 'http://localhost:4000'
).replace(/\/$/, '');

type Entry = {
  id: string;
  actorName?: string;
  actorEmail?: string;
  action?: string;
  entityType?: string;
  residenceName?: string;
  unitNumber?: string;
  details?: string;
  content?: string;
  createdAt?: string;
};

export function LogHistory() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');

  async function load() {
    if (!user) return;

    setLoading(true);
    setError('');

    try {
      const token = await user.getIdToken();

const response = await fetch(`${API}/api/gateway/v1/activity/all`, {
  headers: {
    Authorization: `Bearer ${token}`,
  },
        cache: 'no-store',
      });

const contentType = response.headers.get('content-type') || '';

if (!contentType.includes('application/json')) {
  const responseText = await response.text();
  console.error('Unexpected API response:', responseText.slice(0, 500));

  throw new Error(
    'The API returned HTML instead of JSON. Check your backend URL and deployment.'
  );
}

const body = await response.json();

      if (!response.ok) {
        throw new Error(body.error || 'Unable to load audit history.');
      }

      setEntries(body.entries || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit history.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [user]);

  const visible = useMemo(() => {
    const q = search.toLowerCase();

    return entries.filter((entry) => {
      const matchesAction = !action || entry.action === action;
      const text = [
        entry.actorName,
        entry.actorEmail,
        entry.action,
        entry.entityType,
        entry.residenceName,
        entry.unitNumber,
        entry.details,
        entry.content,
      ].join(' ').toLowerCase();

      return matchesAction && text.includes(q);
    });
  }, [entries, search, action]);

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[.18em] text-brand-emerald">
            Administration
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-brand-light">
            Audit Log
          </h1>
          <p className="mt-2 text-sm text-brand-light/50">
            Review who accessed the workspace and what actions were recorded.
          </p>
        </div>

        <button
          onClick={() => void load()}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-brand-light hover:bg-white/5"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="mt-7 flex flex-wrap gap-3">
        <label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/[.03] px-3">
          <Search size={16} className="text-brand-light/40" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, property or activity..."
            className="h-11 w-full bg-transparent text-sm text-brand-light outline-none"
          />
        </label>

        <select
          value={action}
          onChange={(e) => setAction(e.target.value)}
          className="rounded-xl border border-white/10 bg-brand-dark px-4 text-sm text-brand-light"
        >
          <option value="">All actions</option>
          <option value="LOGIN">Login</option>
          <option value="LOGOUT">Logout</option>
          <option value="CREATE">Unit added</option>
          <option value="BULK_IMPORT">Bulk import</option>
          <option value="FOLLOW_UP">Follow-up</option>
          <option value="UPDATE">Update</option>
          <option value="DELETE">Delete</option>
        </select>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-white/10">
        {loading ? (
          <p className="p-8 text-center text-sm text-brand-light/50">
            Loading audit records...
          </p>
        ) : error ? (
          <p className="p-8 text-center text-sm text-red-300">{error}</p>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center text-brand-light/45">
            <Activity size={25} className="mx-auto mb-3" />
            No matching audit records.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-white/[.04] text-xs uppercase tracking-wider text-brand-light/45">
                <tr>
                  <th className="px-5 py-4">Date & time</th>
                  <th className="px-5 py-4">User</th>
                  <th className="px-5 py-4">Action</th>
                  <th className="px-5 py-4">Property / Unit</th>
                  <th className="px-5 py-4">Details</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((entry) => (
                  <tr key={entry.id} className="border-t border-white/[.06]">
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-brand-light/55">
                      {entry.createdAt
                        ? new Date(entry.createdAt).toLocaleString('en-MY')
                        : 'Pending'}
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-brand-light">
                        {entry.actorName || 'Unknown'}
                      </p>
                      <p className="mt-1 text-xs text-brand-light/40">
                        {entry.actorEmail || ''}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-xs font-semibold text-brand-emerald">
                      {(entry.action || 'ACTIVITY').replaceAll('_', ' ')}
                    </td>
                    <td className="px-5 py-4 text-xs text-brand-light/65">
                      {entry.residenceName || entry.entityType || '—'}
                      {entry.unitNumber ? ` · ${entry.unitNumber}` : ''}
                    </td>
                    <td className="max-w-sm whitespace-pre-wrap px-5 py-4 text-xs text-brand-light/55">
                      {entry.content || entry.details || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-3 text-xs text-brand-light/35">
        Showing up to 500 most recent records.
      </p>
    </div>
  );
}
