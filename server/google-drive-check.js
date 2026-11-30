
require('dotenv').config();

const { google } = require('googleapis');

async function main() {
  const credentialsPath = process.env.GOOGLE_DRIVE_CREDENTIALS;
  const folderId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;

  if (!credentialsPath) {
    throw new Error('GOOGLE_DRIVE_CREDENTIALS is missing from .env');
  }

  if (!folderId) {
    throw new Error('GOOGLE_DRIVE_ROOT_FOLDER_ID is missing from .env');
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: credentialsPath,
    scopes: ['https://www.googleapis.com/auth/drive'],
  });

  const drive = google.drive({
    version: 'v3',
    auth,
  });

  console.log('Checking Google Drive authentication...');

  const response = await drive.files.get({
    fileId: folderId,
    supportsAllDrives: true,
    fields: 'id,name,mimeType,driveId,capabilities(canAddChildren)',
  });

  const folder = response.data;

  if (folder.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error('The configured Drive ID is not a folder.');
  }

  if (!folder.driveId) {
    throw new Error(
      'The folder is not inside a Shared Drive. ' +
      'Do not initialise the master database here.'
    );
  }

  if (folder.capabilities?.canAddChildren !== true) {
    throw new Error(
      'The service account cannot create files in this folder. ' +
      'Check its Shared Drive permissions.'
    );
  }

  console.log('');
  console.log('GOOGLE DRIVE CONNECTION SUCCESSFUL');
  console.log('----------------------------------');
  console.log(`Folder: ${folder.name}`);
  console.log(`Folder ID: ${folder.id}`);
  console.log(`Shared Drive ID: ${folder.driveId}`);
  console.log('Create permission: confirmed');
  console.log('');
  console.log('No Drive files were modified.');
}

main().catch((error) => {
  console.error('');
  console.error('GOOGLE DRIVE CONNECTION FAILED');
  console.error(error.message || error);
  process.exitCode = 1;
});
