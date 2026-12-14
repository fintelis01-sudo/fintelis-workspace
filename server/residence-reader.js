const { google } = require('googleapis');

const SHEETS_SCOPE =
  'https://www.googleapis.com/auth/spreadsheets.readonly';

const REQUIRED_SHEETS = [
  'UNITS',
  'TYPES',
  'TOWERS',
  'CONTACTS',
  'LEADS',
];

function createSheetsClient() {
  const credentialsPath = process.env.GOOGLE_DRIVE_CREDENTIALS;

  if (!credentialsPath) {
    throw new Error('GOOGLE_DRIVE_CREDENTIALS is missing.');
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: credentialsPath,
    scopes: [SHEETS_SCOPE],
  });

  return google.sheets({ version: 'v4', auth });
}

function normalizeHeader(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function normalizeId(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function rowsToObjects(values, sheetName) {
  if (!values || values.length === 0) return [];

  const headers = values[0].map(normalizeHeader);

  if (headers.every((header) => !header)) {
    throw new Error(`${sheetName} has no header row.`);
  }

  return values.slice(1)
    .filter((row) => row.some((value) =>
      value !== null && value !== undefined && String(value).trim() !== ''
    ))
    .map((row, rowIndex) => {
      const record = {};

      headers.forEach((header, index) => {
        if (!header) return;
        record[header] = row[index] ?? '';
      });

      record._rowNumber = rowIndex + 2;
      return record;
    });
}

function requireColumns(records, sheetName, requiredColumns) {
  const available = new Set(
    records.length ? Object.keys(records[0]) : []
  );

  // Empty tabs still need their headers checked by the caller.
  for (const column of requiredColumns) {
    if (!available.has(column)) {
      throw new Error(
        `${sheetName} is missing required column "${column}".`
      );
    }
  }
}

function indexBy(records, field) {
  const map = new Map();

  for (const record of records) {
    const id = normalizeId(record[field]);

    // Never index records without a valid relationship ID.
    if (!id) continue;

    // Keep the first record and expose duplicate IDs for investigation.
    if (map.has(id)) {
      throw new Error(
        `Duplicate ${field} "${id}" found in source records.`
      );
    }

    map.set(id, record);
  }

  return map;
}

async function readResidenceWorkbookUncached(spreadsheetId, options = {}) {
  if (!spreadsheetId || typeof spreadsheetId !== 'string') {
    throw new Error('A valid Google Spreadsheet ID is required.');
  }

  const sheets = options.sheetsClient || createSheetsClient();

  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'spreadsheetId,properties(title),sheets.properties(sheetId,title)',
  });

  const sheetNames = new Set(
    (metadata.data.sheets || []).map(
      (sheet) => sheet.properties.title
    )
  );

  const missingSheets = REQUIRED_SHEETS.filter(
    (name) => !sheetNames.has(name)
  );

  if (missingSheets.length) {
    throw new Error(
      `Residence workbook is missing tabs: ${missingSheets.join(', ')}`
    );
  }

  const ranges = REQUIRED_SHEETS.map(
    (name) => `'${name}'!A:Z`
  );

  const response = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges,
    valueRenderOption: 'FORMATTED_VALUE',
  });

  const valueRanges = response.data.valueRanges || [];
  const tabData = {};

  REQUIRED_SHEETS.forEach((name, index) => {
    const values = valueRanges[index]?.values || [];

    if (!values.length) {
      throw new Error(`${name} is empty or has no header row.`);
    }

    const headers = values[0].map(normalizeHeader);
    tabData[name] = rowsToObjects(values, name);

    const requiredBySheet = {
      UNITS: [
        'unit_id',
        'unit_number',
        'contact_id',
        'tower_id',
        'type_id',
        'carparks',
        'furnishing',
      ],
      TYPES: [
        'type_id',
        'type_display',
        'property_type',
        'built_up',
        'bedrooms',
        'additional_rooms',
        'bathrooms',
      ],
      TOWERS: [
        'tower_id',
        'tower_display',
      ],
      CONTACTS: [
        'contact_id',
        'contact_name',
        'contact_type',
        'wsp_username',
        'email',
      ],
      LEADS: [
        'lead_id',
        'unit_id',
        'contact_id',
        'listing',
        'status',
      ],
    };

    for (const column of requiredBySheet[name]) {
      if (!headers.includes(column)) {
        throw new Error(
          `${name} is missing required column "${column}".`
        );
      }
    }
  });

  const units = tabData.UNITS;
  const types = tabData.TYPES;
  const towers = tabData.TOWERS;
  const contacts = tabData.CONTACTS;
  const leads = tabData.LEADS;

  requireColumns(units, 'UNITS', [
    'unit_id',
    'unit_number',
    'tower_id',
    'type_id',
  ]);

  const typeById = indexBy(types, 'type_id');
  const towerById = indexBy(towers, 'tower_id');
  const contactById = indexBy(contacts, 'contact_id');

  const leadsByUnit = new Map();

  for (const lead of leads) {
    const unitId = normalizeId(lead.unit_id);

    if (!leadsByUnit.has(unitId)) {
      leadsByUnit.set(unitId, []);
    }

    leadsByUnit.get(unitId).push({
      ...lead,
      contact: contactById.get(normalizeId(lead.contact_id)) || null,
    });
  }

  const resolvedUnits = units.map((unit) => {
    const type = typeById.get(normalizeId(unit.type_id)) || null;
    const tower = towerById.get(normalizeId(unit.tower_id)) || null;
    const contact = contactById.get(normalizeId(unit.contact_id)) || null;

    return {
      ...unit,

      // Keep system ID and displayed unit number separate.
      unit_id: normalizeId(unit.unit_id),
      unit_number: String(unit.unit_number ?? '').trim(),

      // Preserve related records.
      tower,
      type,
      contact,
      leads: leadsByUnit.get(normalizeId(unit.unit_id)) || [],

      // Flatten tower information for the frontend.
      tower_display: tower?.tower_display ?? '',

      // Resolve property details through TYPES.type_id.
      type_display: type?.type_display ?? '',
      property_type: type?.property_type ?? '',
      built_up: type?.built_up ?? '',
      bedrooms: type?.bedrooms ?? '',
      additional_rooms: type?.additional_rooms ?? '',
      bathrooms: type?.bathrooms ?? '',

      // Resolve contact information through CONTACTS.contact_id.
      contact_name: contact?.contact_name ?? '',
      contact_email: contact?.email ?? '',
    };
  });

  return {
    residence: {
      spreadsheetId: metadata.data.spreadsheetId,
      name: metadata.data.properties?.title || '',
    },
    sheets: REQUIRED_SHEETS,
    counts: {
      units: units.length,
      types: types.length,
      towers: towers.length,
      contacts: contacts.length,
      leads: leads.length,
    },
    towers,
    types,
    contacts,
    units: resolvedUnits,
    leads,
    readOnly: true,
  };
}


// Short in-memory cache: one shared read per residence during the TTL.
const CACHE_TTL_MS = 60 * 1000;
const workbookCache = new Map();

async function readResidenceWorkbook(spreadsheetId, options = {}) {
  const cached = workbookCache.get(spreadsheetId);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;

  const promise = readResidenceWorkbookUncached(spreadsheetId, options);
  workbookCache.set(spreadsheetId, {
    promise,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  try {
    return await promise;
  } catch (error) {
    workbookCache.delete(spreadsheetId);
    throw error;
  }
}

function clearResidenceWorkbookCache(spreadsheetId) {
  if (spreadsheetId) workbookCache.delete(spreadsheetId);
  else workbookCache.clear();
}

module.exports = {
  readResidenceWorkbook,
  clearResidenceWorkbookCache,
};
