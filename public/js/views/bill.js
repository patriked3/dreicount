import { api } from '../api.js';
import { element, html, on } from '../dom.js';
import { confirmDialog } from '../dialog.js';
import { formatAmount, formatTimestamp } from '../format.js';
import { t } from '../i18n/index.js';
import { icon } from '../icons.js';
import { session } from '../session.js';
import { copyText, renderScreen, runAction, showSnackbar } from '../ui.js';
import { openExpenseDialog, renderExpenses } from './expenses.js';
import { renderPaypal } from './paypal.js';
import { renderSettlement } from './settlement.js';

const TABS = [
  { id: 'expenses', icon: 'receipt_long', label: 'tab_expenses', render: renderExpenses },
  { id: 'settlement', icon: 'handshake', label: 'tab_settlement', render: renderSettlement },
  { id: 'paypal', icon: 'alternate_email', label: 'tab_paypal', render: renderPaypal },
];

let openTab = { billId: null, id: 'expenses' };

function createContext(bill) {
  const names = new Map(bill.members.map((m) => [m.id, m.name]));
  const path = `/tricounts/${bill.id}`;

  const context = {
    bill,
    closed: Boolean(bill.closed_at),
    editable: !bill.closed_at && !bill.expenses_locked_at,
    nameOf: (memberId) => names.get(memberId) ?? '?',
    money: (cents) => formatAmount(cents, bill.currency),
    request: (method, subPath, body) => api(method, path + subPath, body),
    update(updated, message) {
      if (location.hash === `#/t/${bill.id}`) renderBill(updated);
      showSnackbar(message);
    },
    async change(method, subPath, message, confirmation) {
      if (confirmation && !(await confirmDialog(confirmation))) return;
      const updated = await runAction(() => context.request(method, subPath));
      if (updated) context.update(updated, message);
    },
  };
  return context;
}

function shareOf(bill, memberId) {
  return bill.expenses
    .flatMap((expense) => expense.shares)
    .filter((share) => share.member_id === memberId)
    .reduce((sum, share) => sum + share.share_cents, 0);
}

function renderSummary({ bill, money }) {
  const storageKey = `me_${bill.id}`;
  const me = localStorage.getItem(storageKey);
  const total = bill.expenses.reduce((sum, expense) => sum + expense.amount_cents, 0);

  const card = element(html`
    <section class="summary">
      <div><span class="summary-label">${t('stat_total')}</span><span class="summary-value">${money(total)}</span></div>
      <div data-share><span class="summary-label">${t('stat_my_share')}</span><span class="summary-value"></span></div>
      <label class="summary-me">${t('i_am')}
        <select>
          <option value="">${t('select_ph')}</option>
          ${bill.members.map((m) => html`<option value="${m.id}" ${m.id === me && 'selected'}>${m.name}</option>`)}
        </select>
      </label>
    </section>`);

  const select = card.querySelector('select');
  const showShare = () => {
    const share = card.querySelector('[data-share]');
    share.hidden = !select.value;
    share.querySelector('.summary-value').textContent = money(shareOf(bill, select.value));
  };
  select.addEventListener('change', () => {
    if (select.value) localStorage.setItem(storageKey, select.value);
    else localStorage.removeItem(storageKey);
    showShare();
  });
  showShare();
  return card;
}

function renderStatus({ bill, closed }) {
  if (!closed && !bill.expenses_locked_at) return null;
  return element(html`
    <p class="banner">${icon('lock')}${closed ? t('bill_closed', formatTimestamp(bill.closed_at)) : t('expenses_locked')}</p>`);
}

function buildMenu({ bill, closed, change }) {
  if (closed) {
    return [{ icon: 'lock_open', label: t('reopen'), onClick: () => change('POST', '/reopen', t('reopened')) }];
  }
  const isAdmin = session.role === 'admin';
  const hasOpenPayments = bill.settlements.length > 0;
  return [
    isAdmin && !bill.expenses_locked_at && {
      icon: 'lock',
      label: t('lock_expenses'),
      onClick: () => change('POST', '/lock-expenses', t('expenses_locked'),
        { title: t('lock_expenses'), text: t('lock_expenses_text'), confirm: t('lock') }),
    },
    isAdmin && bill.expenses_locked_at && {
      icon: 'lock_open',
      label: t('unlock_expenses'),
      onClick: () => change('POST', '/unlock-expenses', t('expenses_unlocked')),
    },
    (hasOpenPayments ? isAdmin : bill.expenses.length > 0) && {
      icon: 'task_alt',
      label: t('close_bill'),
      onClick: () => change('POST', '/close', t('bill_closed_toast'), {
        title: t('close_bill'),
        text: t(hasOpenPayments ? 'close_bill_open_text' : 'close_bill_text'),
        confirm: t('close_confirm'),
      }),
    },
  ].filter(Boolean);
}

function renderNav(bill) {
  const nav = element(html`
    <nav class="nav-bar">
      ${TABS.map((tab) => html`
        <button type="button" data-tab="${tab.id}" ${tab.id === openTab.id && 'aria-current=page'}>
          <span class="nav-icon">${icon(tab.icon)}</span>${t(tab.label)}
        </button>`)}
    </nav>`);
  on(nav, '[data-tab]', 'click', (_, node) => {
    openTab.id = node.dataset.tab;
    renderBill(bill);
    window.scrollTo(0, 0);
  });
  return nav;
}

function renderBill(bill) {
  const context = createContext(bill);
  const tab = TABS.find((candidate) => candidate.id === openTab.id);
  const showFab = tab.id === 'expenses' && context.editable;

  renderScreen({
    title: bill.title,
    back: '#/',
    actions: [{
      icon: 'link',
      label: t('copy_link'),
      onClick: () => copyText(`${location.origin}/#/t/${bill.id}`, t('link_copied')),
    }],
    menu: buildMenu(context),
    content: [renderStatus(context), tab.id === 'expenses' && renderSummary(context), ...tab.render(context)],
    nav: renderNav(bill),
    fab: showFab && { label: t('add_expense'), onClick: () => openExpenseDialog(context) },
  });
}

export async function loadBill(id) {
  const bill = await api('GET', `/tricounts/${encodeURIComponent(id)}`);
  return () => {
    if (openTab.billId !== bill.id) openTab = { billId: bill.id, id: 'expenses' };
    renderBill(bill);
  };
}
