import { Router } from 'express';
import { requireAdmin, roleOf } from '../auth.js';
import * as bills from '../bills.js';

const router = Router();

const sendBill = (req, res, status = 200) => res.status(status).json(bills.loadBill(req.params.id));

router.get('/', (req, res) => res.json(bills.listBills()));
router.post('/', (req, res) => res.status(201).json({ id: bills.createBill(req.body) }));
router.get('/:id', (req, res) => sendBill(req, res));

router.post('/:id/expenses', (req, res) => {
  bills.addExpense(req.params.id, req.body);
  sendBill(req, res, 201);
});
router.put('/:id/expenses/:expenseId', (req, res) => {
  bills.updateExpense(req.params.id, req.params.expenseId, req.body);
  sendBill(req, res);
});
router.delete('/:id/expenses/:expenseId', (req, res) => {
  bills.deleteExpense(req.params.id, req.params.expenseId);
  sendBill(req, res);
});

router.post('/:id/payments', (req, res) => {
  bills.addPayment(req.params.id, req.body);
  sendBill(req, res, 201);
});
router.delete('/:id/payments/:paymentId', (req, res) => {
  bills.deletePayment(req.params.id, req.params.paymentId);
  sendBill(req, res);
});

router.post('/:id/lock-expenses', requireAdmin, (req, res) => {
  bills.lockExpenses(req.params.id);
  sendBill(req, res);
});
router.post('/:id/unlock-expenses', requireAdmin, (req, res) => {
  bills.unlockExpenses(req.params.id);
  sendBill(req, res);
});
router.post('/:id/close', (req, res) => {
  bills.closeBill(req.params.id, { force: roleOf(req) === 'admin' });
  sendBill(req, res);
});
router.post('/:id/reopen', (req, res) => {
  bills.reopenBill(req.params.id);
  sendBill(req, res);
});

router.patch('/:id/members/:memberId', (req, res) => {
  bills.setPaypalEmail(req.params.id, req.params.memberId, req.body?.paypal_email);
  res.json({ ok: true });
});

export default router;
