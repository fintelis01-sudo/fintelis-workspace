
const { google } = require('googleapis');
const XLSX = require('xlsx');
const path = require('path');

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';

const GOOGLE_SHEET_MIME =
  'application/vnd.google-apps.spreadsheet';

const GOOGLE_FOLDER_MIME =
  'application/vnd.google-apps.folder';

const MAX_FILES = 200;
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const PREVIEW_ROWS = 10;
const MAX_COLUMNS = 40;

function createGoogleClients() {
  const credentialsPath = process.env.GOOGLE_DRIVE_CREDENTIALS;

  if (!credentialsPath) {
    throw new Error('GOOGLE_DRIVE_CREDENTIALS is missing.');
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: credentialsPath,
    scopes: [DRIVE_SCOPE, SHEETS_SCOPE],
  });

  return {
    drive: google.drive({ version: 'v3', auth }),
    sheets: google.sheets({ version: 'v4', auth }),
  };
}

async function listFolderContents(drive, folderId) {
  const files = [];
  let pageToken;

  do {
    const response = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      pageSize: 1000,
      pageToken,
      orderBy: 'name',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      fields:
        'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink)',
    });

    files.push(...(response.data.files || []));
    pageToken = response.data.nextPageToken;
  } while (pageToken);

  return files;
}

async function discoverFiles(drive, rootFolderId) {
  const discovered = [];
  const visitedFolders = new Set();

  async function walk(folderId, folderPath) {
    if (visitedFolders.has(folderId)) return;

    visitedFolders.add(folderId);

    const items = await listFolderContents(drive, folderId);

    for (const item of items) {
      if (item.mimeType === GOOGLE_FOLDER_MIME) {
        await walk(item.id, path.posix.join(folderPath, item.name));
        continue;
      }

      const extension = path.extname(item.name).toLowerCase();

      const isExcel =
        ['.xlsx', '.xls', '.xlsm', '.csv'].includes(extension);

      const isGoogleSheet = item.mimeType === GOOGLE_SHEET_MIME;

      if (!isExcel && !isGoogleSheet) continue;

      discovered.push({
        ...item,
        folderPath,
        format: isGoogleSheet ? 'google-sheets' : extension.slice(1),
      });

      if (discovered.length >= MAX_FILES) return;
    }
  }

  await walk(rootFolderId, '');

  return discovered;
}

function makePreview(rows) {
  const limited = rows
    .slice(0, PREVIEW_ROWS + 1)
    .map(row => row.slice(0, MAX_COLUMNS));

  const headers = limited.length
    ? limited[0].map((value, index) =>
        value == null || String(value).trim() === ''
          ? `Column ${index + 1}`
          : String(value)
      )
    : [];

  return {
    headers,
    previewRows: limited.slice(1),
    previewRowCount: Math.max(0, limited.length - 1),
  };
}

async function scanGoogleSheet(sheets, spreadsheetId) {
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'properties(title),sheets.properties(sheetId,title,gridProperties)',
  });

  const worksheets = [];

  for (const sheet of metadata.data.sheets || []) {
    const properties = sheet.properties;
    const title = properties.title;

    const values = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${title.replace(/'/g, "''")}'!A1:AN11`,
      valueRenderOption: 'FORMATTED_VALUE',
    });

    const rows = values.data.values || [];
    const preview = makePreview(rows);

    worksheets.push({
      sheetId: properties.sheetId,
      name: title,
      rowCount: properties.gridProperties?.rowCount ?? null,
      columnCount: properties.gridProperties?.columnCount ?? null,
      headers: preview.headers,
      previewRows: preview.previewRows,
    });
  }

  return {
    title: metadata.data.properties?.title,
    worksheets,
  };
}

async function scanExcelFile(drive, file) {
  if (Number(file.size || 0) > MAX_FILE_SIZE) {
    throw new Error('File exceeds the 50 MB scanning limit.');
  }

  const response = await drive.files.get(
    {
      fileId: file.id,
      alt: 'media',
      supportsAllDrives: true,
    },
    { responseType: 'arraybuffer' }
  );

  const workbook = XLSX.read(
    Buffer.from(response.data),
    { type: 'buffer', cellDates: true }
  );

  const worksheets = workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];

    const rows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      raw: false,
      defval: null,
      blankrows: false,
    });

    const preview = makePreview(rows);

    const range = sheet['!ref']
      ? XLSX.utils.decode_range(sheet['!ref'])
      : null;

    return {
      name,
      rowCount: range ? range.e.r - range.s.r + 1 : 0,
      columnCount: range ? range.e.c - range.s.c + 1 : 0,
      headers: preview.headers,
      previewRows: preview.previewRows,
    };
  });

  return {
    title: file.name,
    worksheets,
  };
}

async function scanDriveFolder(folderId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID) {
  if (!folderId) {
    throw new Error('GOOGLE_DRIVE_ROOT_FOLDER_ID is missing.');
  }

  const { drive, sheets } = createGoogleClients();

  const root = await drive.files.get({
    fileId: folderId,
    supportsAllDrives: true,
    fields: 'id,name,mimeType',
  });

  if (root.data.mimeType !== GOOGLE_FOLDER_MIME) {
    throw new Error('Configured Drive ID is not a folder.');
  }

  const files = await discoverFiles(drive, folderId);

  const results = [];

  for (const file of files) {
    try {
      const workbook = file.format === 'google-sheets'
        ? await scanGoogleSheet(sheets, file.id)
        : await scanExcelFile(drive, file);

      results.push({
        id: file.id,
        name: file.name,
        format: file.format,
        folderPath: file.folderPath,
        modifiedTime: file.modifiedTime || null,
        webViewLink: file.webViewLink || null,
        status: 'scanned',
        worksheetCount: workbook.worksheets.length,
        worksheets: workbook.worksheets,
      });
    } catch (error) {
      results.push({
        id: file.id,
        name: file.name,
        format: file.format,
        folderPath: file.folderPath,
        status: 'error',
        error: error.message,
        worksheets: [],
      });
    }
  }

  return {
    rootFolder: {
      id: root.data.id,
      name: root.data.name,
    },
    summary: {
      filesDiscovered: files.length,
      filesScanned: results.filter(f => f.status === 'scanned').length,
      filesFailed: results.filter(f => f.status === 'error').length,
      worksheetCount: results.reduce(
        (total, file) => total + file.worksheetCount,
        0
      ),
    },
    files: results,
    readOnly: true,
  };
}

module.exports = { scanDriveFolder };
