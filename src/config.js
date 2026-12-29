import { randomBytes } from 'crypto';

export const PORT = process.env.PORT || 3000;
export const HOST = process.env.HOST || '127.0.0.1';
export const AUTH_PASSWORD = process.env.AUTH_PASSWORD || '';
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
export const AUTH_ENABLED = AUTH_PASSWORD.length > 0;
export const SESSION_SECRET = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
