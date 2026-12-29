import { Router } from 'express';
import { requireAdmin } from '../auth.js';
import db from '../db.js';
import { HttpError, clean, genId } from '../util.js';

const router = Router();

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT id, name FROM users ORDER BY name COLLATE NOCASE').all());
});

router.post('/', (req, res) => {
  const name = clean(req.body?.name, 60);
  if (!name) throw new HttpError(400, 'Name fehlt.');
  const existing = db.prepare('SELECT id, name FROM users WHERE name = ? COLLATE NOCASE').get(name);
  if (existing) return res.json(existing);
  const id = genId(8);
  db.prepare('INSERT INTO users (id, name) VALUES (?, ?)').run(id, name);
  res.status(201).json({ id, name });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (!result.changes) throw new HttpError(404, 'Person nicht gefunden.');
  res.json({ ok: true });
});

export default router;
