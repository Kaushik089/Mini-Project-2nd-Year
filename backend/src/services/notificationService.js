const { pool } = require('../config/db');

function clipText(val, maxLen) {
  if (val === null || val === undefined) return null;
  const str = String(val);
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 3)}...`;
}

async function recordHistory(
  complaintId,
  changedBy,
  actionType,
  oldValue,
  newValue,
  notes = null,
  db = pool
) {
  await db.query(
    `INSERT INTO complaint_history (complaint_id, changed_by, action_type, old_value, new_value, notes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      complaintId,
      changedBy || null,
      clipText(actionType, 40),
      clipText(oldValue, 255),
      clipText(newValue, 255),
      clipText(notes, 255),
    ]
  );
}

async function createNotification(
  userId,
  complaintId,
  title,
  message,
  severity = 'info',
  db = pool
) {
  await db.query(
    `INSERT INTO notifications (user_id, complaint_id, title, message, severity)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, complaintId || null, clipText(title, 180), String(message || ''), severity]
  );
}

async function notifyOnComplaintCreated({ complaint, departmentId, isCriticalMedical, db = pool }) {
  const notifiedUserIds = new Set();

  if (departmentId) {
    const [workers] = await db.query(
      `SELECT id FROM users
       WHERE department_id = ? AND role IN ('department_worker', 'medical_staff')
         AND approval_status = 'approved'`,
      [departmentId]
    );
    for (const worker of workers) {
      notifiedUserIds.add(worker.id);
    }
  }

  if (isCriticalMedical) {
    const [urgentRecipients] = await db.query(
      `SELECT id FROM users WHERE role IN ('medical_staff', 'admin')`
    );
    for (const recipient of urgentRecipients) {
      notifiedUserIds.add(recipient.id);
    }
  }

  const severity = isCriticalMedical
    ? 'critical'
    : complaint.predicted_priority === 'High'
    ? 'high'
    : 'info';

  const notifTitle = isCriticalMedical
    ? `CRITICAL MEDICAL ALERT: ${complaint.title}`
    : `New ${complaint.predicted_priority} complaint (${complaint.department_name || complaint.predicted_category})`;

  const notifMessage = isCriticalMedical
    ? `Immediate medical attention requested at ${complaint.location || 'campus'}: ${complaint.description.slice(0, 140)}`
    : `Assigned to ${complaint.department_name || complaint.predicted_category}: ${complaint.title}`;

  for (const uid of notifiedUserIds) {
    if (uid !== complaint.user_id) {
      await createNotification(uid, complaint.id, notifTitle, notifMessage, severity, db);
    }
  }
}

module.exports = { recordHistory, createNotification, notifyOnComplaintCreated };
