import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { userView } from '../views/userView.js';
import { AppError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { auditLog } from '../services/auditService.js';

function signAccess(payload) {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES });
}

function signRefresh(payload) {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_REFRESH_EXPIRES });
}

/**
 * CONTROLLER — Auth
 * Login → JWT access + refresh token pair.
 * Refresh → new access token (rotation).
 * Logout → blacklist refresh token in Redis.
 */
export const authController = {
  /** POST /auth/login */
  async login(req, res) {
    const { email, password } = req.body;

    const user = await User.findByEmail(email);
    if (!user || !user.is_active) {
      throw new AppError('Invalid credentials', 401);
    }

    const valid = await User.verifyPassword(password, user.password_hash);
    if (!valid) throw new AppError('Invalid credentials', 401);

    await User.recordLogin(user.id);

    const payload = { sub: user.id, agencyId: user.agency_id, role: user.role };
    const accessToken  = signAccess(payload);
    const refreshToken = signRefresh(payload);

    // Store refresh token in Redis for revocation support (TTL = 7 days)
    await redis.set(`refresh:${user.id}`, refreshToken, 'EX', 60 * 60 * 24 * 7);

    await auditLog({
      userId: user.id, agencyId: user.agency_id,
      action: 'auth.login', entityType: 'user', entityId: user.id, req,
    });

    res.json({
      accessToken,
      refreshToken,
      user: userView.profile(User.sanitize(user)),
    });
  },

  /** POST /auth/refresh */
  async refresh(req, res) {
    const { refreshToken } = req.body;
    if (!refreshToken) throw new AppError('Refresh token required', 400);

    let payload;
    try {
      payload = jwt.verify(refreshToken, env.JWT_SECRET);
    } catch {
      throw new AppError('Invalid or expired refresh token', 401);
    }

    // Verify token hasn't been revoked
    const stored = await redis.get(`refresh:${payload.sub}`);
    if (stored !== refreshToken) throw new AppError('Refresh token revoked', 401);

    const newAccessToken  = signAccess({ sub: payload.sub, agencyId: payload.agencyId, role: payload.role });
    const newRefreshToken = signRefresh({ sub: payload.sub, agencyId: payload.agencyId, role: payload.role });

    // Rotate refresh token
    await redis.set(`refresh:${payload.sub}`, newRefreshToken, 'EX', 60 * 60 * 24 * 7);

    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken });
  },

  /** POST /auth/logout */
  async logout(req, res) {
    await redis.del(`refresh:${req.user.id}`);

    await auditLog({
      userId: req.user.id, agencyId: req.user.agencyId,
      action: 'auth.logout', entityType: 'user', entityId: req.user.id, req,
    });

    res.json({ message: 'Logged out successfully' });
  },

  /** GET /auth/me */
  async me(req, res) {
    const user = await User.findById(req.user.id);
    if (!user) throw new AppError('User not found', 404);
    res.json({ data: userView.profile(User.sanitize(user)) });
  },
};
