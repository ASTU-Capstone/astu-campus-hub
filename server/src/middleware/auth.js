import { getDb } from '../db/database.js';
import { verifyToken } from '../utils/auth.js';

import { sessionHash } from '../services/sessions.js';

async function extractUser(req) {
  const db = getDb();
  const header = req.headers.authorization;
  let id;
  if (header) {
    if (!header.startsWith('Bearer ')) return null;
    const payload = verifyToken(header.slice(7).trim());
    if (!payload?.sub) return null;
    id = payload.sub;
    req.expiresAt = payload.exp * 1000;
  } else {
    const hash = sessionHash(req);
    if (!hash) return null;
    const session = await db.get(
      'SELECT user_id, expires_at FROM browser_sessions WHERE session_hash = ? AND expires_at > ?',
      [hash, Date.now()]
    );
    if (!session) return null;
    id = session.user_id;
    req.expiresAt = Number(session.expires_at);
  }
  const user = await db.get(
    `SELECT u.id, u.university_id, u.full_name, u.email, u.role, u.department_id, u.is_active,
            d.name AS department_name, d.code AS department_code
     FROM users u
     LEFT JOIN departments d ON u.department_id = d.id
     WHERE u.id = ?`,
    [id]
  );

  if (!user || !user.is_active) return null;
  return user;
}

export async function authenticate(req, res, next) {
  try {
    const user = await extractUser(req);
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
    req.user = await extractUser(req);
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
