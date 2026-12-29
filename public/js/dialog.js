import { element, html } from './dom.js';
import { t } from './i18n/index.js';
import { iconButton } from './icons.js';

// Each open dialog owns a history entry, so the Android back button closes the
// dialog instead of leaving the page. All closing therefore goes through popstate.
const stack = [];

history.replaceState({ dialogDepth: 0 }, '');

window.addEventListener('popstate', () => {
  const depth = history.state?.dialogDepth ?? 0;
  while (stack.length > depth) {
    const { dialog, resolve, result } = stack.pop();
    dialog.close();
    dialog.remove();
    resolve(result);
  }
  if (depth > stack.length) history.replaceState({ dialogDepth: stack.length }, '');
});

function openDialog(dialog) {
  return new Promise((resolve) => {
    document.body.append(dialog);
    stack.push({ dialog, resolve });
    history.pushState({ dialogDepth: stack.length }, '');
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeDialog(dialog);
    });
    dialog.addEventListener('close', () => closeDialog(dialog));
    dialog.showModal();
  });
}

export function closeDialog(dialog, result) {
  const entry = stack.at(-1);
  if (entry?.dialog !== dialog || entry.closing) return;
  entry.closing = true;
  entry.result = result;
  history.back();
}

export async function confirmDialog({ title, text, confirm, danger = false }) {
  const dialog = element(html`
    <dialog class="dialog" aria-labelledby="dialog-title">
      <h2 id="dialog-title">${title}</h2>
      <p>${text}</p>
      <div class="dialog-actions">
        <button type="button" class="button text" data-close>${t('cancel')}</button>
        <button type="button" class="button text ${danger && 'danger'}" data-confirm>${confirm}</button>
      </div>
    </dialog>`);
  dialog.querySelector('[data-close]').addEventListener('click', () => closeDialog(dialog));
  dialog.querySelector('[data-confirm]').addEventListener('click', () => closeDialog(dialog, true));
  dialog.addEventListener('click', (event) => { if (event.target === dialog) closeDialog(dialog); });
  return Boolean(await openDialog(dialog));
}

// Resolves with whatever onSubmit returns, or undefined when dismissed.
// Errors thrown by onSubmit are shown inside the dialog, which stays open.
export function formDialog({ title, body, submit, onSubmit, setup, fullscreen = false }) {
  const dialog = element(html`
    <dialog class="dialog ${fullscreen && 'fullscreen'}" aria-labelledby="dialog-title">
      <form novalidate>
        ${fullscreen
          ? html`<header class="dialog-bar">
              ${iconButton('close', t('close'), 'data-close')}
              <h2 id="dialog-title">${title}</h2>
              <button type="submit" class="button text">${submit}</button>
            </header>`
          : html`<h2 id="dialog-title">${title}</h2>`}
        <div class="dialog-body">
          ${body}
          <p class="form-error" role="alert"></p>
        </div>
        ${!fullscreen && html`<div class="dialog-actions">
          <button type="button" class="button text" data-close>${t('cancel')}</button>
          <button type="submit" class="button text">${submit}</button>
        </div>`}
      </form>
    </dialog>`);

  const form = dialog.querySelector('form');
  const submitButton = dialog.querySelector('[type=submit]');
  const error = dialog.querySelector('.form-error');

  dialog.querySelector('[data-close]').addEventListener('click', () => closeDialog(dialog));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitButton.disabled) return;
    submitButton.disabled = true;
    error.textContent = '';
    try {
      closeDialog(dialog, await onSubmit(form));
    } catch (e) {
      error.textContent = e.message;
      error.scrollIntoView({ block: 'nearest' });
    } finally {
      submitButton.disabled = false;
    }
  });
  setup?.(dialog);
  return openDialog(dialog);
}
