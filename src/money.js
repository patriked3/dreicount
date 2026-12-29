export function toCents(value) {
  if (typeof value === 'string') {
    value = value.trim().replace(',', '.');
    // "1.234" is a thousands separator to a German user, not 1.23 €.
    if (!/^\d*\.?\d{0,2}$/.test(value)) return null;
  }
  const cents = Math.round(Number(value) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

export function splitEqually(totalCents, memberIds) {
  const base = Math.floor(totalCents / memberIds.length);
  const remainder = totalCents % memberIds.length;
  return memberIds.map((id, i) => ({ member_id: id, share_cents: base + (i < remainder ? 1 : 0) }));
}

export function calculateBalances(members, expenses, payments) {
  const balances = Object.fromEntries(members.map((m) => [m.id, 0]));
  for (const expense of expenses) {
    balances[expense.paid_by] += expense.amount_cents;
    for (const share of expense.shares) balances[share.member_id] -= share.share_cents;
  }
  for (const payment of payments) {
    balances[payment.from_member] += payment.amount_cents;
    balances[payment.to_member] -= payment.amount_cents;
  }
  return balances;
}

export function settle(balances) {
  const entries = Object.entries(balances);
  const byAmount = (a, b) => b.amount - a.amount;
  const debtors = entries.filter(([, b]) => b < 0).map(([id, b]) => ({ id, amount: -b })).sort(byAmount);
  const creditors = entries.filter(([, b]) => b > 0).map(([id, b]) => ({ id, amount: b })).sort(byAmount);

  const transfers = [];
  while (debtors.length && creditors.length) {
    const [debtor] = debtors;
    const [creditor] = creditors;
    const amount = Math.min(debtor.amount, creditor.amount);
    transfers.push({ from: debtor.id, to: creditor.id, amount_cents: amount });
    debtor.amount -= amount;
    creditor.amount -= amount;
    if (debtor.amount === 0) debtors.shift();
    if (creditor.amount === 0) creditors.shift();
  }
  return transfers;
}
