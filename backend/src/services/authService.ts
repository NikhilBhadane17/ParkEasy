import { config } from '../config/env.ts';
import {
  LOGIN_LOCKOUT_MINUTES,
  MAX_FAILED_LOGIN_ATTEMPTS,
  PASSWORD_RESET_TTL_MINUTES,
} from '../constants/index.ts';
import { ProviderProfile, PublicUserDTO, UserRecord } from '../models/types.ts';
import {
  IDatabase,
  IProviderListingRepository,
  ISupportAuditRepository,
  IUserRepository,
} from '../repositories/interfaces.ts';
import { toPublicUserDTO } from '../repositories/userRepository.ts';
import {
  generateId,
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  signAccessToken,
  verifyPassword,
} from '../utils/crypto.ts';
import { ConflictError, ForbiddenError, UnauthorizedError, ValidationError } from '../utils/errors.ts';

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  user: PublicUserDTO;
  providerProfile: ProviderProfile | null;
}

export class AuthService {
  constructor(
    private readonly db: IDatabase,
    private readonly userRepo: IUserRepository,
    private readonly providerRepo: IProviderListingRepository,
    private readonly supportRepo: ISupportAuditRepository
  ) {}

  private async issueTokens(
    user: UserRecord,
    familyId?: string
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const accessToken = signAccessToken(
      { sub: user.id, role: user.role, tokenVersion: user.tokenVersion },
      config.jwtAccessSecret,
      config.accessTokenTtlSeconds
    );
    const rawRefresh = generateOpaqueToken(32);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000).toISOString();

    await this.userRepo.createRefreshToken({
      id: generateId('rt'),
      userId: user.id,
      familyId: familyId || generateId('fam'),
      tokenHash: sha256Hex(rawRefresh),
      expiresAt,
      createdAt: now.toISOString(),
    });

    return { accessToken, refreshToken: rawRefresh };
  }

  async registerCustomer(input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    correlationId: string;
  }): Promise<AuthSessionResult> {
    const existing = await this.userRepo.findByEmail(input.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists.');
    }

    const nowIso = new Date().toISOString();
    const user: UserRecord = {
      id: generateId('usr'),
      name: input.name,
      email: input.email.toLowerCase(),
      phone: input.phone,
      passwordHash: hashPassword(input.password),
      role: 'customer',
      status: 'active',
      tokenVersion: 1,
      failedLoginAttempts: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const tokens = await this.db.runInTransaction(async () => {
      await this.userRepo.create(user);
      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: user.id,
        actorName: user.name,
        actorRole: 'customer',
        action: 'auth.registered_customer',
        target: user.email,
        reason: 'New customer registration',
        correlationId: input.correlationId,
      });
      return this.issueTokens(user);
    });

    return {
      ...tokens,
      user: toPublicUserDTO(user),
      providerProfile: null,
    };
  }

  async registerProvider(input: {
    ownerName: string;
    businessName: string;
    email: string;
    phone: string;
    facilityType: 'commercial' | 'residential';
    password: string;
    correlationId: string;
  }): Promise<AuthSessionResult> {
    const existing = await this.userRepo.findByEmail(input.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists.');
    }

    const nowIso = new Date().toISOString();
    const providerId = generateId('prov');
    const userId = generateId('usr');

    const user: UserRecord = {
      id: userId,
      name: input.ownerName,
      email: input.email.toLowerCase(),
      phone: input.phone,
      passwordHash: hashPassword(input.password),
      role: 'provider',
      status: 'active',
      providerId,
      tokenVersion: 1,
      failedLoginAttempts: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const profile: ProviderProfile = {
      id: providerId,
      userId,
      businessName: input.businessName,
      ownerName: input.ownerName,
      contactPhone: input.phone,
      contactEmail: input.email.toLowerCase(),
      facilityType: input.facilityType,
      status: 'pending',
      submittedAt: nowIso,
    };

    const tokens = await this.db.runInTransaction(async () => {
      await this.userRepo.create(user);
      await this.providerRepo.createProvider(profile);
      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: user.id,
        actorName: user.name,
        actorRole: 'provider',
        action: 'provider.application_submitted',
        target: `${profile.businessName} (${profile.id})`,
        reason: 'Provider onboarding application submitted',
        correlationId: input.correlationId,
      });
      return this.issueTokens(user);
    });

    return {
      ...tokens,
      user: toPublicUserDTO(user),
      providerProfile: profile,
    };
  }

  async login(input: { email: string; password: string; correlationId: string }): Promise<AuthSessionResult> {
    const user = await this.userRepo.findByEmail(input.email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password.');
    }

    const now = new Date();
    const nowIso = now.toISOString();

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > now.getTime()) {
      throw new UnauthorizedError('Account temporarily locked due to failed attempts. Try again later.');
    }

    if (!verifyPassword(input.password, user.passwordHash)) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const lockedUntil =
        nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
          ? new Date(now.getTime() + LOGIN_LOCKOUT_MINUTES * 60 * 1000).toISOString()
          : null;
      await this.userRepo.recordFailedLogin(user.id, nextAttempts, lockedUntil, nowIso);
      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.login_failed',
        target: user.email,
        reason: lockedUntil ? 'Invalid password — account locked' : 'Invalid password',
        correlationId: input.correlationId,
      });
      throw new UnauthorizedError('Invalid email or password.');
    }

    if (user.status === 'suspended') {
      throw new ForbiddenError('This account is suspended. Contact platform support.');
    }

    const tokens = await this.db.runInTransaction(async () => {
      await this.userRepo.resetFailedLogin(user.id, nowIso);
      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.login_succeeded',
        target: user.email,
        reason: 'Credentials verified',
        correlationId: input.correlationId,
      });
      return this.issueTokens(user);
    });

    const providerProfile =
      user.role === 'provider' && user.providerId
        ? await this.providerRepo.findProviderById(user.providerId)
        : null;

    return {
      ...tokens,
      user: toPublicUserDTO(user),
      providerProfile,
    };
  }

  async refresh(rawRefreshToken: string | undefined): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedError('Refresh token is missing.');
    }
    const tokenHash = sha256Hex(rawRefreshToken);
    const stored = await this.userRepo.findRefreshTokenByHash(tokenHash);
    if (!stored) {
      throw new UnauthorizedError('Invalid refresh token.');
    }

    const nowIso = new Date().toISOString();

    if (stored.revokedAt) {
      await this.userRepo.revokeRefreshFamily(stored.familyId, nowIso);
      throw new UnauthorizedError('Refresh token reuse detected. Please sign in again.');
    }

    if (new Date(stored.expiresAt).getTime() <= Date.now()) {
      throw new UnauthorizedError('Refresh token expired. Please sign in again.');
    }

    const user = await this.userRepo.findById(stored.userId);
    if (!user || user.status === 'suspended') {
      throw new UnauthorizedError('Account unavailable.');
    }

    const tokens = await this.db.runInTransaction(async () => {
      const next = await this.issueTokens(user, stored.familyId);
      const nextStored = await this.userRepo.findRefreshTokenByHash(sha256Hex(next.refreshToken));
      await this.userRepo.revokeRefreshToken(stored.id, nowIso, nextStored?.id);
      return next;
    });

    const providerProfile =
      user.role === 'provider' && user.providerId
        ? await this.providerRepo.findProviderById(user.providerId)
        : null;

    return {
      ...tokens,
      user: toPublicUserDTO(user),
      providerProfile,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const stored = await this.userRepo.findRefreshTokenByHash(sha256Hex(rawRefreshToken));
    if (!stored) return;
    await this.userRepo.revokeRefreshFamily(stored.familyId, new Date().toISOString());
  }

  async requestPasswordReset(email: string, correlationId: string): Promise<{ resetToken?: string }> {
    const user = await this.userRepo.findByEmail(email);
    if (!user) {
      return {};
    }
    const rawToken = generateOpaqueToken(24);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000).toISOString();

    await this.db.runInTransaction(async () => {
      await this.userRepo.createPasswordReset({
        id: generateId('pwr'),
        userId: user.id,
        tokenHash: sha256Hex(rawToken),
        expiresAt,
        createdAt: now.toISOString(),
      });
      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: now.toISOString(),
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.password_reset_requested',
        target: user.email,
        reason: 'Single-use password reset token generated',
        correlationId,
      });
    });

    return config.nodeEnv !== 'production' ? { resetToken: rawToken } : {};
  }

  async resetPassword(token: string, newPassword: string, correlationId: string): Promise<void> {
    if (!token || newPassword.length < 6) {
      throw new ValidationError('Valid reset token and password (min 6 chars) are required.');
    }
    const rec = await this.userRepo.findPasswordResetByHash(sha256Hex(token));
    if (!rec || rec.usedAt || new Date(rec.expiresAt).getTime() <= Date.now()) {
      throw new ValidationError('Invalid or expired password reset token.');
    }

    const user = await this.userRepo.findById(rec.userId);
    if (!user) {
      throw new ValidationError('Invalid reset token.');
    }

    const nowIso = new Date().toISOString();
    await this.db.runInTransaction(async () => {
      await this.userRepo.markPasswordResetUsed(rec.id, nowIso);
      await this.userRepo.updatePasswordAndBumpVersion(user.id, hashPassword(newPassword), nowIso);
      await this.userRepo.revokeAllUserRefreshTokens(user.id, nowIso);
      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.password_reset_completed',
        target: user.email,
        reason: 'Password reset via single-use token; active sessions invalidated',
        correlationId,
      });
    });
  }
}
