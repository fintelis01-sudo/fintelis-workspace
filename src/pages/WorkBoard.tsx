import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock3,
  ExternalLink,
  MapPin,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useAuth } from '../lib/auth';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

type PostedProperty = {
  id: string;
  residence: string;
  location: string;
  price: string;
  listingType: 'SALE' | 'RENT' | 'OTHER';
  listingUrl?: string | null;
};

type DraftProperty = {
  id: string;
  title: string;
  name: string;
  contact: string;
  address: string;
  price: string;
  builtUp: string;
  bedrooms: string;
  bathrooms: string;
  carPark: string;
  furnishing: string;
  status: string;
  specialRequirements: string;
};

type ContactedLead = {
  id: string;
  name: string;
  property: string;
  location: string;
  update: string;
  updateType: 'response' | 'follow-up';
  time: string;
};

type WorkboardLead = {
  id: string;
  leadId?: string | null;
  residence?: { key?: string; id?: string; name?: string };
  listing?: string | null;
  status?: string | null;
  remarks?: string | null;
  listingUrl?: string | null;
  property?: {
    unitNumber?: string | null;
    tower?: string | null;
    type?: string | null;
    propertyType?: string | null;
    address?: string | null;
    builtUp?: string | number | null;
    bedrooms?: string | number | null;
    bathrooms?: string | number | null;
    carparks?: string | number | null;
    furnishing?: string | null;
    salePrice?: string | number | null;
    rentalPrice?: string | number | null;
    latestUpdate?: string | null;
  } | null;
  contact?: {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
  propertyDetails?: { raw?: unknown; parsed?: unknown; format?: string };
};

type WorkboardSnapshot = {
  generatedAt: string;
  counts: { residences: number; leads: number; linkedUnits: number; unresolvedUnits: number };
  leads: WorkboardLead[];
  workflowMapping?: { configured?: boolean; message?: string };
};

function textValue(value: unknown, fallback = '—'): string {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  return String(value).trim();
}

function listingKind(listing: unknown): 'SALE' | 'RENT' | 'OTHER' {
  const value = textValue(listing, '').toUpperCase();
  if (value.includes('RENT')) return 'RENT';
  if (value.includes('SALE')) return 'SALE';
  return 'OTHER';
}

// Only source records explicitly labelled Posted/Published/Live enter this column.
function isPostedLead(lead: WorkboardLead): boolean {
  return ['posted', 'published', 'live'].includes(textValue(lead.status, '').trim().toLowerCase());
}

function leadPrice(lead: WorkboardLead): string {
  const property = lead.property;
  const parsed = lead.propertyDetails?.parsed as Record<string, unknown> | null | undefined;
  const intake = parsed && typeof parsed === 'object' && parsed.propertyDetails && typeof parsed.propertyDetails === 'object'
    ? parsed.propertyDetails as Record<string, unknown>
    : parsed;
  const kind = listingKind(lead.listing);
  const sale = textValue(property?.salePrice || intake?.sell_price, '');
  const rent = textValue(property?.rentalPrice || intake?.rent_price, '');
  if (kind === 'RENT' && rent) return `RM ${rent} / month`;
  if (kind === 'SALE' && sale) return `RM ${sale}`;
  if (sale && rent) return `Sale RM ${sale} · Rent RM ${rent}/month`;
  if (sale) return `RM ${sale}`;
  if (rent) return `RM ${rent} / month`;
  return 'Price not stated';
}

function leadAddress(lead: WorkboardLead): string {
  const property = lead.property;
  const parsed = lead.propertyDetails?.parsed as Record<string, unknown> | null | undefined;
  const intake = parsed && typeof parsed === 'object' && parsed.propertyDetails && typeof parsed.propertyDetails === 'object'
    ? parsed.propertyDetails as Record<string, unknown>
    : parsed;
  if (property?.address || intake?.address) return String(property?.address || intake?.address);
  const parts = [property?.tower || intake?.tower, property?.unitNumber, lead.residence?.name].filter(Boolean);
  return parts.length ? parts.join(', ') : textValue(lead.residence?.name);
}

function toPostedProperty(lead: WorkboardLead): PostedProperty {
  const property = lead.property;
  const unitLabel = [property?.tower, property?.unitNumber, property?.type].filter(Boolean).join(' · ');
  return {
    id: lead.id,
    residence: unitLabel || textValue(lead.residence?.name, 'Property listing'),
    location: leadAddress(lead),
    price: leadPrice(lead),
    listingType: listingKind(lead.listing),
    listingUrl: lead.listingUrl || null,
  };
}

function toDraftProperty(lead: WorkboardLead): DraftProperty {
  const property = lead.property;
  const parsed = lead.propertyDetails?.parsed as Record<string, unknown> | null | undefined;
  const rawDetails = lead.propertyDetails?.raw;
  const intakeDetails = parsed && typeof parsed === 'object'
    ? ((parsed.propertyDetails && typeof parsed.propertyDetails === 'object') ? parsed.propertyDetails as Record<string, unknown> : parsed)
    : null;
  const special = lead.remarks
    || (parsed && typeof parsed === 'object'
      ? parsed.specialRequirements || parsed.special_requirements || parsed.requirements || parsed.remarks
      : null)
    || (typeof rawDetails === 'string' ? rawDetails : null);
  const listing = textValue(lead.listing, 'PROPERTY').toUpperCase();
  const residence = textValue(lead.residence?.name, 'Residence not stated');
  const unit = textValue(property?.unitNumber, '');
  return {
    id: lead.id,
    title: `${listing} · ${residence}${unit ? ` · ${unit}` : ''}`,
    name: textValue(lead.contact?.name),
    contact: textValue(lead.contact?.phone || lead.contact?.email),
    address: leadAddress(lead),
    price: leadPrice(lead),
    builtUp: (property?.builtUp || intakeDetails?.built_up) ? `${String(property?.builtUp || intakeDetails?.built_up)} sqft` : '—',
    bedrooms: textValue(property?.bedrooms || intakeDetails?.bedrooms),
    bathrooms: textValue(property?.bathrooms || intakeDetails?.bathrooms),
    carPark: textValue(property?.carparks || intakeDetails?.carparks),
    furnishing: textValue(property?.furnishing || intakeDetails?.furnishing),
    status: textValue(lead.status, 'Status not stated'),
    specialRequirements: textValue(special),
  };
}

function mytDate() {
  return new Intl.DateTimeFormat('en-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kuala_Lumpur',
  }).format(new Date());
}

function DetailLine({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-brand-light/[0.07] py-2.5 last:border-0">
      <span className="shrink-0 text-xs font-medium text-brand-light/45">{label}</span>
      <span className={`text-right text-sm ${strong ? 'font-semibold text-brand-light' : 'font-medium text-brand-light/80'}`}>{value}</span>
    </div>
  );
}

function ColumnHeader({
  number,
  title,
  count,
  accent,
  note,
}: {
  number: string;
  title: string;
  count: number;
  accent: string;
  note: string;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3 px-1">
      <div>
        <div className="flex items-center gap-2">
          <span className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold ${accent}`}>{number}</span>
          <h2 className="text-base font-semibold tracking-tight text-brand-light">{title}</h2>
        </div>
        <p className="mt-1.5 pl-9 text-xs text-brand-light/40">{note}</p>
      </div>
      <span className="min-w-9 rounded-full border border-brand-light/10 bg-brand-light/[0.04] px-3 py-1.5 text-center text-sm font-semibold tabular-nums text-brand-light/80">{String(count).padStart(2, '0')}</span>
    </div>
  );
}

export function WorkBoard() {
  const { user } = useAuth();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showAllPosted, setShowAllPosted] = useState(false);
  const [showAllContacted, setShowAllContacted] = useState(true);
  const [snapshot, setSnapshot] = useState<WorkboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const today = useMemo(() => mytDate(), []);

  async function loadWorkboard() {
    if (!user) {
      setSnapshot(null);
      setLoading(false);
      setError('Please sign in to view the Workboard.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${API}/api/gateway/v1/workboard`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const body = await response.json();
      if (!response.ok) {
        const detail = Array.isArray(body.details) && body.details.length
          ? ` ${body.details.map((item: { residence?: string; message?: string }) => `${item.residence || 'Residence'}: ${item.message || 'Load failed'}`).join(' | ')}`
          : '';
        throw new Error(`${body.error || 'Unable to load Workboard data.'}${detail}`);
      }
      setSnapshot(body as WorkboardSnapshot);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load Workboard data.');
      setSnapshot(null);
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

  const sourceLeads = snapshot?.leads || [];
  const postedProperties = useMemo(
    () => sourceLeads.filter(isPostedLead).map(toPostedProperty),
    [sourceLeads],
  );
  const draftedProperties = useMemo(
    () => sourceLeads.filter((lead) => !isPostedLead(lead)).map(toDraftProperty),
    [sourceLeads],
  );
  // The user's exact Contacted Today / no-reply qualification rule is still pending.
  // Keep this empty rather than displaying misleading sample or guessed records.
  const contactedLeads: ContactedLead[] = [];

  const toggle = (id: string) => setExpanded((current) => current === id ? null : id);

  return (
    <main className="min-h-full bg-brand-dark px-4 pb-12 pt-7 text-brand-light sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1720px]">
        <header className="mb-7 flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-emerald/25 bg-brand-emerald/10 px-3 py-1.5 text-xs font-semibold text-brand-emerald">
                <span className="h-2 w-2 rounded-full bg-brand-emerald" />
                Live data
              </span>
              <span className="rounded-full border border-brand-light/10 px-3 py-1.5 text-xs text-brand-light/50">Google Sheets · Read only</span>
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-light/40">Property operations · Live overview</p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Workboard</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-brand-light/50">
              A clear view of property listings moving through your team's daily workflow.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-11 items-center gap-2 rounded-xl border border-brand-light/10 bg-brand-slate/50 px-3.5 text-sm text-brand-light/75">
              <CalendarDays size={16} className="text-brand-emerald" />
              <span className="font-semibold tabular-nums">{today}</span>
            </div>
            <div className="flex h-11 items-center gap-2 rounded-xl border border-brand-light/10 bg-brand-slate/50 px-3.5 text-xs text-brand-light/55">
              <Clock3 size={15} />
              Malaysia Time (MYT)
            </div>
            <button type="button" onClick={() => void loadWorkboard()} disabled={loading} className="inline-flex h-11 items-center gap-2 rounded-xl border border-brand-light/10 px-4 text-xs font-semibold text-brand-light/75 transition-colors hover:border-brand-emerald/30 hover:text-brand-emerald disabled:opacity-40">
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              {loading ? 'Loading…' : 'Refresh'}
            </button>
          </div>
        </header>

        <section className="mb-8 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-brand-light/10 bg-brand-slate/45 p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-light/45">Posted</p>
            <div className="mt-2 flex items-end justify-between">
              <p className="font-display text-4xl font-semibold tabular-nums">{String(postedProperties.length).padStart(2, '0')}</p>
              <span className="rounded-lg bg-brand-emerald/10 px-2.5 py-1.5 text-xs font-medium text-brand-emerald">Published</span>
            </div>
          </div>
          <div className="rounded-2xl border border-brand-light/10 bg-brand-slate/45 p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-light/45">Drafted</p>
            <div className="mt-2 flex items-end justify-between">
              <p className="font-display text-4xl font-semibold tabular-nums">{String(draftedProperties.length).padStart(2, '0')}</p>
              <span className="rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-xs font-medium text-amber-300">In preparation</span>
            </div>
          </div>
          <div className="rounded-2xl border border-brand-light/10 bg-brand-slate/45 p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-light/45">Contacted today</p>
            <div className="mt-2 flex items-end justify-between">
              <p className="font-display text-4xl font-semibold tabular-nums">{String(contactedLeads.length).padStart(2, '0')}</p>
              <span className="rounded-lg bg-sky-400/10 px-2.5 py-1.5 text-xs font-medium text-sky-300">Today · MYT</span>
            </div>
          </div>
        </section>

        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Property pipeline</h2>
            <p className="mt-1 text-xs text-brand-light/40">3 stages · Select a card to view more information</p>
          </div>
          <span className="hidden rounded-lg border border-brand-light/10 px-3 py-2 text-xs text-brand-light/45 sm:inline-flex">{snapshot ? `${snapshot.counts.leads} source leads · ${snapshot.counts.residences} residences` : 'Waiting for data'}</span>
        </div>

        {error && <div role="alert" className="mb-4 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-xs leading-5 text-red-300">{error}</div>}

        <div className="grid items-start gap-5 xl:grid-cols-3">
          {/* POSTED */}
          <section className="min-w-0 rounded-2xl border border-brand-light/10 bg-brand-slate/25 p-3.5 sm:p-4">
            <ColumnHeader number="01" title="Posted" count={postedProperties.length} accent="bg-brand-emerald/15 text-brand-emerald" note="Published properties" />

            <div className="space-y-3">
              {loading ? <p className="rounded-xl border border-dashed border-brand-light/10 p-5 text-center text-xs text-brand-light/40">Loading published properties…</p> : postedProperties.length === 0 ? <p className="rounded-xl border border-dashed border-brand-light/10 p-5 text-center text-xs leading-5 text-brand-light/40">No lead records are explicitly marked Posted, Published or Live yet.</p> : (showAllPosted ? postedProperties : postedProperties.slice(0, 2)).map((property) => (
                <article key={property.id} className="rounded-xl border border-brand-light/10 bg-brand-slate/75 p-4 transition-colors hover:border-brand-emerald/25">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold leading-snug">{property.residence}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-brand-light/45"><MapPin size={13} />{property.location}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-brand-emerald/10 px-2 py-1 text-[10px] font-bold tracking-wide text-brand-emerald">PUBLISHED</span>
                  </div>
                  <p className="mt-4 text-xl font-semibold tabular-nums">{property.price}</p>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-brand-light/[0.07] pt-3">
                    <span className="text-xs text-brand-light/40">{property.listingType === 'SALE' ? 'For sale' : property.listingType === 'RENT' ? 'For rent' : 'Listing type not stated'}</span>
                    {property.listingUrl ? <a href={property.listingUrl} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg border border-brand-emerald/25 px-3 text-xs font-semibold text-brand-emerald hover:bg-brand-emerald/10">PropertyGuru <ExternalLink size={13} /></a> : <button type="button" disabled title="No PropertyGuru URL is stored on this source record" className="inline-flex h-9 items-center gap-2 rounded-lg border border-brand-light/10 px-3 text-xs font-semibold text-brand-light/35">PropertyGuru <ExternalLink size={13} /></button>}
                  </div>
                </article>
              ))}
              {postedProperties.length > 2 && <button type="button" onClick={() => setShowAllPosted((value) => !value)} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand-light/15 px-3 py-3 text-xs font-semibold text-brand-light/55 transition-colors hover:border-brand-emerald/30 hover:text-brand-emerald">
                {showAllPosted ? 'Show fewer properties' : `+ ${postedProperties.length - 2} more properties`}
                {showAllPosted ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>}
            </div>
          </section>

          {/* LEAD / DRAFTED */}
          <section className="min-w-0 rounded-2xl border border-brand-light/10 bg-brand-slate/25 p-3.5 sm:p-4">
            <ColumnHeader number="02" title="Lead / Drafted" count={draftedProperties.length} accent="bg-amber-400/15 text-amber-300" note="Properties being prepared" />

            <div className="space-y-3">
              {loading ? <p className="rounded-xl border border-dashed border-brand-light/10 p-5 text-center text-xs text-brand-light/40">Loading source leads…</p> : draftedProperties.length === 0 ? <p className="rounded-xl border border-dashed border-brand-light/10 p-5 text-center text-xs leading-5 text-brand-light/40">No remaining source leads to display.</p> : draftedProperties.map((property) => {
                const isOpen = expanded === property.id;
                return (
                  <article key={property.id} className={`overflow-hidden rounded-xl border bg-brand-slate/75 transition-colors ${isOpen ? 'border-amber-300/30' : 'border-brand-light/10 hover:border-amber-300/20'}`}>
                    <button type="button" onClick={() => toggle(property.id)} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-3 p-4 text-left">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-amber-300">{property.status}</p>
                        <h3 className="mt-1 text-base font-semibold leading-snug">{property.title}</h3>
                        <p className="mt-1 truncate text-xs text-brand-light/45">{property.address} · {property.price}</p>
                      </div>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand-light/10 text-brand-light/55">
                        {isOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="border-t border-brand-light/[0.08] px-4 pb-4 pt-3">
                        <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-brand-light/65">
                          <Building2 size={14} className="text-amber-300" />
                          Property details
                        </div>
                        <div className="rounded-lg border border-brand-light/[0.08] bg-brand-dark/35 px-3">
                          <DetailLine label="NAME" value={property.name} />
                          <DetailLine label="CONTACT" value={property.contact} />
                          <DetailLine label="ADDRESS" value={property.address} />
                          <DetailLine label="PRICE" value={property.price} strong />
                          <DetailLine label="BUILT-UP" value={property.builtUp} />
                          <DetailLine label="BEDROOM / BATHROOM" value={`${property.bedrooms} / ${property.bathrooms}`} />
                          <DetailLine label="CAR PARK" value={property.carPark} />
                          <DetailLine label="FURNISHING" value={property.furnishing} />
                          <DetailLine label="STATUS" value={property.status} />
                          <DetailLine label="SPECIAL REQUIREMENTS" value={property.specialRequirements} />
                        </div>
                        <p className="mt-3 text-[10px] text-brand-light/35">Source: {property.id}</p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* CONTACTED */}
          <section className="min-w-0 rounded-2xl border border-brand-light/10 bg-brand-slate/25 p-3.5 sm:p-4">
            <ColumnHeader number="03" title="Contacted" count={contactedLeads.length} accent="bg-sky-400/15 text-sky-300" note="Today's qualifying leads · MYT" />
            <div className="mb-3 flex items-center justify-between rounded-lg border border-sky-300/15 bg-sky-300/[0.06] px-3 py-2.5">
              <div>
                <p className="text-xs font-semibold text-sky-200">Today's leads</p>
                <p className="mt-0.5 text-[11px] text-brand-light/40">{today} · Malaysia Time</p>
              </div>
              <Users size={17} className="text-sky-300" />
            </div>

            <div className="space-y-3">
              {!snapshot || loading ? <p className="rounded-xl border border-dashed border-brand-light/10 p-5 text-center text-xs text-brand-light/40">{loading ? 'Loading activity…' : 'Waiting for source data.'}</p> : <p className="rounded-xl border border-dashed border-sky-300/20 bg-sky-300/[0.04] p-5 text-center text-xs leading-5 text-brand-light/50">Contacted Today is not counted yet. The exact qualification and no-reply exclusion rules must be confirmed before activity records are shown here.</p>}
              {(showAllContacted ? contactedLeads : contactedLeads.slice(0, 3)).map((lead) => (
                <article key={lead.id} className="rounded-xl border border-brand-light/10 bg-brand-slate/75 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold">{lead.name}</h3>
                      <p className="mt-1 text-sm text-brand-light/65">{lead.property}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-brand-light/40"><MapPin size={12} />{lead.location}</p>
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-brand-light/35">{lead.time}</span>
                  </div>
                  <div className="mt-3 flex items-center gap-2 border-t border-brand-light/[0.07] pt-3">
                    <span className={`h-2 w-2 rounded-full ${lead.updateType === 'response' ? 'bg-brand-emerald' : 'bg-sky-300'}`} />
                    <span className={`text-xs font-semibold ${lead.updateType === 'response' ? 'text-brand-emerald' : 'text-sky-200'}`}>{lead.updateType === 'response' ? 'Has response' : 'Follow-up data'}</span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-brand-light/55">{lead.update}</p>
                </article>
              ))}
              {contactedLeads.length > 3 && <button type="button" onClick={() => setShowAllContacted((value) => !value)} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand-light/15 px-3 py-3 text-xs font-semibold text-brand-light/55 transition-colors hover:border-sky-300/30 hover:text-sky-200">
                {showAllContacted ? 'Show fewer leads' : `Show all ${contactedLeads.length} leads`}
                {showAllContacted ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>}
            </div>
          </section>
        </div>

        <footer className="mt-7 flex flex-col gap-2 border-t border-brand-light/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-brand-light/40">Live property lead data is read from the connected residence spreadsheets. PropertyGuru links appear only when a source URL is available.</p>
          <p className="text-[11px] text-brand-light/30">Fintelis Workspace · Workboard</p>
        </footer>
      </div>
    </main>
  );
}

export default WorkBoard;
