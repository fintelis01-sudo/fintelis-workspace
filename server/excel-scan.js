
require('dotenv').config();

const { scanDriveFolder } = require('./excel-scanner');

async function main() {
  console.log('\nFINTELIS EXCEL SCANNER');
  console.log('=====================');
  console.log('Connecting to Google Drive...');

  const result = await scanDriveFolder();

  console.log('\nSCAN COMPLETE');
  console.log('-------------');
  console.log(`Root folder: ${result.rootFolder.name}`);
  console.log(`Files discovered: ${result.summary.filesDiscovered}`);
  console.log(`Files scanned: ${result.summary.filesScanned}`);
  console.log(`Files failed: ${result.summary.filesFailed}`);
  console.log(`Worksheets found: ${result.summary.worksheetCount}`);

  for (const file of result.files) {
    console.log(`\n${file.status === 'scanned' ? '[OK]' : '[ERROR]'} ${file.name}`);

    if (file.status === 'error') {
      console.log(`  ${file.error}`);
      continue;
    }

    for (const sheet of file.worksheets) {
      console.log(`  Worksheet: ${sheet.name}`);
      console.log(`  Dimensions: ${sheet.rowCount} rows x ${sheet.columnCount} columns`);
      console.log(`  Headers: ${sheet.headers.join(' | ')}`);
      console.log(`  Preview rows: ${sheet.previewRows.length}`);
    }
  }

  console.log('\nOriginal Drive files were not modified.');
}

main().catch(error => {
  console.error('\nEXCEL SCAN FAILED');
  console.error(error.message || error);
  process.exitCode = 1;
});
