import { createHash, randomBytes } from 'node:crypto';
import { getDb } from '../db/database.js';
import { signToken, TOKEN_TTL_SECONDS } from '../utils/auth.js';

const name = 'astu_session';
const digest = value => createHash('sha256').update(value).digest('hex');

function options(req) {
  return {
    path: '/api',
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || process.env.NODE_ENV === 'production' || req.get('X-Forwarded-Proto') === 'https',
  };
}

export function sessionHash(req) {
  const cookie = req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(name + '='));
  return cookie ? digest(cookie.slice(name.length + 1)) : null;
}

export async function startSession(req, res, user, expiresAt = Date.now() + TOKEN_TTL_SECONDS * 1000) {
  res.set('Cache-Control', 'no-store');
  // Keep bearer authentication available to existing non-browser API clients.
  if (req.get('X-ASTU-Session') !== 'cookie') {
    return { user, token: signToken({ sub: user.id, role: user.role }) };
  }
  const db = getDb();
  const secret = randomBytes(32).toString('hex');
  await db.run('DELETE FROM browser_sessions WHERE expires_at <= ? OR session_hash = ?', [Date.now(), sessionHash(req)]);
  await db.run('INSERT INTO browser_sessions (session_hash, user_id, expires_at) VALUES (?, ?, ?)',
    [digest(secret), user.id, expiresAt]);
  res.cookie(name, secret, { ...options(req), expires: new Date(expiresAt) });
  return { user, expiresAt };
}

export async function endSession(req, res) {
  const hash = sessionHash(req);
  if (hash) await getDb().run('DELETE FROM browser_sessions WHERE session_hash = ?', [hash]);
  res.clearCookie(name, options(req));
}
