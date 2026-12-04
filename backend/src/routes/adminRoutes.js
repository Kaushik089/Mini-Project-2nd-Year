const fs = require('fs');
const path = require('path');
const express = require('express');
const { pool } = require('../config/db');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { fetchMlMetrics } = require('../services/mlClient');
const { createNotification, recordHistory } = require('../services/notificationService');

const router = express.Router();
const ALLOWED_STATUSES = new Set(['Pending', 'In Progress', 'Resolved']);
const ALLOWED_PRIORITIES = new Set(['Critical', 'High', 'Medium', 'Low']);

router.use(authenticateToken, requireAdmin);

router.get('/departments', async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, name, head_name FROM departments ORDER BY id ASC');
    return res.json({ departments: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/staff', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.department_id, d.name AS department_name
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.role IN ('medical_staff', 'department_worker', 'admin')
         AND u.approval_status = 'approved'
       ORDER BY u.role ASC, u.name ASC`
    );
    return res.json({ staff: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/worker-requests', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.roll_no, u.role, u.department_id, u.approval_status, u.created_at,
              d.name AS department_name
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.role IN ('department_worker', 'medical_staff')
         AND u.approval_status IN ('pending', 'rejected')
       ORDER BY FIELD(u.approval_status, 'pending', 'rejected') ASC, u.created_at DESC`
    );
    return res.json({ requests: rows });
  } catch (err) {
    return next(err);
  }
});

router.patch('/worker-requests/:id', async (req, res, next) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    const action = String(req.body?.action || '').trim().toLowerCase();
    if (action !== 'approve' && action !== 'reject') {
      return res.status(400).json({ error: "Action must be 'approve' or 'reject'" });
    }

    const [existingRows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.department_id, u.approval_status
       FROM users u
       WHERE u.id = ? AND u.role IN ('department_worker', 'medical_staff')`,
      [userId]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Worker request not found' });
    }

    const current = existingRows[0];
    let nextDeptId = current.department_id;
    let nextRole = current.role;

    if (req.body?.department_id !== undefined && req.body.department_id !== null && req.body.department_id !== '') {
      const parsedDeptId = Number(req.body.department_id);
      if (!Number.isInteger(parsedDeptId) || parsedDeptId <= 0) {
        return res.status(400).json({ error: 'Invalid department_id' });
      }
      const [deptRows] = await pool.query('SELECT id, name FROM departments WHERE id = ? LIMIT 1', [parsedDeptId]);
      if (deptRows.length === 0) {
        return res.status(400).json({ error: 'Selected department does not exist' });
      }
      nextDeptId = deptRows[0].id;
      nextRole = deptRows[0].name === 'Medical Department' ? 'medical_staff' : 'department_worker';
    }

    const nextStatus = action === 'approve' ? 'approved' : 'rejected';
    await pool.query(
      'UPDATE users SET approval_status = ?, department_id = ?, role = ? WHERE id = ?',
      [nextStatus, nextDeptId, nextRole, userId]
    );

    const [updatedRows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.roll_no, u.role, u.department_id, u.approval_status, u.created_at,
              d.name AS department_name
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.id = ?`,
      [userId]
    );

    return res.json({ user: updatedRows[0] });
  } catch (err) {
    return next(err);
  }
});

router.get('/complaints', async (req, res, next) => {
  try {
    const conditions = [];
    const params = [];

    if (req.query.category) {
      conditions.push('COALESCE(d.name, c.predicted_category) = ?');
      params.push(String(req.query.category).trim());
    }
    if (req.query.priority) {
      conditions.push('c.predicted_priority = ?');
      params.push(String(req.query.priority).trim());
    }
    if (req.query.status) {
      conditions.push('c.status = ?');
      params.push(String(req.query.status).trim());
    }
    if (req.query.q) {
      const term = `%${String(req.query.q).trim()}%`;
      conditions.push(
        '(c.title LIKE ? OR c.description LIKE ? OR c.location LIKE ? OR u.name LIKE ? OR u.roll_no LIKE ? OR u.email LIKE ?)'
      );
      params.push(term, term, term, term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT c.*, u.name AS student_name, u.roll_no, u.email AS student_email, u.role AS reporter_role,
              d.name AS department_name, staff.name AS assigned_staff_name
       FROM complaints c
       JOIN users u ON c.user_id = u.id
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN users staff ON c.assigned_staff_id = staff.id
       ${whereClause}
       ORDER BY (c.status = 'Resolved') ASC, FIELD(c.predicted_priority, 'Critical', 'High', 'Medium', 'Low'), c.is_emergency DESC, c.created_at DESC`,
      params
    );

    return res.json({ complaints: rows });
  } catch (err) {
    return next(err);
  }
});

router.patch('/complaints/:id', async (req, res, next) => {
  try {
    const complaintId = Number(req.params.id);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }
    const [existingRows] = await pool.query(
      `SELECT c.*, d.name AS department_name, staff.name AS assigned_staff_name
       FROM complaints c
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN users staff ON c.assigned_staff_id = staff.id
       WHERE c.id = ?`,
      [complaintId]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }
    const current = existingRows[0];

    const updates = [];
    const params = [];
    const historyEvents = [];

    if (req.body.status !== undefined) {
      const status = String(req.body.status).trim();
      if (!ALLOWED_STATUSES.has(status)) {
        return res.status(400).json({ error: 'Invalid status value' });
      }
      if (status !== current.status) {
        updates.push('status = ?');
        params.push(status);
        historyEvents.push(['status_change', current.status, status, null]);
        if (status === 'Resolved') {
          updates.push('resolved_at = NOW()');
        } else if (current.status === 'Resolved') {
          updates.push('resolved_at = NULL');
        }
      }
    }

    if (req.body.priority !== undefined) {
      const priority = String(req.body.priority).trim();
      if (!ALLOWED_PRIORITIES.has(priority)) {
        return res.status(400).json({ error: 'Invalid priority value' });
      }
      if (priority !== current.predicted_priority) {
        updates.push("predicted_priority = ?, priority_source = 'staff_manual'");
        params.push(priority);
        historyEvents.push(['priority_change', current.predicted_priority, priority, 'Updated by admin']);
      }
    }

    if (req.body.department_id !== undefined) {
      const rawDept = req.body.department_id;
      const isEmptyDept = rawDept === null || rawDept === '';
      const deptId = isEmptyDept ? null : Number(rawDept);
      if (!isEmptyDept && (!Number.isInteger(deptId) || deptId <= 0)) {
        return res.status(400).json({ error: 'Invalid department ID' });
      }
      if (deptId !== current.department_id) {
        let deptLabel = 'Unassigned';
        if (deptId) {
          const [deptRows] = await pool.query('SELECT id, name FROM departments WHERE id = ? LIMIT 1', [deptId]);
          if (deptRows.length === 0) {
            return res.status(400).json({ error: 'Selected department does not exist' });
          }
          deptLabel = deptRows[0].name;
        }
        updates.push('department_id = ?');
        params.push(deptId);
        historyEvents.push([
          'department_change',
          current.department_name || 'Unassigned',
          deptLabel,
          null,
        ]);
      }
    }

    let notifyStaffAssignment = null;
    if (req.body.assigned_staff_id !== undefined) {
      const rawStaff = req.body.assigned_staff_id;
      const isEmptyStaff = rawStaff === null || rawStaff === '';
      const staffId = isEmptyStaff ? null : Number(rawStaff);
      if (!isEmptyStaff && (!Number.isInteger(staffId) || staffId <= 0)) {
        return res.status(400).json({ error: 'Invalid staff ID' });
      }
      if (staffId !== current.assigned_staff_id) {
        let staffLabel = 'Unassigned';
        if (staffId) {
          const [staffRows] = await pool.query('SELECT id, name FROM users WHERE id = ? LIMIT 1', [staffId]);
          if (staffRows.length === 0) {
            return res.status(400).json({ error: 'Selected staff member does not exist' });
          }
          staffLabel = staffRows[0].name;
        }
        updates.push('assigned_staff_id = ?');
        params.push(staffId);
        historyEvents.push([
          'staff_assigned',
          current.assigned_staff_name || null,
          staffLabel,
          null,
        ]);
        if (staffId) {
          notifyStaffAssignment = staffId;
        }
      }
    }

    if (req.body.admin_remarks !== undefined) {
      const trimmedRemarks = String(req.body.admin_remarks || '').trim();
      const remarks = trimmedRemarks || null;
      if (remarks !== (current.admin_remarks || null)) {
        updates.push('admin_remarks = ?');
        params.push(remarks);
        historyEvents.push(['remarks_updated', current.admin_remarks, remarks, null]);
      }
    }

    if (req.body.treatment_details !== undefined) {
      const trimmedTreatment = String(req.body.treatment_details || '').trim();
      const treatment = trimmedTreatment || null;
      if (treatment !== (current.treatment_details || null)) {
        updates.push('treatment_details = ?');
        params.push(treatment);
        historyEvents.push(['treatment_updated', current.treatment_details, treatment, null]);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields changed' });
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      params.push(complaintId);
      await conn.query(`UPDATE complaints SET ${updates.join(', ')} WHERE id = ?`, params);

      for (const [actionType, oldVal, newVal, notes] of historyEvents) {
        await recordHistory(complaintId, req.user.id, actionType, oldVal, newVal, notes, conn);
      }

      if (notifyStaffAssignment) {
        await createNotification(
          notifyStaffAssignment,
          complaintId,
          `Assigned complaint: ${current.title}`,
          `Admin assigned complaint #${complaintId} to you.`,
          current.predicted_priority === 'Critical' ? 'critical' : 'info',
          conn
        );
      }

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    const [rows] = await pool.query(
      `SELECT c.*, u.name AS student_name, u.roll_no, u.email AS student_email, u.role AS reporter_role,
              d.name AS department_name, staff.name AS assigned_staff_name
       FROM complaints c
       JOIN users u ON c.user_id = u.id
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN users staff ON c.assigned_staff_id = staff.id
       WHERE c.id = ?`,
      [complaintId]
    );

    return res.json({ complaint: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.get('/analytics', async (_req, res, next) => {
  try {
    const [[summary]] = await pool.query(`
      SELECT
        COUNT(*) AS total,
        SUM(status = 'Pending') AS pending,
        SUM(status = 'In Progress') AS in_progress,
        SUM(status = 'Resolved') AS resolved,
        SUM(predicted_priority = 'Critical') AS critical_priority,
        SUM(predicted_priority = 'High') AS high_priority_count
      FROM complaints
    `);

    const [byCategory] = await pool.query(`
      SELECT COALESCE(d.name, c.predicted_category) AS category, COUNT(*) AS count
      FROM complaints c
      LEFT JOIN departments d ON c.department_id = d.id
      GROUP BY COALESCE(d.name, c.predicted_category)
      ORDER BY count DESC
    `);

    const [byPriority] = await pool.query(`
      SELECT predicted_priority AS priority, COUNT(*) AS count
      FROM complaints
      GROUP BY predicted_priority
      ORDER BY FIELD(predicted_priority, 'Critical', 'High', 'Medium', 'Low')
    `);

    return res.json({
      summary: {
        total: Number(summary.total || 0),
        pending: Number(summary.pending || 0),
        in_progress: Number(summary.in_progress || 0),
        resolved: Number(summary.resolved || 0),
        critical_priority: Number(summary.critical_priority || 0),
        high_priority: Number(summary.high_priority_count || 0),
      },
      by_category: byCategory.map((r) => ({ category: r.category, count: Number(r.count) })),
      by_priority: byPriority.map((r) => ({ priority: r.priority, count: Number(r.count) })),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/medical-monitoring', async (_req, res, next) => {
  try {
    const [complaints] = await pool.query(`
      SELECT c.*, u.name AS student_name, u.roll_no, u.email AS student_email, u.role AS reporter_role,
             d.name AS department_name, staff.name AS assigned_staff_name,
             TIMESTAMPDIFF(MINUTE, c.created_at, COALESCE(c.resolved_at, NOW())) AS elapsed_minutes
      FROM complaints c
      JOIN users u ON c.user_id = u.id
      JOIN departments d ON c.department_id = d.id
      LEFT JOIN users staff ON c.assigned_staff_id = staff.id
      WHERE d.name = 'Medical Department'
      ORDER BY (c.status = 'Resolved') ASC, FIELD(c.predicted_priority, 'Critical', 'High', 'Medium', 'Low'), c.is_emergency DESC, c.created_at DESC
    `);

    const [[medSummary]] = await pool.query(`
      SELECT
        COUNT(*) AS total,
        SUM(c.predicted_priority = 'Critical') AS critical_count,
        SUM(c.predicted_priority = 'High') AS high_count,
        SUM(c.predicted_priority = 'Critical' AND c.status <> 'Resolved') AS unresolved_emergencies,
        SUM(c.status = 'Resolved') AS resolved_count,
        AVG(CASE WHEN c.resolved_at IS NOT NULL THEN TIMESTAMPDIFF(MINUTE, c.created_at, c.resolved_at) END) AS avg_resolution_minutes
      FROM complaints c
      JOIN departments d ON c.department_id = d.id
      WHERE d.name = 'Medical Department'
    `);

    const [priorityChanges] = await pool.query(`
      SELECT h.*, c.title AS complaint_title, u.name AS changed_by_name
      FROM complaint_history h
      JOIN complaints c ON h.complaint_id = c.id
      JOIN departments d ON c.department_id = d.id
      LEFT JOIN users u ON h.changed_by = u.id
      WHERE d.name = 'Medical Department' AND h.action_type = 'priority_change'
      ORDER BY h.created_at DESC
      LIMIT 20
    `);

    return res.json({
      summary: {
        total: Number(medSummary.total || 0),
        critical_count: Number(medSummary.critical_count || 0),
        high_count: Number(medSummary.high_count || 0),
        unresolved_emergencies: Number(medSummary.unresolved_emergencies || 0),
        resolved_count: Number(medSummary.resolved_count || 0),
        avg_resolution_minutes: medSummary.avg_resolution_minutes !== null
          ? Math.round(Number(medSummary.avg_resolution_minutes))
          : null,
      },
      complaints,
      priority_changes: priorityChanges,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/ai-metrics', async (_req, res, next) => {
  try {
    let modelMetrics = await fetchMlMetrics();
    if (!modelMetrics) {
      const localPath = path.join(__dirname, '..', '..', '..', 'ml-service', 'metrics.json');
      if (fs.existsSync(localPath)) {
        modelMetrics = JSON.parse(fs.readFileSync(localPath, 'utf-8'));
      }
    }

    const [[agreement]] = await pool.query(`
      SELECT
        COUNT(*) AS total_submitted,
        SUM(user_corrected_department = 0) AS ai_accepted,
        SUM(user_corrected_department = 1) AS user_corrected,
        SUM(classification_source = 'fallback') AS fallback_used
      FROM complaints
    `);

    const [deptDistribution] = await pool.query(`
      SELECT c.predicted_category AS predicted_department,
             COUNT(*) AS total,
             SUM(c.user_corrected_department = 0) AS accepted_count,
             SUM(c.user_corrected_department = 1) AS corrected_count,
             ROUND(AVG(c.category_confidence), 4) AS avg_confidence
      FROM complaints c
      GROUP BY c.predicted_category
      ORDER BY total DESC
    `);

    return res.json({
      model_metrics: modelMetrics,
      live_classification: {
        total_submitted: Number(agreement.total_submitted || 0),
        ai_accepted: Number(agreement.ai_accepted || 0),
        user_corrected: Number(agreement.user_corrected || 0),
        fallback_used: Number(agreement.fallback_used || 0),
        department_breakdown: deptDistribution.map((r) => ({
          department: r.predicted_department,
          total: Number(r.total),
          accepted_count: Number(r.accepted_count),
          corrected_count: Number(r.corrected_count),
          avg_confidence: r.avg_confidence !== null ? Number(r.avg_confidence) : null,
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
