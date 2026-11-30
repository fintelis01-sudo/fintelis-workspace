
const { google } = require('googleapis');
const { randomUUID } = require('crypto');

const SHEETS_SCOPE =
  'https://www.googleapis.com/auth/spreadsheets';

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

async function appendResidenceUnit(spreadsheetId, input = {}) {
  const sheets = await getSheetsClient();

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: "'UNITS'!A:Z",
    valueRenderOption: 'UNFORMATTED_VALUE',
  });

  const rows = response.data.values || [];

  if (rows.length === 0) {
    const error = new Error('UNITS sheet is empty or has no header row.');
    error.statusCode = 400;
    throw error;
  }

  const headers = rows[0].map((header) =>
    String(header).trim()
  );

  const requiredHeaders = [
    'unit_id',
    'unit_number',
    'tower_id',
    'type_id',
  ];

  for (const header of requiredHeaders) {
    if (!headers.includes(header)) {
      const error = new Error(
        `Required column "${header}" is missing from UNITS.`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  const requiredFields = [
    'unit_number',
    'tower_id',
    'type_id',
    'contact_id',
  ];

  for (const field of requiredFields) {
    if (
      input[field] === undefined ||
      input[field] === null ||
      String(input[field]).trim() === ''
    ) {
      const error = new Error(`${field} is required.`);
      error.statusCode = 400;
      throw error;
    }
  }

  const unitNumber = String(input.unit_number).trim();
  const towerId = String(input.tower_id).trim();

  const unitNumberIndex = headers.indexOf('unit_number');
  const towerIdIndex = headers.indexOf('tower_id');

  const duplicate = rows.slice(1).some((row) => {
    const existingUnit = String(
      row[unitNumberIndex] ?? ''
    ).trim().toLowerCase();

    const existingTower = String(
      row[towerIdIndex] ?? ''
    ).trim();

    return (
      existingUnit === unitNumber.toLowerCase() &&
      existingTower === towerId
    );
  });

  if (duplicate) {
    const error = new Error(
      'This unit number already exists in the selected tower.'
    );
    error.statusCode = 409;
    throw error;
  }

  const unit = {
    ...input,
    unit_id: input.unit_id || randomUUID(),
    unit_number: unitNumber,
    tower_id: towerId,
    type_id: String(input.type_id).trim(),
  };

  const supportedFields = [
    'unit_id',
    'unit_number',
    'contact_id',
    'tower_id',
    'type_id',
    'carparks',
    'furnishing',
    'sell_price',
    'rent_price',
    'latest_update',
    'tenancy_availability',
  ];

  const row = headers.map((header) => {
    if (!supportedFields.includes(header)) {
      return '';
    }

    const value = unit[header];

    return value === undefined || value === null
      ? ''
      : value;
  });

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: "'UNITS'!A:Z",
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [row],
    },
  });

  return {
    unit_id: unit.unit_id,
    unit_number: unit.unit_number,
    tower_id: unit.tower_id,
    type_id: unit.type_id,
  };
}

module.exports = {
  appendResidenceUnit,
};
