import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  BedDouble,
  Building2,
  Bath,
  CarFront,
  FileText,
  RefreshCw,
  Search,
  Sofa,
  UserRound,
  CalendarDays,
  X,
  ArrowUp,
  ArrowDown,
  Mail,
  Phone,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { go } from '../lib/router';

type Residence = {
  key: string;
  id: string;
  name: string;
};

type RelatedRecord = {
  [key: string]: unknown;
  tower_display?: string;
  type_display?: string;
  contact_id?: string | number;
  contact_name?: string;
  contact_type?: string;
  contact_email?: string;
  email?: string;
  phone?: string;
  contact_number?: string;
  wsp_username?: string;
};

type Unit = {
  unit_id?: string;
  unit_number?: string;
  tower_id?: string;
  type_id?: string;
  carparks?: string | number;
  furnishing?: string;
  sell_price?: string | number;
  rent_price?: string | number;
  latest_update?: string;
  tenancy_availability?: string;
  tower?: RelatedRecord | string | null;
  type?: RelatedRecord | string | null;
  contact_id?: string | number | null;
  contact?: RelatedRecord | string | null;
  [key: string]: unknown;
};

type ResidenceData = {
  residence: { name?: string; spreadsheetId?: string };
  units: Unit[];
  counts?: Record<string, number>;
  readOnly?: boolean;
};

const API_BASE =
  (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

function value(unit: Unit, ...keys: string[]) {
  for (const key of keys) {
    const found = unit[key];
    if (found !== undefined && found !== null && String(found).trim() !== '') {
      return String(found).trim();
    }
  }
  return '—';
}

function relatedValue(item: Unit['tower'] | Unit['type'] | Unit['contact'], key: string) {
  if (typeof item === 'string') return item;
  if (item && typeof item === 'object') {
    const result = item[key];
    if (result !== undefined && result !== null && String(result).trim() !== '') {
      return String(result).trim();
    }
  }
  return '—';
}

// TYPES data may be returned nested on unit.type or flattened onto the unit.
// Prefer an explicit unit-level value, then fall back to the linked TYPES record.
function typeValue(unit: Unit, key: string) {
  const direct = value(unit, key);
  if (direct !== '—') return direct;
  return relatedValue(unit.type, key);
}

function displayTower(unit: Unit) {
  const raw = value(unit, 'tower_display') !== '—'
    ? value(unit, 'tower_display')
    : relatedValue(unit.tower, 'tower_display') !== '—'
      ? relatedValue(unit.tower, 'tower_display')
      : value(unit, 'tower_id');
  if (raw === '—') return raw;
  return /^tower\s/i.test(raw) ? raw : `Tower ${raw}`;
}

function parseSheetDate(input: string): Date | null {
  if (!input || input === '—') return null;
  const text = input.trim();
  // Date-only values are constructed locally to avoid UTC timezone shifts.
  const slash = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    const month = Number(slash[1]);
    const day = Number(slash[2]);
    const year = Number(slash[3]);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  }
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function datePresentation(input: string) {
  const date = parseSheetDate(input);
  if (!date) return { date: input === '—' ? '—' : input, relative: '' };
  const today = new Date();
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((target.getTime() - startToday.getTime()) / 86400000);
  const relative = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days === -1 ? 'Yesterday' : days > 1 ? `In ${days} days` : `${Math.abs(days)} days ago`;
  return { date: new Intl.DateTimeFormat('en-MY', { day: '2-digit', month: 'short', year: 'numeric' }).format(date), relative };
}

function updateStatus(input: string) {
  const status = input.trim().toLowerCase();
  if (status === 'available for rent') return 'rent';
  if (status === 'available for sale') return 'sale';
  if (status === 'available for rent (expected)') return 'expected';
  if (status === 'waiting for more details') return 'waiting';
  if (status === 'not available') return 'unavailable';
  return 'none';
}

function contactRecord(unit: Unit): RelatedRecord | null {
  return unit.contact && typeof unit.contact === 'object' ? unit.contact : null;
}

function ownerName(unit: Unit) {
  const contact = contactRecord(unit);
  const name = contact?.contact_name ?? unit.contact_name;
  return name === undefined || name === null || String(name).trim() === ''
    ? ''
    : String(name).trim();
}

type ContactLinkState = 'missing-id' | 'not-found' | 'linked-named' | 'linked-unnamed';

function contactLinkState(unit: Unit): ContactLinkState {
  const id = unit.contact_id === undefined || unit.contact_id === null
    ? ''
    : String(unit.contact_id).trim();
  if (!id) return 'missing-id';

  const linked = contactRecord(unit);
  if (!linked) return 'not-found';
  return ownerName(unit) ? 'linked-named' : 'linked-unnamed';
}

function contactLinkLabel(unit: Unit) {
  switch (contactLinkState(unit)) {
    case 'missing-id': return 'No contact ID';
    case 'not-found': return 'Contact ID not found';
    case 'linked-unnamed': return 'Linked contact — name unavailable';
    case 'linked-named': return ownerName(unit);
  }
}

function contactValue(unit: Unit, ...keys: string[]) {
  const contact = contactRecord(unit);
  for (const key of keys) {
    const nested = contact?.[key];
    if (nested !== undefined && nested !== null && String(nested).trim()) return String(nested).trim();
    const direct = unit[key];
    if (direct !== undefined && direct !== null && String(direct).trim()) return String(direct).trim();
  }
  return '';
}

type ContactPhoneResult = {
  raw: string;
  digits: string;
  display: string;
  e164: string | null;
  confidence: 'candidate' | 'unverified' | 'empty';
};

// contact_id remains the immutable relationship key. This helper only derives
// a presentation/action value and never writes back to the source record.
function phoneFromContactId(contactId: Unit['contact_id']): ContactPhoneResult {
  const raw = contactId === undefined || contactId === null ? '' : String(contactId).trim();
  const digits = raw.replace(/\\D/g, '');
  if (!raw || !digits) {
    return { raw, digits, display: '—', e164: null, confidence: 'empty' };
  }

  // Explicitly recognisable patterns only. Ambiguous numbers stay unverified.
  // Malaysia local mobile example: 0123862518 -> +60123862518.
  if (/^1\\d{8}$/.test(digits)) {
    const national = digits.length === 9 ? `0${digits}` : digits;
    const subscriber = national.slice(1);
    const display = `60-${subscriber.slice(0, 2)} ${subscriber.slice(2, 5)} ${subscriber.slice(5)}`;
    return { raw, digits, display, e164: `+60${subscriber}`, confidence: 'candidate' };
  }

  // UAE international mobile: +971 50 298 8100.
  if (/^9715\\d{8}$/.test(digits)) {
    return {
      raw, digits,
      display: `971-${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`,
      e164: `+${digits}`,
      confidence: 'candidate',
    };
  }

  // Hong Kong 8-digit subscriber number.
  if (/^852[569]\\d{7}$/.test(digits)) {
    return {
      raw, digits,
      display: `852-${digits.slice(3, 7)} ${digits.slice(7)}`,
      e164: `+${digits}`,
      confidence: 'candidate',
    };
  }

  return { raw, digits, display: raw, e164: null, confidence: 'unverified' };
}

function unitContactPhone(unit: Unit) {
  return phoneFromContactId(unit.contact_id);
}


function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-light/45">
      {children}
    </p>
  );
}

function FilterSelect({
  label,
  value: selectedValue,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-[145px] flex-col gap-1.5">
      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-brand-light/40">{label}</span>
      <select
        value={selectedValue}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-xl border border-brand-light/10 rv-field px-3 text-xs outline-none focus:border-brand-emerald/50"
      >
        <option value="">All {label}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

export function ResidenceViewer({
  residenceKey: routeResidenceKey = 'sentral-suites',
}: {
  residenceKey?: string;
}) {
  const { user } = useAuth();
  const [residences, setResidences] = useState<Residence[]>([]);
  const [residenceKey, setResidenceKey] = useState(routeResidenceKey);  const [data, setData] = useState<ResidenceData | null>(null);
  const [selected, setSelected] = useState<Unit | null>(null);
  const [search, setSearch] = useState('');
  const [towerFilter, setTowerFilter] = useState('');
  const [bedroomFilter, setBedroomFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [furnishingFilter, setFurnishingFilter] = useState('');
  const [updateFilter, setUpdateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const topScrollRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const unitsRequestId = useRef(0);
  const [tableWidth, setTableWidth] = useState(1250);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showScrollNav, setShowScrollNav] = useState(false);

  async function getToken() {
    if (!user) throw new Error('Please sign in again.');
    return user.getIdToken();
  }

  async function loadResidences() {
    const token = await getToken();
    const response = await fetch(`${API_BASE}/api/gateway/v1/residences`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('Unable to load residences.');
    const result = await response.json();
    setResidences(result.residences || []);
  }

  async function loadUnits(key: string) {
    const requestId = ++unitsRequestId.current;
    setLoading(true);
    setError('');
    setSelected(null);
    try {
      const token = await getToken();
      const response = await fetch(
        `${API_BASE}/api/gateway/v1/residences/${encodeURIComponent(key)}/units`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
      );
      if (!response.ok) {
        throw new Error(response.status === 401
          ? 'Your sign-in session has expired. Please sign in again.'
          : 'Unable to load this residence.');
      }
      const result: ResidenceData = await response.json();
      if (requestId !== unitsRequestId.current) return;
      setData(result);
    } catch (err) {
      if (requestId !== unitsRequestId.current) return;
      setData(null);
      setError(err instanceof Error ? err.message : 'Unable to load data.');
    } finally {
      if (requestId === unitsRequestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function initialise() {
      setLoading(true);
      setError('');
      try {
        await loadResidences();
        if (!cancelled) await loadUnits(residenceKey);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to connect.');
          setLoading(false);
        }
      }
    }
    if (user) void initialise();
    return () => {
      cancelled = true;
      unitsRequestId.current += 1;
    };
    // Residence selection is handled by the selector; this effect only initializes auth data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

    useEffect(() => {
    if (!routeResidenceKey || routeResidenceKey === residenceKey) return;

    setResidenceKey(routeResidenceKey);
    clearFilters();
    void loadUnits(routeResidenceKey);
  }, [routeResidenceKey]);

  useEffect(() => {
    const table = tableRef.current;
    const scroller = tableScrollRef.current;
    if (!table || !scroller) return;

    const updateWidth = () => {
      const contentWidth = Math.max(table.scrollWidth, table.offsetWidth);
      setTableWidth(Math.max(contentWidth, scroller.clientWidth));
      const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
      if (topScrollRef.current) {
        topScrollRef.current.scrollLeft = Math.min(scroller.scrollLeft, maxScroll);
      }
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(table);
    observer.observe(scroller);
    window.addEventListener('resize', updateWidth);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateWidth);
    };
  }, [data, loading]);

  useEffect(() => {
    const updateScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? window.scrollY / max : 0);
      setShowScrollNav(max > 160);
    };
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll);
    return () => { window.removeEventListener('scroll', updateScroll); window.removeEventListener('resize', updateScroll); };
  }, [data, loading, selected]);

  const units = data?.units || [];
  const towerOptions = useMemo(() => [...new Set(units.map(displayTower).filter((v) => v !== '—'))].sort(), [units]);
  const bedroomOptions = useMemo(() => [...new Set(units.map((unit) => typeValue(unit, 'bedrooms')).filter((v) => v !== '—'))].sort((a, b) => Number(a) - Number(b)), [units]);
  const typeOptions = useMemo(() => [...new Set(units.map((unit) => typeValue(unit, 'type_display')).filter((v) => v !== '—'))].sort((a, b) => a.localeCompare(b)), [units]);
  const furnishingOptions = useMemo(() => [...new Set(units.map((unit) => value(unit, 'furnishing')).filter((v) => v !== '—'))].sort(), [units]);
  const updateOptions = useMemo(() => [...new Set(units.map((unit) => value(unit, 'latest_update')).filter((v) => v !== '—'))].sort(), [units]);

  const filteredUnits = useMemo(() => {
    const term = search.trim().toLowerCase();
    return units.filter((unit) => {
      if (towerFilter && displayTower(unit) !== towerFilter) return false;
      if (bedroomFilter && typeValue(unit, 'bedrooms') !== bedroomFilter) return false;
      if (typeFilter && typeValue(unit, 'type_display') !== typeFilter) return false;
      if (furnishingFilter && value(unit, 'furnishing') !== furnishingFilter) return false;
      if (updateFilter && value(unit, 'latest_update') !== updateFilter) return false;
      if (!term) return true;
      const searchable = [
        unit.unit_id, unit.unit_number, displayTower(unit), unit.type_display,
        relatedValue(unit.type, 'type_display'), unit.bedrooms, unit.bathrooms,
        unit.carparks, unit.furnishing, unit.built_up, unit.sell_price,
        unit.rent_price, unit.latest_update, unit.tenancy_availability,
        ownerName(unit), unit.contact_id,
      ].join(' ').toLowerCase();
      return searchable.includes(term);
    });
  }, [units, search, towerFilter, bedroomFilter, typeFilter, furnishingFilter, updateFilter]);

  // Synchronise native scrollbars by position, without a timed lock. The old
  // animation-frame lock could expire before the reciprocal scroll event arrived.
  function syncFromTop() {
    const source = topScrollRef.current;
    const target = tableScrollRef.current;
    if (!source || !target) return;
    if (Math.abs(target.scrollLeft - source.scrollLeft) > 1) {
      target.scrollLeft = source.scrollLeft;
    }
  }

  function syncFromTable() {
    const source = tableScrollRef.current;
    const target = topScrollRef.current;
    if (!source || !target) return;
    if (Math.abs(target.scrollLeft - source.scrollLeft) > 1) {
      target.scrollLeft = source.scrollLeft;
    }
  }

  function clearFilters() {
    setSearch('');
    setTowerFilter('');
    setBedroomFilter('');
    setTypeFilter('');
    setFurnishingFilter('');
    setUpdateFilter('');
  }

  const hasFilters = Boolean(search || towerFilter || bedroomFilter || typeFilter || furnishingFilter || updateFilter);
  const residenceName = data?.residence?.name || residences.find((r) => r.key === residenceKey)?.name || 'Property';

  return (
    <main className="residence-viewer min-h-full bg-brand-dark pb-10 text-brand-light">
      <style>{`
        .residence-viewer {
          --rv-panel: #ffffff;
          --rv-panel-raised: #f8fafc;
          --rv-field: #ffffff;
          --rv-text: #111827;
          --rv-muted: #64748b;
          --rv-border: rgb(15 23 42 / .11);
          --rv-hover: rgb(23 70 224 / .055);
          --rv-selected: rgb(23 70 224 / .10);
          --rv-blue: #1746e0;
          --rv-red: #d92736;
          --rv-yellow: #e0ad00;
        }
        :root.dark .residence-viewer {
          --rv-panel: #111a24;
          --rv-panel-raised: #0a1118;
          --rv-field: #0d1620;
          --rv-text: #f8fafc;
          --rv-muted: #9aa8b8;
          --rv-border: rgb(255 255 255 / .10);
          --rv-hover: rgb(255 255 255 / .045);
          --rv-selected: rgb(79 124 255 / .13);
          --rv-blue: #4f7cff;
          --rv-red: #ff5265;
          --rv-yellow: #ffc928;
        }
        .residence-viewer .rv-panel { background: var(--rv-panel); border-color: var(--rv-border); }
        .residence-viewer .rv-raised { background: var(--rv-panel-raised); border-color: var(--rv-border); }
        .residence-viewer .rv-field { color: var(--rv-text); background: var(--rv-field); border-color: var(--rv-border); }
        .residence-viewer .rv-muted { color: var(--rv-muted); }
        .residence-viewer .rv-popover { color: var(--rv-text); background: var(--rv-panel); border: 1px solid var(--rv-border); box-shadow: 0 16px 44px rgb(15 23 42 / .18); }
        .residence-viewer .rv-row { background-color: var(--rv-row-bg, transparent); }
        .residence-viewer .rv-row:hover { background-color: color-mix(in srgb, var(--rv-row-bg, transparent) 55%, var(--rv-hover)) !important; }
        .residence-viewer .rv-row[data-selected="true"] { background-color: color-mix(in srgb, var(--rv-row-bg, transparent) 45%, var(--rv-selected)) !important; box-shadow: inset 3px 0 0 var(--rv-blue); }
        .residence-viewer .rv-row[data-status="rent"] { --rv-row-bg: rgb(22 163 74 / .055); }
        .residence-viewer .rv-row[data-status="sale"] { --rv-row-bg: rgb(224 173 0 / .075); }
        .residence-viewer .rv-row[data-status="expected"] { --rv-row-bg: rgb(23 105 170 / .055); }
        .residence-viewer .rv-row[data-status="waiting"] { --rv-row-bg: rgb(100 116 139 / .055); }
        .residence-viewer .rv-row[data-status="unavailable"] { --rv-row-bg: rgb(217 39 54 / .055); }
        :root.dark .residence-viewer .rv-row[data-status="rent"] { --rv-row-bg: rgb(34 197 94 / .075); }
        :root.dark .residence-viewer .rv-row[data-status="sale"] { --rv-row-bg: rgb(255 201 40 / .085); }
        :root.dark .residence-viewer .rv-row[data-status="expected"] { --rv-row-bg: rgb(20 184 166 / .075); }
        :root.dark .residence-viewer .rv-row[data-status="waiting"] { --rv-row-bg: rgb(148 163 184 / .07); }
        :root.dark .residence-viewer .rv-row[data-status="unavailable"] { --rv-row-bg: rgb(255 64 85 / .075); }
        .residence-viewer .rv-status { display:inline-flex; max-width:190px; border:1px solid transparent; border-radius:7px; padding:4px 8px; font-size:10px; font-weight:600; line-height:1.45; }
        .residence-viewer .rv-status[data-status="rent"] { color:#166534; background:#dcfce7; border-color:#bbf7d0; }
        .residence-viewer .rv-status[data-status="sale"] { color:#854d0e; background:#fef3c7; border-color:#fde68a; }
        .residence-viewer .rv-status[data-status="expected"] { color:#075985; background:#e0f2fe; border-color:#bae6fd; }
        .residence-viewer .rv-status[data-status="waiting"] { color:#475569; background:#f1f5f9; border-color:#e2e8f0; }
        .residence-viewer .rv-status[data-status="unavailable"] { color:#991b1b; background:#fee2e2; border-color:#fecaca; }
        :root.dark .residence-viewer .rv-status[data-status="rent"] { color:#bbf7d0; background:rgb(34 197 94 / .12); border-color:rgb(74 222 128 / .22); }
        :root.dark .residence-viewer .rv-status[data-status="sale"] { color:#fde68a; background:rgb(255 201 40 / .12); border-color:rgb(255 201 40 / .22); }
        :root.dark .residence-viewer .rv-status[data-status="expected"] { color:#99f6e4; background:rgb(20 184 166 / .12); border-color:rgb(45 212 191 / .22); }
        :root.dark .residence-viewer .rv-status[data-status="waiting"] { color:#cbd5e1; background:rgb(148 163 184 / .10); border-color:rgb(148 163 184 / .18); }
        :root.dark .residence-viewer .rv-status[data-status="unavailable"] { color:#fecdd3; background:rgb(255 64 85 / .12); border-color:rgb(255 64 85 / .22); }
        .residence-viewer select option { color: var(--rv-text); background: var(--rv-panel); }
      `}</style>
      <div className="mx-auto max-w-[1700px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6">
          <div className="mb-3 flex items-center gap-2 text-xs text-brand-light/45">
            <span>Workspace</span><span>/</span><span>Residence Viewer</span>
          </div>
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-brand-emerald" />
                <SectionLabel>PROPERTY INTELLIGENCE</SectionLabel>
              </div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-brand-light sm:text-4xl">Residence Viewer</h1>
              <p className="mt-2 text-sm text-brand-light/50">Residence inventory and unit information.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={residenceKey}
                onChange={(event) => {
                  const key = event.target.value;
                  go(`/residences/${encodeURIComponent(key)}`);
                }}
                className="h-10 rounded-xl border border-brand-light/10 rv-field px-3 text-xs"
                aria-label="Select residence"
              >
                {residences.map((residence) => <option key={residence.key} value={residence.key}>{residence.name}</option>)}
              </select>
              <button type="button" onClick={() => void loadUnits(residenceKey)} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-light/10 rv-field px-3 text-xs text-brand-light/70 hover:bg-brand-light/5 disabled:opacity-50">
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh
              </button>
            </div>
          </div>
        </header>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section className="min-w-0 overflow-hidden rounded-2xl border shadow-sm rv-panel">
            <div className="border-b border-brand-light/10 p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div>
                  <h2 className="text-sm font-semibold text-brand-light">{residenceName}</h2>
                  <p className="mt-1 text-xs text-brand-light/45">{loading ? 'Loading residence data...' : `${filteredUnits.length} of ${units.length} units displayed`}</p>
                </div>
                <div className="relative min-w-0 sm:w-[280px]">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-light/35" />
                  <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search units, type, price..." aria-label="Search units" className="h-10 w-full rounded-xl border border-brand-light/10 rv-field pl-9 pr-3 text-xs placeholder:text-slate-400" />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <FilterSelect label="Tower" value={towerFilter} options={towerOptions} onChange={setTowerFilter} />
                <FilterSelect label="Type" value={typeFilter} options={typeOptions} onChange={setTypeFilter} />
                <FilterSelect label="Bedrooms" value={bedroomFilter} options={bedroomOptions} onChange={setBedroomFilter} />
                <FilterSelect label="Furnishing" value={furnishingFilter} options={furnishingOptions} onChange={setFurnishingFilter} />
                <FilterSelect label="Latest Update" value={updateFilter} options={updateOptions} onChange={setUpdateFilter} />
              </div>
              {hasFilters && (
                <button type="button" onClick={clearFilters} className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-brand-emerald hover:text-brand-light">
                  <X size={13} />Clear search and filters
                </button>
              )}
            </div>

            {error && <div className="m-4 rounded-xl border border-red-400/20 bg-red-400/5 px-4 py-3 text-xs text-red-300">{error}</div>}

            <div className="border-b border-brand-light/10 px-4 pt-3">
              <p className="mb-2 text-[10px] text-brand-light/35">DRAG OR SHIFT-SCROLL TO VIEW ALL UNIT DETAILS</p>
              <div ref={topScrollRef} onScroll={syncFromTop} role="region" aria-label="Top horizontal table scrollbar" tabIndex={0} className="overflow-x-auto overflow-y-hidden" style={{ height: 18 }}>
                <div style={{ width: tableWidth, height: 1 }} />
              </div>
            </div>

            <div ref={tableScrollRef} onScroll={syncFromTable} role="region" aria-label="Residence units table; scroll horizontally for more columns" tabIndex={0} className="overflow-x-auto">
              <table ref={tableRef} className="w-full min-w-[980px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-brand-light/10 bg-brand-dark/35">
                    {[
                      { label: 'Tower', width: 'min-w-[125px]', icon: Building2 },
                      { label: 'Unit', width: 'min-w-[105px]', icon: null },
                      { label: 'Type', width: 'min-w-[125px]', icon: Building2 },
                      { label: 'Details', width: 'min-w-[120px]', icon: BedDouble },
                      { label: 'Furnishing', width: 'min-w-[110px]', icon: Sofa },
                      { label: 'Size (sqft)', width: 'min-w-[95px]', icon: null },
                      { label: 'Owner', width: 'min-w-[140px]', icon: UserRound },
                      { label: 'Latest Update', width: 'min-w-[190px]', icon: FileText },
                      { label: 'Available From', width: 'min-w-[145px]', icon: CalendarDays },
                    ].map(({ label, width, icon: Icon }) => (
                      <th key={label} className={`${width} px-3.5 py-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-brand-light/45 first:pl-5`}>
                        <span className="inline-flex items-center gap-1.5">{Icon && <Icon size={12} />}{label}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={9} className="px-5 py-16 text-center text-xs text-brand-light/45">Loading units from Google Sheets...</td></tr>
                  ) : filteredUnits.length === 0 ? (
                    <tr><td colSpan={8} className="px-5 py-16 text-center text-xs text-brand-light/45">{error ? 'Residence data could not be loaded.' : 'No matching units found.'}</td></tr>
                  ) : filteredUnits.map((unit, index) => (
                    <tr key={unit.unit_id || unit.unit_number || index} onClick={() => setSelected(unit)} data-status={updateStatus(value(unit, 'latest_update'))} data-selected={String(Boolean(selected && selected.unit_id === unit.unit_id))} className="rv-row cursor-pointer border-b border-brand-light/[0.08] transition-colors">
                      <td className="px-3.5 py-4 pl-5 text-xs text-brand-light/80"><span className="block max-w-[125px] truncate font-medium" title={displayTower(unit)}>{displayTower(unit)}</span><span className="mt-1 block max-w-[125px] truncate text-[10px] text-brand-light/35" title={residenceName}>{residenceName}</span></td>
                      <td className="px-3.5 py-4 text-sm font-bold tracking-wide text-brand-light">{value(unit, 'unit_number', 'unit_id')}</td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/80"><span className="font-semibold">{typeValue(unit, 'type_display')}</span>{typeValue(unit, 'property_type') !== '—' && <span className="mt-1 block text-[10px] text-brand-light/40">{typeValue(unit, 'property_type')}</span>}</td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/70"><span className="inline-flex items-center gap-3"><span className="inline-flex items-center gap-1" title="Bedrooms"><BedDouble size={13} />{value(unit, 'bedrooms')}</span><span className="inline-flex items-center gap-1" title="Bathrooms"><Bath size={13} />{value(unit, 'bathrooms')}</span><span className="inline-flex items-center gap-1" title="Parking"><CarFront size={13} />{value(unit, 'carparks')}</span></span></td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/70">{value(unit, 'furnishing')}</td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/70">{value(unit, 'built_up')}</td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/80">
                        <div className="group relative w-fit" tabIndex={0} aria-label={`Contact details for ${contactLinkLabel(unit)}`}>
                          <span className="border-b border-dotted border-current/25 text-current/80">
                            {contactLinkLabel(unit)}
                          </span>
                          <div className="invisible fixed left-1/2 top-1/3 z-[100] w-72 -translate-x-1/2 rounded-xl rv-popover p-3 opacity-0 shadow-2xl transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                            <p className="mb-2 text-xs font-semibold">{contactLinkLabel(unit)}</p>
                            <p className="mb-2 text-[10px] rv-muted">Contact ID: {unit.contact_id === undefined || unit.contact_id === null || String(unit.contact_id).trim() === '' ? 'Not provided' : String(unit.contact_id).trim()}</p>
                            {contactValue(unit, 'contact_type') && <p className="mb-1 text-[11px] rv-muted">Contact type: {contactValue(unit, 'contact_type')}</p>}
                            {unitContactPhone(unit).display !== '—' && <div className="mb-1 text-[11px] rv-muted">
                              <p className="flex items-center gap-2"><Phone size={12} />{unitContactPhone(unit).display}</p>
                              {unitContactPhone(unit).e164 && <div className="mt-1 flex gap-3 pl-5">
                                <a className="underline underline-offset-2" href={`tel:${unitContactPhone(unit).e164}`}>Call</a>
                                <a className="underline underline-offset-2" href={`https://wa.me/${unitContactPhone(unit).e164!.replace('+', '')}`} target="_blank" rel="noreferrer">Open WhatsApp</a>
                              </div>}
                              {unitContactPhone(unit).confidence === 'unverified' && <p className="mt-1 pl-5 text-[10px] opacity-70">Number format unverified — no direct action available</p>}
                            </div>}
                            {contactValue(unit, 'email', 'contact_email') && <p className="mb-1 flex items-center gap-2 break-all text-[11px] rv-muted"><Mail size={12} />{contactValue(unit, 'email', 'contact_email')}</p>}
                            {contactValue(unit, 'wsp_username') && <p className="flex items-center gap-2 text-[11px] rv-muted"><MessageCircle size={12} />{contactValue(unit, 'wsp_username')}</p>}
                            {!ownerName(unit) && <p className="text-[11px] rv-muted">No matching contact record was supplied by the API.</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3.5 py-4 text-xs leading-5 text-brand-light/75"><span className={updateStatus(value(unit, 'latest_update')) !== 'none' ? 'rv-status' : 'whitespace-pre-line'} data-status={updateStatus(value(unit, 'latest_update'))}>{value(unit, 'latest_update')}</span></td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/70">{(() => { const timing = datePresentation(value(unit, 'tenancy_availability')); return <span className="inline-flex items-center gap-2"><CalendarDays size={14} className="shrink-0 text-brand-emerald/70" /><span><span className="block whitespace-nowrap">{timing.date}</span>{timing.relative && <span className="mt-0.5 block text-[10px] text-brand-light/35">{timing.relative}</span>}</span></span>; })()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between gap-3 border-t border-brand-light/10 px-4 py-3 sm:px-5">
              <span className="text-[11px] text-brand-light/40">{units.length} total units · {filteredUnits.length} shown</span>
              <span className="text-[11px] text-brand-light/35">Read-only · Google Sheets</span>
            </div>
          </section>

          <aside className="overflow-hidden rounded-2xl border rv-panel xl:sticky xl:top-24">
            <div className="border-b border-brand-light/10 px-5 py-4">
              <SectionLabel>PROPERTY INSPECTOR</SectionLabel>
              <h2 className="mt-1.5 text-sm font-semibold text-brand-light">Unit overview</h2>
            </div>
            {selected ? (
              <div className="space-y-5 p-5">
                <div className="rounded-xl border border-brand-emerald/20 bg-brand-emerald/[0.05] p-4">
                  <p className="text-[10px] font-semibold tracking-[0.12em] text-brand-light/40">SELECTED UNIT</p>
                  <h3 className="mt-1 text-2xl font-semibold tracking-tight text-brand-light">{value(selected, 'unit_number', 'unit_id')}</h3>
                  <p className="mt-1 text-xs text-brand-light/50">{residenceName} · {displayTower(selected)}</p>
                </div>
                <div className="space-y-3">
                  {[
                    ['Type', typeValue(selected, 'type_display')],
                    ['Property Type', typeValue(selected, 'property_type')],
                    ['Bedrooms', typeValue(selected, 'bedrooms')],
                    ['Additional Rooms', typeValue(selected, 'additional_rooms')],
                    ['Bathrooms', typeValue(selected, 'bathrooms')],
                    ['Parking', value(selected, 'carparks')],
                    ['Furnishing', value(selected, 'furnishing')],
                    ['Built-up', typeValue(selected, 'built_up') === '—' ? '—' : `${typeValue(selected, 'built_up')} sqft`],
                    ['Owner / Contact', contactLinkLabel(selected)],
                    ['Contact Link Status', contactLinkState(selected) === 'linked-named' ? 'Linked' : contactLinkState(selected) === 'linked-unnamed' ? 'Linked; contact name unavailable' : contactLinkState(selected) === 'not-found' ? 'Contact ID exists but no matching CONTACTS record was returned' : 'No contact ID provided'],
                    ['Contact ID', selected.contact_id === undefined || selected.contact_id === null || String(selected.contact_id).trim() === '' ? '—' : String(selected.contact_id).trim()],
                    ['Contact Type', contactValue(selected, 'contact_type') || '—'],
                    ['Contact Number', unitContactPhone(selected).display],
                    ['Number Status', unitContactPhone(selected).confidence === 'candidate' ? 'Recognised format; WhatsApp registration not verified' : unitContactPhone(selected).confidence === 'unverified' ? 'Unverified — original ID retained' : 'No contact number'],
                    ['Email', contactValue(selected, 'email', 'contact_email') || '—'],
                    ['WhatsApp', contactValue(selected, 'wsp_username') || '—'],
                  ].map(([label, item]) => (
                    <div key={label} className="flex justify-between gap-4 border-b border-brand-light/[0.06] pb-2 text-xs">
                      <span className="text-brand-light/45">{label}</span>
                      <span className="max-w-[60%] text-right text-brand-light/80">{item}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-3 rounded-xl border border-brand-light/10 rv-raised p-3">
                  <SectionLabel>PRICING</SectionLabel>
                  <div className="flex justify-between gap-3 text-xs"><span className="text-brand-light/45">Selling Price</span><span className="text-right font-medium text-brand-light">{value(selected, 'sell_price') === '—' ? 'Not listed' : `RM ${value(selected, 'sell_price')}`}</span></div>
                  <div className="flex justify-between gap-3 text-xs"><span className="text-brand-light/45">Rental Price</span><span className="text-right font-medium text-brand-light">{value(selected, 'rent_price') === '—' ? 'Not listed' : `RM ${value(selected, 'rent_price')}`}</span></div>
                </div>
                <div className="rounded-xl border border-brand-light/10 rv-raised p-3">
                  <SectionLabel>TENANCY AVAILABILITY</SectionLabel>
                  <div className="mt-2 flex items-center gap-2 text-sm font-medium text-brand-light"><CalendarDays size={15} className="text-brand-emerald" />{datePresentation(value(selected, 'tenancy_availability')).date}{datePresentation(value(selected, 'tenancy_availability')).relative ? <span className="ml-1 text-[10px] text-brand-light/40">· {datePresentation(value(selected, 'tenancy_availability')).relative}</span> : null}</div>
                </div>
                <div>
                  <SectionLabel>LATEST UPDATE</SectionLabel>
                  <p className="mt-2 whitespace-pre-line rounded-xl border border-brand-light/10 rv-raised p-3 text-xs leading-6 text-brand-light/75">{value(selected, 'latest_update')}</p>
                </div>
              </div>
            ) : (
              <div className="flex min-h-[340px] flex-col items-center justify-center px-6 py-10 text-center">
                <Building2 size={24} className="text-brand-light/35" />
                <h3 className="mt-4 text-sm font-semibold text-brand-light">Select a unit</h3>
                <p className="mt-2 max-w-[230px] text-xs leading-6 text-brand-light/45">Select a unit from the listing to inspect its full information and pricing.</p>
              </div>
            )}
          </aside>
        </div>
      </div>
      {showScrollNav && <div className="fixed bottom-6 right-5 z-40 flex flex-col items-center gap-1 rounded-full border border-brand-light/15 bg-brand-slate/95 p-1.5 shadow-xl backdrop-blur" aria-label="Page scroll navigator"><button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="grid h-8 w-8 place-items-center rounded-full text-brand-light/70 hover:bg-brand-light/10" aria-label="Scroll to top"><ArrowUp size={15} /></button><div className="h-16 w-1 overflow-hidden rounded-full bg-brand-light/10"><div className="w-full rounded-full bg-brand-emerald" style={{ height: `${Math.max(5, scrollProgress * 100)}%` }} /></div><button type="button" onClick={() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })} className="grid h-8 w-8 place-items-center rounded-full text-brand-light/70 hover:bg-brand-light/10" aria-label="Scroll to bottom"><ArrowDown size={15} /></button></div>}
    </main>
  );
}

