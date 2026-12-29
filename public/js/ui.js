import { element, html } from './dom.js';
import { t } from './i18n/index.js';
import { icon, iconButton } from './icons.js';

const app = document.getElementById('app');
const progress = document.getElementById('progress');
const snackbar = document.getElementById('snackbar');
let snackbarTimer;

export function showSnackbar(message) {
  snackbar.textContent = message;
  snackbar.classList.add('show');
  clearTimeout(snackbarTimer);
  snackbarTimer = setTimeout(() => snackbar.classList.remove('show'), 3000);
}

export function setLoading(loading) {
  progress.hidden = !loading;
}

export async function runAction(action) {
  try {
    return await action();
  } catch (error) {
    showSnackbar(error.message);
  }
}

export async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    showSnackbar(message);
  } catch {
    showSnackbar(t('copy_failed'));
  }
}

export function renderScreen({ title, back, actions = [], menu = [], content, nav, fab, className = '' }) {
  document.title = title === 'Dreicount' ? `Dreicount · ${t('brand_tag')}` : `${title} · Dreicount`;

  const screen = element(html`
    <div class="screen ${className} ${nav && 'has-nav'} ${fab && 'has-fab'}">
      <header class="app-bar">
        ${back
          ? html`<a class="icon-button" href="${back}" aria-label="${t('back')}">${icon('arrow_back')}</a>`
          : html`<span class="brand-mark" aria-hidden="true">÷</span>`}
        <h1>${title}</h1>
        ${actions.map((a) => iconButton(a.icon, a.label, 'data-action'))}
        ${menu.length > 0 && html`
          ${iconButton('more_vert', t('menu'), 'popovertarget="menu"')}
          <div id="menu" class="menu" popover>
            ${menu.map((item) => (item.href
              ? html`<a class="menu-item" href="${item.href}">${icon(item.icon)}${item.label}</a>`
              : html`<button type="button" class="menu-item">${icon(item.icon)}${item.label}</button>`))}
          </div>`}
      </header>
      <main></main>
    </div>`);

  screen.querySelectorAll('[data-action]').forEach((button, i) => button.addEventListener('click', actions[i].onClick));
  screen.querySelectorAll('.menu-item').forEach((node, i) => node.addEventListener('click', () => {
    screen.querySelector('.menu').hidePopover();
    menu[i].onClick?.();
  }));
  screen.querySelector('main').append(...content.filter(Boolean));
  if (nav) screen.append(nav);
  if (fab) {
    const button = element(html`
      <button type="button" class="fab ${fab.extended && 'extended'}" aria-label="${fab.label}">
        ${icon('add')}${fab.extended && html`<span>${fab.label}</span>`}
      </button>`);
    button.addEventListener('click', fab.onClick);
    screen.append(button);
  }
  app.replaceChildren(screen);
}

export const emptyState = (iconName, title, hint) => element(html`
  <div class="empty-state">${icon(iconName)}<h2>${title}</h2><p>${hint}</p></div>`);

export const section = (title, ...children) => {
  const node = element(html`<section><h2 class="section-title">${title}</h2></section>`);
  node.append(...children);
  return node;
};

export const textField = ({ name, label, value = '', attrs = html`` }) => html`
  <div class="text-field">
    <input id="field-${name}" name="${name}" value="${value}" autocomplete="off" ${attrs}>
    <label for="field-${name}">${label}</label>
  </div>`;

export const chip = ({ name, value, label, checked }) => html`
  <label class="chip"><input type="checkbox" name="${name}" value="${value}" ${checked && 'checked'}>${icon('check')}${label}</label>`;

export const checkedValues = (form, name) =>
  [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((input) => input.value);
