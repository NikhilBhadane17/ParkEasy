import { NextFunction, Request, Response } from 'express';
import { config } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { AppError } from '../utils/errors.ts';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.path} not found.`,
    code: 'NOT_FOUND',
    errors: [],
    correlationId: req.correlationId,
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      errors: err.errors,
      correlationId: req.correlationId,
    });
    return;
  }

  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as SyntaxError & { status?: number }).status === 400
  ) {
    res.status(400).json({
      success: false,
      message: 'Malformed JSON request body.',
      code: 'VALIDATION_ERROR',
      errors: [],
      correlationId: req.correlationId,
    });
    return;
  }

  logger.error('unhandled_error', {
    correlationId: req.correlationId,
    error: err instanceof Error ? err.message : String(err),
    stack: config.nodeEnv === 'development' && err instanceof Error ? err.stack : undefined,
  });

  res.status(500).json({
    success: false,
    message: 'An unexpected internal error occurred.',
    code: 'INTERNAL_ERROR',
    errors: [],
    correlationId: req.correlationId,
  });
}
