import { Router } from 'express';
import { requireAdmin } from '../auth.js';
import { deleteBill, renameBill } from '../bills.js';

const router = Router();
router.use(requireAdmin);

router.patch('/tricounts/:id', (req, res) => {
  renameBill(req.params.id, req.body?.title);
  res.json({ ok: true });
});
router.delete('/tricounts/:id', (req, res) => {
  deleteBill(req.params.id);
  res.json({ ok: true });
});

export default router;
