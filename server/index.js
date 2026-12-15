require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { google } = require('googleapis');

const { scanDriveFolder } = require('./excel-scanner');
const { readResidenceWorkbook, clearResidenceWorkbookCache } = require('./residence-reader');
const { getResidence, getAllResidences } = require('./residences');
const { getWorkboardSnapshot } = require('./workboard-service');
const {
  appendResidenceUnit,
  appendResidenceUnitsFromPaste,
  appendLeadIntake,
} = require('./residence-writer');

const app = express();
const PORT = process.env.PORT || 4000;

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

// ======================================================
// AUTH MIDDLEWARE
// ======================================================

// Verify any signed-in Firebase user.
async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer (.+)$/);
    if (!match) return res.status(401).json({ error: 'Sign-in required.' });

    req.authUser = await firebaseAuth.verifyIdToken(match[1]);
    return next();
  } catch (error) {
    console.error('Authentication failed:', error.message);
    return res.status(401).json({ error: 'Invalid or expired sign-in token.' });
  }
}

// These accounts use a limited workspace shell. This is a feature restriction only;
// it does not modify their Firebase role, approval status, or account status.
const RESTRICTED_WORKSPACE_EMAILS = new Set([
  'loges6888@gmail.com',
  'sarasarash76@gmail.com',
  'baskar6399@gmail.com',
]);

function requireFullTrackerAccess(req, res, next) {
  const email = String(req.authUser?.email || '').trim().toLowerCase();
  if (RESTRICTED_WORKSPACE_EMAILS.has(email)) {
    return res.status(403).json({ error: 'Personal Tracker is not available for this workspace account.' });
  }
  return next();
}

// Verify Firebase admin custom claim.
async function requireAdmin(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer (.+)$/);
    if (!match) return res.status(401).json({ error: 'Sign-in required.' });

    const decoded = await firebaseAuth.verifyIdToken(match[1]);
    if (decoded.admin !== true) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }

    req.adminUser = decoded;
    return next();
  } catch (error) {
    console.error('Admin authentication failed:', error.message);
    return res.status(401).json({ error: 'Invalid or expired sign-in token.' });
  }
}

// ======================================================
// HELPERS
// ======================================================

// Resolve a display name from the Firebase token or the users collection.
async function getAuthenticatedDisplayName(authUser) {
  if (authUser?.name) return authUser.name;
  if (authUser?.displayName) return authUser.displayName;

  const email = String(authUser?.email || '').trim().toLowerCase();
  if (email) {
    try {
      const profile = await db.collection('users').doc(email).get();
      if (profile.exists) {
        const data = profile.data() || {};
        if (data.displayName) return data.displayName;
        if (data.name) return data.name;
      }
    } catch (error) {
      console.error('Display name lookup failed:', error.message);
    }
    return email;
  }

  return authUser?.uid || 'Unknown user';
}

// Activity logging is best-effort so an audit write failure does not undo
// a successful unit creation/import.
async function writeActivityLog(authUser, event = {}) {
  try {
    const userName = await getAuthenticatedDisplayName(authUser);
    const userId = authUser?.uid || '';
    const timestamp = FieldValue.serverTimestamp();

    await db.collection('activity_logs').add({
      user_id: userId,
      user_name: userName,
      actorUid: userId,
      actorName: userName,
      actorEmail: authUser?.email || '',
      action: event.action || '',
      entityType: event.entityType || '',
      residenceKey: event.residenceKey || '',
      residence_key: event.residenceKey || '',
      residenceName: event.residenceName || '',
      residence_name: event.residenceName || '',
      unitNumber: event.unitNumber || '',
      unit_number: event.unitNumber || '',
      contactName: event.contactName || '',
      contact_name: event.contactName || '',
      details: event.details || '',
      content: event.content || '',
      method: event.method || '',
      createdAt: timestamp,
      created_at: timestamp,
    });
    return true;
  } catch (error) {
    console.error('Activity log write failed:', error);
    return false;
  }
}

function columnLetter(columnIndex) {
  let n = columnIndex + 1;
  let result = '';
  while (n > 0) {
    const remainder = (n - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function entryTime(entry) {
  const t = entry.created_at || entry.createdAt;
  return t?.toMillis?.() || 0;
}

async function updateUnitFollowUpSheet(residence, unitNumber, unitId, userName, status) {
  const credentialsPath = process.env.GOOGLE_DRIVE_CREDENTIALS;

if (!credentialsPath) {
  throw new Error('Missing GOOGLE_DRIVE_CREDENTIALS environment variable.');
}

if (!residence?.spreadsheetId) {
  throw new Error('Residence spreadsheet ID is missing.');
}

const auth = new google.auth.GoogleAuth({
  keyFile: credentialsPath,
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = residence.spreadsheetId;

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: "'UNITS'!A:ZZ",
  });
  const rows = response.data.values || [];
  if (rows.length < 2) throw new Error('The UNITS sheet has no unit records.');

  const headers = rows[0].map((header) => String(header || '').trim().toLowerCase());
  const unitIdCol = headers.indexOf('unit_id');
  const unitNumberCol = headers.indexOf('unit_number');
  const updatedByCol = headers.indexOf('updated_by');
  const latestUpdateCol = headers.indexOf('latest_update');
  const updatedAtCol = headers.indexOf('updated_at');

  if (unitNumberCol < 0) throw new Error('The UNITS sheet is missing the unit_number column.');
  if (updatedByCol < 0) throw new Error('The UNITS sheet is missing the updated_by column.');

  const normalizedUnitId = String(unitId || '').trim();
  const normalizedUnitNumber = String(unitNumber || '').trim();
  let rowIndex = -1;

  // Prefer unit_id. Fall back to unit_number only when it matches exactly once.
  if (normalizedUnitId && unitIdCol >= 0) {
    rowIndex = rows.findIndex((row, index) =>
      index > 0 && String(row[unitIdCol] || '').trim() === normalizedUnitId
    );
  }

  if (rowIndex < 1) {
    const matches = [];
    rows.forEach((row, index) => {
      if (index > 0 && String(row[unitNumberCol] || '').trim() === normalizedUnitNumber) {
        matches.push(index);
      }
    });
    if (matches.length > 1) {
      throw new Error(`More than one unit matches ${normalizedUnitNumber}; provide a valid unit_id.`);
    }
    if (matches.length === 1) rowIndex = matches[0];
  }

  if (rowIndex < 1) {
    throw new Error(`Unit ${normalizedUnitNumber} was not found in the UNITS sheet.`);
  }

  const rowNumber = rowIndex + 1;
  const existingValue = String(rows[rowIndex][updatedByCol] || '').trim();
  let updatedBy = [];

  if (existingValue) {
    try {
      const parsed = JSON.parse(existingValue);
      updatedBy = Array.isArray(parsed)
        ? parsed.map((name) => String(name).trim()).filter(Boolean)
        : [existingValue];
    } catch {
      updatedBy = existingValue.split(/[,;\n]/).map((name) => name.trim()).filter(Boolean);
    }
  }

  if (!updatedBy.some((name) => name.toLowerCase() === userName.toLowerCase())) {
    updatedBy.push(userName);
  }

  const data = [{
    range: `'UNITS'!${columnLetter(updatedByCol)}${rowNumber}`,
    values: [[JSON.stringify(updatedBy)]],
  }];

  if (latestUpdateCol >= 0) {
    data.push({
      range: `'UNITS'!${columnLetter(latestUpdateCol)}${rowNumber}`,
      values: [[status === 'No reply / Blank' ? '' : status]],
    });
  }

  if (updatedAtCol >= 0) {
    data.push({
      range: `'UNITS'!${columnLetter(updatedAtCol)}${rowNumber}`,
      values: [[new Date().toISOString()]],
    });
  }

  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: { valueInputOption: 'USER_ENTERED', data },
  });

  return updatedBy;
}

// ======================================================
// HEALTH
// ======================================================

app.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'Fintelis Gateway is running.' });
});

// ======================================================
// RESIDENCES
// ======================================================

app.get('/api/gateway/v1/residences', requireAuth, (_req, res) => {
  return res.json({ residences: getAllResidences() });
});

// ======================================================
// WORKBOARD - READ ONLY AGGREGATED DATA
// ======================================================

app.get('/api/gateway/v1/workboard', requireAuth, async (_req, res) => {
  try {
    const snapshot = await getWorkboardSnapshot();

    res.set('Cache-Control', 'private, no-store');

    return res.json(snapshot);
  } catch (error) {
    console.error('Workboard load failed:', error);

    return res.status(error.statusCode || 500).json({
      error: error.message || 'Unable to load Workboard data.',
      details: error.details || [],
    });
  }
});

// QUICK LEAD / FOLLOW-UP INTAKE
app.post('/api/gateway/v1/leads/intake', requireAuth, async (req, res) => {
  const residenceKey = String(req.body?.residence_key || '').trim();
  const unitNumber = String(req.body?.unit_number || '').trim();
  if (!residenceKey || !unitNumber) {
    return res.status(400).json({ error: 'Residence and unit number are required.' });
  }

  const residence = getResidence(residenceKey);
  if (!residence || !residence.active) {
    return res.status(404).json({ error: 'Residence not found.' });
  }

  // A short-lived Firestore lock prevents simultaneous submissions from
  // creating the same unit twice. The sheet writer also checks existing rows.
  const lockId = Buffer.from(`${residenceKey}|${unitNumber.toLowerCase()}`).toString('base64url');
  const lockRef = db.collection('lead_intake_locks').doc(lockId);
  let lockAcquired = false;
  try {
    await db.runTransaction(async (tx) => {
      const current = await tx.get(lockRef);
      const lockUntil = Number(current.data()?.lockUntil || 0);
      if (current.exists && lockUntil > Date.now()) {
        const error = new Error('This unit is currently being saved. Please wait a moment and try again.');
        error.statusCode = 409;
        throw error;
      }
      tx.set(lockRef, { lockUntil: Date.now() + 30000, userId: req.authUser.uid });
    });
    lockAcquired = true;

    const createdBy = await getAuthenticatedDisplayName(req.authUser);
    const result = await appendLeadIntake(
      residence.spreadsheetId,
      req.body,
      { createdBy }
    );

    if (!result.duplicate) clearResidenceWorkbookCache(residence.spreadsheetId);

    await writeActivityLog(req.authUser, {
      action: result.duplicate ? 'LEAD_DUPLICATE_PREVENTED' : 'LEAD_INTAKE_CREATED',
      entityType: 'lead',
      residenceKey,
      residenceName: residence.name,
      unitNumber,
      contactName: String(req.body?.contact_name || '').trim(),
      details: result.duplicate
        ? 'Duplicate lead intake was prevented.'
        : `${result.status} saved${result.unit_created ? '; new unit created' : '; existing unit reused'}.`,
    });

    return res.status(result.duplicate ? 200 : 201).json({
      success: true,
      ...result,
      message: result.message || 'Lead saved and Workboard updated.',
    });
  } catch (error) {
    console.error('Lead intake failed:', error);
    return res.status(error.statusCode || 500).json({
      error: error.message || 'Unable to save lead.',
    });
  } finally {
    if (lockAcquired) {
      try { await lockRef.delete(); } catch (error) {
        console.error('Lead intake lock cleanup failed:', error.message);
      }
    }
  }
});

app.get('/api/gateway/v1/residences/:residenceKey/units', requireAuth, async (req, res) => {
  try {
    const residence = getResidence(req.params.residenceKey);
    if (!residence || !residence.active) {
      return res.status(404).json({ error: 'Residence not found.' });
    }

    const result = await readResidenceWorkbook(residence.spreadsheetId);
    return res.json(result);
  } catch (error) {
    console.error('Residence read failed:', error);
    return res.status(500).json({ error: 'Unable to read residence data.' });
  }
});

// ADD ONE UNIT
app.post('/api/gateway/v1/residences/:residenceKey/units', requireAuth, async (req, res) => {
  try {
    const residence = getResidence(req.params.residenceKey);
    if (!residence || !residence.active) {
      return res.status(404).json({ error: 'Residence not found.' });
    }

    const createdBy = await getAuthenticatedDisplayName(req.authUser);
    const result = await appendResidenceUnit(
      residence.spreadsheetId,
      req.body,
      { createdBy }
    );

    await writeActivityLog(req.authUser, {
      action: 'CREATE',
      entityType: 'unit',
      residenceKey: req.params.residenceKey,
      residenceName: residence.name,
      unitNumber: result?.unit_number || result?.unitNumber || req.body?.unit_number || '',
      details: 'Added a property unit.',
    });

    return res.status(201).json({
      success: true,
      message: 'Unit added successfully.',
      unit: result,
    });
  } catch (error) {
    console.error('Add unit failed:', error);
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : 'Unable to add unit.',
    });
  }
});

// PASTE MULTIPLE EXCEL ROWS
app.post('/api/gateway/v1/residences/:residenceKey/units/paste', requireAuth, async (req, res) => {
  try {
    const residence = getResidence(req.params.residenceKey);
    if (!residence || !residence.active) {
      return res.status(404).json({ error: 'Residence not found.' });
    }

    // The writer decides what shape it accepts, so only require a body here.
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({ error: 'Invalid request body.' });
    }

    const createdBy = await getAuthenticatedDisplayName(req.authUser);
    const result = await appendResidenceUnitsFromPaste(
      residence.spreadsheetId,
      req.body,
      { createdBy }
    );

    await writeActivityLog(req.authUser, {
      action: 'BULK_IMPORT',
      entityType: 'unit',
      residenceKey: req.params.residenceKey,
      residenceName: residence.name,
      details: `Imported pasted Excel rows. Saved: ${result?.saved?.length || 0}; skipped: ${result?.skipped?.length || 0}.`,
    });

    return res.status(201).json({
      success: true,
      message: 'Excel rows processed.',
      ...result,
    });
  } catch (error) {
    console.error('Excel unit paste failed:', error);
    return res.status(error.statusCode || 500).json({
      error: error.statusCode ? error.message : 'Unable to import pasted Excel rows.',
    });
  }
});

// ======================================================
// ADMIN: DRIVE SCAN AND USER MANAGEMENT
// ======================================================

app.get('/api/admin/drive/scan', requireAdmin, async (_req, res) => {
  try {
    return res.json(await scanDriveFolder());
  } catch (error) {
    console.error('Excel scan failed:', error);
    return res.status(500).json({
      error: 'Excel scanning failed.',
      details: error.message,
    });
  }
});

app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  try {
    const snapshot = await db.collection('users').get();
    return res.json({
      users: snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
    });
  } catch (error) {
    console.error('List users failed:', error);
    return res.status(500).json({ error: 'Could not load users.' });
  }
});

app.post('/api/admin/users/:email/decision', requireAdmin, async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email).trim().toLowerCase();
    const decision = req.body?.decision;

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

    return res.json({ success: true, approvalStatus: decision });
  } catch (error) {
    console.error('User decision failed:', error);
    return res.status(500).json({ error: 'Could not update user approval.' });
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
      if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
        if (typeof req.body[field] !== 'string') {
          return res.status(400).json({ error: `${field} must be text.` });
        }
        updates[field] = req.body[field].trim();
      }
    }

    if (!Object.keys(updates).length) {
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

    return res.json({ success: true });
  } catch (error) {
    console.error('Edit user failed:', error);
    return res.status(500).json({ error: 'Could not update user profile.' });
  }
});

// ======================================================
// LOGIN / LOGOUT ACTIVITY
// ======================================================

app.post('/api/gateway/v1/activity/login', requireAuth, async (req, res) => {
  const logged = await writeActivityLog(req.authUser, {
    action: 'LOGIN',
    entityType: 'session',
    details: 'User signed in.',
  });
  return res.json({ success: true, logged });
});

app.post('/api/gateway/v1/activity/logout', requireAuth, async (req, res) => {
  const logged = await writeActivityLog(req.authUser, {
    action: 'LOGOUT',
    entityType: 'session',
    details: 'User signed out.',
  });
  return res.json({ success: true, logged });
});

// ======================================================
// FOLLOW-UPS + PERSONAL TRACKER
// ======================================================

// Submit a follow-up: updates the unit's sheet row, then writes the shared
// comment, the activity history and the personal tracker in one batch.
app.post('/api/gateway/v1/activity/follow-up', requireAuth, requireFullTrackerAccess, async (req, res) => {
  try {
    const residenceKey = String(req.body?.residenceKey || '').trim();
    const residenceName = String(req.body?.residenceName || residenceKey).trim();
    const unitNumber = String(req.body?.unitNumber || '').trim();
    const unitId = String(req.body?.unitId || '').trim();
    const contactId = String(req.body?.contactId || '').trim();
    const contactName = String(req.body?.contactName || '').trim();
    const comment = String(req.body?.comment || '').trim();
    const status = String(req.body?.status || '').trim();

    if (!residenceKey || !unitNumber || !comment || !status) {
      return res.status(400).json({
        error: 'Residence, unit number, status and follow-up comment are required.',
      });
    }

    const allowedStatuses = [
      'Available for Rent',
      'Available for Sale',
      'Available for Rent (Expected)',
      'Waiting for more details',
      'Not Available',
      'No reply / Blank',
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid follow-up status.' });
    }

    const residence = getResidence(residenceKey);
    if (!residence || !residence.active) {
      return res.status(404).json({ error: 'Residence not found.' });
    }

    const userId = req.authUser.uid;
    const userName = await getAuthenticatedDisplayName(req.authUser);
    const now = FieldValue.serverTimestamp();
    const trackerId = Buffer.from(
      `${userId}|${residenceKey}|${unitNumber}`
    ).toString('base64url');

    const trackerRef = db.collection('personal_trackers').doc(trackerId);
    const commentRef = db.collection('follow_up_comments').doc();
    const historyRef = db.collection('activity_logs').doc();

    await updateUnitFollowUpSheet(
      residence,
      unitNumber,
      unitId,
      userName,
      status
    );

    const batch = db.batch();

    batch.set(commentRef, {
      unit_key: `${residenceKey}__${unitNumber}`,
      user_id: userId,
      user_name: userName,
      residence_key: residenceKey,
      residence_name: residenceName,
      unit_number: unitNumber,
      contact_id: contactId,
      contact_name: contactName,
      status,
      comment,
      created_at: now,
    });

    batch.set(historyRef, {
      user_id: userId,
      user_name: userName,
      actorUid: userId,
      actorName: userName,
      actorEmail: req.authUser.email || '',
      action: 'FOLLOW_UP_SUBMITTED',
      entityType: 'follow_up',
      residence_key: residenceKey,
      residence_name: residenceName,
      residenceKey,
      residenceName,
      unit_number: unitNumber,
      unitNumber,
      contact_id: contactId,
      contact_name: contactName,
      contactName,
      status,
      comment,
      content: comment,
      details: `${userName} followed up Unit ${unitNumber} at ${residenceName} — ${status}`,
      created_at: now,
      createdAt: now,
    });

    batch.set(trackerRef, {
      user_id: userId,
      user_name: userName,
      residence_key: residenceKey,
      residence_name: residenceName,
      unit_number: unitNumber,
      unit_id: unitId,
      contact_id: contactId,
      contact_name: contactName,
      lead_status: 'NO_REPLY_NOT_CONFIRMED',
      latest_status: status,
      latest_comment: comment,
      last_follow_up_at: now,
      updated_at: now,
    }, { merge: true });

    await batch.commit();

    return res.status(201).json({
      success: true,
      message: 'Follow-up saved.',
      history_id: historyRef.id,
      tracker_id: trackerId,
    });
  } catch (error) {
    console.error('Follow-up save failed:', error);
    return res.status(500).json({
      error: error.message || 'Unable to save follow-up.',
    });
  }
});

// Start a follow-up: adds the unit to the signed-in agent's Personal Tracker
// without a comment. Safe to call repeatedly; an existing entry keeps its
// lead_status and comment history.
app.post('/api/gateway/v1/activity/follow-up/start', requireAuth, requireFullTrackerAccess, async (req, res) => {
  try {
    const residenceKey = String(req.body?.residenceKey || '').trim();
    const residenceName = String(req.body?.residenceName || residenceKey).trim();
    const unitNumber = String(req.body?.unitNumber || '').trim();
    const unitId = String(req.body?.unitId || '').trim();
    const contactId = String(req.body?.contactId || '').trim();
    const contactName = String(req.body?.contactName || '').trim();

    if (!residenceKey || !unitNumber) {
      return res.status(400).json({
        error: 'Residence and unit number are required.',
      });
    }

    const residence = getResidence(residenceKey);
    if (!residence || !residence.active) {
      return res.status(404).json({ error: 'Residence not found.' });
    }

    const userId = req.authUser.uid;
    const userName = await getAuthenticatedDisplayName(req.authUser);
    const now = FieldValue.serverTimestamp();
    const trackerId = Buffer.from(
      `${userId}|${residenceKey}|${unitNumber}`
    ).toString('base64url');

    const trackerRef = db.collection('personal_trackers').doc(trackerId);
    const existing = await trackerRef.get();

    if (existing.exists) {
      await trackerRef.set({
        user_name: userName,
        residence_name: residenceName,
        unit_id: unitId,
        contact_id: contactId,
        contact_name: contactName,
        updated_at: now,
      }, { merge: true });
    } else {
      await trackerRef.set({
        user_id: userId,
        user_name: userName,
        residence_key: residenceKey,
        residence_name: residenceName,
        unit_number: unitNumber,
        unit_id: unitId,
        contact_id: contactId,
        contact_name: contactName,
        lead_status: 'NO_REPLY_NOT_CONFIRMED',
        latest_status: '',
        latest_comment: '',
        updated_at: now,
      });
    }

    return res.status(existing.exists ? 200 : 201).json({
      success: true,
      message: 'Unit added to your Personal Tracker.',
      tracker_id: trackerId,
      already_tracked: existing.exists,
    });
  } catch (error) {
    console.error('Follow-up start failed:', error);
    return res.status(500).json({ error: 'Unable to add unit to Personal Tracker.' });
  }
});

// Shared comment history for the same residence/unit.
app.get('/api/gateway/v1/activity/follow-up/comments', requireAuth, async (req, res) => {
  try {
    const residenceKey = String(req.query.residenceKey || '').trim();
    const unitNumber = String(req.query.unitNumber || '').trim();

    if (!residenceKey || !unitNumber) {
      return res.status(400).json({
        error: 'Residence and unit number are required.',
      });
    }

    const snapshot = await db.collection('follow_up_comments')
      .where('unit_key', '==', `${residenceKey}__${unitNumber}`)
      .get();

    const comments = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    comments.sort((a, b) => entryTime(b) - entryTime(a));

    return res.json({ comments: comments.slice(0, 100) });
  } catch (error) {
    console.error('Follow-up comments load failed:', error);
    return res.status(500).json({ error: 'Unable to load follow-up comments.' });
  }
});

// The signed-in agent's personal tracker.
app.get('/api/gateway/v1/personal-tracker', requireAuth, requireFullTrackerAccess, async (req, res) => {
  try {
    const snapshot = await db.collection('personal_trackers')
      .where('user_id', '==', req.authUser.uid)
      .get();

    const entries = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    entries.sort((a, b) => (
      (b.updated_at?.toMillis?.() || 0) - (a.updated_at?.toMillis?.() || 0)
    ));

    return res.json({ entries });
  } catch (error) {
    console.error('Personal tracker load failed:', error);
    return res.status(500).json({ error: 'Unable to load personal tracker.' });
  }
});

// ======================================================
// ACTIVITY HISTORY
// ======================================================

// The signed-in user's own history.
app.get('/api/gateway/v1/activity/history', requireAuth, async (req, res) => {
  try {
    const snapshot = await db.collection('activity_logs')
      .where('user_id', '==', req.authUser.uid)
      .get();

    const entries = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    entries.sort((a, b) => entryTime(b) - entryTime(a));

    return res.json({ entries: entries.slice(0, 300) });
  } catch (error) {
    console.error('Activity history load failed:', error);
    return res.status(500).json({ error: 'Unable to load activity history.' });
  }
});

// Administrator: all agents' history.
app.get('/api/admin/activity/history', requireAdmin, async (_req, res) => {
  try {
    const snapshot = await db.collection('activity_logs')
      .orderBy('created_at', 'desc')
      .limit(500)
      .get();

    return res.json({
      entries: snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
    });
  } catch (error) {
    console.error('Admin activity history failed:', error);
    return res.status(500).json({ error: 'Unable to load activity history.' });
  }
});

// Workspace-wide audit timeline (normalised field names for the Log History page).
app.get('/api/gateway/v1/activity/all', requireAuth, async (_req, res) => {
  try {
    const snapshot = await db.collection('activity_logs').get();

    const entries = snapshot.docs.map((item) => {
      const data = item.data();
      const timestamp = data.createdAt || data.created_at;

      return {
        id: item.id,
        actorUid: data.actorUid || data.user_id || '',
        actorName: data.actorName || data.user_name || '',
        actorEmail: data.actorEmail || '',
        action: data.action || '',
        entityType: data.entityType || '',
        residenceName: data.residenceName || data.residence_name || '',
        unitNumber: data.unitNumber || data.unit_number || '',
        contactName: data.contactName || data.contact_name || '',
        status: data.status || '',
        details: data.details || '',
        content: data.content || data.comment || '',
        method: data.method || '',
        createdAt: timestamp?.toDate
          ? timestamp.toDate().toISOString()
          : timestamp || null,
      };
    });

    entries.sort((a, b) =>
      new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    return res.json({ entries: entries.slice(0, 500) });
  } catch (error) {
    console.error('Audit Log API failed:', error);
    return res.status(500).json({ error: 'Unable to load audit history.' });
  }
});

app.listen(PORT, () => {
  console.log(`Fintelis Gateway running at http://localhost:${PORT}`);
});