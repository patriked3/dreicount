import { api } from '../api.js';
import { element, html, on } from '../dom.js';
import { formDialog } from '../dialog.js';
import { formatAmount } from '../format.js';
import { t } from '../i18n/index.js';
import { iconButton } from '../icons.js';
import { session } from '../session.js';
import { checkedValues, chip, emptyState, renderScreen, runAction, section, textField } from '../ui.js';

const billList = (bills) => element(html`
  <div class="list">
    ${bills.map((bill) => html`
      <a class="list-item" href="#/t/${bill.id}">
        <span class="avatar" aria-hidden="true">${[...bill.title][0].toUpperCase()}</span>
        <span class="list-text">
          <span class="list-title">${bill.title}</span>
          <span class="list-meta">${t('bill_meta', bill.member_count, bill.expense_count)}</span>
        </span>
        <span class="amount">${formatAmount(bill.total_cents, bill.currency)}</span>
      </a>`)}
  </div>`);

async function openCreateDialog() {
  const users = await runAction(() => api('GET', '/users'));
  if (!users) return;

  const userChip = (user, checked) => chip({ name: 'user_ids', value: user.id, label: user.name, checked });

  const id = await formDialog({
    title: t('new_bill'),
    submit: t('create'),
    fullscreen: true,
    body: html`
      <div class="field-row title-currency">
        ${textField({ name: 'title', label: t('field_title'), attrs: html`maxlength="120" placeholder="${t('title_ph')}" autofocus` })}
        ${textField({ name: 'currency', label: t('field_currency'), value: '€', attrs: html`maxlength="4"` })}
      </div>
      <h3 class="group-label">${t('participants')}</h3>
      <div class="chips" data-people>${users.map((user) => userChip(user, false))}</div>
      <p class="hint" data-no-people ${users.length > 0 && 'hidden'}>${t('no_people_yet')}</p>
      <div class="field-row add-person">
        ${textField({ name: 'person', label: t('new_person'), attrs: html`maxlength="60"` })}
        ${iconButton('add', t('add_person'), 'data-add-person')}
      </div>`,
    setup(dialog) {
      const input = dialog.querySelector('[name=person]');
      const people = dialog.querySelector('[data-people]');
      const error = dialog.querySelector('.form-error');

      const addPerson = async () => {
        const name = input.value.trim();
        if (!name) return;
        error.textContent = '';
        try {
          const user = await api('POST', '/users', { name });
          const existing = [...people.querySelectorAll('input')].find((box) => box.value === user.id);
          if (existing) existing.checked = true;
          else people.append(element(userChip(user, true)));
          dialog.querySelector('[data-no-people]').hidden = true;
          input.value = '';
          input.focus();
        } catch (e) {
          error.textContent = e.message;
        }
      };
      on(dialog, '[data-add-person]', 'click', addPerson);
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        addPerson();
      });
    },
    async onSubmit(form) {
      const created = await api('POST', '/tricounts', {
        title: form.elements.title.value,
        currency: form.elements.currency.value,
        user_ids: checkedValues(form, 'user_ids'),
      });
      return created.id;
    },
  });
  if (id) location.hash = `/t/${id}`;
}

export async function loadHome() {
  const bills = await api('GET', '/tricounts');
  const open = bills.filter((bill) => !bill.closed_at);
  const closed = bills.filter((bill) => bill.closed_at);

  return () => renderScreen({
    title: 'Dreicount',
    menu: [
      session.role === 'admin' && { icon: 'admin_panel_settings', label: t('admin'), href: '#/admin' },
      session.authEnabled && { icon: 'logout', label: t('logout'), href: '/logout' },
    ].filter(Boolean),
    content: [
      !bills.length && emptyState('receipt_long', t('no_bills'), t('no_bills_hint')),
      open.length && section(t('bills_open'), billList(open)),
      closed.length && section(t('bills_closed'), billList(closed)),
    ],
    fab: { label: t('new_bill'), extended: true, onClick: openCreateDialog },
  });
}
