import { Request, Response } from 'express';
import { config } from '../config/env.ts';
import { REFRESH_COOKIE_NAME } from '../constants/index.ts';
import { AuthService } from '../services/authService.ts';
import { ValidationError } from '../utils/errors.ts';
import {
  validateLogin,
  validateRegisterCustomer,
  validateRegisterProvider,
} from '../validators/schemas.ts';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
    path: '/api/v1/auth',
    maxAge: config.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  });
}

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const body = validateRegisterCustomer(req.body);
    const session = await this.authService.registerCustomer({
      ...body,
      correlationId: req.correlationId,
    });
    setRefreshCookie(res, session.refreshToken);
    res.status(201).json({
      success: true,
      data: { accessToken: session.accessToken, user: session.user },
    });
  };

  registerProvider = async (req: Request, res: Response): Promise<void> => {
    const body = validateRegisterProvider(req.body);
    const session = await this.authService.registerProvider({
      ...body,
      correlationId: req.correlationId,
    });
    setRefreshCookie(res, session.refreshToken);
    res.status(201).json({
      success: true,
      data: {
        accessToken: session.accessToken,
        user: session.user,
        providerProfile: session.providerProfile,
      },
    });
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const body = validateLogin(req.body);
    const session = await this.authService.login({
      ...body,
      correlationId: req.correlationId,
    });
    setRefreshCookie(res, session.refreshToken);
    res.status(200).json({
      success: true,
      data: {
        accessToken: session.accessToken,
        user: session.user,
        providerProfile: session.providerProfile,
      },
    });
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const cookies = parseCookies(req.header('cookie'));
    const session = await this.authService.refresh(cookies[REFRESH_COOKIE_NAME]);
    setRefreshCookie(res, session.refreshToken);
    res.status(200).json({
      success: true,
      data: {
        accessToken: session.accessToken,
        user: session.user,
        providerProfile: session.providerProfile,
      },
    });
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const cookies = parseCookies(req.header('cookie'));
    await this.authService.logout(cookies[REFRESH_COOKIE_NAME]);
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
    res.status(204).end();
  };

  forgotPassword = async (req: Request, res: Response): Promise<void> => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) {
      throw new ValidationError('Email address is required.');
    }
    const result = await this.authService.requestPasswordReset(email, req.correlationId);
    res.status(200).json({
      success: true,
      data: {
        message: 'If an account matches this email, reset instructions have been issued.',
        ...(result.resetToken ? { resetToken: result.resetToken } : {}),
      },
    });
  };

  resetPassword = async (req: Request, res: Response): Promise<void> => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    await this.authService.resetPassword(token, newPassword, req.correlationId);
    res.status(200).json({
      success: true,
      data: { message: 'Password updated successfully.' },
    });
  };
}
