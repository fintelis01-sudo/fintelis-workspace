
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const app = express();
const PORT = process.env.PORT || 4000;
const { scanDriveFolder } = require('./excel-scanner');
const { readResidenceWorkbook } = require('./residence-reader');
const { getResidence, getAllResidences } = require('./residences');
const { appendResidenceUnit } = require('./residence-writer');

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('Missing GOOGLE_APPLICATION_CREDENTIALS environment variable.');
  process.exit(1);
}

initializeApp({
  credential: applicationDefault(),
  projectId: 'fintelis-6fed1',
});

const db = getFirestore();
const firebaseAuth = getAuth();

app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || 'http://localhost:3001',
}));
app.use(express.json({ limit: '1mb' }));

app.get('/api/gateway/v1/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'fintelis-gateway',
  });
});

async function requireAdmin(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer (.+)$/);

    if (!match) {
      return res.status(401).json({ error: 'Sign-in required.' });
    }

    const decoded = await firebaseAuth.verifyIdToken(match[1]);

    if (decoded.admin !== true) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }

    req.adminUser = decoded;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired sign-in token.' });
  }
}

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer (.+)$/);

    if (!match) {
      return res.status(401).json({ error: 'Sign-in required.' });
    }

    req.authUser = await firebaseAuth.verifyIdToken(match[1]);
    return next();
  } catch {
    return res.status(401).json({
      error: 'Invalid or expired sign-in token.',
    });
  }
}

// List available residences
app.get('/api/gateway/v1/residences', requireAuth, (_req, res) => {
  res.json({
    residences: getAllResidences(),
  });
});

// Load units for one residence
app.get(
  '/api/gateway/v1/residences/:residenceKey/units',
  requireAuth,
  async (req, res) => {
    try {
      const residence = getResidence(req.params.residenceKey);

      if (!residence || !residence.active) {
        return res.status(404).json({
          error: 'Residence not found.',
        });
      }

      const result = await readResidenceWorkbook(
        residence.spreadsheetId
      );

      return res.json(result);
    } catch (error) {
      console.error('Residence read failed:', error.message);

      return res.status(500).json({
        error: 'Unable to read residence data.',
      });
    }
  }
);

app.get('/api/admin/drive/scan', requireAdmin, async (_req, res) => {
  try {
    const result = await scanDriveFolder();
    res.json(result);
  } catch (error) {
    console.error('Excel scan failed:', error.message);
    res.status(500).json({
      error: 'Excel scanning failed.',
      details: error.message,
    });
  }
});

app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  try {
    const snapshot = await db.collection('users').get();
    const users = snapshot.docs.map((item) => item.data());

    res.json({ users });
  } catch (error) {
    console.error('List users failed:', error.message);
    res.status(500).json({ error: 'Could not load users.' });
  }
});

// Add a unit to a residence
app.post(
  '/api/gateway/v1/residences/:residenceKey/units',
  requireAuth,
  async (req, res) => {
    try {
      const residence = getResidence(req.params.residenceKey);

      if (!residence || !residence.active) {
        return res.status(404).json({
          error: 'Residence not found.',
        });
      }

      const result = await appendResidenceUnit(
        residence.spreadsheetId,
        req.body
      );

      return res.status(201).json({
        success: true,
        message: 'Unit added successfully.',
        unit: result,
      });
    } catch (error) {
      console.error('Add unit failed:', error.message);

      return res.status(error.statusCode || 500).json({
        error: error.statusCode
          ? error.message
          : 'Unable to add unit.',
      });
    }
  }
);

app.post('/api/admin/users/:email/decision', requireAdmin, async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email).trim().toLowerCase();
    const { decision } = req.body;

    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Invalid decision.' });
    }

    const userRecord = await firebaseAuth.getUserByEmail(email);

    if (decision === 'approved' && !userRecord.emailVerified) {
      return res.status(400).json({
        error: 'The user must verify their email before approval.',
      });
    }

    const ref = db.collection('users').doc(email);
    const profile = await ref.get();

    if (!profile.exists) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    await ref.update({
      approvalStatus: decision,
      reviewedAt: FieldValue.serverTimestamp(),
      reviewedBy: req.adminUser.email || req.adminUser.uid,
    });

    res.json({ success: true, approvalStatus: decision });
  } catch (error) {
    console.error('User decision failed:', error.message);
    res.status(500).json({ error: 'Could not update user approval.' });
  }
});

app.patch('/api/admin/users/:email', requireAdmin, async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email).trim().toLowerCase();
    const allowed = [
      'displayName',
      'nricPassport',
      'internshipStart',
      'internshipEnd',
      'focusResidence',
    ];

    const updates = {};
    for (const field of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        if (typeof req.body[field] !== 'string') {
          return res.status(400).json({ error: `${field} must be text.` });
        }
        updates[field] = req.body[field].trim();
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No editable fields supplied.' });
    }

    const ref = db.collection('users').doc(email);
    const profile = await ref.get();

    if (!profile.exists) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    await ref.update(updates);

    if (updates.displayName) {
      try {
        const userRecord = await firebaseAuth.getUserByEmail(email);
        await firebaseAuth.updateUser(userRecord.uid, {
          displayName: updates.displayName,
        });
      } catch (error) {
        console.error('Auth display name update failed:', error.message);
      }
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Edit user failed:', error.message);
    res.status(500).json({ error: 'Could not update user profile.' });
  }
});

app.listen(PORT, () => {
  console.log(`Fintelis Gateway running at http://localhost:${PORT}`);
});

