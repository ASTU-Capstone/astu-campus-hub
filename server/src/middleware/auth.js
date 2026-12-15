import { getDb } from '../db/database.js';
import { verifyToken } from '../utils/auth.js';

async function extractUserFromHeader(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload || !payload.sub) return null;

  const db = getDb();
  const user = await db.get(
    `SELECT u.id, u.university_id, u.full_name, u.email, u.role, u.department_id, u.is_active,
            d.name AS department_name, d.code AS department_code
     FROM users u
     LEFT JOIN departments d ON u.department_id = d.id
     WHERE u.id = ?`,
    [payload.sub]
  );

  if (!user || !user.is_active) return null;
  return user;
}

export async function authenticate(req, res, next) {
  try {
    const user = await extractUserFromHeader(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required or session expired.' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req, res, next) {
  try {
    req.user = await extractUserFromHeader(req);
    next();
  } catch (err) {
    next(err);
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}
