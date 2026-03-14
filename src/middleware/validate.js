import { z } from 'zod';
import { AppError } from './errorHandler.js';

/**
 * MIDDLEWARE — Request Validation
 * Usage: router.post('/login', validate(loginSchema), handler)
 */
export function validate(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse({
      body:   req.body,
      query:  req.query,
      params: req.params,
    });

    if (!result.success) {
      const errors = result.error.flatten();
      const message = Object.entries(errors.fieldErrors)
        .map(([field, msgs]) => `${field}: ${msgs.join(', ')}`)
        .join('; ');
      return next(new AppError(`Validation error — ${message}`, 422));
    }

    // Replace req fields with coerced/validated values
    req.body   = result.data.body   ?? req.body;
    req.query  = result.data.query  ?? req.query;
    req.params = result.data.params ?? req.params;

    next();
  };
}

// ── Reusable Zod schemas ────────────────────────────────────────────────────

const uuidParam = z.object({ id: z.string().uuid() });

export const schemas = {
  // Auth
  login: z.object({
    body: z.object({
      email:    z.string().email(),
      password: z.string().min(8),
    }),
  }),

  refresh: z.object({
    body: z.object({ refreshToken: z.string().min(1) }),
  }),

  // Availability update
  availabilityUpdate: z.object({
    params: uuidParam,
    body: z.object({
      availableCount: z.number().int().min(0).optional(),
      occupiedCount:  z.number().int().min(0).optional(),
      reservedCount:  z.number().int().min(0).optional(),
      offlineCount:   z.number().int().min(0).optional(),
      status:         z.enum(['available','limited','full','unavailable','closed','unknown']).optional(),
      statusDetail:   z.string().max(500).optional(),
      notes:          z.string().max(1000).optional(),
      nextOpening:    z.string().datetime().optional(),
    }).refine(
      (d) => d.availableCount !== undefined || d.status !== undefined,
      { message: 'Provide at least one of availableCount or status' }
    ),
  }),

  // Referral
  createReferral: z.object({
    body: z.object({
      toAgencyId:     z.string().uuid(),
      resourceId:     z.string().uuid().optional(),
      priority:       z.enum(['routine','urgent','emergency']).default('routine'),
      notes:          z.string().max(500).optional(),
      clientToken:    z.string().max(100).optional(),
      clientInitials: z.string().max(10).optional(),
    }),
  }),

  updateReferralStatus: z.object({
    params: uuidParam,
    body: z.object({
      status:        z.enum(['accepted','declined','completed','cancelled']),
      declineReason: z.string().max(500).optional(),
      assignedTo:    z.string().uuid().optional(),
    }),
  }),

  // Alert
  createAlert: z.object({
    body: z.object({
      type:          z.enum(['capacity_critical','new_availability','closure','emergency','weather_event','general']),
      severity:      z.enum(['info','warning','critical']),
      title:         z.string().min(1).max(255),
      message:       z.string().min(1).max(2000),
      isNetworkWide: z.boolean().default(false),
      targetRoles:   z.array(z.enum(['frontline','coordinator','manager','admin'])).optional(),
      expiresAt:     z.string().datetime().optional(),
      resourceId:    z.string().uuid().optional(),
    }),
  }),
};
