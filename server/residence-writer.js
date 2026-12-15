const { google } = require('googleapis');
const { randomUUID } = require('crypto');

const SHEETS_SCOPE =
  'https://www.googleapis.com/auth/spreadsheets';

// ==========================================
// GOOGLE SHEETS CLIENT
// ==========================================

async function getSheetsClient() {
  const credentialsPath = process.env.GOOGLE_DRIVE_CREDENTIALS;

  if (!credentialsPath) {
    const error = new Error(
      'GOOGLE_DRIVE_CREDENTIALS is not configured.'
    );
    error.statusCode = 500;
    throw error;
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: credentialsPath,
    scopes: [SHEETS_SCOPE],
  });

  return google.sheets({
    version: 'v4',
    auth,
  });
}

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function normalize(value) {
  return String(value ?? '').trim();
}

function normalizeHeader(value) {
  return normalize(value)
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function makeRow(headers, record) {
  const indexes = new Map(
    headers.map((header, index) => [
      normalizeHeader(header),
      index,
    ])
  );

  const row = Array(headers.length).fill('');

  for (const [field, value] of Object.entries(record)) {
    if (!indexes.has(field)) continue;

    if (
      value === undefined ||
      value === null ||
      value === ''
    ) {
      continue;
    }

    row[indexes.get(field)] = String(value).trim();
  }

  return row;
}

function toRowData(values) {
  return values.map((value) => ({
    userEnteredValue: {
      stringValue: String(value ?? ''),
    },
  }));
}

// ==========================================
// ADD UNIT + CONTACT
// ==========================================

async function appendResidenceUnit(
  spreadsheetId,
  input = {},
  options = {}
) {
  if (!spreadsheetId) {
    throw httpError(
      'A residence spreadsheet is required.',
      400
    );
  }

  const sheets = await getSheetsClient();

  // Read the existing UNITS and CONTACTS tabs.
  // A:ZZ ensures columns beyond Z are not ignored.

  const [unitsResponse, contactsResponse, metadataResponse] =
    await Promise.all([
      sheets.spreadsheets.values.get({
        spreadsheetId,
        range: "'UNITS'!A:ZZ",
        valueRenderOption: 'FORMATTED_VALUE',
      }),

      sheets.spreadsheets.values.get({
        spreadsheetId,
        range: "'CONTACTS'!A:ZZ",
        valueRenderOption: 'FORMATTED_VALUE',
      }),

      sheets.spreadsheets.get({
        spreadsheetId,
        fields: 'sheets.properties(sheetId,title)',
      }),
    ]);

  const unitRows = unitsResponse.data.values || [];
  const contactRows = contactsResponse.data.values || [];

  if (!unitRows.length) {
    throw httpError(
      'UNITS sheet is empty or has no header row.',
      400
    );
  }

  if (!contactRows.length) {
    throw httpError(
      'CONTACTS sheet is empty or has no header row.',
      400
    );
  }

  const unitHeaders = unitRows[0].map(normalizeHeader);
  const contactHeaders = contactRows[0].map(normalizeHeader);

  const unitIndex = new Map(
    unitHeaders.map((header, index) => [header, index])
  );

  const contactIndex = new Map(
    contactHeaders.map((header, index) => [header, index])
  );

  // ==========================================
  // VALIDATE EXISTING SHEET HEADERS
  // ==========================================

  const requiredUnitFields = [
    'unit_id',
    'unit_number',
    'contact_id',
    'tower_id',
    'type_id',
  ];

  const missingUnitFields = requiredUnitFields.filter(
    (field) => !unitIndex.has(field)
  );

  if (missingUnitFields.length) {
    throw httpError(
      `UNITS is missing required columns: ${missingUnitFields.join(', ')}`,
      400
    );
  }

  const requiredContactFields = [
    'contact_id',
    'contact_name',
    'contact_type',
    'wsp_username',
    'email',
  ];

  const missingContactFields = requiredContactFields.filter(
    (field) => !contactIndex.has(field)
  );

  if (missingContactFields.length) {
    throw httpError(
      `CONTACTS is missing required columns: ${missingContactFields.join(', ')}`,
      400
    );
  }

  // ==========================================
  // VALIDATE UNIT INFORMATION
  // ==========================================

  const unitNumber = normalize(input.unit_number);
  const towerId = normalize(input.tower_id);
  const typeId = normalize(input.type_id);

  if (!unitNumber || !towerId || !typeId) {
    throw httpError(
      'Unit number, tower and unit type are required.',
      400
    );
  }

  // Check whether the unit already exists
  // in the selected tower.

  const duplicateUnit = unitRows.slice(1).some((row) => {
    const existingUnit = normalize(
      row[unitIndex.get('unit_number')]
    ).toLowerCase();

    const existingTower = normalize(
      row[unitIndex.get('tower_id')]
    ).toLowerCase();

    return (
      existingUnit === unitNumber.toLowerCase() &&
      existingTower === towerId.toLowerCase()
    );
  });

  if (duplicateUnit) {
    throw httpError(
      'This unit number already exists in the selected tower.',
      409
    );
  }

  // ==========================================
  // EXISTING CONTACT OR NEW CONTACT
  // ==========================================

  const newContact =
    input.new_contact &&
    typeof input.new_contact === 'object'
      ? input.new_contact
      : null;

  let contactId = normalize(input.contact_id);
  let contactRowToAppend = null;

  if (newContact) {
    // New contact:
    // contact_id = WhatsApp phone number
    // wsp_username = WhatsApp username

    contactId = normalize(newContact.contact_id);

    const contactName = normalize(
      newContact.contact_name
    );

    const contactType = normalize(
      newContact.contact_type
    );

    const wspUsername = normalize(
      newContact.wsp_username
    );

    const email = normalize(
      newContact.email
    );

    if (!contactId || !contactName || !contactType) {
      throw httpError(
        'New contact requires a WhatsApp number, contact name and contact type.',
        400
      );
    }

    // Validate WhatsApp phone number.
    if (!/^[+0-9][0-9+\s()-]{5,24}$/.test(contactId)) {
      throw httpError(
        'Enter a valid WhatsApp phone number for the contact ID.',
        400
      );
    }

    // Check duplicate contact ID.
    const normalizedContactId = contactId.replace(
      /[\s()-]/g,
      ''
    );

    const duplicateContact = contactRows
      .slice(1)
      .some((row) => {
        const existingId = normalize(
          row[contactIndex.get('contact_id')]
        ).replace(/[\s()-]/g, '');

        return existingId === normalizedContactId;
      });

    if (duplicateContact) {
      throw httpError(
        'A contact with this WhatsApp number already exists. Select the existing contact instead.',
        409
      );
    }

    contactRowToAppend = makeRow(contactHeaders, {
      contact_id: contactId,
      contact_name: contactName,
      contact_type: contactType,
      wsp_username: wspUsername,
      email,
    });

  } else {
    // Existing contact selected.

    if (!contactId) {
      throw httpError(
        'Select an existing owner/contact or add a new contact.',
        400
      );
    }

    const existingContact = contactRows
      .slice(1)
      .some((row) =>
        normalize(
          row[contactIndex.get('contact_id')]
        ) === contactId
      );

    if (!existingContact) {
      throw httpError(
        'The selected contact could not be found in CONTACTS.',
        400
      );
    }
  }

  // ==========================================
  // CREATE UNIT RECORD
  // ==========================================

  const unitRecord = {
    unit_id: randomUUID(),
    unit_number: unitNumber,
    contact_id: contactId,
    tower_id: towerId,
    type_id: typeId,

    carparks: normalize(input.carparks),
    furnishing: normalize(input.furnishing),
    sell_price: normalize(input.sell_price),
    rent_price: normalize(input.rent_price),

    created_at: new Date().toISOString(),
    created_by: normalize(options.createdBy) || 'Unknown',

    // These fields intentionally remain blank
    // when a unit is first created.
    latest_update: '',
    updated_at: '',
    updated_by: '',

    tenancy_availability: normalize(
      input.tenancy_availability
    ),
  };

  const unitRowToAppend = makeRow(
    unitHeaders,
    unitRecord
  );

  // ==========================================
  // FIND EXISTING SHEET IDS
  // ==========================================

  const sheetIds = new Map(
    (metadataResponse.data.sheets || []).map(
      (sheet) => [
        sheet.properties.title,
        sheet.properties.sheetId,
      ]
    )
  );

  const unitsSheetId = sheetIds.get('UNITS');
  const contactsSheetId = sheetIds.get('CONTACTS');

  if (
    unitsSheetId === undefined ||
    contactsSheetId === undefined
  ) {
    throw httpError(
      'The workbook must contain both UNITS and CONTACTS tabs.',
      400
    );
  }

  // ==========================================
  // WRITE CONTACT + UNIT TO EXISTING WORKBOOK
  // ==========================================

  const requests = [];

  // Only append a contact if the user creates
  // a new contact.

  if (contactRowToAppend) {
    requests.push({
      appendCells: {
        sheetId: contactsSheetId,
        rows: [
          {
            values: toRowData(contactRowToAppend),
          },
        ],
        fields: 'userEnteredValue',
      },
    });
  }

  // Append the unit record.

  requests.push({
    appendCells: {
      sheetId: unitsSheetId,
      rows: [
        {
          values: toRowData(unitRowToAppend),
        },
      ],
      fields: 'userEnteredValue',
    },
  });

  // One batch update for both operations.

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests,
    },
  });

  // ==========================================
  // RETURN RESULT
  // ==========================================

  return {
    unit_id: unitRecord.unit_id,
    unit_number: unitNumber,
    contact_id: contactId,
    tower_id: towerId,
    type_id: typeId,
    contact_created: Boolean(contactRowToAppend),
  };
}


// ==========================================
// PASTE EXCEL ROWS INTO AN EXISTING RESIDENCE
// ==========================================

function normalizePhone(value) {
  return normalize(value).replace(/\D/g, '');
}

async function appendResidenceUnitsFromPaste(
  spreadsheetId,
  input = {},
  options = {}
) {
  if (!spreadsheetId) {
    throw httpError('A residence spreadsheet is required.', 400);
  }

  const rows = Array.isArray(input.rows) ? input.rows : [];
  if (!rows.length) throw httpError('Paste at least one valid Excel row.', 400);
  if (rows.length > 500) throw httpError('You can paste up to 500 rows at a time.', 400);

  const sheets = await getSheetsClient();
  const [unitsResponse, contactsResponse, metadataResponse] = await Promise.all([
    sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "'UNITS'!A:ZZ",
      valueRenderOption: 'FORMATTED_VALUE',
    }),
    sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "'CONTACTS'!A:ZZ",
      valueRenderOption: 'FORMATTED_VALUE',
    }),
    sheets.spreadsheets.get({
      spreadsheetId,
      fields: 'sheets.properties(sheetId,title)',
    }),
  ]);

  const unitRows = unitsResponse.data.values || [];
  const contactRows = contactsResponse.data.values || [];
  if (!unitRows.length || !contactRows.length) {
    throw httpError('UNITS and CONTACTS must both contain a header row.', 400);
  }

  const unitHeaders = unitRows[0].map(normalizeHeader);
  const contactHeaders = contactRows[0].map(normalizeHeader);
  const unitIndex = new Map(unitHeaders.map((header, index) => [header, index]));
  const contactIndex = new Map(contactHeaders.map((header, index) => [header, index]));

  for (const field of ['unit_id', 'unit_number', 'contact_id']) {
    if (!unitIndex.has(field)) throw httpError(`UNITS is missing required column: ${field}`, 400);
  }
  for (const field of ['contact_id', 'contact_name']) {
    if (!contactIndex.has(field)) throw httpError(`CONTACTS is missing required column: ${field}`, 400);
  }

  const sheetIds = new Map(
    (metadataResponse.data.sheets || []).map((sheet) => [sheet.properties.title, sheet.properties.sheetId])
  );
  const unitsSheetId = sheetIds.get('UNITS');
  const contactsSheetId = sheetIds.get('CONTACTS');
  if (unitsSheetId === undefined || contactsSheetId === undefined) {
    throw httpError('The workbook must contain both UNITS and CONTACTS tabs.', 400);
  }

  const existingUnits = new Set(
    unitRows.slice(1)
      .map((row) => normalize(row[unitIndex.get('unit_number')]).toLowerCase())
      .filter(Boolean)
  );
  const contactRowsByPhone = new Map();
  contactRows.slice(1).forEach((row, offset) => {
    const phone = normalizePhone(row[contactIndex.get('contact_id')]);
    if (phone) contactRowsByPhone.set(phone, { rowIndex: offset + 1, row });
  });

  const newContacts = new Map();
  const contactNameUpdates = new Map();
  const unitRowsToAppend = [];
  const saved = [];
  const skipped = [];
  const seenInPaste = new Set();

  for (let index = 0; index < rows.length; index += 1) {
    const source = rows[index] || {};
    const unitNumber = normalize(source.unit_number);
    const contactName = normalize(source.contact_name);
    const contactId = normalize(source.contact_id);
    const phoneKey = normalizePhone(contactId);

    if (!unitNumber || !contactName || !phoneKey || phoneKey.length < 6) {
      skipped.push({ row: index + 1, reason: 'Missing or invalid unit number, contact name, or contact number.' });
      continue;
    }

    const unitKey = unitNumber.toLowerCase();
    if (existingUnits.has(unitKey) || seenInPaste.has(unitKey)) {
      skipped.push({ row: index + 1, unit_number: unitNumber, reason: 'Unit number already exists in this residence or paste.' });
      continue;
    }
    seenInPaste.add(unitKey);

    const existingContact = contactRowsByPhone.get(phoneKey);
    if (existingContact) {
      // Preserve the existing contact ID and all other details; update only the name.
      contactNameUpdates.set(existingContact.rowIndex, contactName);
    } else {
      // If the same new phone appears more than once in this paste, keep its latest name.
      newContacts.set(phoneKey, {
        contact_id: contactId,
        contact_name: contactName,
        contact_type: 'Owner',
      });
    }

    unitRowsToAppend.push(makeRow(unitHeaders, {
      unit_id: randomUUID(),
      unit_number: unitNumber,
      contact_id: existingContact
        ? normalize(existingContact.row[contactIndex.get('contact_id')])
        : (newContacts.get(phoneKey).contact_id),
      tower_id: '',
      type_id: '',
      created_at: new Date().toISOString(),
      created_by: normalize(options.createdBy) || 'Unknown',
      latest_update: '',
      updated_at: '',
      updated_by: '',
    }));
    saved.push({ unit_number: unitNumber, contact_name: contactName, contact_id: contactId });
  }

  if (!unitRowsToAppend.length) {
    return { saved: [], skipped, updated_contacts: 0, created_contacts: 0 };
  }

  const requests = [];
  for (const [rowIndex, contactName] of contactNameUpdates.entries()) {
    requests.push({
      updateCells: {
        start: {
          sheetId: contactsSheetId,
          rowIndex,
          columnIndex: contactIndex.get('contact_name'),
        },
        rows: [{ values: [{ userEnteredValue: { stringValue: contactName } }] }],
        fields: 'userEnteredValue',
      },
    });
  }

  const newContactRows = [...newContacts.values()].map((record) => makeRow(contactHeaders, record));
  if (newContactRows.length) {
    requests.push({
      appendCells: {
        sheetId: contactsSheetId,
        rows: newContactRows.map((row) => ({ values: toRowData(row) })),
        fields: 'userEnteredValue',
      },
    });
  }

  requests.push({
    appendCells: {
      sheetId: unitsSheetId,
      rows: unitRowsToAppend.map((row) => ({ values: toRowData(row) })),
      fields: 'userEnteredValue',
    },
  });

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests },
  });

  return {
    saved,
    skipped,
    updated_contacts: contactNameUpdates.size,
    created_contacts: newContactRows.length,
  };
}


// ==========================================
// QUICK LEAD INTAKE
// ==========================================

async function appendLeadIntake(spreadsheetId, input = {}, options = {}) {
  if (!spreadsheetId) throw httpError('A residence spreadsheet is required.', 400);

  const residenceKey = normalize(input.residence_key);
  const unitNumber = normalize(input.unit_number);
  const contactName = normalize(input.contact_name);
  const phone = normalize(input.contact_number || input.contact_id);
  const leadType = normalize(input.lead_type) || 'follow_up';
  const listing = normalize(input.listing);
  const remarks = normalize(input.remarks);

  if (!residenceKey || !unitNumber || !contactName || !phone) {
    throw httpError('Residence, unit number, owner name and contact number are required.', 400);
  }
  if (!/^[+0-9][0-9+\s()-]{5,24}$/.test(phone)) {
    throw httpError('Enter a valid contact number.', 400);
  }

  const details = input.property_details && typeof input.property_details === 'object'
    ? input.property_details
    : {};
  const sheets = await getSheetsClient();
  const [unitsResponse, contactsResponse, towersResponse, leadsResponse, metadataResponse] = await Promise.all([
    sheets.spreadsheets.values.get({ spreadsheetId, range: "'UNITS'!A:ZZ", valueRenderOption: 'FORMATTED_VALUE' }),
    sheets.spreadsheets.values.get({ spreadsheetId, range: "'CONTACTS'!A:ZZ", valueRenderOption: 'FORMATTED_VALUE' }),
    sheets.spreadsheets.values.get({ spreadsheetId, range: "'TOWERS'!A:ZZ", valueRenderOption: 'FORMATTED_VALUE' }),
    sheets.spreadsheets.values.get({ spreadsheetId, range: "'LEADS'!A:ZZ", valueRenderOption: 'FORMATTED_VALUE' }),
    sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties(sheetId,title)' }),
  ]);

  const unitRows = unitsResponse.data.values || [];
  const contactRows = contactsResponse.data.values || [];
  const towerRows = towersResponse.data.values || [];
  const leadRows = leadsResponse.data.values || [];
  if (!unitRows.length || !contactRows.length || !towerRows.length || !leadRows.length) {
    throw httpError('UNITS, CONTACTS, TOWERS and LEADS must each contain a header row.', 400);
  }

  const unitHeaders = unitRows[0].map(normalizeHeader);
  const contactHeaders = contactRows[0].map(normalizeHeader);
  const towerHeaders = towerRows[0].map(normalizeHeader);
  const leadHeaders = leadRows[0].map(normalizeHeader);
  const unitIndex = new Map(unitHeaders.map((h, i) => [h, i]));
  const contactIndex = new Map(contactHeaders.map((h, i) => [h, i]));
  const towerIndex = new Map(towerHeaders.map((h, i) => [h, i]));
  const leadIndex = new Map(leadHeaders.map((h, i) => [h, i]));

  for (const field of ['unit_id', 'unit_number', 'contact_id', 'tower_id', 'type_id']) {
    if (!unitIndex.has(field)) throw httpError(`UNITS is missing required column: ${field}`, 400);
  }
  for (const field of ['contact_id', 'contact_name', 'contact_type', 'wsp_username', 'email']) {
    if (!contactIndex.has(field)) throw httpError(`CONTACTS is missing required column: ${field}`, 400);
  }
  for (const field of ['tower_id', 'tower_display']) {
    if (!towerIndex.has(field)) throw httpError(`TOWERS is missing required column: ${field}`, 400);
  }
  for (const field of ['lead_id', 'unit_id', 'contact_id', 'listing', 'previous_status', 'status', 'remarks', 'property_details', 'created_at', 'created_by']) {
    if (!leadIndex.has(field)) throw httpError(`LEADS is missing required column: ${field}`, 400);
  }
  // lead_type is required so the Workboard can distinguish confirmed and follow-up leads.
  if (!leadIndex.has('lead_type')) {
    throw httpError('Add a lead_type column to LEADS (for example, after lead_id) before using lead intake.', 400);
  }

  // ==========================================
// VALIDATE EXISTING TOWER — READ ONLY
// ==========================================

function normalizeTower(value) {
  return normalize(value)
    .toLowerCase()
    .replace(/^tower\s*/i, '')
    .replace(/\s+/g, '');
}

const towerDisplay = normalize(details.tower || input.tower);
let towerId = '';

if (towerDisplay) {
  const requestedTower = normalizeTower(towerDisplay);

  const matchingTowers = towerRows.slice(1).filter((row) => {
    const existingId = normalize(
      row[towerIndex.get('tower_id')]
    );

    const existingDisplay = normalize(
      row[towerIndex.get('tower_display')]
    );

    return (
      normalizeTower(existingId) === requestedTower ||
      normalizeTower(existingDisplay) === requestedTower
    );
  });

  if (!matchingTowers.length) {
    throw httpError(
      `Tower "${towerDisplay}" was not found in the existing TOWERS records.`,
      400
    );
  }

  if (matchingTowers.length > 1) {
    throw httpError(
      `More than one tower matches "${towerDisplay}". Please resolve the duplicate TOWERS entries.`,
      409
    );
  }

  towerId = normalize(
    matchingTowers[0][towerIndex.get('tower_id')]
  );
}

  // Resolve the unit by unit number and, when supplied, the existing tower.
  const unitMatches = unitRows.slice(1).map((row, offset) => ({ row, rowNumber: offset + 2 }))
    .filter(({ row }) => normalize(row[unitIndex.get('unit_number')]).toLowerCase() === unitNumber.toLowerCase())
    .filter(({ row }) => !towerId || normalize(row[unitIndex.get('tower_id')]) === towerId);
  if (unitMatches.length > 1) throw httpError(`More than one unit matches ${unitNumber}. Please specify the correct tower.`, 409);

  // Reuse an existing contact by normalized phone number; otherwise create one.
  const phoneKey = phone.replace(/\D/g, '');
  const existingContactRows = contactRows.slice(1).map(row => ({ row }))
    .filter(({ row }) => normalize(row[contactIndex.get('contact_id')]).replace(/\D/g, '') === phoneKey);
  if (existingContactRows.length > 1) throw httpError('This contact number appears more than once in CONTACTS. Please resolve the duplicate.', 409);

  let contactId;
  let contactRowToAppend = null;
  if (existingContactRows.length) {
    contactId = normalize(existingContactRows[0].row[contactIndex.get('contact_id')]);
  } else {
    contactId = phone;
    contactRowToAppend = makeRow(contactHeaders, {
      contact_id: contactId,
      contact_name: contactName,
      contact_type: 'Owner',
      wsp_username: '',
      email: '',
    });
  }

  const existingUnit = unitMatches[0]?.row || null;
  const unitId = existingUnit ? normalize(existingUnit[unitIndex.get('unit_id')]) : randomUUID();
  if (existingUnit && !unitId) throw httpError(`The existing unit ${unitNumber} has no unit_id. Please repair that row before intake.`, 409);

  // Prevent an identical lead from being appended twice.
  const duplicateLead = leadRows.slice(1).some(row =>
    normalize(row[leadIndex.get('unit_id')]) === unitId &&
    normalize(row[leadIndex.get('contact_id')]).replace(/\D/g, '') === phoneKey &&
    normalize(row[leadIndex.get('lead_type')]).toLowerCase() === leadType.toLowerCase() &&
    normalize(row[leadIndex.get('listing')]).toLowerCase() === listing.toLowerCase()
  );
  if (duplicateLead) {
    return {
      duplicate: true,
      message: 'This lead already exists. No additional rows were created.',
      unit_created: false,
      unit_id: unitId,
      contact_id: contactId,
      unit_number: unitNumber,
      status: leadType,
    };
  }

  const unitRecord = {
    unit_id: unitId,
    unit_number: unitNumber,
    contact_id: existingUnit ? normalize(existingUnit[unitIndex.get('contact_id')]) : contactId,
    tower_id: existingUnit ? normalize(existingUnit[unitIndex.get('tower_id')]) : towerId,
    // TYPES is deliberately read-only. A new unit's type_id stays blank for the future type-resolution API.
    type_id: existingUnit ? normalize(existingUnit[unitIndex.get('type_id')]) : '',
    carparks: normalize(details.carparks),
    furnishing: normalize(details.furnishing),
    sell_price: normalize(details.sell_price),
    rent_price: normalize(details.rent_price),
    created_at: new Date().toISOString(),
    created_by: normalize(options.createdBy) || 'Unknown',
    latest_update: '',
    tenancy_availability: normalize(details.tenancy_availability),
    updated_at: '',
    updated_by: '',
  };

  const leadRecord = {
    lead_id: randomUUID(),
    unit_id: unitId,
    contact_id: contactId,
    lead_type: leadType,
    listing,
    previous_status: '',
    status: leadType,
    remarks,
    property_details: JSON.stringify(details),
    created_at: new Date().toISOString(),
    created_by: normalize(options.createdBy) || 'Unknown',
  };

  const sheetIds = new Map((metadataResponse.data.sheets || []).map(sheet => [sheet.properties.title, sheet.properties.sheetId]));
  const unitsSheetId = sheetIds.get('UNITS');
  const contactsSheetId = sheetIds.get('CONTACTS');
  const leadsSheetId = sheetIds.get('LEADS');
  if (unitsSheetId === undefined || contactsSheetId === undefined || leadsSheetId === undefined) {
    throw httpError('The workbook must contain UNITS, CONTACTS and LEADS tabs.', 400);
  }

  const requests = [];
  if (contactRowToAppend) {
    requests.push({ appendCells: { sheetId: contactsSheetId, rows: [{ values: toRowData(contactRowToAppend) }], fields: 'userEnteredValue' } });
  }
  if (!existingUnit) {
    requests.push({ appendCells: { sheetId: unitsSheetId, rows: [{ values: toRowData(makeRow(unitHeaders, unitRecord)) }], fields: 'userEnteredValue' } });
  }
  requests.push({ appendCells: { sheetId: leadsSheetId, rows: [{ values: toRowData(makeRow(leadHeaders, leadRecord)) }], fields: 'userEnteredValue' } });

  await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } });

  return {
    duplicate: false,
    message: 'Lead saved and Workboard updated.',
    lead_id: leadRecord.lead_id,
    unit_id: unitId,
    unit_number: unitNumber,
    contact_id: contactId,
    unit_created: !existingUnit,
    contact_created: Boolean(contactRowToAppend),
    status: leadType,
  };
}

// ==========================================
// EXPORT
// ==========================================

module.exports = {
  appendResidenceUnit,
  appendResidenceUnitsFromPaste,
  appendLeadIntake,
};