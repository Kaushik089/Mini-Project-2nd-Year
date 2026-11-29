const jwt = require('jsonwebtoken');

/**
 * Verifies the Bearer JWT token and attaches user payload to req.user.
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication token is required' });
  }

  try {
    const secret = process.env.JWT_SECRET || 'dev_fallback_secret';
    req.user = jwt.verify(token, secret);
    return next();
  } catch (_err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

/**
 * Restricts route access to users with the admin role.
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  return next();
}

module.exports = { authenticateToken, requireAdmin };
