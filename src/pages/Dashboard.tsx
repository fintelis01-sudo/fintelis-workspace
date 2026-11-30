
import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Grid2X2,
  History,
  LayoutDashboard,
  ListChecks,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  Workflow,
  X,
} from 'lucide-react';

import { useAuth } from '../lib/auth';
import { Link } from '../lib/router';
import { Eyebrow } from '../components/ui';
import { Ticker } from '../components/Ticker';

type Destination = {
  title: string;
  description: string;
  path: string;
  category: 'Everyday' | 'Resources' | 'System';
  icon: typeof Building2;
  accent: string;
  featured?: boolean;
};

const DESTINATIONS: Destination[] = [
  {
    title: 'Residence Listing',
    description: 'Explore residence and property information in one place.',
    path: '/residence-listing',
    category: 'Everyday',
    icon: Building2,
    accent: 'text-brand-emerald',
    featured: true,
  },
  {
    title: 'Master Listing',
    description: 'Access the central property listing records.',
    path: '/master-listing',
    category: 'Everyday',
    icon: Table2,
    accent: 'text-brand-gold',
    featured: true,
  },
  {
    title: 'Tracker Sheet',
    description: 'Keep track of your work and follow-ups.',
    path: '/sheet',
    category: 'Everyday',
    icon: ListChecks,
    accent: 'text-brand-emerald',
    featured: true,
  },
  {
    title: 'PR Sheet',
    description: 'Access public relations records and resources.',
    path: '/pr-sheet',
    category: 'Resources',
    icon: FileSpreadsheet,
    accent: 'text-brand-gold',
  },
  {
    title: 'Google Drive',
    description: 'Access shared company files and documents.',
    path: '/drive',
    category: 'Resources',
    icon: FolderOpen,
    accent: 'text-brand-emerald',
  },
  {
    title: 'Admin Instructions',
    description: 'Find internal guidance and working procedures.',
    path: '/instructions',
    category: 'Resources',
    icon: ShieldCheck,
    accent: 'text-brand-gold',
  },
  {
    title: 'Documents',
    description: 'Create and organise structured documents.',
    path: '/documents',
    category: 'System',
    icon: FileText,
    accent: 'text-brand-emerald',
  },
  {
    title: 'Workflows',
    description: 'Explore workspace processes and handoffs.',
    path: '/workflows',
    category: 'System',
    icon: Workflow,
    accent: 'text-brand-gold',
  },
];

const FILTERS = ['All', 'Everyday', 'Resources', 'System'] as const;
type Filter = (typeof FILTERS)[number];

export function Dashboard() {
  const { profile, user } = useAuth();

  const hour = new Date().getHours();
  const greeting =
    hour < 12
      ? 'Good morning'
      : hour < 18
        ? 'Good afternoon'
        : 'Good evening';

  const displayName =
    profile?.displayName ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'there';

  const firstName = displayName.trim().split(/\s+/)[0];

  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState('');

  const visibleDestinations = useMemo(() => {
    const term = search.trim().toLowerCase();

    return DESTINATIONS.filter((item) => {
      const matchesFilter =
        filter === 'All' || item.category === filter;

      const matchesSearch =
        !term ||
        item.title.toLowerCase().includes(term) ||
        item.description.toLowerCase().includes(term);

      return matchesFilter && matchesSearch;
    });
  }, [filter, search]);

  const everydayTools = visibleDestinations.filter(
    (item) => item.category === 'Everyday',
  );

  const resources = visibleDestinations.filter(
    (item) => item.category === 'Resources',
  );

  const systemTools = visibleDestinations.filter(
    (item) => item.category === 'System',
  );

  return (
    <main className="min-h-full overflow-hidden pb-14">
      <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8 lg:px-10">

        {/* WELCOME */}
        <section className="relative overflow-hidden rounded-3xl border border-brand-light/10 bg-brand-slate px-6 py-6 shadow-sm sm:px-9 sm:py-7">
          <div className="pointer-events-none absolute -right-12 -top-24 h-64 w-64 rounded-full border border-brand-emerald/10" />
          <div className="pointer-events-none absolute -right-4 -top-16 h-44 w-44 rounded-full border border-brand-emerald/10" />
          <div className="pointer-events-none absolute right-20 top-12 h-28 w-28 rounded-full bg-brand-emerald/10 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-2xl">
              <div className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-light/45">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-emerald" />
                Fintelis Workspace
              </div>

              <p className="text-sm text-brand-light/55">{greeting},</p>

              <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                {firstName}
                <span className="text-brand-emerald">.</span>
              </h1>

              <p className="mt-2 max-w-lg text-sm leading-6 text-brand-light/55">
                Your space to find what you need, pick up where you left off,
                and get things moving.
              </p>
            </div>

            <a
              href="#workspace"
              className="workspace-primary group inline-flex w-fit shrink-0 items-center gap-3 rounded-xl px-5 py-3 text-sm font-semibold"
            >
              Explore workspace
              <ArrowUpRight
                size={16}
                className="transition-transform group-hover:translate-x-1 group-hover:-translate-y-1"
              />
            </a>
          </div>
        </section>

        {/* LOOPING TAPE */}
        <Ticker />

        {/* WORKSPACE HEADER + SEARCH */}
        <section id="workspace" className="scroll-mt-8">
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <Eyebrow>YOUR WORKSPACE</Eyebrow>
              <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Everything in its place.
              </h2>
              <p className="mt-1.5 text-sm text-brand-light/50">
                Pick a tool and continue in your own way.
              </p>
            </div>

            <div className="relative w-full lg:max-w-sm">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-light/35"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search your workspace..."
                aria-label="Search your workspace"
                className="workspace-control w-full rounded-xl py-3 pl-10 pr-10 text-sm outline-none placeholder:text-brand-light/35 focus:border-brand-emerald/50"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-brand-light/45 transition-colors hover:text-brand-light"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* FILTER TOOLBAR */}
          <div className="mb-7 flex flex-col gap-3 rounded-2xl border border-brand-light/10 bg-brand-slate/70 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2" aria-label="Filter workspace">
              {FILTERS.map((item) => {
                const active = filter === item;

                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(item)}
                    className={
                      active
                        ? 'workspace-primary rounded-full px-4 py-2 text-xs font-semibold'
                        : 'workspace-control rounded-full px-4 py-2 text-xs font-medium'
                    }
                  >
                    {item}
                  </button>
                );
              })}
            </div>

            <span className="px-1 text-xs text-brand-light/40">
              {visibleDestinations.length} {visibleDestinations.length === 1 ? 'destination' : 'destinations'}
            </span>
          </div>

          {/* EVERYDAY TOOLS */}
          {everydayTools.length > 0 && (
            <section className="mb-9">
              <div className="mb-4 flex items-center gap-3">
                <span className="h-2 w-2 rounded-full bg-brand-emerald" />
                <h3 className="text-xs font-semibold uppercase tracking-[0.17em] text-brand-light/55">
                  Everyday tools
                </h3>
                <span className="h-px flex-1 bg-brand-light/10" />
              </div>

              <div className="grid gap-3 md:grid-cols-12">
                {everydayTools.map((item) => {
                  const Icon = item.icon;
                  const isResidence = item.title === 'Residence Listing';
                  const isMaster = item.title === 'Master Listing';

                  return (
                    <Link
                      key={item.title}
                      to={item.path}
                      className={`group relative flex min-h-[190px] flex-col justify-between overflow-hidden rounded-2xl border border-brand-light/10 bg-brand-slate p-5 transition-all duration-300 hover:-translate-y-1 hover:border-brand-emerald/35 hover:shadow-xl hover:shadow-brand-emerald/5 sm:p-6 ${
                        isResidence
                          ? 'md:col-span-6'
                          : isMaster
                            ? 'md:col-span-3'
                            : 'md:col-span-3'
                      }`}
                    >
                      <div
                        className={`pointer-events-none absolute -right-12 -top-12 rounded-full blur-2xl transition-all duration-500 group-hover:bg-brand-emerald/15 ${
                          isResidence
                            ? 'h-48 w-48 bg-brand-emerald/[0.09]'
                            : 'h-36 w-36 bg-brand-emerald/[0.045]'
                        }`}
                      />

                      <div className="relative flex items-start justify-between">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-brand-light/10 bg-brand-dark transition-transform duration-300 group-hover:rotate-[-4deg] group-hover:scale-105">
                          <Icon size={20} className={item.accent} />
                        </div>

                        <ArrowUpRight
                          size={18}
                          className="text-brand-light/30 transition-all duration-200 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-brand-emerald"
                        />
                      </div>

                      <div className="relative mt-8">
                        <h4 className="font-display text-xl font-semibold tracking-tight">
                          {item.title}
                        </h4>
                        <p className="mt-2 max-w-sm text-sm leading-6 text-brand-light/50">
                          {item.description}
                        </p>
                      </div>

                      <div className="relative mt-5 flex items-center gap-2 border-t border-brand-light/10 pt-4 text-[10px] font-semibold uppercase tracking-[0.15em] text-brand-light/40 transition-colors group-hover:text-brand-emerald">
                        Open workspace
                        <ChevronRight
                          size={14}
                          className="transition-transform group-hover:translate-x-1"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* RESOURCES */}
          {resources.length > 0 && (
            <section className="mb-9">
              <div className="mb-4 flex items-center gap-3">
                <span className="h-2 w-2 rounded-full bg-brand-gold" />
                <h3 className="text-xs font-semibold uppercase tracking-[0.17em] text-brand-light/55">
                  Resources
                </h3>
                <span className="h-px flex-1 bg-brand-light/10" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {resources.map((item) => {
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.title}
                      to={item.path}
                      className="group flex min-h-[104px] items-center gap-4 rounded-2xl border border-brand-light/10 bg-brand-slate p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-emerald/35 hover:shadow-lg hover:shadow-brand-emerald/5"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-dark">
                        <Icon size={19} className={item.accent} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-semibold">{item.title}</h4>
                        <p className="mt-1 text-xs leading-5 text-brand-light/45">
                          {item.description}
                        </p>
                      </div>

                      <ChevronRight
                        size={16}
                        className="shrink-0 text-brand-light/25 transition-all group-hover:translate-x-1 group-hover:text-brand-emerald"
                      />
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* SYSTEM TOOLS */}
          {systemTools.length > 0 && (
            <section className="mb-9">
              <div className="mb-4 flex items-center gap-3">
                <span className="h-2 w-2 rounded-full bg-brand-sky" />
                <h3 className="text-xs font-semibold uppercase tracking-[0.17em] text-brand-light/55">
                  Workspace tools
                </h3>
                <span className="h-px flex-1 bg-brand-light/10" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {systemTools.map((item) => {
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.title}
                      to={item.path}
                      className="group flex items-center gap-4 rounded-2xl border border-brand-light/10 bg-brand-slate p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-emerald/35"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-dark">
                        <Icon size={19} className={item.accent} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-semibold">{item.title}</h4>
                        <p className="mt-1 text-xs leading-5 text-brand-light/45">
                          {item.description}
                        </p>
                      </div>

                      <ArrowUpRight
                        size={17}
                        className="text-brand-light/30 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-emerald"
                      />
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* EMPTY SEARCH STATE */}
          {visibleDestinations.length === 0 && (
            <div className="rounded-2xl border border-dashed border-brand-light/20 bg-brand-slate/50 px-6 py-14 text-center">
              <Search size={25} className="mx-auto text-brand-light/35" />
              <p className="mt-4 text-sm font-semibold">Nothing found here.</p>
              <p className="mt-1 text-xs text-brand-light/45">
                Try another keyword or clear your filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('All');
                }}
                className="workspace-primary mt-5 rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Clear search and filters
              </button>
            </div>
          )}
        </section>

        {/* FUTURE FEATURES */}
        <section className="mt-12">
          <div className="mb-4 flex flex-col gap-1">
            <Eyebrow>IN DEVELOPMENT</Eyebrow>
            <h2 className="mt-1 font-display text-xl font-semibold tracking-tight sm:text-2xl">
              More connected.
            </h2>
            <p className="text-sm text-brand-light/45">
              More visibility and better ways to stay organised.
            </p>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <article className="rounded-2xl border border-brand-light/10 bg-brand-slate p-5 transition-colors hover:border-brand-gold/30 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-dark">
                  <History size={19} className="text-brand-gold" />
                </div>
                <span className="rounded-full border border-brand-light/10 px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-brand-light/40">
                  Planned
                </span>
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold">
                Log History
              </h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-brand-light/50">
                A clear record of important workspace changes, actions and
                updates, designed to make work traceable.
              </p>
              <div className="mt-5 flex items-center gap-2 border-t border-brand-light/10 pt-4 text-xs text-brand-light/35">
                <History size={13} />
                Activity timeline
              </div>
            </article>

            <article className="rounded-2xl border border-brand-light/10 bg-brand-slate p-5 transition-colors hover:border-brand-emerald/30 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-dark">
                  <LayoutDashboard size={19} className="text-brand-emerald" />
                </div>
                <span className="rounded-full border border-brand-light/10 px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-brand-light/40">
                  Planned
                </span>
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold">
                Notification Centre
              </h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-brand-light/50">
                Important system alerts and updates, with direct access to
                relevant records when action is needed.
              </p>
              <div className="mt-5 flex items-center gap-2 border-t border-brand-light/10 pt-4 text-xs text-brand-light/35">
                <Sparkles size={13} />
                Important workspace updates
              </div>
            </article>
          </div>
        </section>

        {/* FOOTER */}
        <footer className="mt-12 flex flex-col justify-between gap-3 border-t border-brand-light/10 pt-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs text-brand-light/40">
            <Grid2X2 size={13} />
            Fintelis Workspace
          </div>
          <p className="text-xs text-brand-light/35">
            Built around the way you work.
          </p>
        </footer>
      </div>
    </main>
  );
}
