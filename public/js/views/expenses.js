import { element, html, on } from '../dom.js';
import { closeDialog, confirmDialog, formDialog } from '../dialog.js';
import { formatAmountInput, formatDate, today } from '../format.js';
import { t } from '../i18n/index.js';
import { icon } from '../icons.js';
import { checkedValues, chip, emptyState, textField } from '../ui.js';

export async function openExpenseDialog({ bill, request, update }, expense) {
  const isSharing = (memberId) => !expense || expense.shares.some((share) => share.member_id === memberId);
  const path = expense ? `/expenses/${expense.id}` : '/expenses';

  const result = await formDialog({
    title: t(expense ? 'edit_expense' : 'add_expense'),
    submit: t('save'),
    fullscreen: true,
    body: html`
      ${textField({
        name: 'description', label: t('what_for'), value: expense?.description,
        attrs: html`maxlength="120" placeholder="${t('what_for_ph')}" ${!expense && 'autofocus'}`,
      })}
      <div class="field-row">
        ${textField({
          name: 'amount', label: `${t('field_amount')} (${bill.currency})`,
          value: expense ? formatAmountInput(expense.amount_cents) : '',
          attrs: html`inputmode="decimal" placeholder="${formatAmountInput(0)}"`,
        })}
        ${textField({ name: 'spent_on', label: t('field_date'), value: expense?.spent_on ?? today(), attrs: html`type="date"` })}
      </div>
      <div class="text-field">
        <select id="field-paid_by" name="paid_by">
          ${bill.members.map((m) => html`<option value="${m.id}" ${m.id === expense?.paid_by && 'selected'}>${m.name}</option>`)}
        </select>
        <label for="field-paid_by">${t('paid_by')}</label>
      </div>
      <h3 class="group-label">${t('split_among')}</h3>
      <div class="chips">
        ${bill.members.map((m) => chip({ name: 'split_among', value: m.id, label: m.name, checked: isSharing(m.id) }))}
      </div>
      ${expense && html`<button type="button" class="button outlined danger" data-delete>${icon('delete')}${t('delete')}</button>`}`,
    setup(dialog) {
      on(dialog, '[data-delete]', 'click', async (_, button) => {
        const confirmed = await confirmDialog({
          title: t('delete_expense'),
          text: t('delete_expense_text', expense.description),
          confirm: t('delete'),
          danger: true,
        });
        if (!confirmed) return;
        button.disabled = true;
        try {
          closeDialog(dialog, { updated: await request('DELETE', path), message: t('expense_deleted') });
        } catch (error) {
          dialog.querySelector('.form-error').textContent = error.message;
          button.disabled = false;
        }
      });
    },
    async onSubmit(form) {
      const updated = await request(expense ? 'PUT' : 'POST', path, {
        description: form.elements.description.value,
        amount: form.elements.amount.value,
        paid_by: form.elements.paid_by.value,
        spent_on: form.elements.spent_on.value,
        split_among: checkedValues(form, 'split_among'),
      });
      return { updated, message: t('expense_saved') };
    },
  });
  if (result) update(result.updated, result.message);
}

export function renderExpenses(context) {
  const { bill, editable, nameOf, money } = context;
  if (!bill.expenses.length) {
    return [emptyState('receipt_long', t('no_expenses'), editable ? t('no_expenses_hint') : '')];
  }

  const days = new Map();
  for (const expense of bill.expenses) {
    if (!days.has(expense.spent_on)) days.set(expense.spent_on, []);
    days.get(expense.spent_on).push(expense);
  }

  return [...days].map(([date, expenses]) => {
    const node = element(html`
      <section>
        <h2 class="section-title">${formatDate(date)}</h2>
        <div class="list">
          ${expenses.map((expense, i) => html`
            <button type="button" class="list-item" data-expense="${i}" ${!editable && 'disabled'}>
              <span class="list-text">
                <span class="list-title">${expense.description}</span>
                <span class="list-meta">${t('expense_meta', nameOf(expense.paid_by), expense.shares.length)}</span>
              </span>
              <span class="amount">${money(expense.amount_cents)}</span>
            </button>`)}
        </div>
      </section>`);
    on(node, '[data-expense]', 'click', (_, button) => openExpenseDialog(context, expenses[button.dataset.expense]));
    return node;
  });
}
