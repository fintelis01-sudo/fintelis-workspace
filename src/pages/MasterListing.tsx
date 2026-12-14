import { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Building2,
  CarFront,
  RefreshCw,
  Search,
  Sofa,
  UserRound,
  Bath,
  X,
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
  contact_name?: string;
  contact_type?: string;
  contact_email?: string;
  email?: string;
  phone?: string;
};

type Unit = {
  unit_id?: string;
  unit_number?: string;
  tower_id?: string;
  type_id?: string;
  bedrooms?: string | number;
  bathrooms?: string | number;
  additional_rooms?: string | number;
  carparks?: string | number;
  furnishing?: string;
  built_up?: string | number;
  sell_price?: string | number;
  rent_price?: string | number;
  latest_update?: string;
  tenancy_availability?: string;
  property_type?: string;
  type_display?: string;
  tower_display?: string;
  contact_id?: string | number | null;
  contact_name?: string;
  contact?: RelatedRecord | string | null;
  leads?: Array<{ status?: string; listing?: string; [key: string]: unknown }>;
  tower?: RelatedRecord | string | null;
  type?: RelatedRecord | string | null;
  [key: string]: unknown;
};

type ResidenceData = {
  residence?: { name?: string };
  units?: Unit[];
};

type ListingUnit = Unit & {
  residence_key: string;
  residence_name: string;
  listing_key: string;
};

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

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
    const found = item[key];
    if (found !== undefined && found !== null && String(found).trim() !== '') return String(found).trim();
  }
  return '—';
}

function typeValue(unit: Unit, key: string) {
  const direct = value(unit, key);
  return direct !== '—' ? direct : relatedValue(unit.type, key);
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

function contactName(unit: Unit) {
  const linked = unit.contact && typeof unit.contact === 'object' ? unit.contact.contact_name : undefined;
  const name = linked ?? unit.contact_name;
  return name === undefined || name === null || String(name).trim() === '' ? '—' : String(name).trim();
}

function unitStatuses(unit: Unit) {
  const statuses = (Array.isArray(unit.leads) ? unit.leads : [])
    .map((lead) => lead?.status)
    .filter((status): status is string => typeof status === 'string' && status.trim() !== '')
    .map((status) => status.trim());
  return [...new Set(statuses)];
}

function statusLabel(unit: Unit) {
  const statuses = unitStatuses(unit);
  return statuses.length ? statuses.join(', ') : '—';
}

function latestUpdateLabel(unit: Unit) {
  return value(unit, 'latest_update');
}

function FilterSelect({
  label,
  value: selectedValue,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<string | { value: string; label: string }>;
  onChange: (next: string) => void;
}) {
  return (
    <label className="flex min-w-[145px] flex-col gap-1.5">
      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-brand-light/40">{label}</span>
      <select
        value={selectedValue}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-xl border border-brand-light/10 bg-brand-dark px-3 text-xs text-brand-light outline-none focus:border-brand-emerald/50"
      >
        <option value="">All {label}</option>
        {options.map((option) => {
          const optionValue = typeof option === 'string' ? option : option.value;
          const optionLabel = typeof option === 'string' ? option : option.label;
          return <option key={optionValue} value={optionValue}>{optionLabel}</option>;
        })}
      </select>
    </label>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-light/45">{children}</p>;
}

export function MasterListing() {
  const { user } = useAuth();
  const [residences, setResidences] = useState<Residence[]>([]);
  const [units, setUnits] = useState<ListingUnit[]>([]);
  const [selected, setSelected] = useState<ListingUnit | null>(null);
  const [residenceFilter, setResidenceFilter] = useState('');
  const [towerFilter, setTowerFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [furnishingFilter, setFurnishingFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadListing() {
    if (!user) {
      setLoading(false);
      setError('Please sign in to view property records.');
      return;
    }

    setLoading(true);
    setError('');
    setSelected(null);

    try {
      const token = await user.getIdToken();
      const headers = { Authorization: `Bearer ${token}` };
      const residenceResponse = await fetch(`${API_BASE}/api/gateway/v1/residences`, {
        headers,
        cache: 'no-store',
      });

      if (!residenceResponse.ok) {
        throw new Error(residenceResponse.status === 401
          ? 'Your sign-in session has expired. Please sign in again.'
          : 'Unable to load the residence directory.');
      }

      const directory = await residenceResponse.json();
      const residenceList: Residence[] = Array.isArray(directory.residences) ? directory.residences : [];
      setResidences(residenceList);

      const results = await Promise.allSettled(
        residenceList.map(async (residence) => {
          const response = await fetch(
            `${API_BASE}/api/gateway/v1/residences/${encodeURIComponent(residence.key)}/units`,
            { headers, cache: 'no-store' },
          );
          if (!response.ok) throw new Error(`${residence.name}: request failed (${response.status})`);
          const payload: ResidenceData = await response.json();
          return (Array.isArray(payload.units) ? payload.units : []).map((unit, index) => ({
            ...unit,
            residence_key: residence.key,
            residence_name: payload.residence?.name || residence.name,
            listing_key: `${residence.key}:${unit.unit_id || unit.unit_number || index}`,
          }));
        }),
      );

      const loaded: ListingUnit[] = [];
      const failed: string[] = [];
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') loaded.push(...result.value);
        else failed.push(residenceList[index]?.name || 'Unknown residence');
      });

      setUnits(loaded);
      if (failed.length) {
        setError(`Some residences could not be loaded: ${failed.join(', ')}. The listing below contains the residences that loaded successfully.`);
      } else if (residenceList.length === 0) {
        setError('No residences were returned by the Gateway API.');
      }
    } catch (err) {
      setUnits([]);
      setError(err instanceof Error ? err.message : 'Unable to load property records.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadListing();
    // Reload when the authenticated user changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const residenceOptions = useMemo(
    () => [...residences]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((residence) => ({ value: residence.key, label: residence.name })),
    [residences],
  );
  const visibleBase = useMemo(
    () => residenceFilter ? units.filter((unit) => unit.residence_key === residenceFilter) : units,
    [units, residenceFilter],
  );
  const towerOptions = useMemo(
    () => [...new Set(visibleBase.map(displayTower).filter((item) => item !== '—'))].sort(),
    [visibleBase],
  );
  const statusOptions = useMemo(
    () => [...new Set(visibleBase.flatMap(unitStatuses))].sort((a, b) => a.localeCompare(b)),
    [visibleBase],
  );
  const furnishingOptions = useMemo(
    () => [...new Set(visibleBase.map((unit) => value(unit, 'furnishing')).filter((item) => item !== '—'))].sort(),
    [visibleBase],
  );

  const filteredUnits = useMemo(() => {
    const term = search.trim().toLowerCase();
    return visibleBase.filter((unit) => {
      if (towerFilter && displayTower(unit) !== towerFilter) return false;
      if (statusFilter && !unitStatuses(unit).includes(statusFilter)) return false;
      if (furnishingFilter && value(unit, 'furnishing') !== furnishingFilter) return false;
      if (!term) return true;
      return [
        unit.residence_name,
        displayTower(unit),
        unit.unit_id,
        unit.unit_number,
        typeValue(unit, 'type_display'),
        typeValue(unit, 'property_type'),
        typeValue(unit, 'bedrooms'),
        typeValue(unit, 'bathrooms'),
        unit.carparks,
        unit.furnishing,
        unit.built_up,
        contactName(unit),
        unit.contact_id,
        unit.latest_update,
        ...unitStatuses(unit),
      ].join(' ').toLowerCase().includes(term);
    });
  }, [visibleBase, towerFilter, statusFilter, furnishingFilter, search]);

  function clearFilters() {
    setResidenceFilter('');
    setTowerFilter('');
    setStatusFilter('');
    setFurnishingFilter('');
    setSearch('');
  }

  const hasFilters = Boolean(residenceFilter || towerFilter || statusFilter || furnishingFilter || search);

  return (
    <main className="min-h-full bg-brand-dark pb-10 text-brand-light">
      <div className="mx-auto max-w-[1800px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6">
          <div className="mb-3 flex items-center gap-2 text-xs text-brand-light/45">
            <span>Workspace</span><span>/</span><span className="font-medium text-brand-light/70">Master Listing</span>
          </div>
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-brand-emerald" />
                <SectionLabel>PROPERTY INTELLIGENCE</SectionLabel>
              </div>
              <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Master Listing</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-brand-light/50">
                All units across every connected residence, consolidated into one read-only listing.
              </p>
            </div>
           <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
  <button
    type="button"
    onClick={() => go('/add-unit')}
    className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-emerald px-4 text-xs font-semibold text-brand-dark transition-colors hover:bg-brand-emerald/80"
  >
    <span className="text-base leading-none">+</span>
    Add Unit
  </button>

  <button
    type="button"
    onClick={() => void loadListing()}
    disabled={loading}
    className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-light/10 bg-brand-slate px-3.5 text-xs font-medium text-brand-light/75 hover:bg-brand-light/5 disabled:opacity-50"
  >
    <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
    Refresh all residences
  </button>
</div>
          </div>
        </header>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0 overflow-hidden rounded-2xl border border-brand-light/10 bg-brand-slate shadow-sm">
            <div className="border-b border-brand-light/10 p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div>
                  <h2 className="text-sm font-semibold">All property records</h2>
                  <p className="mt-1 text-xs text-brand-light/45">
                    {loading ? 'Loading units from connected residences...' : `${filteredUnits.length} of ${visibleBase.length} units shown · ${residences.length} residences`}
                  </p>
                </div>
                <div className="relative min-w-0 sm:w-[280px]">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-light/35" />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search residence, unit, owner..."
                    aria-label="Search all property records"
                    className="h-10 w-full rounded-xl border border-brand-light/10 bg-brand-dark pl-9 pr-3 text-xs text-brand-light outline-none placeholder:text-brand-light/35 focus:border-brand-emerald/50"
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <FilterSelect label="Residence" value={residenceFilter} options={residenceOptions} onChange={(next) => { setResidenceFilter(next); setTowerFilter(''); }} />
                <FilterSelect label="Tower" value={towerFilter} options={towerOptions} onChange={setTowerFilter} />
                <FilterSelect label="Status" value={statusFilter} options={statusOptions} onChange={setStatusFilter} />
                <FilterSelect label="Furnishing" value={furnishingFilter} options={furnishingOptions} onChange={setFurnishingFilter} />
              </div>
              {hasFilters && (
                <button type="button" onClick={clearFilters} className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-brand-emerald hover:text-brand-light">
                  <X size={13} />Clear search and filters
                </button>
              )}
            </div>

            {error && <div className="m-4 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs leading-5 text-amber-200">{error}</div>}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1320px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-brand-light/10 bg-brand-dark/40">
                    {[
                      ['Residence / Tower', 'min-w-[220px]'],
                      ['Unit', 'min-w-[110px]'],
                      ['Type', 'min-w-[130px]'],
                      ['Beds / Baths', 'min-w-[120px]'],
                      ['Parking', 'min-w-[85px]'],
                      ['Furnishing', 'min-w-[120px]'],
                      ['Size (sqft)', 'min-w-[100px]'],
                      ['Owner / Contact', 'min-w-[160px]'],
                      ['Status / Latest Update', 'min-w-[210px]'],
                    ].map(([label, width]) => (
                      <th key={label} className={`${width} px-3.5 py-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-brand-light/45 first:pl-5`}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={9} className="px-5 py-16 text-center text-xs text-brand-light/45">Loading residence inventory...</td></tr>
                  ) : filteredUnits.length === 0 ? (
                    <tr><td colSpan={9} className="px-5 py-16 text-center text-xs text-brand-light/45">{error ? 'No property records could be displayed.' : 'No matching units found.'}</td></tr>
                  ) : filteredUnits.map((unit) => (
                    <tr
                      key={unit.listing_key}
                      onClick={() => setSelected(unit)}
                      data-selected={String(selected?.listing_key === unit.listing_key)}
                      className="cursor-pointer border-b border-brand-light/[0.07] transition-colors hover:bg-brand-light/[0.035] data-[selected=true]:bg-brand-emerald/[0.08]"
                    >
                      <td className="px-3.5 py-4 pl-5">
                        <span className="block max-w-[190px] truncate text-xs font-semibold text-brand-light/85" title={unit.residence_name}>{unit.residence_name}</span>
                        <span className="mt-1 block text-[10px] text-brand-light/40">{displayTower(unit)}</span>
                      </td>
                      <td className="px-3.5 py-4 text-sm font-bold tracking-wide">{value(unit, 'unit_number', 'unit_id')}</td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/75">
                        <span className="font-semibold">{typeValue(unit, 'type_display')}</span>
                        <span className="mt-1 block text-[10px] text-brand-light/40">{typeValue(unit, 'property_type')}</span>
                      </td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/70">
                        <span className="inline-flex items-center gap-2"><BedDouble size={13} />{typeValue(unit, 'bedrooms')}</span>
                        <span className="mt-1 block"><Bath size={12} className="mr-1 inline" />{typeValue(unit, 'bathrooms')}</span>
                      </td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/70"><CarFront size={13} className="mr-1 inline" />{value(unit, 'carparks')}</td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/70"><Sofa size={13} className="mr-1 inline" />{value(unit, 'furnishing')}</td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/70">{value(unit, 'built_up')}</td>
                      <td className="px-3.5 py-4 text-xs text-brand-light/75"><UserRound size={13} className="mr-1 inline" />{contactName(unit)}</td>
                      <td className="px-3.5 py-4 text-xs leading-5 text-brand-light/70">
                        <span className="block font-medium text-brand-light/80">{statusLabel(unit)}</span>
                        <span className="mt-1 block text-[10px] text-brand-light/40">Latest update: {latestUpdateLabel(unit)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col justify-between gap-2 border-t border-brand-light/10 px-4 py-3 sm:flex-row sm:px-5">
              <span className="text-[11px] text-brand-light/40">{units.length} total units · {filteredUnits.length} shown</span>
              <span className="text-[11px] text-brand-light/35">Read-only · Gateway API / Google Sheets</span>
            </div>
          </section>

          <aside className="overflow-hidden rounded-2xl border border-brand-light/10 bg-brand-slate xl:sticky xl:top-24">
            <div className="border-b border-brand-light/10 px-5 py-4">
              <SectionLabel>PROPERTY INSPECTOR</SectionLabel>
              <h2 className="mt-1.5 text-sm font-semibold">Unit overview</h2>
            </div>
            {selected ? (
              <div className="space-y-4 p-5">
                <div className="rounded-xl border border-brand-emerald/20 bg-brand-emerald/[0.05] p-4">
                  <p className="text-[10px] font-semibold tracking-[0.12em] text-brand-light/40">SELECTED UNIT</p>
                  <h3 className="mt-1 text-2xl font-semibold tracking-tight">{value(selected, 'unit_number', 'unit_id')}</h3>
                  <p className="mt-1 text-xs text-brand-light/50">{selected.residence_name} · {displayTower(selected)}</p>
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
                    ['Built-up', value(selected, 'built_up')],
                    ['Owner / Contact', contactName(selected)],
                    ['Contact ID', value(selected, 'contact_id')],
                    ['Contact Type', relatedValue(selected.contact, 'contact_type')],
                    ['Email', relatedValue(selected.contact, 'email') !== '—' ? relatedValue(selected.contact, 'email') : relatedValue(selected.contact, 'contact_email')],
                    ['Contact Number', relatedValue(selected.contact, 'phone')],
                    ['Lead Status', statusLabel(selected)],
                  ].map(([label, item]) => (
                    <div key={label} className="flex justify-between gap-4 border-b border-brand-light/[0.06] pb-2 text-xs">
                      <span className="text-brand-light/45">{label}</span>
                      <span className="max-w-[60%] break-words text-right text-brand-light/80">{item}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-3 rounded-xl border border-brand-light/10 bg-brand-dark/35 p-3">
                  <SectionLabel>PRICING</SectionLabel>
                  <div className="flex justify-between gap-3 text-xs"><span className="text-brand-light/45">Selling Price</span><span className="text-right">{value(selected, 'sell_price') === '—' ? 'Not listed' : `RM ${value(selected, 'sell_price')}`}</span></div>
                  <div className="flex justify-between gap-3 text-xs"><span className="text-brand-light/45">Rental Price</span><span className="text-right">{value(selected, 'rent_price') === '—' ? 'Not listed' : `RM ${value(selected, 'rent_price')}`}</span></div>
                </div>
                <div>
                  <SectionLabel>LATEST UPDATE</SectionLabel>
                  <p className="mt-2 whitespace-pre-line rounded-xl border border-brand-light/10 bg-brand-dark/35 p-3 text-xs leading-6 text-brand-light/75">{latestUpdateLabel(selected)}</p>
                </div>
              </div>
            ) : (
              <div className="flex min-h-[340px] flex-col items-center justify-center px-6 py-10 text-center">
                <Building2 size={24} className="text-brand-light/35" />
                <h3 className="mt-4 text-sm font-semibold">Select a unit</h3>
                <p className="mt-2 max-w-[230px] text-xs leading-6 text-brand-light/45">Select any unit across the residences to inspect its available details.</p>
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
