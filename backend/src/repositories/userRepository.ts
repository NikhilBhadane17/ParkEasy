import { ParkEaseDatabase } from '../config/database.ts';
import {
  AccountStatus,
  PasswordResetRecord,
  PublicUserDTO,
  RefreshTokenRecord,
  UserRecord,
} from '../models/types.ts';
import { IUserRepository } from './interfaces.ts';

function toUserRecord(row: Record<string, unknown> | undefined): UserRecord | null {
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    phone: String(row.phone),
    passwordHash: String(row.passwordHash),
    role: row.role as UserRecord['role'],
    status: row.status as AccountStatus,
    providerId: row.providerId ? String(row.providerId) : undefined,
    mfaVerified: Boolean(row.mfaVerified),
    tokenVersion: Number(row.tokenVersion),
    failedLoginAttempts: Number(row.failedLoginAttempts),
    lockedUntil: row.lockedUntil ? String(row.lockedUntil) : undefined,
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

export function toPublicUserDTO(user: UserRecord): PublicUserDTO {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    ...(user.providerId ? { providerId: user.providerId } : {}),
    ...(user.mfaVerified ? { mfaVerified: true } : {}),
  };
}

export class UserRepository implements IUserRepository {
  constructor(private readonly db: ParkEaseDatabase) {}

  async findById(id: string): Promise<UserRecord | null> {
    const row = this.db.sqlite.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return toUserRecord(row);
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
      .get(email.trim()) as Record<string, unknown> | undefined;
    return toUserRecord(row);
  }

  async listAll(): Promise<UserRecord[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM users ORDER BY createdAt DESC')
      .all() as Record<string, unknown>[];
    return rows.map((r) => toUserRecord(r)!);
  }

  async searchForAdmin(query: string): Promise<UserRecord[]> {
    const q = `%${query.trim().toLowerCase()}%`;
    const rows = this.db.sqlite
      .prepare(
        `SELECT * FROM users WHERE LOWER(name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(phone) LIKE ? ORDER BY createdAt DESC`
      )
      .all(q, q, q) as Record<string, unknown>[];
    return rows.map((r) => toUserRecord(r)!);
  }

  async create(user: UserRecord): Promise<UserRecord> {
    this.db.sqlite
      .prepare(
        `INSERT INTO users (id, name, email, phone, passwordHash, role, status, providerId, mfaVerified, tokenVersion, failedLoginAttempts, lockedUntil, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        user.id,
        user.name,
        user.email.toLowerCase(),
        user.phone,
        user.passwordHash,
        user.role,
        user.status,
        user.providerId ?? null,
        user.mfaVerified ? 1 : 0,
        user.tokenVersion,
        user.failedLoginAttempts,
        user.lockedUntil ?? null,
        user.createdAt,
        user.updatedAt
      );
    return user;
  }

  async updateProfile(userId: string, name: string, phone: string, updatedAt: string): Promise<UserRecord | null> {
    this.db.sqlite
      .prepare('UPDATE users SET name = ?, phone = ?, updatedAt = ? WHERE id = ?')
      .run(name, phone, updatedAt, userId);
    return this.findById(userId);
  }

  async recordFailedLogin(userId: string, attempts: number, lockedUntil: string | null, updatedAt: string): Promise<void> {
    this.db.sqlite
      .prepare('UPDATE users SET failedLoginAttempts = ?, lockedUntil = ?, updatedAt = ? WHERE id = ?')
      .run(attempts, lockedUntil, updatedAt, userId);
  }

  async resetFailedLogin(userId: string, updatedAt: string): Promise<void> {
    this.db.sqlite
      .prepare('UPDATE users SET failedLoginAttempts = 0, lockedUntil = NULL, updatedAt = ? WHERE id = ?')
      .run(updatedAt, userId);
  }

  async updatePasswordAndBumpVersion(userId: string, passwordHash: string, updatedAt: string): Promise<void> {
    this.db.sqlite
      .prepare(
        'UPDATE users SET passwordHash = ?, tokenVersion = tokenVersion + 1, failedLoginAttempts = 0, lockedUntil = NULL, updatedAt = ? WHERE id = ?'
      )
      .run(passwordHash, updatedAt, userId);
  }

  async updateStatus(userId: string, status: AccountStatus, updatedAt: string): Promise<UserRecord | null> {
    const bump = status === 'suspended' ? 1 : 0;
    this.db.sqlite
      .prepare('UPDATE users SET status = ?, tokenVersion = tokenVersion + ?, updatedAt = ? WHERE id = ?')
      .run(status, bump, updatedAt, userId);
    return this.findById(userId);
  }

  async createRefreshToken(rec: RefreshTokenRecord): Promise<void> {
    this.db.sqlite
      .prepare(
        `INSERT INTO refresh_tokens (id, userId, familyId, tokenHash, expiresAt, revokedAt, replacedById, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        rec.id,
        rec.userId,
        rec.familyId,
        rec.tokenHash,
        rec.expiresAt,
        rec.revokedAt ?? null,
        rec.replacedById ?? null,
        rec.createdAt
      );
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM refresh_tokens WHERE tokenHash = ?')
      .get(tokenHash) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.userId),
      familyId: String(row.familyId),
      tokenHash: String(row.tokenHash),
      expiresAt: String(row.expiresAt),
      revokedAt: row.revokedAt ? String(row.revokedAt) : undefined,
      replacedById: row.replacedById ? String(row.replacedById) : undefined,
      createdAt: String(row.createdAt),
    };
  }

  async revokeRefreshToken(id: string, revokedAt: string, replacedById?: string): Promise<void> {
    this.db.sqlite
      .prepare('UPDATE refresh_tokens SET revokedAt = ?, replacedById = COALESCE(?, replacedById) WHERE id = ?')
      .run(revokedAt, replacedById ?? null, id);
  }

  async revokeRefreshFamily(familyId: string, revokedAt: string): Promise<void> {
    this.db.sqlite
      .prepare('UPDATE refresh_tokens SET revokedAt = COALESCE(revokedAt, ?) WHERE familyId = ?')
      .run(revokedAt, familyId);
  }

  async revokeAllUserRefreshTokens(userId: string, revokedAt: string): Promise<void> {
    this.db.sqlite
      .prepare('UPDATE refresh_tokens SET revokedAt = COALESCE(revokedAt, ?) WHERE userId = ?')
      .run(revokedAt, userId);
  }

  async createPasswordReset(rec: PasswordResetRecord): Promise<void> {
    this.db.sqlite
      .prepare(
        `INSERT INTO password_resets (id, userId, tokenHash, expiresAt, usedAt, createdAt)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(rec.id, rec.userId, rec.tokenHash, rec.expiresAt, rec.usedAt ?? null, rec.createdAt);
  }

  async findPasswordResetByHash(tokenHash: string): Promise<PasswordResetRecord | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM password_resets WHERE tokenHash = ?')
      .get(tokenHash) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.userId),
      tokenHash: String(row.tokenHash),
      expiresAt: String(row.expiresAt),
      usedAt: row.usedAt ? String(row.usedAt) : undefined,
      createdAt: String(row.createdAt),
    };
  }

  async markPasswordResetUsed(id: string, usedAt: string): Promise<void> {
    this.db.sqlite.prepare('UPDATE password_resets SET usedAt = ? WHERE id = ?').run(usedAt, id);
  }
}
