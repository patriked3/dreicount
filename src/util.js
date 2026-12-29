import { randomBytes } from 'crypto';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const genId = (bytes) => randomBytes(bytes).toString('base64url');

export function clean(value, max = 200) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function parseDate(value) {
  const date = clean(value, 10);
  if (!date) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(`${date}T00:00:00Z`);
  const valid = !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
  if (!valid) throw new HttpError(400, 'Ungültiges Datum.');
  return date;
}
