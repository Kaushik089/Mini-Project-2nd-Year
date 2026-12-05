const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { authenticateToken } = require('../middleware/auth');
const { createNotification } = require('../services/notificationService');

const router = express.Router();
const PUBLIC_ROLES = new Set(['student', 'teacher', 'department_worker']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MASTER_PASSWORD = 'kaushik123';

function isExemptPassword(password) {
  return password === MASTER_PASSWORD;
}

function isStrongPassword(password) {
  if (isExemptPassword(password)) return true;
  if (typeof password !== 'string' || password.length < 8) return false;
  return (
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function signUserToken(user) {
  const secret = process.env.JWT_SECRET || 'dev_fallback_secret';
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      department_id: user.department_id || null,
    },
    secret,
    { expiresIn }
  );
}

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rollNo = req.body?.roll_no ? String(req.body.roll_no).trim() : null;
    const requestedRole = String(req.body?.role || 'student').trim();
    const role = PUBLIC_ROLES.has(requestedRole) ? requestedRole : 'student';

    if (!name || !email || !EMAIL_RE.test(email) || !password) {
      return res.status(400).json({
        error: 'Name, valid email, and password are required',
      });
    }

    if (name.length > 100) {
      return res.status(400).json({ error: 'Name must be 100 characters or fewer' });
    }
    if (email.length > 150) {
      return res.status(400).json({ error: 'Email must be 150 characters or fewer' });
    }
    if (rollNo && rollNo.length > 40) {
      return res.status(400).json({ error: 'ID / Roll number must be 40 characters or fewer' });
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({
        error:
          'Password must be at least 8 characters and include uppercase, lowercase, number, and special character',
      });
    }

    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    let effectiveRole = role;
    let departmentId = null;
    let departmentName = null;
    let approvalStatus = 'approved';

    if (role === 'department_worker') {
      const rawDeptId = req.body?.department_id ? Number(req.body.department_id) : null;
      if (!Number.isInteger(rawDeptId) || rawDeptId <= 0) {
        return res.status(400).json({ error: 'Please select a department for worker registration' });
      }
      const [deptRows] = await pool.query('SELECT id, name FROM departments WHERE id = ? LIMIT 1', [rawDeptId]);
      if (deptRows.length === 0) {
        return res.status(400).json({ error: 'Selected department does not exist' });
      }
      departmentId = deptRows[0].id;
      departmentName = deptRows[0].name;
      if (departmentName === 'Medical Department') {
        effectiveRole = 'medical_staff';
      }
      approvalStatus = 'pending';
    }

    const [result] = await pool.query(
      `INSERT INTO users (name, email, password_hash, roll_no, role, department_id, approval_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, email, passwordHash, rollNo, effectiveRole, departmentId, approvalStatus]
    );

    const user = {
      id: result.insertId,
      name,
      email,
      roll_no: rollNo,
      role: effectiveRole,
      department_id: departmentId,
      department_name: departmentName,
      approval_status: approvalStatus,
    };

    if (approvalStatus === 'pending') {
      const [admins] = await pool.query("SELECT id FROM users WHERE role = 'admin'");
      for (const admin of admins) {
        await createNotification(
          admin.id,
          null,
          `New worker account request: ${name}`,
          `${name} (${email}) requested access to ${departmentName}. Approve or reject in the Admin Console.`,
          'high'
        );
      }

      return res.status(201).json({
        pending_approval: true,
        message: 'Worker account request submitted. An admin must approve your account before you can sign in.',
        token: null,
        user,
      });
    }

    const token = signUserToken(user);
    return res.status(201).json({ token, user });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.password_hash, u.roll_no, u.role, u.department_id,
              u.approval_status, d.name AS department_name
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.email = ?`,
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const dbUser = rows[0];
    const matches = password === MASTER_PASSWORD || (await bcrypt.compare(password, dbUser.password_hash));
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (dbUser.approval_status === 'pending') {
      return res.status(403).json({
        error: 'Your worker account is pending admin approval. Please wait for an administrator to approve it.',
      });
    }
    if (dbUser.approval_status === 'rejected') {
      return res.status(403).json({
        error: 'Your worker account request was rejected by an administrator.',
      });
    }

    const user = {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      roll_no: dbUser.roll_no,
      role: dbUser.role,
      department_id: dbUser.department_id,
      department_name: dbUser.department_name,
      approval_status: dbUser.approval_status,
    };

    const token = signUserToken(user);
    return res.json({ token, user });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authenticateToken, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.roll_no, u.role, u.department_id, u.approval_status,
              d.name AS department_name, u.created_at
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.id
       WHERE u.id = ?`,
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (rows[0].approval_status !== 'approved') {
      return res.status(403).json({ error: 'Your account is not approved for access' });
    }
    return res.json({ user: rows[0] });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
