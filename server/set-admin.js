
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

const ADMIN_EMAIL = 'ganas.dokmak@gmail.com';

async function main() {
  initializeApp({
    credential: applicationDefault(),
    projectId: 'fintelis-6fed1',
  });

  const auth = getAuth();
  const user = await auth.getUserByEmail(ADMIN_EMAIL);

  if (!user.emailVerified) {
    throw new Error(
      'This account email is not verified. Verify it and run this script again.',
    );
  }

  // Preserve any existing custom claims.
  const claims = user.customClaims || {};
  await auth.setCustomUserClaims(user.uid, {
    ...claims,
    admin: true,
  });

  console.log('Admin claim assigned successfully.');
  console.log('Email:', user.email);
  console.log('UID:', user.uid);
  console.log('Next: sign out and sign in again to refresh the ID token.');
}

main().catch((error) => {
  console.error('Admin setup failed:', error.message);
  process.exitCode = 1;
});
