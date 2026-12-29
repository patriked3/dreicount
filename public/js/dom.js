class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function serialize(value) {
  if (value == null || value === false) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(serialize).join('');
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

export const raw = (value) => new SafeHtml(value);

// Every interpolated value is escaped unless it is itself html`` or raw().
export const html = (strings, ...values) =>
  raw(strings.reduce((out, part, i) => out + serialize(values[i - 1]) + part));

export function element(markup) {
  const template = document.createElement('template');
  template.innerHTML = String(markup).trim();
  return template.content.firstElementChild;
}

export function on(root, selector, type, handler) {
  root.querySelectorAll(selector).forEach((node) => node.addEventListener(type, (event) => handler(event, node)));
}
