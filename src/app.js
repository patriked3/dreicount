import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { requireLogin, roleOf } from './auth.js';
import { AUTH_ENABLED } from './config.js';
import adminRoutes from './routes/admin.js';
import billRoutes from './routes/bills.js';
import sessionRoutes from './routes/session.js';
import userRoutes from './routes/users.js';
import { HttpError } from './util.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

const app = express();

// nginx sits in front: without this, rate limits would treat all visitors as one IP.
app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      fontSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"],
    },
  },
}));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
}));

app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ extended: false, limit: '8kb' }));

app.use(requireLogin);

app.get('/healthz', (req, res) => res.json({ ok: true }));
app.use(sessionRoutes);

app.get('/api/me', (req, res) => res.json({ role: roleOf(req), authEnabled: AUTH_ENABLED }));
app.use('/api/users', userRoutes);
app.use('/api/tricounts', billRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', () => { throw new HttpError(404, 'Nicht gefunden.'); });

app.use(express.static(PUBLIC_DIR));
app.get('*', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const message = err instanceof HttpError ? err.message : status < 500 ? 'Ungültige Anfrage.' : 'Interner Fehler.';
  res.status(status).json({ error: message });
});

export default app;
