import { element, html, on } from '../dom.js';
import { formDialog } from '../dialog.js';
import { t } from '../i18n/index.js';
import { iconButton } from '../icons.js';
import { copyText, textField } from '../ui.js';

async function openPaypalDialog({ bill, request, update }, member) {
  const updated = await formDialog({
    title: member.name,
    submit: t('save'),
    body: textField({
      name: 'email', label: t('paypal_email'), value: member.paypal_email ?? '',
      attrs: html`type="email" inputmode="email" autofocus`,
    }),
    async onSubmit(form) {
      await request('PATCH', `/members/${member.id}`, { paypal_email: form.elements.email.value });
      return request('GET', '');
    },
  });
  if (updated) update(updated, t('paypal_saved'));
}

export function renderPaypal(context) {
  const { members } = context.bill;
  const list = element(html`
    <div class="list">
      ${members.map((member, i) => html`
        <div class="list-item">
          <button type="button" class="list-text" data-edit="${i}">
            <span class="list-title">${member.name}</span>
            <span class="list-meta">${member.paypal_email || t('paypal_none')}</span>
          </button>
          ${member.paypal_email && iconButton('content_copy', t('copy_paypal'), `data-copy="${i}"`)}
        </div>`)}
    </div>`);
  on(list, '[data-edit]', 'click', (_, node) => openPaypalDialog(context, members[node.dataset.edit]));
  on(list, '[data-copy]', 'click', (_, node) => copyText(members[node.dataset.copy].paypal_email, t('email_copied')));
  return [element(html`<p class="hint">${t('paypal_hint')}</p>`), list];
}
