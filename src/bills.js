import db from './db.js';
import { calculateBalances, settle, splitEqually, toCents } from './money.js';
import { HttpError, clean, genId, parseDate } from './util.js';

const statements = {
  list: db.prepare(`
    SELECT t.id, t.title, t.currency, t.created_at, t.closed_at,
           (SELECT COUNT(*) FROM members  m WHERE m.tricount_id = t.id) AS member_count,
           (SELECT COUNT(*) FROM expenses e WHERE e.tricount_id = t.id) AS expense_count,
           (SELECT COALESCE(SUM(amount_cents), 0) FROM expenses e WHERE e.tricount_id = t.id) AS total_cents
    FROM tricounts t
    ORDER BY t.created_at DESC, t.rowid DESC`),
  find: db.prepare('SELECT id, title, currency, created_at, closed_at, expenses_locked_at FROM tricounts WHERE id = ?'),
  members: db.prepare('SELECT id, name, paypal_email FROM members WHERE tricount_id = ? ORDER BY created_at, rowid'),
  expenses: db.prepare(`
    SELECT id, description, amount_cents, paid_by, spent_on, created_at FROM expenses
    WHERE tricount_id = ? ORDER BY spent_on DESC, created_at DESC, rowid DESC`),
  shares: db.prepare(`
    SELECT s.expense_id, s.member_id, s.share_cents FROM expense_shares s
    JOIN expenses e ON e.id = s.expense_id WHERE e.tricount_id = ?`),
  payments: db.prepare(`
    SELECT id, from_member, to_member, amount_cents, paid_on, created_at FROM payments
    WHERE tricount_id = ? ORDER BY created_at DESC, rowid DESC`),
  insertBill: db.prepare('INSERT INTO tricounts (id, title, currency) VALUES (?, ?, ?)'),
  insertMember: db.prepare('INSERT INTO members (id, tricount_id, name) VALUES (?, ?, ?)'),
  insertUser: db.prepare('INSERT OR IGNORE INTO users (id, name) VALUES (?, ?)'),
  insertExpense: db.prepare(`
    INSERT INTO expenses (id, tricount_id, description, amount_cents, paid_by, spent_on)
    VALUES (?, ?, ?, ?, ?, ?)`),
  updateExpense: db.prepare(`
    UPDATE expenses SET description = ?, amount_cents = ?, paid_by = ?, spent_on = ?
    WHERE id = ? AND tricount_id = ?`),
  deleteExpense: db.prepare('DELETE FROM expenses WHERE id = ? AND tricount_id = ?'),
  insertShare: db.prepare('INSERT INTO expense_shares (expense_id, member_id, share_cents) VALUES (?, ?, ?)'),
  deleteShares: db.prepare('DELETE FROM expense_shares WHERE expense_id = ?'),
  insertPayment: db.prepare(`
    INSERT INTO payments (id, tricount_id, from_member, to_member, amount_cents, paid_on)
    VALUES (?, ?, ?, ?, ?, ?)`),
  deletePayment: db.prepare('DELETE FROM payments WHERE id = ? AND tricount_id = ?'),
  close: db.prepare("UPDATE tricounts SET closed_at = datetime('now') WHERE id = ?"),
  reopen: db.prepare('UPDATE tricounts SET closed_at = NULL WHERE id = ?'),
  lock: db.prepare("UPDATE tricounts SET expenses_locked_at = datetime('now') WHERE id = ?"),
  unlock: db.prepare('UPDATE tricounts SET expenses_locked_at = NULL WHERE id = ?'),
  setPaypal: db.prepare('UPDATE members SET paypal_email = ? WHERE id = ? AND tricount_id = ?'),
  rename: db.prepare('UPDATE tricounts SET title = ? WHERE id = ?'),
  remove: db.prepare('DELETE FROM tricounts WHERE id = ?'),
};

const memberIdsOf = (billId) => statements.members.all(billId).map((m) => m.id);

function findBill(id) {
  const bill = statements.find.get(id);
  if (!bill) throw new HttpError(404, 'Abrechnung nicht gefunden.');
  return bill;
}

function findOpenBill(id) {
  const bill = findBill(id);
  if (bill.closed_at) throw new HttpError(409, 'Abrechnung ist geschlossen. Bitte zuerst wieder öffnen.');
  return bill;
}

function findEditableBill(id) {
  const bill = findOpenBill(id);
  if (bill.expenses_locked_at) throw new HttpError(409, 'Ausgaben sind gesperrt.');
  return bill;
}

function assertChanged(result, message) {
  if (!result.changes) throw new HttpError(404, message);
}

export const listBills = () => statements.list.all();

export function loadBill(id) {
  const bill = findBill(id);
  const members = statements.members.all(id);
  const payments = statements.payments.all(id);
  const expenses = statements.expenses.all(id).map((e) => ({ ...e, shares: [] }));

  const expensesById = new Map(expenses.map((e) => [e.id, e]));
  for (const { expense_id, ...share } of statements.shares.all(id)) {
    expensesById.get(expense_id).shares.push(share);
  }

  const balances = calculateBalances(members, expenses, payments);
  return { ...bill, members, expenses, payments, balances, settlements: settle(balances) };
}

function collectMemberNames(body) {
  const strings = (value, max) => (Array.isArray(value) ? value.map((v) => clean(v, max)).filter(Boolean) : []);
  const userIds = strings(body?.user_ids, 40);
  const placeholders = userIds.map(() => '?').join(',');
  const selected = userIds.length
    ? db.prepare(`SELECT name FROM users WHERE id IN (${placeholders}) ORDER BY name COLLATE NOCASE`).all(...userIds).map((u) => u.name)
    : [];

  const unique = new Map();
  for (const name of [...selected, ...strings(body?.members, 60)]) {
    const key = name.toLowerCase();
    if (!unique.has(key)) unique.set(key, name);
  }
  return [...unique.values()];
}

export function createBill(body) {
  const title = clean(body?.title, 120);
  const currency = clean(body?.currency, 4) || '€';
  const names = collectMemberNames(body);

  if (!title) throw new HttpError(400, 'Titel fehlt.');
  if (names.length < 2) throw new HttpError(400, 'Mindestens zwei Teilnehmer angeben.');
  if (names.length > 50) throw new HttpError(400, 'Maximal 50 Teilnehmer.');

  const id = genId(16);
  db.transaction(() => {
    statements.insertBill.run(id, title, currency);
    for (const name of names) {
      statements.insertMember.run(genId(8), id, name);
      statements.insertUser.run(genId(8), name);
    }
  })();
  return id;
}

function parseCustomShares(rawShares, memberIds, amountCents) {
  const shares = rawShares.map((s) => ({ member_id: clean(s?.member_id, 40), share_cents: toCents(s?.amount) }));
  const uniqueMembers = new Set(shares.map((s) => s.member_id));
  if (uniqueMembers.size !== shares.length || shares.some((s) => !memberIds.includes(s.member_id) || !s.share_cents)) {
    throw new HttpError(400, 'Ungültige Aufteilung.');
  }
  if (shares.reduce((sum, s) => sum + s.share_cents, 0) !== amountCents) {
    throw new HttpError(400, 'Aufteilung ergibt nicht den Gesamtbetrag.');
  }
  return shares;
}

function parseExpense(body, memberIds) {
  const description = clean(body?.description, 120);
  const amountCents = toCents(body?.amount);
  const paidBy = clean(body?.paid_by, 40);

  if (!description) throw new HttpError(400, 'Beschreibung fehlt.');
  if (!amountCents) throw new HttpError(400, 'Ungültiger Betrag.');
  if (!memberIds.includes(paidBy)) throw new HttpError(400, 'Zahler unbekannt.');
  const spentOn = parseDate(body?.spent_on);

  if (Array.isArray(body.shares) && body.shares.length) {
    const shares = parseCustomShares(body.shares, memberIds, amountCents);
    return { description, amountCents, paidBy, spentOn, shares };
  }

  const among = Array.isArray(body.split_among)
    ? memberIds.filter((id) => body.split_among.includes(id))
    : memberIds;
  if (!among.length) throw new HttpError(400, 'Niemand zum Aufteilen ausgewählt.');
  return { description, amountCents, paidBy, spentOn, shares: splitEqually(amountCents, among) };
}

export function addExpense(billId, body) {
  findEditableBill(billId);
  const expense = parseExpense(body, memberIdsOf(billId));
  const id = genId(12);
  db.transaction(() => {
    statements.insertExpense.run(id, billId, expense.description, expense.amountCents, expense.paidBy, expense.spentOn);
    for (const s of expense.shares) statements.insertShare.run(id, s.member_id, s.share_cents);
  })();
}

export function updateExpense(billId, expenseId, body) {
  findEditableBill(billId);
  const { description, amountCents, paidBy, spentOn, shares } = parseExpense(body, memberIdsOf(billId));
  db.transaction(() => {
    const result = statements.updateExpense.run(description, amountCents, paidBy, spentOn, expenseId, billId);
    assertChanged(result, 'Ausgabe nicht gefunden.');
    statements.deleteShares.run(expenseId);
    for (const s of shares) statements.insertShare.run(expenseId, s.member_id, s.share_cents);
  })();
}

export function deleteExpense(billId, expenseId) {
  findEditableBill(billId);
  assertChanged(statements.deleteExpense.run(expenseId, billId), 'Ausgabe nicht gefunden.');
}

export function addPayment(billId, body) {
  findOpenBill(billId);
  const memberIds = memberIdsOf(billId);
  const from = clean(body?.from, 40);
  const to = clean(body?.to, 40);
  const amountCents = toCents(body?.amount);

  if (!memberIds.includes(from) || !memberIds.includes(to)) throw new HttpError(400, 'Teilnehmer unbekannt.');
  if (from === to) throw new HttpError(400, 'Zahler und Empfänger sind identisch.');
  if (!amountCents) throw new HttpError(400, 'Ungültiger Betrag.');

  statements.insertPayment.run(genId(12), billId, from, to, amountCents, parseDate(body.paid_on));
}

export function deletePayment(billId, paymentId) {
  findOpenBill(billId);
  assertChanged(statements.deletePayment.run(paymentId, billId), 'Zahlung nicht gefunden.');
}

export function lockExpenses(billId) {
  if (findBill(billId).closed_at) throw new HttpError(409, 'Abrechnung ist geschlossen.');
  statements.lock.run(billId);
}

export function unlockExpenses(billId) {
  findBill(billId);
  statements.unlock.run(billId);
}

export function closeBill(billId, { force }) {
  const bill = loadBill(billId);
  if (bill.closed_at) throw new HttpError(409, 'Abrechnung ist bereits geschlossen.');
  if (bill.settlements.length && !force) throw new HttpError(409, 'Es sind noch Zahlungen offen.');
  statements.close.run(billId);
}

export function reopenBill(billId) {
  findBill(billId);
  statements.reopen.run(billId);
}

export function setPaypalEmail(billId, memberId, rawEmail) {
  findBill(billId);
  const email = clean(rawEmail, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Ungültige E-Mail-Adresse.');
  assertChanged(statements.setPaypal.run(email || null, memberId, billId), 'Mitglied nicht gefunden.');
}

export function renameBill(billId, rawTitle) {
  const title = clean(rawTitle, 120);
  if (!title) throw new HttpError(400, 'Titel fehlt.');
  assertChanged(statements.rename.run(title, billId), 'Abrechnung nicht gefunden.');
}

export function deleteBill(billId) {
  assertChanged(statements.remove.run(billId), 'Abrechnung nicht gefunden.');
}
