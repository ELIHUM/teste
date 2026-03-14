import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { createAdapter } from '@socket.io/redis-adapter';
import { redis } from '../config/redis.js';
import { env } from '../config/env.js';

/**
 * SERVICE — Real-Time (Socket.io)
 * Bootstraps Socket.io, authenticates connections via JWT,
 * and subscribes to Redis pub/sub channels to push events to clients.
 *
 * Event flow:
 *   Controller → redis.publish(channel, payload)
 *   → Redis pub/sub → Socket.io adapter → connected browser clients
 */

let io;

export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin:      env.ALLOWED_ORIGINS.split(','),
      credentials: true,
    },
    // Graceful transport fallback: WebSocket → long-polling
    transports: ['websocket', 'polling'],
  });

  // Redis adapter: all Socket.io nodes share the same pub/sub bus
  const pubClient = redis.duplicate();
  const subClient = redis.duplicate();
  io.adapter(createAdapter(pubClient, subClient));

  // ── JWT Auth handshake ────────────────────────────────────────────────────
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token
      ?? socket.handshake.headers?.authorization?.replace('Bearer ', '');

    if (!token) return next(new Error('Authentication required'));

    try {
      const payload = jwt.verify(token, env.JWT_SECRET);
      socket.data.user = { id: payload.sub, agencyId: payload.agencyId, role: payload.role };
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  // ── Connection handler ────────────────────────────────────────────────────
  io.on('connection', (socket) => {
    const { id: userId, agencyId, role } = socket.data.user;
    console.info(`[WS] Connected: ${userId} (${role}) agency=${agencyId}`);

    // Each connection joins their agency room + a global network room
    socket.join(`agency:${agencyId}`);
    socket.join('network');

    // Coordinators/admins also join the coordinator room
    if (['coordinator', 'manager', 'admin'].includes(role)) {
      socket.join('coordinators');
    }

    socket.on('disconnect', (reason) => {
      console.info(`[WS] Disconnected: ${userId} — ${reason}`);
    });
  });

  // ── Redis → Socket.io bridge ─────────────────────────────────────────────
  // Subscribe to all HavenLink channels and fan out to relevant rooms
  const subscriber = redis.duplicate();
  subscriber.psubscribe('availability:*', 'alert:*', 'referral:*');

  subscriber.on('pmessage', (_pattern, channel, message) => {
    let payload;
    try {
      payload = JSON.parse(message);
    } catch {
      return;
    }

    // Availability updates → emit to entire network
    if (channel === 'availability:updated') {
      io.to('network').emit('availability:updated', payload);
    }

    // Capacity critical → coordinators + affected agency
    if (channel === 'alert:capacity_critical') {
      io.to('coordinators').emit('alert:capacity_critical', payload);
      io.to(`agency:${payload.agencyId}`).emit('alert:capacity_critical', payload);
    }

    // Network-wide alert → all
    if (channel === 'alert:network') {
      io.to('network').emit('alert:new', payload);
    }

    // Agency-specific alert
    if (channel.startsWith('alert:agency:')) {
      const agencyId = channel.replace('alert:agency:', '');
      io.to(`agency:${agencyId}`).emit('alert:new', payload);
    }

    // Referral notifications → receiving agency
    if (channel.startsWith('referral:new:')) {
      const agencyId = channel.replace('referral:new:', '');
      io.to(`agency:${agencyId}`).emit('referral:new', payload);
    }

    // Referral status update → originating agency
    if (channel.startsWith('referral:status:')) {
      const agencyId = channel.replace('referral:status:', '');
      io.to(`agency:${agencyId}`).emit('referral:status_changed', payload);
    }
  });

  console.info('[WS] Socket.io server initialized');
  return io;
}

export function getIo() {
  if (!io) throw new Error('Socket.io not initialized — call initRealtime() first');
  return io;
}
