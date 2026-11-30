import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Building2, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { go } from '../lib/router';

type Residence = { key: string; id: string; name: string };

const API_BASE =
  (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

export function ResidencesDirectory() {
  const { user } = useAuth();
  const [residences, setResidences] = useState<Residence[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadResidences = useCallback(async () => {
    if (!user) {
      setResidences([]);
      setLoading(false);
      setError('Please sign in to view residences.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${API_BASE}/api/gateway/v1/residences`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Your sign-in session has expired. Please sign in again.');
        }
        throw new Error('Unable to load the residence directory.');
      }
      const result = await response.json();
      setResidences(Array.isArray(result.residences) ? result.residences : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load residences.');
      setResidences([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { void loadResidences(); }, [loadResidences]);

  const filtered = residences.filter((residence) => {
    const term = search.trim().toLowerCase();
    return !term || `${residence.name} ${residence.id} ${residence.key}`.toLowerCase().includes(term);
  });

  return (
    <main className="min-h-full bg-brand-dark pb-10 text-brand-light">
      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-brand-emerald" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-light/45">Property Intelligence</p>
            </div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-brand-light sm:text-4xl">Residences</h1>
            <p className="mt-2 text-sm text-brand-light/50">Select a residence to view its unit inventory and property information.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 sm:w-[280px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-light/35" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search residences..."
                aria-label="Search residences"
                className="h-10 w-full rounded-xl border border-brand-light/10 bg-white px-3 pl-9 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-brand-emerald/50"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadResidences()}
              disabled={loading}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-light/10 px-3 text-xs text-brand-light/75 transition hover:bg-brand-light/5 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh
            </button>
          </div>
        </header>

        <section className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-light/10 bg-brand-light/[0.03] px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-brand-light">Residence directory</p>
            <p className="mt-1 text-[11px] text-brand-light/45">
              {loading ? 'Loading registered residences...' : `${filtered.length} of ${residences.length} residences`}
            </p>
          </div>
          <span className="rounded-full border border-brand-emerald/20 bg-brand-emerald/10 px-3 py-1 text-[10px] font-semibold text-brand-emerald">Backend registry</span>
        </section>

        {error && <div className="mb-5 rounded-xl border border-red-400/20 bg-red-400/5 px-4 py-3 text-xs text-red-300">{error}</div>}

        {loading ? (
          <div className="rounded-2xl border border-brand-light/10 bg-brand-light/[0.03] px-5 py-16 text-center text-xs text-brand-light/45">Loading residences from Gateway...</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-brand-light/10 bg-brand-light/[0.03] px-5 py-16 text-center">
            <Building2 size={26} className="mx-auto text-brand-light/30" />
            <p className="mt-3 text-sm font-medium text-brand-light">{residences.length === 0 ? 'No registered residences found' : 'No matching residences'}</p>
            <p className="mt-1 text-xs text-brand-light/45">
              {residences.length === 0 ? 'Check the backend residence registry and try refreshing.' : 'Try another search term.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((residence) => (
              <button
                key={residence.key}
                type="button"
                onClick={() => go(`/residences/${encodeURIComponent(residence.key)}`)}
                className="group flex min-h-[150px] w-full flex-col justify-between rounded-2xl border border-brand-light/10 bg-brand-light/[0.035] p-5 text-left transition hover:-translate-y-0.5 hover:border-brand-emerald/30 hover:bg-brand-light/[0.06] focus:outline-none focus:ring-2 focus:ring-brand-emerald/50"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-xl border border-brand-emerald/20 bg-brand-emerald/10 text-brand-emerald"><Building2 size={20} /></span>
                  <span className="rounded-lg border border-brand-light/10 px-2 py-1 text-[10px] font-medium text-brand-light/45">{residence.id}</span>
                </div>
                <div className="mt-5 flex items-end justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold tracking-wide text-brand-light">{residence.name}</h2>
                    <p className="mt-1 text-[10px] text-brand-light/40">Open residence inventory</p>
                  </div>
                  <ArrowRight size={17} className="shrink-0 text-brand-light/35 transition group-hover:translate-x-1 group-hover:text-brand-emerald" />
                </div>
              </button>
            ))}
          </div>
        )}

        <p className="mt-6 text-[10px] text-brand-light/35">Read-only · Residence details are loaded from the Gateway registry and Google Sheets.</p>
      </div>
    </main>
  );
}
