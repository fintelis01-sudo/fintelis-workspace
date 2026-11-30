const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const readline = require('readline');

const PROJECT_ID = 'fintelis-6fed1';
const WORKSPACE_ID = 'fintelis-main';
const CONFIRMATION = 'DELETE ALL FIRESTORE DATA';

initializeApp({
  credential: applicationDefault(),
  projectId: PROJECT_ID,
});

const db = getFirestore();

async function countDocuments(ref) {
  const snapshot = await ref.get();
  let count = snapshot.size;

  for (const doc of snapshot.docs) {
    const children = await doc.ref.listCollections();
    for (const child of children) {
      count += await countDocuments(child);
    }
  }
  return count;
}

async function main() {
  console.log('\nFINTELIS FIRESTORE RESET');
  console.log('Project:', PROJECT_ID);
  console.log('Database: (default)');
  console.log('Backup: NONE');
  console.log('Firebase Authentication: PRESERVED\n');

  const collections = await db.listCollections();
  let total = 0;

  for (const collection of collections) {
    const count = await countDocuments(collection);
    total += count;
    console.log(`${collection.id}: ${count} documents`);
  }

  console.log('\nTotal documents:', total);

  if (process.argv.includes('--dry-run')) {
    console.log('\nDRY RUN ONLY. Nothing deleted.');
    return;
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const answer = await new Promise(resolve => {
    rl.question(`\nType ${CONFIRMATION}: `, resolve);
  });
  rl.close();

  if (answer.trim() !== CONFIRMATION) {
    console.log('Cancelled.');
    return;
  }

  for (const collection of collections) {
    console.log('Deleting:', collection.id);
    await db.recursiveDelete(collection);
  }

  const remaining = await db.listCollections();
  if (remaining.length) {
    throw new Error('Deletion verification failed.');
  }

  await db.collection('workspaces').doc(WORKSPACE_ID).set({
    name: 'Fintelis Workspace',
    status: 'active',
    createdAt: FieldValue.serverTimestamp(),
    resetAt: FieldValue.serverTimestamp(),
  });

  console.log('\nFirestore reset completed.');
  console.log('Firebase Authentication preserved.');
}

main().catch(error => {
  console.error('RESET FAILED:', error);
  process.exitCode = 1;
});
