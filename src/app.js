/**
 * HavenLink — API Entry Point
 * Express app + Socket.io real-time server
 *
 * MVC Layer Map:
 *   Routes      → src/routes/
 *   Controllers → src/controllers/
 *   Models      → src/models/
 *   Views       → src/views/
 *   Services    → src/services/
 *   Middleware  → src/middleware/
 */

import './config/env.js';           // Validates env vars on startup
import { createServer } from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { env } from './config/env.js';
import { db } from './config/database.js';
import { redis } from './config/redis.js';
import { initRealtime } from './services/realtimeService.js';
import { scheduleHifsSync } from './services/hifsAdapter.js';
import { errorHandler } from './middleware/errorHandler.js';

// ── Routes ───────────────────────────────────────────────────────────────────
import authRoutes      from './routes/authRoutes.js';
import agencyRoutes    from './routes/agencyRoutes.js';
import resourceRoutes  from './routes/resourceRoutes.js';
import referralRoutes  from './routes/referralRoutes.js';
import alertRoutes     from './routes/alertRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';

// =============================================================================
// Express app
// =============================================================================

const app = express();

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet());
app.set('trust proxy', 1);  // Required when behind a reverse proxy (Railway/Render)

// ── CORS ─────────────────────────────────────────────────────────────────────
app.use(cors({
  origin:      env.ALLOWED_ORIGINS.split(','),
  credentials: true,
}));

// ── Body parsing ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));

// ── Global rate limiting ──────────────────────────────────────────────────────
app.use(rateLimit({
  windowMs:         60 * 1000,   // 1 minute
  max:              200,          // per IP
  standardHeaders:  true,
  legacyHeaders:    false,
  message:          { error: { message: 'Too many requests, please slow down.' } },
}));

// ── Health check (no auth, used by load balancer) ─────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'havenlink-api',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// =============================================================================
// MVC Route mounting
// Controller ← Route ← HTTP request
// =============================================================================

app.use('/api/auth',      authRoutes);
app.use('/api/agencies',  agencyRoutes);
app.use('/api/resources', resourceRoutes);
app.use('/api/referrals', referralRoutes);
app.use('/api/alerts',    alertRoutes);
app.use('/api/dashboard', dashboardRoutes);

// 404 handler (must be after all routes)
app.use((_req, res) => {
  res.status(404).json({ error: { message: 'Route not found' } });
});

// Global error handler (must be last, must have 4 params)
app.use(errorHandler);

// =============================================================================
// HTTP + WebSocket server
// =============================================================================

const httpServer = createServer(app);

// Initialize Socket.io with the shared HTTP server
initRealtime(httpServer);

// =============================================================================
// Startup
// =============================================================================

async function start() {
  // Verify database connectivity
  await db.query('SELECT 1');
  console.info('[DB] PostgreSQL connected');

  // Verify Redis connectivity
  await redis.connect();
  console.info('[Redis] Connected');

  // Schedule HIFIS sync if configured
  scheduleHifsSync(
    env.HIFIS_SYNC_INTERVAL_MINUTES,
    process.env.HIFIS_API_URL,
    process.env.HIFIS_API_KEY,
  );

  httpServer.listen(env.PORT, () => {
    console.info(`
╔══════════════════════════════════════════════════════╗
║  HavenLink API — running on port ${env.PORT}              ║
║  Environment: ${env.NODE_ENV.padEnd(38)}║
║  Real-time:   WebSocket (Socket.io)                  ║
╚══════════════════════════════════════════════════════╝
    `);
  });
}

start().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});

export { app, httpServer };
