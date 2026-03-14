import { AppError } from './errorHandler.js';

/**
 * MIDDLEWARE — Role-Based Access Control
 * Usage:  router.post('/agencies', requireRole('admin'), handler)
 *         router.patch('/alerts/:id', requireRole('coordinator', 'manager', 'admin'), handler)
 */

const ROLE_HIERARCHY = { frontline: 0, coordinator: 1, manager: 2, admin: 3 };

/**
 * Require one of the given roles (exact match).
 * req.user must be set by authenticate() first.
 */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError('Not authenticated', 401));
    if (!roles.includes(req.user.role)) {
      return next(new AppError(`Role '${req.user.role}' is not permitted for this action`, 403));
    }
    next();
  };
}

/**
 * Require the user's role to be AT LEAST the given level.
 * e.g. requireMinRole('coordinator') allows coordinator, manager, admin.
 */
export function requireMinRole(minRole) {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError('Not authenticated', 401));
    if ((ROLE_HIERARCHY[req.user.role] ?? -1) < (ROLE_HIERARCHY[minRole] ?? 99)) {
      return next(new AppError(`This action requires at least '${minRole}' role`, 403));
    }
    next();
  };
}

/**
 * Require the user to have a specific permission flag set.
 * Permissions are attached by the auth controller and stored in DB.
 */
export function requirePermission(permKey) {
  return (req, _res, next) => {
    if (!req.user?.permissions?.[permKey]) {
      return next(new AppError(`Missing permission: ${permKey}`, 403));
    }
    next();
  };
}
