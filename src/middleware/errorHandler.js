/**
 * MIDDLEWARE — Error Handler
 * Centralized error formatting. Controllers throw AppError; this catches everything.
 */

export class AppError extends Error {
  constructor(message, statusCode = 500, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

/** Express async wrapper — eliminates try/catch in every controller */
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/** Global Express error middleware (must have 4 params) */
export function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode ?? 500;
  const isOperational = err.isOperational ?? false;

  // Log unexpected errors
  if (!isOperational) {
    console.error('[ERROR]', err);
  }

  res.status(statusCode).json({
    error: {
      message: isOperational ? err.message : 'Internal server error',
      code:    err.code ?? null,
      ...(process.env.NODE_ENV === 'development' && !isOperational
        ? { stack: err.stack }
        : {}),
    },
  });
}
