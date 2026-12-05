const express = require('express');
const { pool } = require('../config/db');
const { authenticateToken } = require('../middleware/auth');
const { uploadPhoto, removeUploadedFile } = require('../middleware/upload');
const { predictComplaint } = require('../services/mlClient');
const { createNotification, notifyOnComplaintCreated, recordHistory } = require('../services/notificationService');

const router = express.Router();
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'not', 'are', 'was', 'has', 'have', 'been', 'near',
  'from', 'this', 'that', 'very', 'some', 'there', 'here', 'room', 'floor',
  'working', 'work', 'issue', 'issues', 'problem', 'problems', 'broken', 'stuck',
  'down', 'stopped', 'damaged', 'needs', 'need', 'please', 'urgent', 'help',
  'campus', 'block', 'wing', 'hostel', 'academic', 'college', 'main',
]);

function extractMatchTokens(text) {
  const normalized = String(text || '')
    .toLowerCase()
    .replace(/\bwi[\s-]?fi\b/g, 'wifi')
    .replace(/[^a-z0-9\s]/g, ' ');
  return Array.from(
    new Set(
      normalized
        .split(/\s+/)
        .filter((tok) => (tok.length >= 3 || tok === 'ac') && !STOP_WORDS.has(tok))
    )
  );
}

router.get('/departments', async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, name, head_name FROM departments ORDER BY id ASC');
    return res.json({ departments: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/preview', authenticateToken, async (req, res, next) => {
  try {
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const location = String(req.body?.location || '').trim();
    const isEmergency = Boolean(req.body?.is_emergency);

    if (!title) {
      return res.status(400).json({ error: 'Title is required for AI prediction preview' });
    }

    const prediction = await predictComplaint(title, description, isEmergency, location);
    const [deptRows] = await pool.query('SELECT id, name FROM departments WHERE name = ? LIMIT 1', [
      prediction.department,
    ]);

    return res.json({
      prediction: {
        ...prediction,
        department_id: deptRows[0]?.id || null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', authenticateToken, uploadPhoto.single('photo'), async (req, res, next) => {
  try {
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const location = req.body?.location ? String(req.body.location).trim() : null;
    const isEmergency = req.body?.is_emergency === 'true' || req.body?.is_emergency === true;
    const rawDeptId = req.body?.department_id ? Number(req.body.department_id) : null;
    const manualDeptId = Number.isInteger(rawDeptId) && rawDeptId > 0 ? rawDeptId : null;

    if (!title || !description) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'Title and description are required' });
    }
    if (title.length > 180) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'Complaint title must be 180 characters or fewer' });
    }
    if (location && location.length > 150) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'Location must be 150 characters or fewer' });
    }

    const prediction = await predictComplaint(title, description, isEmergency, location || '');
    const predictedDeptName = prediction.department || prediction.category;

    const [predDeptRows] = await pool.query('SELECT id, name FROM departments WHERE name = ? LIMIT 1', [
      predictedDeptName,
    ]);
    let assignedDept = predDeptRows[0] || null;
    let userCorrectedDept = 0;
    let classificationSource = prediction.classification_source || 'ml';

    if (manualDeptId) {
      const [manualRows] = await pool.query('SELECT id, name FROM departments WHERE id = ? LIMIT 1', [
        manualDeptId,
      ]);
      if (manualRows.length > 0 && (!assignedDept || manualRows[0].id !== assignedDept.id)) {
        assignedDept = manualRows[0];
        userCorrectedDept = 1;
        classificationSource = isEmergency ? 'user_emergency' : 'user_selected';
      }
    }

    // If user flagged emergency explicitly, ensure Medical Department + Critical priority
    let finalPriority = prediction.priority || 'Medium';
    let finalPrioritySource = prediction.priority_source || 'ml';
    if (isEmergency) {
      const [medRows] = await pool.query(
        "SELECT id, name FROM departments WHERE name = 'Medical Department' LIMIT 1"
      );
      if (medRows.length > 0) {
        assignedDept = medRows[0];
        userCorrectedDept = 0;
      }
      classificationSource = 'user_emergency';
      finalPriority = 'Critical';
      finalPrioritySource = 'user_emergency';
    }

    const photoPath = req.file ? `/uploads/${req.file.filename}` : null;

    let assignedStaff = null;
    if (assignedDept?.id) {
      const [staffRows] = await pool.query(
        `SELECT u.id, u.name
         FROM users u
         LEFT JOIN complaints c ON c.assigned_staff_id = u.id AND c.status <> 'Resolved'
         WHERE u.department_id = ? AND u.role IN ('department_worker', 'medical_staff')
           AND u.approval_status = 'approved'
         GROUP BY u.id, u.name
         ORDER BY COUNT(c.id) ASC, u.id ASC
         LIMIT 1`,
        [assignedDept.id]
      );
      assignedStaff = staffRows[0] || null;
    }

    const conn = await pool.getConnection();
    let createdComplaint;
    try {
      await conn.beginTransaction();
      const [result] = await conn.query(
        `INSERT INTO complaints (
          user_id, department_id, assigned_staff_id, title, description, location, photo_path,
          predicted_category, category_confidence, classification_source,
          user_corrected_department, is_emergency, predicted_priority,
          priority_confidence, priority_source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          assignedDept ? assignedDept.id : null,
          assignedStaff ? assignedStaff.id : null,
          title,
          description,
          location,
          photoPath,
          predictedDeptName,
          prediction.category_confidence ?? null,
          classificationSource,
          userCorrectedDept,
          isEmergency ? 1 : 0,
          finalPriority,
          prediction.priority_confidence ?? null,
          finalPrioritySource,
        ]
      );

      const [rows] = await conn.query(
        `SELECT c.*, d.name AS department_name, staff.name AS assigned_staff_name
         FROM complaints c
         LEFT JOIN departments d ON c.department_id = d.id
         LEFT JOIN users staff ON c.assigned_staff_id = staff.id
         WHERE c.id = ?`,
        [result.insertId]
      );
      createdComplaint = rows[0];

      await recordHistory(
        createdComplaint.id,
        req.user.id,
        'created',
        null,
        `${createdComplaint.department_name || predictedDeptName} (${finalPriority})`,
        userCorrectedDept
          ? `AI suggested ${predictedDeptName}; user selected ${createdComplaint.department_name}`
          : `Classified via ${finalPrioritySource}`,
        conn
      );

      if (assignedStaff) {
        await recordHistory(
          createdComplaint.id,
          null,
          'staff_assigned',
          null,
          assignedStaff.name,
          `Auto-assigned to ${createdComplaint.department_name || predictedDeptName} staff`,
          conn
        );
      }

      const isCriticalMedical =
        (createdComplaint.department_name === 'Medical Department' || predictedDeptName === 'Medical Department') &&
        (finalPriority === 'Critical' || isEmergency);

      await notifyOnComplaintCreated({
        complaint: createdComplaint,
        departmentId: assignedDept ? assignedDept.id : null,
        isCriticalMedical,
        db: conn,
      });

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    return res.status(201).json({ complaint: createdComplaint });
  } catch (err) {
    removeUploadedFile(req.file);
    return next(err);
  }
});

router.get('/my', authenticateToken, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*, d.name AS department_name, staff.name AS assigned_staff_name
       FROM complaints c
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN users staff ON c.assigned_staff_id = staff.id
       WHERE c.user_id = ?
       ORDER BY (c.status = 'Resolved') ASC, FIELD(c.predicted_priority, 'Critical', 'High', 'Medium', 'Low'), c.created_at DESC`,
      [req.user.id]
    );
    return res.json({ complaints: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/similar', authenticateToken, async (req, res, next) => {
  try {
    const title = String(req.query.title || '').trim();
    const locationQuery = String(req.query.location || '').trim().toLowerCase();
    const rawDeptId = req.query.department_id ? Number(req.query.department_id) : null;
    const deptId = Number.isInteger(rawDeptId) && rawDeptId > 0 ? rawDeptId : null;

    if (title.length < 3) {
      return res.json({ matches: [] });
    }

    const tokens = extractMatchTokens(title);
    const titleLower = title.toLowerCase();
    const locationBase = locationQuery.split(',')[0].trim();

    const [activeRows] = await pool.query(
      `SELECT c.id, c.user_id, c.department_id, c.title, c.description, c.location,
              c.status, c.predicted_priority, c.upvotes_count, c.created_at,
              d.name AS department_name,
              EXISTS(
                SELECT 1 FROM complaint_upvotes cu
                WHERE cu.complaint_id = c.id AND cu.user_id = ?
              ) AS has_upvoted
       FROM complaints c
       LEFT JOIN departments d ON c.department_id = d.id
       WHERE c.status <> 'Resolved'
       ORDER BY c.created_at DESC
       LIMIT 150`,
      [req.user.id]
    );

    const scored = [];
    for (const row of activeRows) {
      const titleTokens = new Set(extractMatchTokens(row.title || ''));
      const hay = `${row.title || ''} ${row.description || ''}`;
      const rowTokens = new Set(extractMatchTokens(hay));
      let shared = 0;
      let titleHits = 0;
      for (const tok of tokens) {
        if (rowTokens.has(tok)) {
          shared += 1;
        }
        if (titleTokens.has(tok)) {
          titleHits += 1;
        }
      }

      const rowLoc = (row.location || '').toLowerCase();
      const locationMatch = Boolean(locationBase && rowLoc && rowLoc.includes(locationBase));
      const deptMatch = Boolean(deptId && row.department_id === deptId);
      const phraseMatch = titleLower.length >= 4 && (row.title || '').toLowerCase().includes(titleLower);

      const qualifies =
        shared >= 2 ||
        (shared >= 1 && (locationMatch || deptMatch)) ||
        (tokens.length === 1 && titleHits >= 1) ||
        (phraseMatch && shared >= 1);

      if (!qualifies) continue;

      const score = shared * 2 + (locationMatch ? 3 : 0) + (deptMatch ? 1.5 : 0) + (phraseMatch ? 2 : 0);
      scored.push({
        id: row.id,
        title: row.title,
        description: row.description,
        location: row.location,
        status: row.status,
        predicted_priority: row.predicted_priority,
        department_name: row.department_name,
        upvotes_count: Number(row.upvotes_count || 1),
        created_at: row.created_at,
        user_has_upvoted: Boolean(row.user_id === req.user.id || row.has_upvoted),
        _score: score,
      });
    }

    scored.sort((a, b) => b._score - a._score || b.upvotes_count - a.upvotes_count);
    const matches = scored.slice(0, 3).map(({ _score, ...rest }) => rest);
    return res.json({ matches });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/upvote', authenticateToken, async (req, res, next) => {
  let conn;
  try {
    const complaintId = Number(req.params.id);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.query(
      `SELECT id, user_id, title, status, department_id, assigned_staff_id, predicted_priority, upvotes_count
       FROM complaints
       WHERE id = ?
       FOR UPDATE`,
      [complaintId]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Complaint not found' });
    }

    const comp = rows[0];
    if (comp.status === 'Resolved') {
      await conn.rollback();
      return res.status(400).json({ error: 'This complaint is already resolved' });
    }
    if (comp.user_id === req.user.id) {
      await conn.rollback();
      return res.status(400).json({ error: 'You already reported this issue' });
    }

    try {
      await conn.query('INSERT INTO complaint_upvotes (complaint_id, user_id) VALUES (?, ?)', [
        complaintId,
        req.user.id,
      ]);
    } catch (dupErr) {
      if (dupErr.code === 'ER_DUP_ENTRY') {
        await conn.rollback();
        return res.status(409).json({ error: 'You already marked Me Too on this complaint' });
      }
      throw dupErr;
    }

    const prevCount = Number(comp.upvotes_count || 1);
    const nextCount = prevCount + 1;

    let nextPriority = comp.predicted_priority;
    if (nextCount >= 5 && (comp.predicted_priority === 'Low' || comp.predicted_priority === 'Medium')) {
      nextPriority = 'High';
    } else if (nextCount >= 3 && comp.predicted_priority === 'Low') {
      nextPriority = 'Medium';
    }

    const escalated = nextPriority !== comp.predicted_priority;
    await conn.query(
      `UPDATE complaints
       SET upvotes_count = ?,
           predicted_priority = ?,
           priority_source = CASE WHEN ? THEN 'rule_override' ELSE priority_source END
       WHERE id = ?`,
      [nextCount, nextPriority, escalated ? 1 : 0, complaintId]
    );

    await recordHistory(
      complaintId,
      req.user.id,
      'me_too_upvote',
      String(prevCount),
      String(nextCount),
      `${req.user.name} confirmed being affected by this issue`,
      conn
    );

    if (escalated) {
      await recordHistory(
        complaintId,
        null,
        'priority_change',
        comp.predicted_priority,
        nextPriority,
        `Auto-escalated after ${nextCount} affected users`,
        conn
      );
      if (comp.assigned_staff_id) {
        await createNotification(
          comp.assigned_staff_id,
          complaintId,
          `Priority escalated to ${nextPriority}: ${comp.title}`,
          `${nextCount} users reported being affected by complaint #${complaintId}.`,
          nextPriority === 'High' ? 'high' : 'info',
          conn
        );
      }
    }

    await conn.commit();
    return res.json({
      upvotes_count: nextCount,
      predicted_priority: nextPriority,
      escalated,
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

router.get('/:id/history', authenticateToken, async (req, res, next) => {
  try {
    const complaintId = Number(req.params.id);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }
    const [compRows] = await pool.query(
      `SELECT c.user_id, c.department_id, d.name AS department_name
       FROM complaints c
       LEFT JOIN departments d ON c.department_id = d.id
       WHERE c.id = ?`,
      [complaintId]
    );
    if (compRows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    const comp = compRows[0];
    const allowed =
      req.user.role === 'admin' ||
      comp.user_id === req.user.id ||
      (req.user.role === 'medical_staff' && comp.department_name === 'Medical Department') ||
      (req.user.role === 'department_worker' &&
        req.user.department_id != null &&
        comp.department_id === req.user.department_id);

    if (!allowed) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const [history] = await pool.query(
      `SELECT h.*, u.name AS changed_by_name, u.role AS changed_by_role
       FROM complaint_history h
       LEFT JOIN users u ON h.changed_by = u.id
       WHERE h.complaint_id = ?
       ORDER BY h.created_at DESC, h.id DESC`,
      [complaintId]
    );

    return res.json({ history });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const complaintId = Number(req.params.id);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }
    const [rows] = await pool.query(
      `SELECT c.*, d.name AS department_name, staff.name AS assigned_staff_name
       FROM complaints c
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN users staff ON c.assigned_staff_id = staff.id
       WHERE c.id = ?`,
      [complaintId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    const comp = rows[0];
    const allowed =
      req.user.role === 'admin' ||
      comp.user_id === req.user.id ||
      (req.user.role === 'medical_staff' && comp.department_name === 'Medical Department') ||
      (req.user.role === 'department_worker' &&
        req.user.department_id != null &&
        comp.department_id === req.user.department_id);

    if (!allowed) {
      return res.status(403).json({ error: 'Access denied' });
    }

    return res.json({ complaint: comp });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
