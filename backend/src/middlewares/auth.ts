import { NextFunction, Request, Response } from 'express';
import { config } from '../config/env.ts';
import { UserRole } from '../models/types.ts';
import { IUserRepository } from '../repositories/interfaces.ts';
import { verifyAccessToken } from '../utils/crypto.ts';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.ts';

export function createAuthenticateMiddleware(userRepo: IUserRepository) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.header('authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        next(new UnauthorizedError('Authentication token is required.'));
        return;
      }

      const token = authHeader.slice('Bearer '.length).trim();
      const payload = verifyAccessToken(token, config.jwtAccessSecret);
      if (!payload) {
        next(new UnauthorizedError('Invalid or expired authentication token.'));
        return;
      }

      const user = await userRepo.findById(payload.sub);
      if (!user || user.tokenVersion !== payload.tokenVersion) {
        next(new UnauthorizedError('Session is no longer valid. Please sign in again.'));
        return;
      }

      if (user.status === 'suspended') {
        next(new ForbiddenError('This account is suspended. Contact platform support.'));
        return;
      }

      // Tenant context (providerId) is strictly resolved server-side from the user record
      req.auth = {
        userId: user.id,
        role: user.role,
        tenantId: user.role === 'provider' ? user.providerId ?? null : null,
        userName: user.name,
        correlationId: req.correlationId,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      next(new ForbiddenError(`Access restricted to ${allowedRoles.join(' / ')} accounts.`));
      return;
    }
    if (req.auth.role === 'provider' && !req.auth.tenantId) {
      next(new ForbiddenError('Provider tenant context is missing.'));
      return;
    }
    next();
  };
}
