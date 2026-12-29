import { element, html, on } from '../dom.js';
import { formDialog } from '../dialog.js';
import { formatAmountInput } from '../format.js';
import { t } from '../i18n/index.js';
import { icon, iconButton } from '../icons.js';
import { copyText, emptyState, section, textField } from '../ui.js';

const transfer = (from, to) => html`<span class="list-title transfer">${from}${icon('arrow_forward')}${to}</span>`;

function renderBalances({ bill, money }) {
  const largest = Math.max(1, ...Object.values(bill.balances).map(Math.abs));
  const list = element(html`
    <div class="list">
      ${bill.members.map((member) => {
        const balance = bill.balances[member.id];
        const tone = balance > 0 ? 'positive' : balance < 0 ? 'negative' : '';
        const label = balance > 0 ? 'receives' : balance < 0 ? 'owes' : 'balanced';
        return html`
          <div class="list-item balance ${tone}">
            <span class="list-text">
              <span class="list-title">${member.name}</span>
              <span class="list-meta">${t(label)}</span>
            </span>
            <span class="amount">${money(Math.abs(balance))}</span>
            <span class="balance-bar" data-share="${Math.abs(balance) / largest}"></span>
          </div>`;
      })}
    </div>`);
  // Set through CSSOM because the CSP blocks inline style attributes.
  list.querySelectorAll('.balance-bar').forEach((bar) => bar.style.setProperty('--share', bar.dataset.share));
  return section(t('balances'), list);
}

async function openPaymentDialog({ bill, nameOf, request, update }, settlement) {
  const updated = await formDialog({
    title: t('record_payment'),
    submit: t('paid'),
    body: html`
      <p>${t('payment_text', nameOf(settlement.from), nameOf(settlement.to))}</p>
      ${textField({
        name: 'amount', label: `${t('field_amount')} (${bill.currency})`,
        value: formatAmountInput(settlement.amount_cents), attrs: html`inputmode="decimal"`,
      })}`,
    onSubmit: (form) => request('POST', '/payments', {
      from: settlement.from, to: settlement.to, amount: form.elements.amount.value,
    }),
  });
  if (updated) update(updated, t('payment_recorded'));
}

function renderOpenPayments(context) {
  const { bill, nameOf, money } = context;
  const paypalOf = (memberId) => bill.members.find((m) => m.id === memberId).paypal_email;
  const list = element(html`
    <div class="list">
      ${bill.settlements.map((s, i) => html`
        <div class="list-item">
          <span class="list-text">
            ${transfer(nameOf(s.from), nameOf(s.to))}
            <span class="amount">${money(s.amount_cents)}</span>
          </span>
          ${paypalOf(s.to) && iconButton('content_copy', t('copy_paypal'), `data-copy="${i}"`)}
          <button type="button" class="button tonal" data-pay="${i}">${t('paid')}</button>
        </div>`)}
    </div>`);
  on(list, '[data-copy]', 'click', (_, node) => copyText(paypalOf(bill.settlements[node.dataset.copy].to), t('email_copied')));
  on(list, '[data-pay]', 'click', (_, node) => openPaymentDialog(context, bill.settlements[node.dataset.pay]));
  return section(t('open_payments'), list);
}

function renderPastPayments({ bill, closed, nameOf, money, change }) {
  const list = element(html`
    <div class="list">
      ${bill.payments.map((p, i) => html`
        <div class="list-item">
          <span class="list-text">
            ${transfer(nameOf(p.from_member), nameOf(p.to_member))}
            <span class="list-meta">${money(p.amount_cents)}</span>
          </span>
          ${!closed && iconButton('undo', t('undo_payment'), `data-undo="${i}"`)}
        </div>`)}
    </div>`);
  on(list, '[data-undo]', 'click', (_, node) => {
    const payment = bill.payments[node.dataset.undo];
    change('DELETE', `/payments/${payment.id}`, t('payment_undone'), {
      title: t('undo_payment'),
      text: t('undo_payment_text', nameOf(payment.from_member), nameOf(payment.to_member), money(payment.amount_cents)),
      confirm: t('undo'),
    });
  });
  return section(t('payments_done'), list);
}

export function renderSettlement(context) {
  const { bill, closed } = context;
  const settled = !bill.settlements.length;
  return [
    settled && emptyState('task_alt', t('all_settled'), t('all_settled_hint')),
    !settled && !closed && renderOpenPayments(context),
    renderBalances(context),
    bill.payments.length > 0 && renderPastPayments(context),
  ];
}
