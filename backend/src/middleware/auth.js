const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

async function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication token is required' });
  }

  let decoded;
  try {
    const secret = process.env.JWT_SECRET || 'dev_fallback_secret';
    decoded = jwt.verify(token, secret);
  } catch (_err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, email, role, name, department_id, approval_status FROM users WHERE id = ? LIMIT 1',
      [decoded.id]
    );
    if (rows.length === 0) {
      return res.status(401).json({ error: 'User account no longer exists' });
    }
    const dbUser = rows[0];
    if (dbUser.approval_status && dbUser.approval_status !== 'approved') {
      return res.status(403).json({ error: 'Account access is not currently approved' });
    }
    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      name: dbUser.name,
      department_id: dbUser.department_id || null,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  return next();
}

function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission for this dashboard' });
    }
    return next();
  };
}

module.exports = { authenticateToken, requireAdmin, requireRoles };
