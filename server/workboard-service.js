const { getAllResidences, getResidence } = require('./residences');
const { readResidenceWorkbook } = require('./residence-reader');

function firstValue(record, ...keys) {
  if (!record || typeof record !== 'object') return null;
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return value;
    }
  }
  return null;
}

function parsePropertyDetails(value) {
  if (value === undefined || value === null || value === '') {
    return { format: 'empty', raw: value ?? null, parsed: null };
  }
  if (typeof value === 'object') {
    return { format: 'object', raw: value, parsed: value };
  }
  const raw = String(value);
  try {
    return { format: 'json', raw, parsed: JSON.parse(raw) };
  } catch {
    return { format: 'text', raw, parsed: null };
  }
}

function normalizeLead(lead, residence, index, unitsById) {
  const leadId = firstValue(lead, 'lead_id');
  const unitId = firstValue(lead, 'unit_id');
  const contactId = firstValue(lead, 'contact_id');
  const unit = unitId ? unitsById.get(String(unitId).trim()) || null : null;
  const contact = lead.contact || unit?.contact || null;

  const remarksValue = firstValue(lead, 'remarks', 'notes');
  const rawDetails = firstValue(lead, 'property_details', 'details', 'special_requirements') || remarksValue;
  const details = parsePropertyDetails(rawDetails);
  let cleanRemarks = remarksValue;
  if (typeof remarksValue === 'string') {
    try {
      const parsedRemarks = JSON.parse(remarksValue);
      if (parsedRemarks && typeof parsedRemarks === 'object' && Object.prototype.hasOwnProperty.call(parsedRemarks, 'propertyDetails')) {
        cleanRemarks = parsedRemarks.remarks || '';
      }
    } catch { /* ordinary free-text remarks */ }
  }

  return {
    id: `${residence.key}:${leadId || `row-${index + 1}`}`,
    leadId: leadId || null,
    residence: {
      key: residence.key,
      id: residence.id || null,
      name: residence.name,
    },
    source: {
      type: 'google-sheets',
      spreadsheetId: residence.spreadsheetId,
      tab: 'LEADS',
      rowNumber: lead._rowNumber || null,
    },
    unitId: unitId || null,
    contactId: contactId || null,
    listing: firstValue(lead, 'listing'),
    status: firstValue(lead, 'status'),
    previousStatus: firstValue(lead, 'previous_status'),
    remarks: cleanRemarks,
    propertyDetails: details,
    createdAt: firstValue(lead, 'created_at', 'createdat', 'date_created'),
    updatedAt: firstValue(lead, 'updated_at', 'updatedat', 'date_updated'),
    listingUrl: firstValue(lead, 'listing_url', 'propertyguru_url', 'propertyguru_link', 'url'),
    property: unit ? {
      unitNumber: firstValue(unit, 'unit_number'),
      tower: firstValue(unit, 'tower_display') || unit.tower?.tower_display || null,
      type: firstValue(unit, 'type_display') || unit.type?.type_display || null,
      propertyType: firstValue(unit, 'property_type') || unit.type?.property_type || null,
      address: firstValue(unit, 'address', 'full_address', 'location'),
      builtUp: firstValue(unit, 'built_up'),
      bedrooms: firstValue(unit, 'bedrooms'),
      bathrooms: firstValue(unit, 'bathrooms'),
      carparks: firstValue(unit, 'carparks'),
      furnishing: firstValue(unit, 'furnishing'),
      salePrice: firstValue(unit, 'sell_price', 'sale_price', 'selling_price'),
      rentalPrice: firstValue(unit, 'rent_price', 'rental_price'),
      tenancyAvailability: firstValue(unit, 'tenancy_availability'),
      latestUpdate: firstValue(unit, 'latest_update'),
    } : null,
    contact: (contact || firstValue(lead, 'contact_name', 'owner_name') || firstValue(details.parsed, 'contactName')) ? {
      contactId: contactId || contact?.contact_id || null,
      name: firstValue(lead, 'contact_name', 'owner_name') || firstValue(details.parsed, 'contactName') || firstValue(contact, 'contact_name', 'name'),
      phone: firstValue(lead, 'contact_number', 'phone') || firstValue(details.parsed, 'contactNumber') || firstValue(contact, 'phone', 'contact_number', 'mobile', 'wsp_username', 'wsp_number', 'telephone'),
      email: firstValue(contact, 'email'),
      type: firstValue(contact, 'contact_type'),
    } : null,
    integrity: {
      unitResolved: Boolean(unit),
      contactResolved: Boolean(contact),
      leadIdPresent: Boolean(leadId),
    },
  };
}

async function getWorkboardSnapshot(options = {}) {
  const residences = getAllResidences();
  const results = await Promise.allSettled(residences.map(async (summary) => {
    const config = getResidence(summary.key);
    if (!config || !config.spreadsheetId) {
      throw new Error(`Spreadsheet configuration missing for ${summary.key}.`);
    }

    // residence-reader expects the Google Spreadsheet ID, not the residence key.
    const workbook = await readResidenceWorkbook(config.spreadsheetId, options);
    const units = Array.isArray(workbook.units) ? workbook.units : [];
    const leads = Array.isArray(workbook.leads) ? workbook.leads : [];
    const unitsById = new Map();

    for (const unit of units) {
      const id = String(unit.unit_id || '').trim();
      if (!id) continue;
      if (unitsById.has(id)) {
        throw new Error(`Duplicate unit_id "${id}" in ${summary.key}.`);
      }
      unitsById.set(id, unit);
    }

    const residence = {
      ...summary,
      spreadsheetId: config.spreadsheetId,
      name: workbook.residence?.name || summary.name,
    };

    return {
      residence,
      leads: leads.map((lead, index) => normalizeLead(lead, residence, index, unitsById)),
    };
  }));

  const failures = [];
  const successful = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') successful.push(result.value);
    else failures.push({
      residence: residences[index]?.key || 'unknown',
      message: result.reason?.message || String(result.reason),
    });
  });

  // Fail closed: do not show a partial snapshot as a complete board.
  if (failures.length) {
    const error = new Error('Unable to load all residence data for the Workboard.');
    error.statusCode = 503;
    error.details = failures;
    throw error;
  }

  const leads = successful.flatMap((item) => item.leads);
  const linkedUnits = leads.filter((lead) => lead.integrity.unitResolved).length;

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    timezone: 'Asia/Kuala_Lumpur',
    source: 'google-sheets',
    readOnly: true,
    counts: {
      residences: successful.length,
      leads: leads.length,
      linkedUnits,
      unresolvedUnits: leads.length - linkedUnits,
    },
    residences: successful.map(({ residence, leads: residenceLeads }) => ({
      key: residence.key,
      id: residence.id,
      name: residence.name,
      leadCount: residenceLeads.length,
    })),
    leads,
    workflowMapping: {
      configured: false,
      message: 'The source lead records are loaded, but Contacted Today qualification rules and final workflow mappings have not been configured.',
    },
  };
}

module.exports = { getWorkboardSnapshot, parsePropertyDetails };
