const express = require('express');
const { pool } = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { uploadAttachment, removeUploadedFile } = require('../middleware/upload');
const { createNotification, recordHistory } = require('../services/notificationService');

const router = express.Router();
const ALLOWED_STATUSES = new Set(['Pending', 'In Progress', 'Resolved']);
const ALLOWED_PRIORITIES = new Set(['Critical', 'High', 'Medium', 'Low']);

router.use(authenticateToken, requireRoles('medical_staff', 'department_worker', 'admin'));

router.get('/complaints', async (req, res, next) => {
  try {
    const conditions = [];
    const params = [];

    if (req.user.role === 'medical_staff') {
      conditions.push("d.name = 'Medical Department'");
    } else if (req.user.role === 'department_worker') {
      if (!req.user.department_id) {
        return res.json({ complaints: [] });
      }
      conditions.push('c.department_id = ?');
      params.push(req.user.department_id);
    } else if (req.query.scope === 'medical') {
      conditions.push("d.name = 'Medical Department'");
    } else if (req.query.department_id) {
      const deptId = Number(req.query.department_id);
      if (!Number.isInteger(deptId) || deptId <= 0) {
        return res.status(400).json({ error: 'Invalid department_id' });
      }
      conditions.push('c.department_id = ?');
      params.push(deptId);
    }

    if (req.query.priority) {
      conditions.push('c.predicted_priority = ?');
      params.push(String(req.query.priority).trim());
    }
    if (req.query.status) {
      conditions.push('c.status = ?');
      params.push(String(req.query.status).trim());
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

router.patch('/complaints/:id', uploadAttachment.single('attachment'), async (req, res, next) => {
  try {
    const complaintId = Number(req.params.id);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }
    const [existingRows] = await pool.query(
      `SELECT c.*, d.name AS department_name
       FROM complaints c
       LEFT JOIN departments d ON c.department_id = d.id
       WHERE c.id = ?`,
      [complaintId]
    );
    if (existingRows.length === 0) {
      removeUploadedFile(req.file);
      return res.status(404).json({ error: 'Complaint not found' });
    }
    const current = existingRows[0];

    if (req.user.role === 'medical_staff' && current.department_name !== 'Medical Department') {
      removeUploadedFile(req.file);
      return res.status(403).json({ error: 'Medical staff can only update medical complaints' });
    }
    if (req.user.role === 'department_worker' && current.department_id !== req.user.department_id) {
      removeUploadedFile(req.file);
      return res.status(403).json({ error: 'You can only update complaints assigned to your department' });
    }

    const updates = [];
    const params = [];
    const historyEvents = [];

    if (req.body.status !== undefined) {
      const status = String(req.body.status).trim();
      if (!ALLOWED_STATUSES.has(status)) {
        removeUploadedFile(req.file);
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
      const nextPriority = String(req.body.priority).trim();
      if (!ALLOWED_PRIORITIES.has(nextPriority)) {
        removeUploadedFile(req.file);
        return res.status(400).json({ error: 'Invalid priority value' });
      }
      if (nextPriority !== current.predicted_priority) {
        updates.push("predicted_priority = ?, priority_source = 'staff_manual'");
        params.push(nextPriority);
        historyEvents.push([
          'priority_change',
          current.predicted_priority,
          nextPriority,
          req.body.priority_reason ? String(req.body.priority_reason).trim() : 'Manually updated by staff',
        ]);
      }
    }

    if (req.body.admin_remarks !== undefined) {
      const remarks = String(req.body.admin_remarks || '').trim();
      if (remarks !== (current.admin_remarks || '')) {
        updates.push('admin_remarks = ?');
        params.push(remarks || null);
        historyEvents.push(['remarks_updated', current.admin_remarks, remarks, null]);
      }
    }

    if (req.body.treatment_details !== undefined) {
      const treatment = String(req.body.treatment_details || '').trim();
      if (treatment !== (current.treatment_details || '')) {
        updates.push('treatment_details = ?');
        params.push(treatment || null);
        historyEvents.push(['treatment_updated', current.treatment_details, treatment, null]);
      }
    }

    if (req.file) {
      const attachmentPath = `/uploads/${req.file.filename}`;
      updates.push('resolution_attachment_path = ?');
      params.push(attachmentPath);
      historyEvents.push(['attachment_uploaded', current.resolution_attachment_path, attachmentPath, null]);
    }

    // Auto-assign the acting staff member if not yet assigned
    if (!current.assigned_staff_id) {
      updates.push('assigned_staff_id = ?');
      params.push(req.user.id);
      historyEvents.push(['staff_assigned', null, req.user.name, null]);
    }

    if (updates.length === 0) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'No changes detected' });
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      params.push(complaintId);
      await conn.query(`UPDATE complaints SET ${updates.join(', ')} WHERE id = ?`, params);

      for (const [actionType, oldVal, newVal, notes] of historyEvents) {
        await recordHistory(complaintId, req.user.id, actionType, oldVal, newVal, notes, conn);
      }

      await createNotification(
        current.user_id,
        complaintId,
        `Update on "${current.title}"`,
        `Updated by ${req.user.name} (${current.department_name || 'Staff'})`,
        'info',
        conn
      );
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    const [updatedRows] = await pool.query(
      `SELECT c.*, u.name AS student_name, u.roll_no, u.email AS student_email, u.role AS reporter_role,
              d.name AS department_name, staff.name AS assigned_staff_name
       FROM complaints c
       JOIN users u ON c.user_id = u.id
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN users staff ON c.assigned_staff_id = staff.id
       WHERE c.id = ?`,
      [complaintId]
    );

    return res.json({ complaint: updatedRows[0] });
  } catch (err) {
    removeUploadedFile(req.file);
    return next(err);
  }
});

module.exports = router;
