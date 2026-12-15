import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  ChevronDown,
  FileText,
  House,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Table2,
  Workflow,
  X,
  History,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, go } from '../lib/router';
import { Button, Kbd, Logo, ThemeToggle } from './ui';
import { useAuth } from '../lib/auth';
import { isRestrictedWorkspaceUser } from '../lib/access';
import { Magnetic } from './Magnetic';
import { TextScramble } from './TextScramble';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

type ActivityEntry = {
  id: string;
  user_name?: string;
  action?: string;
  residence_name?: string;
  unit_number?: string;
  contact_name?: string;
  comment?: string;
  created_at?: unknown;
};

function formatActivityDate(value: unknown) {
  if (!value) return '—';

  let date: Date;

  if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value);
  } else {
    const timestamp = value as {
      _seconds?: number;
      seconds?: number;
      toDate?: () => Date;
    };

    date = typeof timestamp.toDate === 'function'
      ? timestamp.toDate()
      : new Date((timestamp._seconds ?? timestamp.seconds ?? 0) * 1000);
  }

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-MY', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

export const NAV = [
  { to: '/home', label: 'Home', icon: House },
  { to: '/WorkBoard', label: 'Workboard', icon: Workflow },
  { to: '/master-listing', label: 'Master Listing', icon: Table2 },
  { to: '/residences', label: 'Residences', icon: House },
  { to: '/personal-tracker', label: 'Tracker Sheets', icon: FileText },
  { to: '/log-history', label: 'Audit Log', icon: History },
];

const active = (route: string, to: string) => route.startsWith(to);

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

export function Shell({ route, children }: { route: string; children: React.ReactNode }) {
  const [palette, setPalette] = useState(false);
  const [menu, setMenu] = useState(false);
  const [leadIntakeOpen, setLeadIntakeOpen] = useState(false);
  const [actualAdmin, setActualAdmin] = useState(false);

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState('');

  const { user, profile, signOut } = useAuth();
  const name = profile?.displayName || user?.displayName || user?.email || 'Account';
  const restrictedWorkspace = isRestrictedWorkspaceUser(user?.email);
  const visibleNav = [
    ...(restrictedWorkspace ? NAV.filter((item) => item.to !== '/personal-tracker') : NAV),
    ...(actualAdmin ? [{ to: '/admin/users', label: 'User Names', icon: Settings }] : []),
  ];

  useEffect(() => {
    let active = true;
    async function checkAdmin() {
      if (!user) { setActualAdmin(false); return; }
      try {
        const token = await user.getIdTokenResult();
        if (active) setActualAdmin(token.claims.admin === true);
      } catch { if (active) setActualAdmin(false); }
    }
    void checkAdmin();
    return () => { active = false; };
  }, [user]);

  const logout = async () => {
    await signOut();
    go('/login');
  };

  async function loadActivities() {
    if (!user) return;

    setActivityLoading(true);
    setActivityError('');

    try {
      const token = await user.getIdToken();

      const response = await fetch(`${API}/api/gateway/v1/activity/history`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });

      const body = await response.json();

      if (!response.ok) {
        throw new Error(body.error || 'Unable to load activity history.');
      }

      setActivities(Array.isArray(body.entries) ? body.entries.slice(0, 10) : []);
    } catch (error) {
      setActivityError(
        error instanceof Error ? error.message : 'Unable to load activity history.'
      );
    } finally {
      setActivityLoading(false);
    }
  }

  function openNotifications() {
    setNotificationsOpen(true);
    void loadActivities();
  }

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => !p);
      }

      if (e.key === 'Escape') {
        setPalette(false);
        setMenu(false);
        setNotificationsOpen(false);
      }
    };

    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-white/5 bg-brand-dark/80 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-4 sm:px-6 lg:px-8">
          <Magnetic>
            <Link to="/home" className="flex items-center gap-3">
              <Logo size={36} />
              <span className="font-['Libre_Baskerville'] text-2xl font-bold tracking-wide">
                LE'FINTELIS
              </span>
            </Link>
          </Magnetic>

          <nav className="mx-auto hidden items-center gap-4 md:flex">
            {visibleNav.map(({ to, label }) => (
              <Magnetic key={to}>
                <Link
                  to={to}
                  className={`px-2 py-2 text-xs font-medium uppercase tracking-widest transition-colors ${
                    active(route, to)
                      ? 'text-brand-emerald'
                      : 'text-brand-light/70 hover:text-brand-emerald'
                  }`}
                >
                  <TextScramble text={label} />
                </Link>
              </Magnetic>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3 md:ml-0">
            <button
              onClick={() => setPalette(true)}
              className="hidden h-9 items-center gap-2 rounded-full border border-white/10 bg-white/5 pl-3.5 pr-2 text-xs text-brand-light/50 transition-colors hover:border-brand-emerald/30 sm:flex"
            >
              <Search size={14} /> Search <Kbd>⌘K</Kbd>
            </button>

            <Magnetic>
              <Button size="sm" onClick={() => setLeadIntakeOpen(true)}>
                <Plus size={14} />
                <TextScramble text="New" />
              </Button>
            </Magnetic>

            <ThemeToggle />

            {/* Notification button */}
            <button
              onClick={() => notificationsOpen ? setNotificationsOpen(false) : openNotifications()}
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
              className={`relative rounded-full p-2 transition-colors ${
                notificationsOpen
                  ? 'text-brand-emerald bg-brand-emerald/10'
                  : 'text-brand-light/60 hover:text-brand-emerald'
              }`}
            >
              <Bell size={18} />
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-brand-emerald shadow-[0_0_8px_rgba(23,70,224,0.8)]" />
            </button>

            <div className="relative">
              <button
                onClick={() => setMenu((m) => !m)}
                aria-label="Account"
                title={name}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-emerald/15 text-[12px] font-medium text-brand-emerald ring-2 ring-brand-dark"
              >
                {initials(name)}
              </button>

              {menu && (
                <>
                  <div className="fixed inset-0" onClick={() => setMenu(false)} />
                  <div className="absolute right-0 top-11 w-56 rounded-2xl border border-white/10 bg-brand-dark/95 p-1.5 shadow-2xl backdrop-blur-xl">
                    <div className="px-3 py-2">
                      <p className="truncate text-sm font-medium">{name}</p>
                      <p className="truncate text-xs text-brand-light/40">{user?.email}</p>
                    </div>
                    <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-brand-light/70 hover:bg-white/5 hover:text-brand-emerald">
                      <Settings size={15} /> Settings
                    </button>
                    <button
                      onClick={logout}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-brand-light/70 hover:bg-white/5 hover:text-brand-emerald"
                    >
                      <LogOut size={15} /> Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <nav className="no-scrollbar flex gap-4 overflow-x-auto border-t border-white/5 px-4 py-2 md:hidden">
          {visibleNav.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              className={`shrink-0 text-xs font-medium uppercase tracking-widest ${
                active(route, to) ? 'text-brand-emerald' : 'text-brand-light/60'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </header>

      {/* Notification activity popup */}
      <AnimatePresence>
        {notificationsOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setNotificationsOpen(false)}
              className="fixed inset-0 z-50 bg-black/25"
            />

            <motion.section
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="fixed right-4 top-[76px] z-[60] flex max-h-[min(620px,calc(100vh-100px))] w-[calc(100%-2rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-white/10 bg-brand-dark/95 shadow-2xl backdrop-blur-2xl sm:right-8"
            >
              <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-brand-emerald">
                    WORKSPACE UPDATES
                  </p>
                  <h2 className="mt-1 text-base font-semibold text-brand-light">
                    Activity & Notifications
                  </h2>
                  <p className="mt-1 text-[11px] text-brand-light/40">
                    Your latest workspace activity
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => void loadActivities()}
                    disabled={activityLoading}
                    aria-label="Refresh activity"
                    className="rounded-lg p-2 text-brand-light/45 transition-colors hover:bg-white/5 hover:text-brand-emerald disabled:opacity-40"
                  >
                    <RefreshCw size={15} className={activityLoading ? 'animate-spin' : ''} />
                  </button>
                  <button
                    onClick={() => setNotificationsOpen(false)}
                    aria-label="Close notifications"
                    className="rounded-lg p-2 text-brand-light/45 transition-colors hover:bg-white/5 hover:text-brand-light"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {activityLoading && activities.length === 0 ? (
                  <div className="py-14 text-center text-xs text-brand-light/45">
                    <RefreshCw size={20} className="mx-auto mb-3 animate-spin" />
                    Loading activity...
                  </div>
                ) : activityError ? (
                  <div className="p-5 text-center">
                    <p className="text-xs text-red-300">{activityError}</p>
                    <button
                      onClick={() => void loadActivities()}
                      className="mt-3 text-xs font-medium text-brand-emerald hover:underline"
                    >
                      Try again
                    </button>
                  </div>
                ) : activities.length === 0 ? (
                  <div className="py-14 text-center">
                    <History size={25} className="mx-auto mb-3 text-brand-light/20" />
                    <p className="text-sm text-brand-light/60">No activity yet</p>
                    <p className="mt-1 text-xs text-brand-light/35">
                      New workspace activity will appear here.
                    </p>
                  </div>
                ) : (
                  <div>
                    {activities.map((entry) => (
                      <article
                        key={entry.id}
                        className="flex gap-3 border-b border-white/[0.06] px-4 py-4 last:border-0 hover:bg-white/[0.025]"
                      >
                        <div className="mt-0.5 rounded-xl bg-brand-emerald/10 p-2 text-brand-emerald">
                          <Activity size={15} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-xs font-semibold text-brand-light">
                              {(entry.action || 'ACTIVITY').replaceAll('_', ' ')}
                            </p>
                            <time className="shrink-0 text-[10px] text-brand-light/35">
                              {formatActivityDate(entry.created_at)}
                            </time>
                          </div>

                          {(entry.residence_name || entry.unit_number || entry.contact_name) && (
                            <p className="mt-1 text-[11px] text-brand-light/55">
                              {entry.residence_name}
                              {entry.unit_number ? ` · Unit ${entry.unit_number}` : ''}
                              {entry.contact_name ? ` · ${entry.contact_name}` : ''}
                            </p>
                          )}

                          {entry.user_name && (
                            <p className="mt-1 text-[10px] text-brand-light/35">
                              By {entry.user_name}
                            </p>
                          )}

                          {entry.comment && (
                            <p className="mt-2 whitespace-pre-wrap text-[11px] text-brand-light/40">
                              {entry.comment}
                            </p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-white/[0.07] p-3">
                <button
                  onClick={() => {
                    setNotificationsOpen(false);
                    go('/log-history');
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-emerald/10 px-4 py-3 text-xs font-semibold text-brand-emerald transition-colors hover:bg-brand-emerald/15"
                >
                  View All Activity
                  <ArrowUpRight size={14} />
                </button>
              </div>
            </motion.section>
          </>
        )}
      </AnimatePresence>

      <main className="flex-1">{children}</main>

      <AnimatePresence>
        {leadIntakeOpen && (
          <LeadIntakeModal
            onClose={() => setLeadIntakeOpen(false)}
            onSaved={() => {
              setLeadIntakeOpen(false);
              window.dispatchEvent(new CustomEvent('fintelis:workboard-refresh'));
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {palette && <Palette onClose={() => setPalette(false)} onSignOut={logout} items={visibleNav} restrictedWorkspace={restrictedWorkspace} />}
      </AnimatePresence>
    </div>
  );
}

function Palette({ onClose, onSignOut, items: navItems, restrictedWorkspace }: { onClose: () => void; onSignOut: () => void; items: typeof NAV; restrictedWorkspace: boolean }) {
  const [q, setQ] = useState('');

  const items: { label: string; to?: string; icon: typeof Plus }[] = [
    ...navItems.map((n) => ({ label: `Go to ${n.label}`, to: n.to, icon: n.icon })),
    ...(!restrictedWorkspace ? [{ label: 'Create a new sheet', to: '/sheet', icon: Plus }] : []),
    { label: 'Sign out', icon: LogOut },
  ].filter((i) => i.label.toLowerCase().includes(q.toLowerCase()));

  const pick = (to?: string) => {
    if (to) go(to);
    else onSignOut();
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.12 }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[15vh]"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.97, y: -6 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.97 }}
        transition={{ duration: 0.15 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-brand-dark/95 shadow-[0_0_60px_rgba(23,70,224,0.08)] backdrop-blur-xl"
      >
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-4">
          <Search size={16} className="text-white/40" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && items[0] && pick(items[0].to)}
            placeholder="Search documents, sheets, or actions"
            className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-white/35"
          />
        </div>

        <ul className="max-h-72 overflow-auto p-1.5">
          {items.map(({ label, to, icon: Icon }) => (
            <li key={label}>
              <button
                onClick={() => pick(to)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-white/80 hover:bg-white/[0.07]"
              >
                <Icon size={16} className="text-white/45" />
                {label}
              </button>
            </li>
          ))}
          {!items.length && (
            <li className="px-3 py-6 text-center text-sm text-white/40">
              No results for “{q}”. Try a document name or action.
            </li>
          )}
        </ul>
      </motion.div>
    </motion.div>
  );
}

function LeadIntakeModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const [residences, setResidences] = useState<{ key: string; name: string }[]>([]);
  const [loadingResidences, setLoadingResidences] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({
    residence_key: '', unit_number: '', contact_name: '', contact_number: '',
    lead_type: 'follow_up', listing: '', remarks: '',
    tower: '', unit_type: '', property_type: '', address: '', built_up: '',
    bedrooms: '', additional_rooms: '', bathrooms: '', carparks: '',
    furnishing: '', sell_price: '', rent_price: '', tenancy_availability: '',
    land_size: '', renovation: '', current_tenancy: '',
  });

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) { setError('Please sign in again.'); setLoadingResidences(false); return; }
      try {
        const token = await user.getIdToken();
        const response = await fetch(`${API}/api/gateway/v1/residences`, {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'Unable to load residences.');
        if (active) {
          const list = Array.isArray(body.residences) ? body.residences : [];
          setResidences(list);
          if (list.length) setForm((current) => ({ ...current, residence_key: current.residence_key || list[0].key }));
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load residences.');
      } finally { if (active) setLoadingResidences(false); }
    }
    void load();
    return () => { active = false; };
  }, [user]);

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) { setError('Please sign in again.'); return; }
    setSaving(true); setError(''); setSuccess('');
    try {
      const token = await user.getIdToken();
      const { residence_key, unit_number, contact_name, contact_number, lead_type, listing, remarks, ...property_details } = form;
      const response = await fetch(`${API}/api/gateway/v1/leads/intake`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ residence_key, unit_number, contact_name, contact_number, lead_type, listing, remarks, property_details }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Unable to save lead.');
      setSuccess(body.message || 'Lead saved successfully.');
      window.setTimeout(() => onSaved(), 450);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save lead.');
    } finally { setSaving(false); }
  }

  const inputClass = 'mt-1.5 h-11 w-full rounded-xl border border-brand-light/10 bg-brand-light/[0.04] px-3.5 text-sm font-normal text-brand-light outline-none transition placeholder:text-brand-light/30 hover:border-brand-light/20 focus:border-brand-emerald/70 focus:bg-brand-light/[0.07] focus:ring-4 focus:ring-brand-emerald/15 disabled:opacity-50 [&>option]:bg-brand-dark [&>option]:text-brand-light';
  const labelClass = 'block text-xs font-medium text-brand-light/65';
  const sectionClass = 'rounded-2xl border border-brand-light/[0.08] bg-brand-light/[0.025] p-4 sm:p-5';
  const headingClass = 'text-sm font-semibold text-brand-light';
  const fields: [keyof typeof form, string, string?][] = [
    ['tower', 'Block / Tower'], ['unit_type', 'Unit Type'], ['property_type', 'Property Type'],
    ['address', 'Address'], ['built_up', 'Built-up (sqft)', 'number'], ['land_size', 'Land Size'],
    ['bedrooms', 'Bedrooms'], ['additional_rooms', 'Additional Rooms'], ['bathrooms', 'Bathrooms'],
    ['carparks', 'Car Parks'], ['furnishing', 'Furnishing'], ['renovation', 'Renovation'],
    ['current_tenancy', 'Current Tenancy'], ['sell_price', 'Selling Price'],
    ['rent_price', 'Rental Price'], ['tenancy_availability', 'Tenancy / Availability'],
  ];

  return (
    <motion.div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/45 p-3 backdrop-blur-md sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <motion.section initial={{ opacity: 0, y: 14, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.985 }} transition={{ duration: 0.18 }} className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-brand-light/15 bg-brand-dark/70 shadow-[0_30px_80px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-2xl backdrop-saturate-150">
        {/* soft light behind the glass */}
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand-emerald/20 blur-3xl" />

        <div className="relative flex items-start justify-between gap-4 border-b border-brand-light/10 px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex items-center gap-3.5">
            <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-brand-emerald/25 bg-brand-emerald/15 text-brand-emerald sm:flex"><Plus size={20} /></div>
            <div>
              <h2 className="text-lg font-semibold text-brand-light">Add lead / follow-up</h2>
              <p className="mt-0.5 text-xs text-brand-light/50">A new unit is created only when it does not already exist.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-full border border-brand-light/10 bg-brand-light/5 p-2 text-brand-light/50 transition hover:bg-brand-light/10 hover:text-brand-light" aria-label="Close"><X size={16} /></button>
        </div>

        <form onSubmit={submit} className="relative flex min-h-0 flex-col">
          <div className="min-h-0 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <section className={sectionClass}>
              <h3 className={`mb-4 ${headingClass}`}>Lead information</h3>
              <div className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2">
                <label className={labelClass}>Residence <span className="text-red-300">*</span><select required value={form.residence_key} onChange={(e) => update('residence_key', e.target.value)} disabled={loadingResidences} className={inputClass}><option value="">{loadingResidences ? 'Loading residences…' : 'Select residence'}</option>{residences.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></label>
                <label className={labelClass}>Unit Number <span className="text-red-300">*</span><input required value={form.unit_number} onChange={(e) => update('unit_number', e.target.value)} placeholder="e.g. A-12-03" className={inputClass} /></label>
                <label className={labelClass}>Owner Name <span className="text-red-300">*</span><input required value={form.contact_name} onChange={(e) => update('contact_name', e.target.value)} placeholder="Owner / contact name" className={inputClass} /></label>
                <label className={labelClass}>Contact Number <span className="text-red-300">*</span><input required type="tel" value={form.contact_number} onChange={(e) => update('contact_number', e.target.value)} placeholder="e.g. 012-3456789" className={inputClass} /></label>
                <label className={labelClass}>Lead Category <span className="text-red-300">*</span><select required value={form.lead_type} onChange={(e) => update('lead_type', e.target.value)} className={inputClass}><option value="confirmed">Confirmed Lead</option><option value="follow_up">Follow-up Lead</option></select></label>
                <label className={labelClass}>Listing Type <span className="text-brand-light/35">(optional)</span><select value={form.listing} onChange={(e) => update('listing', e.target.value)} className={inputClass}><option value="">Not specified</option><option value="SALE">For Sale</option><option value="RENT">For Rent</option><option value="SALE + RENT">For Sale / Rent</option></select></label>
              </div>
            </section>

            <section className={sectionClass}>
              <div className="mb-4 flex items-center justify-between"><h3 className={headingClass}>Property details</h3><span className="rounded-full bg-brand-light/[0.06] px-2.5 py-1 text-[11px] text-brand-light/45">All optional</span></div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 sm:grid-cols-3">{fields.map(([key, title, type]) => <label key={key} className={`flex flex-col justify-end ${labelClass}`}>{title}<input type={type || 'text'} value={form[key]} onChange={(e) => update(key, e.target.value)} placeholder="Optional" className={inputClass} /></label>)}</div>
            </section>

            <section className={sectionClass}>
              <label className={labelClass}>Remarks / Follow-up Notes<textarea value={form.remarks} onChange={(e) => update('remarks', e.target.value)} rows={3} placeholder="Additional information, availability, waiting for details, etc." className={`${inputClass} !h-auto min-h-[88px] resize-y py-3`} /></label>
            </section>
          </div>

          <div className="space-y-3 border-t border-brand-light/10 bg-brand-light/[0.02] px-4 py-4 sm:px-6">
            {error && <div role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-xs text-red-200">{error}</div>}
            {success && <div role="status" className="rounded-xl border border-brand-emerald/20 bg-brand-emerald/10 px-4 py-3 text-xs text-brand-emerald">{success}</div>}
            <div className="flex gap-2 sm:justify-end">
              <button type="button" onClick={onClose} className="h-11 flex-1 rounded-full border border-brand-light/10 bg-brand-light/[0.04] px-5 text-sm font-medium text-brand-light/70 transition hover:bg-brand-light/10 sm:flex-none">Cancel</button>
              <button type="submit" disabled={saving || loadingResidences || !residences.length} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-brand-emerald px-6 text-sm font-semibold text-brand-dark shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none">{saving ? 'Saving…' : <><Plus size={15} /> Save lead</>}</button>
            </div>
          </div>
        </form>
      </motion.section>
    </motion.div>
  );
}