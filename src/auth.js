import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { ADMIN_PASSWORD, AUTH_ENABLED, AUTH_PASSWORD, SESSION_SECRET } from './config.js';
import { HttpError } from './util.js';

const COOKIE = 'dc_session';
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const PUBLIC_PATHS = new Set(['/healthz', '/login', '/style.css']);

const sha256 = (value) => createHash('sha256').update(String(value)).digest();
const sign = (payload) => createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');

// Hashing first gives timingSafeEqual the equal-length inputs it requires.
const safeEqual = (a, b) => timingSafeEqual(sha256(a), sha256(b));

export function roleForPassword(password) {
  if (ADMIN_PASSWORD && safeEqual(password, ADMIN_PASSWORD)) return 'admin';
  if (AUTH_PASSWORD && safeEqual(password, AUTH_PASSWORD)) return 'user';
  return null;
}

function roleFromToken(token) {
  const [expires, role, signature, ...rest] = token.split('.');
  if (!signature || rest.length || !['user', 'admin'].includes(role)) return null;
  if (!(Number(expires) >= Date.now())) return null;
  return safeEqual(signature, sign(`${expires}.${role}`)) ? role : null;
}

function readSessionCookie(req) {
  const prefix = `${COOKIE}=`;
  const pair = (req.headers.cookie || '').split(';').map((p) => p.trim()).find((p) => p.startsWith(prefix));
  return pair ? pair.slice(prefix.length) : '';
}

export function roleOf(req) {
  return AUTH_ENABLED ? roleFromToken(readSessionCookie(req)) : 'admin';
}

export function startSession(req, res, role) {
  const payload = `${Date.now() + MAX_AGE}.${role}`;
  res.cookie(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    maxAge: MAX_AGE,
    path: '/',
  });
}

export function endSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

export function requireLogin(req, res, next) {
  if (PUBLIC_PATHS.has(req.path) || roleOf(req)) return next();
  if (req.path.startsWith('/api/')) throw new HttpError(401, 'Nicht angemeldet.');
  res.redirect('/login');
}

export function requireAdmin(req, res, next) {
  if (roleOf(req) !== 'admin') throw new HttpError(403, 'Nur für Administratoren.');
  next();
}
