import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Building2,
  BedDouble,
  Bath,
  CarFront,
  Copy,
  MessageCircle,
  SlidersHorizontal,
  ChevronRight,
  FileText,
  FolderOpen,
  Grid2X2,
  History,
  ListChecks,
  Search,
  ShieldCheck,
  Table2,
  Workflow,
  X,
} from 'lucide-react';

import { useAuth } from '../lib/auth';
import { isRestrictedWorkspaceUser } from '../lib/access';
import { Link } from '../lib/router';
import { Eyebrow } from '../components/ui';
import { Ticker } from '../components/Ticker';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

type ResidenceRecord = { key: string; id: string; name: string };
type PropertyUnit = {
  [key: string]: any;
  unit_id?: string; unit_number?: string; contact?: Record<string, any> | null;
  tower?: Record<string, any> | string | null; type?: Record<string, any> | string | null;
  leads?: Array<Record<string, any>>;
  residence_key: string; residence_name: string; listing_key: string;
};

function field(record: any, ...keys: string[]): string {
  for (const key of keys) {
    const value = record?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim();
  }
  return '';
}

function propertyContact(unit: PropertyUnit) {
  const contact = unit.contact && typeof unit.contact === 'object' ? unit.contact : {};
  return {
    name: field(unit, 'contact_name', 'owner_name') || field(contact, 'contact_name', 'name', 'owner_name') || 'Contact not linked',
    phone: field(unit, 'contact_number', 'phone', 'mobile', 'whatsapp_number', 'contact_id') || field(contact, 'contact_number', 'phone', 'mobile', 'whatsapp_number', 'wsp_number', 'telephone', 'contact_id'),
  };
}

function rawPrice(unit: PropertyUnit, kind: string): string {
  return kind === 'SALE'
    ? field(unit, 'sell_price', 'selling_price', 'sale_price')
    : field(unit, 'rent_price', 'rental_price');
}

function numericPrice(unit: PropertyUnit, kind: string) {
  // A blank or zero workbook value means no asking price, not RM0.
  // For a price range, use its lower bound for min/max filtering.
  const raw = rawPrice(unit, kind).replace(/,/g, '');
  const match = raw.match(/(\d+(?:\.\d+)?)\s*([kKmM]?)/);
  if (!match) return null;
  const multiplier = match[2]?.toLowerCase() === 'm' ? 1_000_000
    : match[2]?.toLowerCase() === 'k' ? 1_000 : 1;
  const number = Number(match[1]) * multiplier;
  return Number.isFinite(number) && number > 0 ? number : null;
}

function compactAmount(value: number): string {
  if (value >= 1_000_000) {
    return `RM${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 2).replace(/\.?0+$/, '')}m`;
  }
  if (value >= 1_000) {
    return `RM${(value / 1_000).toFixed(value % 1_000 === 0 ? 0 : 1).replace(/\.?0+$/, '')}k`;
  }
  return `RM${value.toLocaleString()}`;
}

function propertyPriceText(unit: PropertyUnit, kind: string): string {
  const raw = rawPrice(unit, kind).replace(/,/g, '');
  if (!raw) return '';
  const matches = [...raw.matchAll(/(\d+(?:\.\d+)?)\s*([kKmM]?)/g)];
  const amounts = matches
    .map((match) => {
      const multiplier = match[2]?.toLowerCase() === 'm' ? 1_000_000
        : match[2]?.toLowerCase() === 'k' ? 1_000 : 1;
      return Number(match[1]) * multiplier;
    })
    .filter((amount) => Number.isFinite(amount) && amount > 0);
  if (!amounts.length) return '';
  const unique = [...new Set(amounts)];
  if (unique.length > 1) return `${compactAmount(unique[0])}–${compactAmount(unique[1])}`;
  return compactAmount(unique[0]);
}

function typeField(unit: PropertyUnit, ...keys: string[]): string {
  const direct = field(unit, ...keys);
  if (direct) return direct;
  return unit.type && typeof unit.type === 'object' ? field(unit.type, ...keys) : '';
}

function bedroomLabel(unit: PropertyUnit): string {
  const bedrooms = typeField(unit, 'bedrooms', 'beds');
  const additionalRooms = typeField(unit, 'additional_rooms', 'additional_room');
  const extraCount = Number(additionalRooms.replace(/[^0-9.]/g, ''));
  if (bedrooms && Number.isFinite(extraCount) && extraCount > 0) {
    return `${bedrooms}+${extraCount}`;
  }
  return bedrooms || '—';
}

function availabilityLabel(unit: PropertyUnit): string {
  const raw = field(unit, 'tenancy_availability', 'available_from', 'availability_date', 'available_date');
  if (!raw) return 'Available';
  const date = new Date(raw);
  if (!Number.isNaN(date.getTime()) && /\d{4}-\d{1,2}-\d{1,2}/.test(raw)) {
    return `Available ${date.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }
  return raw;
}

function formatPropertyListing(unit: PropertyUnit, agentName: string): string {
  const contact = propertyContact(unit);
  const rent = propertyPriceText(unit, 'RENT');
  const sale = propertyPriceText(unit, 'SALE');
  const pricePart = rent && sale
    ? `Rent and Sale | Rent ${rent} | Sale ${sale}`
    : rent
      ? `Rent ${rent}`
      : sale
        ? `Sale ${sale}`
        : '';
  const unitNumber = field(unit, 'unit_number', 'unit_id');
  const residenceAndUnit = [unit.residence_name, unitNumber].filter(Boolean).join(' ');
  const size = typeField(unit, 'built_up', 'built_up_sqft', 'size');
  const rooms = bedroomLabel(unit);
  const baths = typeField(unit, 'bathrooms', 'baths');
  const roomBathPart = [
    rooms && rooms !== '—' ? `${rooms}R` : '',
    baths && baths !== '0' ? `${baths}B` : '',
  ].filter(Boolean).join(' ');
  const parking = field(unit, 'carparks', 'parking');
  const owner = contact.name && contact.name !== 'Contact not linked'
    ? `Owner: ${contact.name}${contact.phone ? ` (${contact.phone})` : ''}`
    : '';
  return [
    agentName,
    residenceAndUnit,
    pricePart,
    size && Number(size.replace(/,/g, '')) > 0 ? `${size} sqft` : '',
    roomBathPart,
    parking && parking !== '0' ? `${parking} CP` : '',
    field(unit, 'furnishing'),
    availabilityLabel(unit),
    owner,
  ].filter(Boolean).join(' | ');
}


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
    path: '/residences',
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
    description: 'Review your follow-ups, unconfirmed enquiries and confirmed leads.',
    path: '/personal-tracker',
    category: 'Everyday',
    icon: ListChecks,
    accent: 'text-brand-emerald',
    featured: true,
  },
  {
    title: 'Log History',
    description: 'Review a searchable timeline of your workspace activity.',
    path: '/log-history',
    category: 'Everyday',
    icon: History,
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

/* ---------- Presentation helpers (no logic) ---------- */

// Fills the 12-column grid so the last row never leaves a gap.
function everydaySpan(index: number, total: number): string {
  if (total < 3) return total === 1 ? 'md:col-span-12' : 'md:col-span-6';
  if (index === 0) return 'md:col-span-6';
  if (index < 3) return 'md:col-span-3';
  const rest = total - 3;
  return rest % 2 === 1 && index === total - 1 ? 'md:col-span-12' : 'md:col-span-6';
}

function GroupHeading({ dot, children }: { dot: string; children: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      <h3 className="text-sm font-semibold tracking-normal text-subtle">{children}</h3>
      <span className="h-px flex-1 bg-brand-light/10" />
    </div>
  );
}

function SectionIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-balance sm:text-[1.7rem]">{title}</h2>
      {children && <p className="mt-1.5 max-w-xl text-sm leading-6 text-subtle">{children}</p>}
    </div>
  );
}

function ToolTile({ item, trailing }: { item: Destination; trailing: ReactNode }) {
  const Icon = item.icon;
  return (
    <Link to={item.path} className="card card-interactive group flex min-h-[96px] items-center gap-4 p-4 sm:p-5">
      <div className="icon-box h-11 w-11 shrink-0">
        <Icon size={19} className={item.accent} />
      </div>
      <div className="min-w-0 flex-1">
        <h4 className="text-sm font-semibold">{item.title}</h4>
        <p className="mt-1 text-xs leading-5 text-subtle">{item.description}</p>
      </div>
      {trailing}
    </Link>
  );
}

export function Dashboard() {
  const { profile, user } = useAuth();
  const restrictedWorkspace = isRestrictedWorkspaceUser(user?.email);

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

  const [residences, setResidences] = useState<ResidenceRecord[]>([]);
  const [propertyUnits, setPropertyUnits] = useState<PropertyUnit[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [propertyResidence, setPropertyResidence] = useState('');
  const [listingType, setListingType] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [bathrooms, setBathrooms] = useState('');
  const [furnishing, setFurnishing] = useState('');
  const [propertyKeyword, setPropertyKeyword] = useState('');
  const [copyMessage, setCopyMessage] = useState('');

  useEffect(() => {
    let active = true;
    async function loadResidenceInventory() {
      if (!user) { setDirectoryLoading(false); return; }
      setDirectoryLoading(true);
      setDirectoryError('');
      try {
        const token = await user.getIdToken();
        const headers = { Authorization: `Bearer ${token}` };
        const response = await fetch(`${API_BASE}/api/gateway/v1/residences`, { headers, cache: 'no-store' });
        if (!response.ok) throw new Error('Unable to load the residence directory.');
        const directory = await response.json();
        const list: ResidenceRecord[] = Array.isArray(directory.residences) ? directory.residences : [];
        const loaded = await Promise.allSettled(list.map(async (residence) => {
          const result = await fetch(`${API_BASE}/api/gateway/v1/residences/${encodeURIComponent(residence.key)}/units`, { headers, cache: 'no-store' });
          if (!result.ok) throw new Error(residence.name);
          const payload = await result.json();
          return (Array.isArray(payload.units) ? payload.units : []).map((unit: any, index: number) => ({
            ...unit,
            residence_key: residence.key,
            residence_name: payload.residence?.name || residence.name,
            listing_key: `${residence.key}:${unit.unit_id || unit.unit_number || index}`,
          }));
        }));
        if (!active) return;
        setResidences(list);
        setPropertyUnits(loaded.flatMap((result) => result.status === 'fulfilled' ? result.value : []));
        const failed = loaded.filter((result) => result.status === 'rejected').length;
        if (failed) setDirectoryError(`${failed} residence(s) could not be loaded. Some properties may be missing.`);
      } catch (error) {
        if (active) setDirectoryError(error instanceof Error ? error.message : 'Unable to load properties.');
      } finally {
        if (active) setDirectoryLoading(false);
      }
    }
    void loadResidenceInventory();
    return () => { active = false; };
  }, [user]);

  const residenceCounts = useMemo(() => propertyUnits.reduce<Record<string, number>>((counts, unit) => {
    counts[unit.residence_key] = (counts[unit.residence_key] || 0) + 1;
    return counts;
  }, {}), [propertyUnits]);

  const propertyResults = useMemo(() => propertyUnits.filter((unit) => {
    const hasRentPrice = numericPrice(unit, 'RENT') !== null;
    const hasSalePrice = numericPrice(unit, 'SALE') !== null;
    if (!hasRentPrice && !hasSalePrice) return false;
    if (propertyResidence && unit.residence_key !== propertyResidence) return false;
    if (listingType) {
      if (numericPrice(unit, listingType) === null) return false;
    }
    if (minPrice || maxPrice) {
      const candidatePrices = listingType
        ? [numericPrice(unit, listingType)]
        : [numericPrice(unit, 'RENT'), numericPrice(unit, 'SALE')];
      const matchesPrice = candidatePrices.some((price) => price !== null
        && (!minPrice || price >= Number(minPrice))
        && (!maxPrice || price <= Number(maxPrice)));
      if (!matchesPrice) return false;
    }
    const beds = field(unit, 'bedrooms', 'beds');
    const extraRooms = field(unit, 'additional_rooms', 'additional_room');
    if (bedrooms) {
      if (bedrooms === '5+') {
        if (Number(beds) < 5) return false;
      } else if (bedrooms === 'Studio') {
        if (!['0', 'studio'].includes(beds.toLowerCase())) return false;
      } else if (bedrooms.includes('+')) {
        const [requiredBeds, requiredExtra] = bedrooms.split('+').map(Number);
        if (Number(beds) !== requiredBeds || Number(extraRooms.replace(/[^0-9.]/g, '')) !== requiredExtra) return false;
      } else if (Number(beds) !== Number(bedrooms)) {
        return false;
      }
    }
    const baths = field(unit, 'bathrooms', 'baths');
    if (bathrooms && (bathrooms === '4+' ? Number(baths) < 4 : Number(baths) !== Number(bathrooms))) return false;
    if (furnishing && field(unit, 'furnishing').toLowerCase() !== furnishing.toLowerCase()) return false;
    const term = propertyKeyword.trim().toLowerCase();
    if (term && ![unit.residence_name, unit.unit_number, unit.unit_id, unit.address, propertyContact(unit).name, propertyContact(unit).phone].join(' ').toLowerCase().includes(term)) return false;
    return true;
  }), [propertyUnits, propertyResidence, listingType, minPrice, maxPrice, bedrooms, bathrooms, furnishing, propertyKeyword]);

  function resetPropertySearch() {
    setPropertyResidence(''); setListingType(''); setMinPrice(''); setMaxPrice('');
    setBedrooms(''); setBathrooms(''); setFurnishing(''); setPropertyKeyword('');
  }

  const formattedPropertyListings = useMemo(
    () => propertyResults.map((unit) => formatPropertyListing(unit, firstName)).join('\n'),
    [propertyResults, firstName],
  );

  async function copyPropertyListings() {
    if (!formattedPropertyListings) return;
    try {
      await navigator.clipboard.writeText(formattedPropertyListings);
      setCopyMessage(`Copied ${propertyResults.length} listing(s).`);
    } catch {
      setCopyMessage('Clipboard access was blocked. Select and copy the listing text below.');
    }
  }

  const [filter, setFilter] = useState<Filter>('All');
  const [search, setSearch] = useState('');

  const visibleDestinations = useMemo(() => {
    const term = search.trim().toLowerCase();

    return DESTINATIONS.filter((item) => {
      if (restrictedWorkspace && item.path === '/personal-tracker') return false;
      const matchesFilter =
        filter === 'All' || item.category === filter;

      const matchesSearch =
        !term ||
        item.title.toLowerCase().includes(term) ||
        item.description.toLowerCase().includes(term);

      return matchesFilter && matchesSearch;
    });
  }, [filter, search, restrictedWorkspace]);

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
    <main className="min-h-full overflow-hidden pb-16">
      {/* One vertical rhythm for every top-level block */}
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-6 sm:gap-10 sm:px-8 lg:px-10">

        {/* WELCOME */}
        <section className="relative overflow-hidden rounded-3xl border border-brand-light/10 bg-brand-slate px-6 py-7 shadow-[var(--card-shadow)] sm:px-10 sm:py-9">
          <div className="pointer-events-none absolute -right-12 -top-24 h-64 w-64 rounded-full border border-brand-emerald/10" />
          <div className="pointer-events-none absolute -right-4 -top-16 h-44 w-44 rounded-full border border-brand-emerald/10" />
          <div className="pointer-events-none absolute right-20 top-12 h-28 w-28 rounded-full bg-brand-emerald/10 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-2xl">
              <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-faint">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-emerald" />
                Fintelis Workspace
                {restrictedWorkspace && (
                  <span className="ml-2 rounded-full border border-brand-emerald/25 bg-brand-emerald/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-emerald">
                    Admin
                  </span>
                )}
              </div>

              <p className="text-sm text-subtle">{greeting},</p>

              <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                {firstName}
                <span className="text-brand-emerald">.</span>
              </h1>

              <p className="mt-3 max-w-lg text-sm leading-6 text-subtle">
                Your space to find what you need, pick up where you left off,
                and get things moving.
              </p>
            </div>

            <Link
              to="/workboard"
              className="workspace-primary btn-lg group w-fit shrink-0"
            >
              Explore workspace
              <ArrowUpRight
                size={16}
                className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </Link>
          </div>
        </section>

        {/* LOOPING TAPE */}
        <Ticker />

        {/* PROPERTY SEARCH */}
        <section className="card border-brand-emerald/20 p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <SectionIntro eyebrow="PROPERTY FINDER" title="Find a property.">
              Search across all residences and get owner contact details ready to share.
            </SectionIntro>
            <button type="button" onClick={() => setSearchOpen(true)} className="workspace-primary btn-lg w-fit shrink-0">
              <SlidersHorizontal size={16} /> Find a Property <ArrowUpRight size={15} />
            </button>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-brand-light/10 pt-4">
            <span className="chip">{directoryLoading ? 'Loading inventory…' : `${propertyUnits.length} units indexed`}</span>
            <span className="chip">{residences.length} residences</span>
            {directoryError && <span className="text-xs text-brand-warn">{directoryError}</span>}
          </div>
        </section>

        {/* RESIDENCE DIRECTORY */}
        <section>
          <div className="mb-5 flex items-end justify-between gap-3">
            <SectionIntro eyebrow="RESIDENCE DIRECTORY" title="Browse by residence." />
            <Link to="/residences" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-emerald transition-colors hover:text-brand-light">
              Open directory <ChevronRight size={15} />
            </Link>
          </div>
          {directoryLoading ? <div className="card p-6 text-sm text-faint">Loading residences…</div> : residences.length === 0 ? <div className="card p-6 text-sm text-faint">No residences available.</div> : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {residences.map((residence) => (
                <button key={residence.key} type="button" onClick={() => { setPropertyResidence(residence.key); setSearchOpen(true); }} className="card card-interactive group p-5 text-left">
                  <div className="flex items-start justify-between gap-3">
                    <span className="icon-box h-11 w-11"><Building2 size={19} className="text-brand-emerald" /></span>
                    <ArrowUpRight size={17} className="text-brand-light/30 transition-colors group-hover:text-brand-emerald" />
                  </div>
                  <h3 className="mt-5 text-sm font-semibold">{residence.name}</h3>
                  <p className="mt-1 text-xs text-subtle"><span className="tabular-nums">{residenceCounts[residence.key] || 0}</span> units · Search this residence</p>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* WORKSPACE HEADER + SEARCH */}
        <section id="workspace" className="scroll-mt-8">
          <div className="mb-5 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <SectionIntro eyebrow="YOUR WORKSPACE" title="Everything in its place.">
              Pick a tool and continue in your own way.
            </SectionIntro>

            <div className="relative w-full lg:max-w-sm">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-light/40"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search your workspace..."
                aria-label="Search your workspace"
                className="workspace-control h-11 w-full rounded-xl pl-10 pr-10 text-sm placeholder:text-brand-light/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-brand-light/50 transition-colors hover:bg-brand-light/5 hover:text-brand-light"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* FILTER TOOLBAR */}
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter workspace">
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
                        ? 'workspace-primary pill'
                        : 'workspace-control pill font-medium'
                    }
                  >
                    {item}
                  </button>
                );
              })}
            </div>

            <span className="text-xs text-faint tabular-nums">
              {visibleDestinations.length} {visibleDestinations.length === 1 ? 'destination' : 'destinations'}
            </span>
          </div>

          {/* EVERYDAY TOOLS */}
          {everydayTools.length > 0 && (
            <div className="mb-10">
              <GroupHeading dot="bg-brand-emerald">Everyday tools</GroupHeading>

              <div className="grid gap-4 md:grid-cols-12">
                {everydayTools.map((item, index) => {
                  const Icon = item.icon;
                  const isLead = index === 0 && everydayTools.length >= 3;

                  return (
                    <Link
                      key={item.title}
                      to={item.path}
                      className={`card card-interactive group relative flex min-h-[184px] flex-col justify-between overflow-hidden p-5 sm:p-6 ${everydaySpan(index, everydayTools.length)}`}
                    >
                      <div
                        className={`pointer-events-none absolute -right-12 -top-12 rounded-full blur-2xl transition-colors duration-500 group-hover:bg-brand-emerald/15 ${
                          isLead
                            ? 'h-48 w-48 bg-brand-emerald/[0.09]'
                            : 'h-36 w-36 bg-brand-emerald/[0.045]'
                        }`}
                      />

                      <div className="relative flex items-start justify-between">
                        <div className="icon-box h-11 w-11">
                          <Icon size={20} className={item.accent} />
                        </div>

                        <ArrowUpRight
                          size={18}
                          className="text-brand-light/30 transition-colors group-hover:text-brand-emerald"
                        />
                      </div>

                      <div className="relative mt-8">
                        <h4 className="font-display text-xl font-semibold tracking-tight">
                          {item.title}
                        </h4>
                        <p className="mt-2 max-w-sm text-sm leading-6 text-subtle">
                          {item.description}
                        </p>
                      </div>

                      <div className="relative mt-5 flex items-center gap-1.5 border-t border-brand-light/10 pt-4 text-xs font-semibold text-faint transition-colors group-hover:text-brand-emerald">
                        Open workspace
                        <ChevronRight
                          size={14}
                          className="transition-transform group-hover:translate-x-0.5"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {/* RESOURCES */}
          {resources.length > 0 && (
            <div className="mb-10">
              <GroupHeading dot="bg-brand-gold">Resources</GroupHeading>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {resources.map((item) => (
                  <ToolTile
                    key={item.title}
                    item={item}
                    trailing={<ChevronRight size={16} className="shrink-0 text-brand-light/30 transition-colors group-hover:text-brand-emerald" />}
                  />
                ))}
              </div>
            </div>
          )}

          {/* SYSTEM TOOLS */}
          {systemTools.length > 0 && (
            <div className="mb-10">
              <GroupHeading dot="bg-brand-sky">Workspace tools</GroupHeading>

              <div className="grid gap-4 sm:grid-cols-2">
                {systemTools.map((item) => (
                  <ToolTile
                    key={item.title}
                    item={item}
                    trailing={<ArrowUpRight size={17} className="shrink-0 text-brand-light/30 transition-colors group-hover:text-brand-emerald" />}
                  />
                ))}
              </div>
            </div>
          )}

          {/* EMPTY SEARCH STATE */}
          {visibleDestinations.length === 0 && (
            <div className="rounded-2xl border border-dashed border-brand-light/20 bg-brand-slate/50 px-6 py-14 text-center">
              <Search size={25} className="mx-auto text-brand-light/40" />
              <p className="mt-4 text-sm font-semibold">Nothing found here.</p>
              <p className="mt-1 text-xs text-subtle">
                Try another keyword or clear your filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('All');
                }}
                className="workspace-primary btn-lg mt-5"
              >
                Clear search and filters
              </button>
            </div>
          )}
        </section>

        {/* PROPERTY SEARCH MODAL */}
        {searchOpen && (
          <div className="modal-overlay fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="property-search-title">
            <div className="modal-panel flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-brand-light/15 bg-brand-dark shadow-2xl">
              <div className="flex items-center justify-between gap-4 border-b border-brand-light/10 px-5 py-4 sm:px-6">
                <div><Eyebrow>PROPERTY FINDER</Eyebrow><h2 id="property-search-title" className="mt-1 text-lg font-semibold">Search available properties</h2></div>
                <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close property search" className="flex h-9 w-9 items-center justify-center rounded-lg text-brand-light/60 transition-colors hover:bg-brand-light/10"><X size={18} /></button>
              </div>
              <div className="thin-scroll overflow-y-auto p-5 sm:p-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="field-label">Residence<select value={propertyResidence} onChange={(e) => setPropertyResidence(e.target.value)} className="workspace-control mt-1.5 h-11 w-full rounded-xl px-3 text-sm"><option value="">All residences</option>{residences.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></label>
                  <label className="field-label">Listing type<select value={listingType} onChange={(e) => setListingType(e.target.value)} className="workspace-control mt-1.5 h-11 w-full rounded-xl px-3 text-sm"><option value="">Rent or sale</option><option value="RENT">For rent</option><option value="SALE">For sale</option></select></label>
                  <label className="field-label">Bedrooms<select value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} className="workspace-control mt-1.5 h-11 w-full rounded-xl px-3 text-sm"><option value="">Any bedrooms</option>{['Studio','1','2','2+1','3','3+1','4','5+'].map((v) => <option key={v} value={v}>{v.includes('+') ? `${v} (Dual Key)` : v === 'Studio' ? v : `${v} ${v === '1' ? 'bedroom' : 'bedrooms'}`}</option>)}</select></label>
                  <label className="field-label">Bathrooms<select value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} className="workspace-control mt-1.5 h-11 w-full rounded-xl px-3 text-sm"><option value="">Any bathrooms</option>{['1','2','3','4+'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
                  <label className="field-label">Minimum price (RM)<input type="number" min="0" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="No minimum" className="workspace-control mt-1.5 h-11 w-full rounded-xl px-3 text-sm" /></label>
                  <label className="field-label">Maximum price (RM)<input type="number" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="No maximum" className="workspace-control mt-1.5 h-11 w-full rounded-xl px-3 text-sm" /></label>
                  <label className="field-label">Furnishing<select value={furnishing} onChange={(e) => setFurnishing(e.target.value)} className="workspace-control mt-1.5 h-11 w-full rounded-xl px-3 text-sm"><option value="">Any furnishing</option><option>Fully Furnished</option><option>Partially Furnished</option><option>Unfurnished</option></select></label>
                  <label className="field-label">Keyword<input value={propertyKeyword} onChange={(e) => setPropertyKeyword(e.target.value)} placeholder="Unit, owner, contact…" className="workspace-control mt-1.5 h-11 w-full rounded-xl px-3 text-sm" /></label>
                </div>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-brand-light/10 pt-5">
                  <p className="text-sm font-semibold tabular-nums">{propertyResults.length} matching properties</p>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={resetPropertySearch} className="text-xs font-semibold text-brand-emerald transition-colors hover:text-brand-light">Reset filters</button>
                    <button type="button" onClick={() => void copyPropertyListings()} disabled={!propertyResults.length} className="btn-sm btn-outline disabled:cursor-not-allowed disabled:opacity-40">
                      <Copy size={14} /> Copy all listings
                    </button>
                  </div>
                </div>
                {propertyResults.length > 0 && (
                  <div className="mt-4 rounded-xl border border-brand-light/10 bg-brand-slate/50 p-3">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-xs font-semibold">Copy-ready listing text</p>
                      <span className="text-[10px] text-faint">{propertyResults.length} lines · follows current filters</span>
                    </div>
                    <textarea
                      readOnly
                      value={formattedPropertyListings}
                      rows={Math.min(Math.max(propertyResults.length, 4), 10)}
                      aria-label="Formatted property listings"
                      onFocus={(event) => event.currentTarget.select()}
                      className="workspace-control w-full resize-y rounded-lg p-3 text-xs leading-6"
                    />
                    {copyMessage && <p role="status" className="mt-2 text-xs text-brand-emerald">{copyMessage}</p>}
                  </div>
                )}
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {propertyResults.slice(0, 60).map((unit) => {
                    const contact = propertyContact(unit);
                    const rent = numericPrice(unit, 'RENT'); const sale = numericPrice(unit, 'SALE');
                    // Always show both available prices on the result card,
                    // even when the search is filtered to Rent or Sale.
                    const priceLabel = [
                      rent !== null ? `Rent ${propertyPriceText(unit, 'RENT')}` : '',
                      sale !== null ? `Sale ${propertyPriceText(unit, 'SALE')}` : '',
                    ].filter(Boolean).join(' · ') || 'Price not listed';
                    const phone = contact.phone;
                    const details = formatPropertyListing(unit, firstName);
                    return <article key={unit.listing_key} className="card flex flex-col p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-brand-emerald">{unit.residence_name}</p>
                          <h3 className="mt-1 text-xl font-semibold">{field(unit, 'unit_number', 'unit_id') || 'Unit not stated'}</h3>
                          {field(unit, 'tower_display') && <p className="mt-0.5 text-xs text-subtle">{field(unit, 'tower_display')}</p>}
                        </div>
                        <span className="chip shrink-0 bg-brand-emerald/10 text-brand-emerald">{field(unit, 'latest_update') || 'Listing'}</span>
                      </div>
                      <p className="mt-4 text-base font-semibold tabular-nums">{priceLabel}</p>
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-subtle">
                        <span className="stat"><BedDouble size={14} />{bedroomLabel(unit)}</span>
                        <span className="stat"><Bath size={14} />{field(unit, 'bathrooms', 'baths') || '—'}</span>
                        <span className="stat"><CarFront size={14} />{field(unit, 'carparks', 'parking') || '—'}</span>
                        <span className="tabular-nums">{field(unit, 'built_up', 'built_up_sqft', 'size') || '—'} sqft</span>
                      </div>
                      <p className="mt-2 text-xs text-subtle">{field(unit, 'furnishing') || 'Furnishing not stated'}</p>
                      <div className="mt-auto pt-4">
                        <div className="rounded-xl border border-brand-emerald/20 bg-brand-emerald/[0.06] p-4">
                          <p className="text-xs font-medium text-faint">Owner / Contact</p>
                          <p className="mt-1 text-sm font-semibold">{contact.name}</p>
                          <p className="mt-1 break-all text-lg font-semibold tabular-nums">{phone || 'Number unavailable'}</p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {phone && <a href={`https://wa.me/${phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="btn-sm btn-wa"><MessageCircle size={14} />WhatsApp</a>}
                            <button type="button" disabled={!phone} onClick={() => void navigator.clipboard.writeText(phone)} className="btn-sm btn-outline"><Copy size={14} />Copy number</button>
                            <button type="button" onClick={() => void navigator.clipboard.writeText(details)} className="btn-sm btn-outline"><Copy size={14} />Copy details</button>
                          </div>
                        </div>
                      </div>
                    </article>;
                  })}
                  {!propertyResults.length && <div className="rounded-xl border border-dashed border-brand-light/20 p-10 text-center text-sm text-subtle md:col-span-2">No matching properties. Try clearing one or more filters.</div>}
                </div>
                {propertyResults.length > 60 && <p className="mt-5 text-center text-xs text-faint">Showing the first 60 results. Narrow your filters to see more specific matches.</p>}
              </div>
              <div className="border-t border-brand-light/10 px-5 py-3 text-xs text-faint sm:px-6">Property data is read from the existing residence workbooks. Contact numbers appear only when linked data provides one.</div>
            </div>
          </div>
        )}

        {/* PERSONAL WORKSPACE SHORTCUTS */}
        {!restrictedWorkspace && <section>
          <div className="mb-5">
            <SectionIntro eyebrow="MY WORKSPACE" title="Your work, at a glance.">
              Pick up your follow-ups or review what has happened across the workspace.
            </SectionIntro>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Link to="/personal-tracker" className="card card-interactive group p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="icon-box h-11 w-11">
                  <ListChecks size={19} className="text-brand-emerald" />
                </div>
                <ArrowUpRight size={17} className="text-brand-light/30 transition-colors group-hover:text-brand-emerald" />
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold">Tracker Sheet</h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-subtle">
                Keep your enquiries, follow-ups and confirmed leads organised in one place.
              </p>
              <div className="mt-5 flex items-center gap-1.5 border-t border-brand-light/10 pt-4 text-xs font-semibold text-brand-emerald">
                Open tracker sheet <ChevronRight size={14} />
              </div>
            </Link>

            <Link to="/log-history" className="card card-interactive card-gold group p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="icon-box h-11 w-11">
                  <History size={19} className="text-brand-gold" />
                </div>
                <ArrowUpRight size={17} className="text-brand-light/30 transition-colors group-hover:text-brand-gold" />
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold">Log History</h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-subtle">
                Search previous actions, comments and property updates with their timestamps.
              </p>
              <div className="mt-5 flex items-center gap-1.5 border-t border-brand-light/10 pt-4 text-xs font-semibold text-brand-gold">
                View activity history <ChevronRight size={14} />
              </div>
            </Link>
          </div>
        </section>}

        {/* FOOTER */}
        <footer className="flex flex-col justify-between gap-3 border-t border-brand-light/10 pt-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs text-faint">
            <Grid2X2 size={13} />
            Fintelis Workspace
          </div>
          <p className="text-xs text-faint">
            Built around the way you work.
          </p>
        </footer>
      </div>
    </main>
  );
}