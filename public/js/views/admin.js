import { api } from '../api.js';
import { element, html, on } from '../dom.js';
import { confirmDialog, formDialog } from '../dialog.js';
import { formatAmount } from '../format.js';
import { t } from '../i18n/index.js';
import { iconButton } from '../icons.js';
import { renderScreen, runAction, section, showSnackbar, textField } from '../ui.js';

const hint = (text) => element(html`<p class="hint">${text}</p>`);

async function reload(message) {
  const render = await loadAdmin();
  if (location.hash === '#/admin') render();
  showSnackbar(message);
}

async function deletePerson(user) {
  const confirmed = await confirmDialog({
    title: t('delete_person'), text: t('delete_person_text', user.name), confirm: t('delete'), danger: true,
  });
  if (!confirmed) return;
  await api('DELETE', `/users/${user.id}`);
  await reload(t('person_deleted'));
}

async function deleteBill(bill) {
  const confirmed = await confirmDialog({
    title: t('delete_bill'), text: t('delete_bill_text', bill.title), confirm: t('delete'), danger: true,
  });
  if (!confirmed) return;
  await api('DELETE', `/admin/tricounts/${bill.id}`);
  await reload(t('bill_deleted'));
}

async function renameBill(bill) {
  const renamed = await formDialog({
    title: t('rename'),
    submit: t('save'),
    body: textField({ name: 'title', label: t('field_title'), value: bill.title, attrs: html`maxlength="120" autofocus` }),
    onSubmit: (form) => api('PATCH', `/admin/tricounts/${bill.id}`, { title: form.elements.title.value }),
  });
  if (renamed) await reload(t('renamed'));
}

function peopleList(users) {
  if (!users.length) return hint(t('no_people'));
  const list = element(html`
    <div class="list">
      ${users.map((user, i) => html`
        <div class="list-item">
          <span class="list-text"><span class="list-title">${user.name}</span></span>
          ${iconButton('delete', t('delete'), `data-delete="${i}"`)}
        </div>`)}
    </div>`);
  on(list, '[data-delete]', 'click', (_, node) => runAction(() => deletePerson(users[node.dataset.delete])));
  return list;
}

function billList(bills) {
  if (!bills.length) return hint(t('no_bills_admin'));
  const list = element(html`
    <div class="list">
      ${bills.map((bill, i) => html`
        <div class="list-item">
          <a class="list-text" href="#/t/${bill.id}">
            <span class="list-title">${bill.title}</span>
            <span class="list-meta">${t('bill_meta', bill.member_count, bill.expense_count)} · ${formatAmount(bill.total_cents, bill.currency)}</span>
          </a>
          ${iconButton('edit', t('rename'), `data-rename="${i}"`)}
          ${iconButton('delete', t('delete'), `data-delete="${i}"`)}
        </div>`)}
    </div>`);
  on(list, '[data-rename]', 'click', (_, node) => runAction(() => renameBill(bills[node.dataset.rename])));
  on(list, '[data-delete]', 'click', (_, node) => runAction(() => deleteBill(bills[node.dataset.delete])));
  return list;
}

export async function loadAdmin() {
  const [bills, users] = await Promise.all([api('GET', '/tricounts'), api('GET', '/users')]);
  return () => renderScreen({
    title: t('admin'),
    back: '#/',
    content: [section(t('all_bills'), billList(bills)), section(t('people'), peopleList(users))],
  });
}
