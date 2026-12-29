import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { endSession, roleForPassword, roleOf, startSession } from '../auth.js';
import { loginPage } from '../login-page.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/login', (req, res) => {
  if (roleOf(req)) return res.redirect('/');
  res.type('html').send(loginPage(req.query.e === '1'));
});

router.post('/login', loginLimiter, (req, res) => {
  const role = roleForPassword(req.body?.password || '');
  if (!role) return res.redirect('/login?e=1');
  startSession(req, res, role);
  res.redirect('/');
});

router.get('/logout', (req, res) => {
  endSession(res);
  res.redirect('/login');
});

export default router;
