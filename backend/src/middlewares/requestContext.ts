import { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger.ts';
import { RequestContext } from '../models/types.ts';
import { generateId } from '../utils/crypto.ts';

declare global {
  namespace Express {
    interface Request {
      correlationId: string;
      rawBody?: string;
      auth?: RequestContext;
    }
  }
}

export function requestIdAndLogger(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-correlation-id');
  const correlationId =
    incomingId && /^[a-zA-Z0-9_-]{6,64}$/.test(incomingId) ? incomingId : generateId('req');
  req.correlationId = correlationId;
  res.setHeader('x-correlation-id', correlationId);

  const startedAt = Date.now();
  res.on('finish', () => {
    logger.info('http_request', {
      correlationId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
      actorId: req.auth?.userId,
      actorRole: req.auth?.role,
      providerId: req.auth?.tenantId ?? undefined,
    });
  });

  next();
}
