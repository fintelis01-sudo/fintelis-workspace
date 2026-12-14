
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode, FormEvent } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  CircleAlert,
  LoaderCircle,
  RefreshCw,
  Save,
} from 'lucide-react';

import { useAuth } from '../lib/auth';
import { go } from '../lib/router';

type Residence = {
  key: string;
  id: string;
  name: string;
};

type Row = Record<string, unknown>;

type ResidenceData = {
  towers?: Row[];
  types?: Row[];
  contacts?: Row[];
  units?: Row[];
};

const API = (
  import.meta.env.VITE_API_URL || 'http://localhost:4000'
).replace(/\/$/, '');

const input =
  'mt-1.5 h-11 w-full rounded-xl border border-brand-light/10 bg-brand-dark/40 px-3 text-sm text-brand-light outline-none focus:border-brand-emerald/60';

const label = 'block text-xs font-medium text-brand-light/65';

const val = (r: Row, ...keys: string[]) => {
  for (const k of keys) {
    if (
      r[k] !== undefined &&
      r[k] !== null &&
      String(r[k]).trim()
    ) {
      return String(r[k]).trim();
    }
  }

  return '';
};

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-brand-light/10 bg-brand-slate/35 p-5 sm:p-6">
      <div className="mb-5">
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-1 text-xs text-brand-light/40">
          {note}
        </p>
      </div>

      {children}
    </section>
  );
}

export function AddUnit() {
  const { user } = useAuth();

  const [residences, setResidences] = useState<Residence[]>([]);
  const [residenceKey, setResidenceKey] = useState('');

  const [refs, setRefs] = useState<ResidenceData | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingRefs, setLoadingRefs] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [form, setForm] = useState({
    unit_number: '',
    tower_id: '',
    type_id: '',
    contact_id: '',
    carparks: '',
    furnishing: '',
    sell_price: '',
    rent_price: '',
    tenancy_availability: '',
  });

  const [contactMode, setContactMode] = useState<
    'existing' | 'new'
  >('existing');

  const [newContact, setNewContact] = useState({
    contact_id: '',
    contact_name: '',
    contact_type: 'Owner',
    wsp_username: '',
    email: '',
  });

  const updateNewContact = (
    key: keyof typeof newContact,
    value: string
  ) => {
    setNewContact((s) => ({
      ...s,
      [key]: value,
    }));

    setError('');
    setSuccess('');
  };

  const update = (
    key: keyof typeof form,
    value: string
  ) => {
    setForm((s) => ({
      ...s,
      [key]: value,
    }));

    setError('');
    setSuccess('');
  };

  async function getToken() {
    if (!user) {
      throw new Error('Please sign in again.');
    }

    return user.getIdToken();
  }

  async function loadResidenceList() {
    setLoading(true);
    setError('');

    try {
      const token = await getToken();

      const response = await fetch(
        `${API}/api/gateway/v1/residences`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: 'no-store',
        }
      );

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? 'Sign-in session expired. Please sign in again.'
            : 'Unable to load residences.'
        );
      }

      const json = await response.json();

      const list: Residence[] = Array.isArray(json.residences)
        ? json.residences
        : [];

      setResidences(list);

      if (list.length) {
        setResidenceKey((current) => current || list[0].key);
      } else {
        setError('No active residences are available.');
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to load residences.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadRefs(key: string) {
    if (!key) return;

    setLoadingRefs(true);
    setRefs(null);
    setError('');
    setSuccess('');

    setForm((s) => ({
      ...s,
      tower_id: '',
      type_id: '',
      contact_id: '',
    }));

    setContactMode('existing');

    setNewContact({
      contact_id: '',
      contact_name: '',
      contact_type: 'Owner',
      wsp_username: '',
      email: '',
    });

    try {
      const token = await getToken();

      const response = await fetch(
        `${API}/api/gateway/v1/residences/${encodeURIComponent(key)}/units`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: 'no-store',
        }
      );

      if (!response.ok) {
        throw new Error(
          'Unable to load towers, unit types and contacts for this residence.'
        );
      }

      const json: ResidenceData = await response.json();

      if (
        !Array.isArray(json.towers) ||
        !Array.isArray(json.types) ||
        !Array.isArray(json.contacts)
      ) {
        throw new Error(
          'The API did not return all required reference tabs.'
        );
      }

      setRefs(json);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to load reference data.'
      );
    } finally {
      setLoadingRefs(false);
    }
  }

  useEffect(() => {
    void loadResidenceList();
  }, [user]);

  useEffect(() => {
    if (residenceKey) {
      void loadRefs(residenceKey);
    }
  }, [residenceKey]);

  const towers = refs?.towers || [];
  const types = refs?.types || [];
  const contacts = refs?.contacts || [];

  const selectedType = useMemo(
    () =>
      types.find(
        (x) => val(x, 'type_id') === form.type_id
      ),
    [types, form.type_id]
  );

  const typeSummary = selectedType
    ? [
        val(selectedType, 'property_type'),
        val(selectedType, 'built_up') &&
          `${val(selectedType, 'built_up')} sqft`,
        val(selectedType, 'bedrooms') &&
          `${val(selectedType, 'bedrooms')} bed`,
        val(selectedType, 'bathrooms') &&
          `${val(selectedType, 'bathrooms')} bath`,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (
      !residenceKey ||
      !form.unit_number.trim() ||
      !form.tower_id ||
      !form.type_id
    ) {
      setError(
        'Residence, Unit Number, Tower and Unit Type are required.'
      );
      return;
    }

    if (
      contactMode === 'existing' &&
      !form.contact_id
    ) {
      setError(
        'Please select an existing owner / contact.'
      );
      return;
    }

    if (
      contactMode === 'new' &&
      (
        !newContact.contact_id.trim() ||
        !newContact.contact_name.trim() ||
        !newContact.contact_type.trim()
      )
    ) {
      setError(
        'WhatsApp number, contact name and contact type are required.'
      );
      return;
    }

    setSaving(true);

    try {
      const token = await getToken();

      const payload = {
        unit_number: form.unit_number.trim(),
        tower_id: form.tower_id,
        type_id: form.type_id,
        carparks: form.carparks,
        furnishing: form.furnishing,
        sell_price: form.sell_price,
        rent_price: form.rent_price,
        tenancy_availability: form.tenancy_availability,

        ...(contactMode === 'existing'
          ? {
              contact_id: form.contact_id,
            }
          : {
              new_contact: {
                contact_id: newContact.contact_id.trim(),
                contact_name: newContact.contact_name.trim(),
                contact_type: newContact.contact_type.trim(),
                wsp_username: newContact.wsp_username.trim(),
                email: newContact.email.trim(),
              },
            }),
      };

      const response = await fetch(
        `${API}/api/gateway/v1/residences/${encodeURIComponent(residenceKey)}/units`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.error || 'Unable to save unit.'
        );
      }

      const residenceName =
        residences.find((x) => x.key === residenceKey)?.name ||
        'the selected residence';

      setSuccess(
        `Unit ${form.unit_number.trim()} has been added to ${residenceName}.`
      );

      setForm({
        unit_number: '',
        tower_id: '',
        type_id: '',
        contact_id: '',
        carparks: '',
        furnishing: '',
        sell_price: '',
        rent_price: '',
        tenancy_availability: '',
      });

      setContactMode('existing');

      setNewContact({
        contact_id: '',
        contact_name: '',
        contact_type: 'Owner',
        wsp_username: '',
        email: '',
      });

      await loadRefs(residenceKey);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to save unit.'
      );
    } finally {
      setSaving(false);
    }
  }

  const ready = Boolean(
    refs &&
    towers.length > 0 &&
    types.length > 0
  );

  return (
    <main className="min-h-full bg-brand-dark pb-12 text-brand-light">
      <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8">

        <button
          type="button"
          onClick={() => go('/master-listing')}
          className="mb-5 inline-flex items-center gap-2 text-xs text-brand-light/45 hover:text-brand-light"
        >
          <ArrowLeft size={14} />
          Back to Master Listing
        </button>

        <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-brand-emerald" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-light/45">
                Property Management
              </p>
            </div>

            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Add Unit
            </h1>

            <p className="mt-2 text-sm text-brand-light/50">
              Create a new unit record in the selected residence inventory.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-brand-light/10 bg-brand-slate/35 px-3 py-2 text-xs text-brand-light/55">
            <Building2 size={15} className="text-brand-emerald" />
            Google Sheets inventory
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-5 flex gap-2 rounded-xl border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-200"
          >
            <CircleAlert size={17} className="shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-5 flex gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200"
          >
            <CheckCircle2 size={17} className="shrink-0" />
            {success}
          </div>
        )}

        <form onSubmit={submit} className="space-y-5">

          {/* RESIDENCE & UNIT */}

          <Section
            title="Residence & Unit"
            note="Choose the residence and enter the unit's identifying information."
          >
            <div className="grid gap-4 sm:grid-cols-2">

              <label className={label}>
                Residence <b className="text-red-400">*</b>

                <select
                  required
                  value={residenceKey}
                  disabled={loading}
                  onChange={(e) => setResidenceKey(e.target.value)}
                  className={input}
                >
                  <option value="">
                    {loading
                      ? 'Loading residences...'
                      : 'Select residence'}
                  </option>

                  {residences.map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className={label}>
                Unit Number <b className="text-red-400">*</b>

                <input
                  required
                  maxLength={40}
                  value={form.unit_number}
                  onChange={(e) =>
                    update('unit_number', e.target.value)
                  }
                  placeholder="e.g. A-12-03"
                  className={input}
                />
              </label>

              <label className={label}>
                Tower <b className="text-red-400">*</b>

                <select
                  required
                  value={form.tower_id}
                  onChange={(e) =>
                    update('tower_id', e.target.value)
                  }
                  disabled={!ready || loadingRefs}
                  className={input}
                >
                  <option value="">
                    {loadingRefs
                      ? 'Loading towers...'
                      : 'Select tower'}
                  </option>

                  {towers.map((x, i) => (
                    <option
                      key={val(x, 'tower_id') || i}
                      value={val(x, 'tower_id')}
                    >
                      {val(x, 'tower_display', 'tower_name') ||
                        val(x, 'tower_id')}
                    </option>
                  ))}
                </select>
              </label>

              <label className={label}>
                Unit Type <b className="text-red-400">*</b>

                <select
                  required
                  value={form.type_id}
                  onChange={(e) =>
                    update('type_id', e.target.value)
                  }
                  disabled={!ready || loadingRefs}
                  className={input}
                >
                  <option value="">
                    {loadingRefs
                      ? 'Loading unit types...'
                      : 'Select unit type'}
                  </option>

                  {types.map((x, i) => (
                    <option
                      key={val(x, 'type_id') || i}
                      value={val(x, 'type_id')}
                    >
                      {val(x, 'type_display') ||
                        val(x, 'type_id')}
                    </option>
                  ))}
                </select>
              </label>

            </div>

            {typeSummary && (
              <p className="mt-3 rounded-lg bg-brand-emerald/5 px-3 py-2 text-xs text-brand-emerald/80">
                Selected type: {typeSummary}
              </p>
            )}
          </Section>

          {/* OWNERSHIP & UNIT DETAILS */}

          <Section
            title="Ownership & Unit Details"
            note="Select an existing contact or register a new owner/contact."
          >
            <div className="mb-5 flex flex-wrap gap-2">

              <button
                type="button"
                onClick={() => {
                  setContactMode('existing');
                  setError('');
                }}
                className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                  contactMode === 'existing'
                    ? 'bg-brand-emerald text-brand-dark'
                    : 'border border-brand-light/10 bg-brand-dark/40 text-brand-light/60'
                }`}
              >
                Select Existing Contact
              </button>

              <button
                type="button"
                onClick={() => {
                  setContactMode('new');
                  setError('');
                }}
                className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                  contactMode === 'new'
                    ? 'bg-brand-emerald text-brand-dark'
                    : 'border border-brand-light/10 bg-brand-dark/40 text-brand-light/60'
                }`}
              >
                + Add New Contact
              </button>

            </div>

            {contactMode === 'existing' ? (
              <div className="mb-5">
                <label className={label}>
                  Owner / Contact <b className="text-red-400">*</b>

                  <select
                    required
                    value={form.contact_id}
                    onChange={(e) =>
                      update('contact_id', e.target.value)
                    }
                    disabled={
                      !refs ||
                      loadingRefs ||
                      contacts.length === 0
                    }
                    className={input}
                  >
                    <option value="">
                      {loadingRefs
                        ? 'Loading contacts...'
                        : contacts.length === 0
                          ? 'No existing contacts available'
                          : 'Select owner / contact'}
                    </option>

                    {contacts.map((x, i) => (
                      <option
                        key={val(x, 'contact_id') || i}
                        value={val(x, 'contact_id')}
                      >
                        {val(x, 'contact_name') ||
                          'Unnamed contact'}
                        {' · '}
                        {val(x, 'contact_id')}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : (
              <div className="mb-5 rounded-xl border border-brand-emerald/20 bg-brand-emerald/5 p-4">

                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-brand-emerald">
                    New Contact Details
                  </h3>

                  <p className="mt-1 text-[11px] text-brand-light/45">
                    The contact will be saved to this residence's existing CONTACTS tab.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">

                  <label className={label}>
                    WhatsApp Number / Contact ID
                    <b className="text-red-400"> *</b>

                    <input
                      required
                      type="tel"
                      value={newContact.contact_id}
                      onChange={(e) =>
                        updateNewContact(
                          'contact_id',
                          e.target.value
                        )
                      }
                      placeholder="e.g. 60123456789"
                      className={input}
                    />

                    <span className="mt-1 block text-[10px] text-brand-light/35">
                      This number becomes the unique contact ID.
                    </span>
                  </label>

                  <label className={label}>
                    Contact Name
                    <b className="text-red-400"> *</b>

                    <input
                      required
                      value={newContact.contact_name}
                      onChange={(e) =>
                        updateNewContact(
                          'contact_name',
                          e.target.value
                        )
                      }
                      placeholder="e.g. John Tan"
                      className={input}
                    />
                  </label>

                  <label className={label}>
                    Contact Type
                    <b className="text-red-400"> *</b>

                    <select
                      required
                      value={newContact.contact_type}
                      onChange={(e) =>
                        updateNewContact(
                          'contact_type',
                          e.target.value
                        )
                      }
                      className={input}
                    >
                      <option value="Owner">Owner</option>
                      <option value="Tenant">Tenant</option>
                      <option value="Agent">Agent</option>
                      <option value="Landlord">Landlord</option>
                      <option value="Other">Other</option>
                    </select>
                  </label>

                  <label className={label}>
                    WhatsApp Username

                    <input
                      value={newContact.wsp_username}
                      onChange={(e) =>
                        updateNewContact(
                          'wsp_username',
                          e.target.value
                        )
                      }
                      placeholder="e.g. johntan"
                      className={input}
                    />
                  </label>

                  <label className={`${label} sm:col-span-2`}>
                    Email Address

                    <input
                      type="email"
                      value={newContact.email}
                      onChange={(e) =>
                        updateNewContact(
                          'email',
                          e.target.value
                        )
                      }
                      placeholder="e.g. john@email.com"
                      className={input}
                    />
                  </label>

                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">

              <label className={label}>
                Carparks

                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.carparks}
                  onChange={(e) =>
                    update('carparks', e.target.value)
                  }
                  placeholder="e.g. 2"
                  className={input}
                />
              </label>

              <label className={label}>
                Furnishing

                <select
                  value={form.furnishing}
                  onChange={(e) =>
                    update('furnishing', e.target.value)
                  }
                  className={input}
                >
                  <option value="">Select furnishing</option>
                  <option>Fully Furnished</option>
                  <option>Partially Furnished</option>
                  <option>Unfurnished</option>
                </select>
              </label>

              <label className={label}>
                Tenancy Availability

                <input
                  type="date"
                  value={form.tenancy_availability}
                  onChange={(e) =>
                    update(
                      'tenancy_availability',
                      e.target.value
                    )
                  }
                  className={input}
                />
              </label>

            </div>

            <p className="mt-3 text-[11px] leading-5 text-brand-light/35">
              Bedrooms, bathrooms, property type and built-up area are inherited from the selected Unit Type record.
            </p>
          </Section>

          {/* PRICING */}

          <Section
            title="Pricing & Listing Information"
            note="Pricing is optional. Leave blank when the owner has not provided a figure."
          >
            <div className="grid gap-4 sm:grid-cols-2">

              <label className={label}>
                Selling Price (RM)

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.sell_price}
                  onChange={(e) =>
                    update('sell_price', e.target.value)
                  }
                  placeholder="e.g. 850000"
                  className={input}
                />
              </label>

              <label className={label}>
                Rental Price (RM / month)

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.rent_price}
                  onChange={(e) =>
                    update('rent_price', e.target.value)
                  }
                  placeholder="e.g. 2800"
                  className={input}
                />
              </label>

            </div>
          </Section>

          {/* FORM ACTIONS */}

          <div className="flex flex-col-reverse justify-between gap-3 rounded-2xl border border-brand-light/10 bg-brand-slate/30 p-4 sm:flex-row sm:items-center sm:px-5">

            <p className="text-[11px] text-brand-light/40">
              <span className="text-red-400">*</span> Required fields. Unit ID is generated automatically.
            </p>

            <div className="flex justify-end gap-2">

              <button
                type="button"
                onClick={() => go('/master-listing')}
                className="h-10 rounded-xl border border-brand-light/10 px-4 text-xs font-medium text-brand-light/65 hover:bg-brand-light/5"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={
                  saving ||
                  loadingRefs ||
                  loading ||
                  !ready
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-emerald px-5 text-xs font-semibold text-brand-dark hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {saving ? (
                  <LoaderCircle
                    size={15}
                    className="animate-spin"
                  />
                ) : (
                  <Save size={15} />
                )}

                {saving ? 'Saving unit...' : 'Save Unit'}
              </button>

            </div>
          </div>

        </form>

        <div className="mt-4 flex justify-between text-[10px] text-brand-light/30">
          <span>
            Residence data is loaded from the selected Google Sheet.
          </span>

          <button
            type="button"
            onClick={() =>
              residenceKey && void loadRefs(residenceKey)
            }
            disabled={!residenceKey || loadingRefs}
            className="inline-flex items-center gap-1.5 hover:text-brand-light/65 disabled:opacity-40"
          >
            <RefreshCw
              size={11}
              className={loadingRefs ? 'animate-spin' : ''}
            />
            Refresh reference data
          </button>
        </div>

      </div>
    </main>
  );
}
