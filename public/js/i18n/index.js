import de from './de.js';
import en from './en.js';

export const lang = navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en';
const strings = lang === 'de' ? de : en;

export function t(key, ...args) {
  const value = strings[key];
  return typeof value === 'function' ? value(...args) : value ?? key;
}
