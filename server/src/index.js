import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { config, paths } from './config.js';

import authRoutes from './routes/auth.js';
import feideRoutes from './routes/feide.js';
import userRoutes from './routes/users.js';
import fireRoutes from './routes/firelist.js';
import andaktRoutes from './routes/andakt.js';
import geoRoutes from './routes/geo.js';
import settingsRoutes from './routes/settings.js';
import historyRoutes from './routes/history.js';
import dinnerRoutes from './routes/dinner.js';
import menuRoutes from './routes/menus.js';
import pushRoutes from './routes/push.js';
import notificationRoutes from './routes/notifications.js';
import { createDutyRouter } from './routes/duty.js';
import dormTaskRoutes from './routes/dormTasks.js';
import practiceRoutes from './routes/practice.js';
import demeritRoutes from './routes/demerits.js';
import handbookRoutes from './routes/handbooks.js';
import distributionRoutes from './routes/distribution.js';
import { ensureBootstrapAdmin } from './bootstrap.js';
import { bootstrapSuperadmins } from './permissions.js';
import { startEmailSchedulers } from './emailScheduler.js';
import { startRetentionScheduler } from './retention.js';
import { startAndaktArchiveScheduler } from './andaktArchive.js';
import { startHealthLog, requestMonitor } from './healthLog.js';

await ensureBootstrapAdmin();
bootstrapSuperadmins();

const app = express();
app.disable('x-powered-by');
// Teller forespørsler og logger trege – se healthLog.js. Står først, så
// tiden måles for hele behandlingen.
app.use(requestMonitor);
// Hele systemet bruker UTF-8. express.json og res.json setter allerede
// «charset=utf-8», og databasen (SQLite) lagrer tekst som UTF-8.
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// Enkel sikkerhetsheader-baseline.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// ── API ──────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/auth/feide', feideRoutes);
app.use('/api/users', userRoutes);

// Forteller frontenden hvilke innloggingsmåter som er tilgjengelige.
app.get('/api/config', (req, res) => res.json({ feide: config.feide.enabled }));
app.use('/api/firelist', fireRoutes);
app.use('/api/andakt', andaktRoutes);
app.use('/api/geo', geoRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/dinner', dinnerRoutes);
app.use('/api/menus', menuRoutes);
app.use('/api/push', pushRoutes);
// Varslingssenteret: kopien av varslene administratorene har fått.
app.use('/api/notifications', notificationRoutes);
// Internatvask. Kjøkkentjenesten ligger på /api/dinner/kitchen-duty av
// bakoverkompatibilitet, men bruker samme ruter (se routes/duty.js).
app.use('/api/dorm-duty', createDutyRouter('dorm'));
app.use('/api/dorm-tasks', dormTaskRoutes);
app.use('/api/practice', practiceRoutes);
// Prikkesystemet for internatet.
app.use('/api/demerits', demeritRoutes);
// Håndbøkene (PDF) – kun for innlogget administrator, se routes/handbooks.js.
app.use('/api/handbooks', handbookRoutes);

// utsending: bare på testserveren, så det kan sjekkes utenfra at den er taus.
app.get('/api/health', (req, res) => res.json(config.isStaging ? { ok: true, utsending: 'av' } : { ok: true }));

// ── Nedlastingsside ──────────────────────────────────────────
// «/distribusjon» er den enkle siden elevene sendes til for å laste ned appen.
// Den må ligge foran express.static, som ellers ville servert malen rå.
app.use('/distribusjon', distributionRoutes);

// ── Statiske frontends ───────────────────────────────────────
// Sett eksplisitt charset=utf-8 på alle tekstbaserte filer, slik at norske
// tegn (æ ø å) alltid tolkes riktig i nettleseren.
const UTF8_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
};
app.use(express.static(paths.public, {
  setHeaders: (res, filePath) => {
    const type = UTF8_TYPES[path.extname(filePath).toLowerCase()];
    if (type) res.setHeader('Content-Type', type);
  },
}));

function sendHtmlUtf8(res, file) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.sendFile(file);
}

// Elevapp (PWA) og admin er egne mapper med hash-ruting.
app.get('/', (req, res) => res.redirect('/app/'));
app.get('/app/*', (req, res) => sendHtmlUtf8(res, path.join(paths.public, 'app', 'index.html')));
app.get('/admin/*', (req, res) => sendHtmlUtf8(res, path.join(paths.public, 'admin', 'index.html')));

app.listen(config.port, () => {
  console.log(`\n  Kongshaug Elevapp kjører:`);
  console.log(`  → Elevapp:  http://localhost:${config.port}/app/`);
  console.log(`  → Admin:    http://localhost:${config.port}/admin/`);
  console.log(`  → Nedlasting: http://localhost:${config.port}/distribusjon`);
  console.log(`  (skolens område: ${config.school.lat}, ${config.school.lng} · radius ${config.school.radiusMeters} m)\n`);
  startHealthLog();
  startEmailSchedulers();
  startRetentionScheduler();
  startAndaktArchiveScheduler();
});
