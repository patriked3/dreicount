import { lang } from './i18n/index.js';

const locale = lang === 'de' ? 'de-DE' : 'en-US';
const amountFormat = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });

export const formatAmount = (cents, currency) => `${amountFormat.format(cents / 100)}\u00a0${currency}`;

export const formatAmountInput = (cents) =>
  (cents / 100).toFixed(2).replace('.', lang === 'de' ? ',' : '.');

export function formatDate(isoDate) {
  const date = new Date(`${isoDate}T00:00:00`);
  return Number.isNaN(date.getTime()) ? isoDate : dateFormat.format(date);
}

// SQLite's datetime('now') is UTC but carries no zone marker.
export const formatTimestamp = (timestamp) => dateFormat.format(new Date(`${timestamp.replace(' ', 'T')}Z`));

export function today() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
