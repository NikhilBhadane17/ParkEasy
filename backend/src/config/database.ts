import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { IDatabase } from '../repositories/interfaces.ts';
import { config } from './env.ts';

export class ParkEaseDatabase implements IDatabase {
  public readonly driver = 'sqlite' as const;
  public readonly sqlite: DatabaseSync;
  public readonly filePath: string;
  private inTransaction = false;
  private txChain: Promise<void> = Promise.resolve();

  constructor(filePath: string = config.sqlitePath) {
    this.filePath = filePath;
    if (filePath !== ':memory:') {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
    }
    this.sqlite = new DatabaseSync(filePath);
    this.sqlite.exec('PRAGMA journal_mode = WAL;');
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
    this.sqlite.exec('PRAGMA busy_timeout = 5000;');
    this.initSchema();
  }

  private initSchema(): void {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        phone TEXT NOT NULL,
        passwordHash TEXT NOT NULL,
        role TEXT NOT NULL,
        status TEXT NOT NULL,
        providerId TEXT,
        mfaVerified INTEGER NOT NULL DEFAULT 0,
        tokenVersion INTEGER NOT NULL DEFAULT 1,
        failedLoginAttempts INTEGER NOT NULL DEFAULT 0,
        lockedUntil TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL,
        familyId TEXT NOT NULL,
        tokenHash TEXT NOT NULL UNIQUE,
        expiresAt TEXT NOT NULL,
        revokedAt TEXT,
        replacedById TEXT,
        createdAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(userId);
      CREATE INDEX IF NOT EXISTS idx_refresh_family ON refresh_tokens(familyId);

      CREATE TABLE IF NOT EXISTS password_resets (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL,
        tokenHash TEXT NOT NULL UNIQUE,
        expiresAt TEXT NOT NULL,
        usedAt TEXT,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS provider_profiles (
        id TEXT PRIMARY KEY,
        userId TEXT NOT NULL UNIQUE,
        businessName TEXT NOT NULL,
        ownerName TEXT NOT NULL,
        contactPhone TEXT NOT NULL,
        contactEmail TEXT NOT NULL,
        facilityType TEXT NOT NULL,
        status TEXT NOT NULL,
        submittedAt TEXT NOT NULL,
        reviewReason TEXT
      );

      CREATE TABLE IF NOT EXISTS parking_listings (
        id TEXT PRIMARY KEY,
        refCode TEXT NOT NULL UNIQUE,
        providerId TEXT NOT NULL,
        providerName TEXT NOT NULL,
        name TEXT NOT NULL,
        area TEXT NOT NULL,
        address TEXT NOT NULL,
        city TEXT NOT NULL,
        landmark TEXT NOT NULL,
        distanceMeters REAL NOT NULL,
        mapPositionJson TEXT NOT NULL,
        facilityKind TEXT NOT NULL,
        facilityLabel TEXT NOT NULL,
        description TEXT NOT NULL,
        totalCapacity INTEGER NOT NULL,
        pricePerHourInr REAL NOT NULL,
        operatingHoursJson TEXT NOT NULL,
        supportedVehiclesJson TEXT NOT NULL,
        maxHeightMeters REAL,
        cancellationCutoffHours INTEGER NOT NULL,
        accessInstructions TEXT NOT NULL,
        securityNotes TEXT NOT NULL,
        highlightsJson TEXT NOT NULL,
        imageUrl TEXT NOT NULL,
        approvalStatus TEXT NOT NULL,
        reviewReason TEXT,
        isActive INTEGER NOT NULL,
        instantConfirm INTEGER NOT NULL,
        rating REAL NOT NULL,
        reviewCount INTEGER NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_listings_provider ON parking_listings(providerId, approvalStatus);
      CREATE INDEX IF NOT EXISTS idx_listings_public ON parking_listings(approvalStatus, isActive, area);

      CREATE TABLE IF NOT EXISTS availability_blocks (
        id TEXT PRIMARY KEY,
        listingId TEXT NOT NULL,
        providerId TEXT NOT NULL,
        startIso TEXT NOT NULL,
        endIso TEXT NOT NULL,
        blockedSpaces INTEGER NOT NULL,
        reason TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_blocks_listing ON availability_blocks(listingId, providerId);

      CREATE TABLE IF NOT EXISTS vehicles (
        id TEXT PRIMARY KEY,
        customerId TEXT NOT NULL,
        type TEXT NOT NULL,
        registrationNumber TEXT NOT NULL,
        nickname TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_vehicles_customer ON vehicles(customerId);

      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        reference TEXT NOT NULL UNIQUE,
        customerId TEXT NOT NULL,
        customerName TEXT NOT NULL,
        listingId TEXT NOT NULL,
        providerId TEXT NOT NULL,
        listingName TEXT NOT NULL,
        listingArea TEXT NOT NULL,
        listingAddress TEXT NOT NULL,
        listingImageUrl TEXT NOT NULL,
        vehicleType TEXT NOT NULL,
        vehicleReg TEXT NOT NULL,
        startIso TEXT NOT NULL,
        endIso TEXT NOT NULL,
        durationHours REAL NOT NULL,
        hourlyRate REAL NOT NULL,
        baseAmount REAL NOT NULL,
        platformFee REAL NOT NULL,
        gstAmount REAL NOT NULL,
        totalAmount REAL NOT NULL,
        cancellationPolicyText TEXT NOT NULL,
        cancellationCutoffHours INTEGER NOT NULL,
        accessInstructions TEXT NOT NULL,
        status TEXT NOT NULL,
        paymentStatus TEXT NOT NULL,
        paymentMethod TEXT NOT NULL,
        paymentReference TEXT NOT NULL,
        idempotencyKey TEXT NOT NULL,
        holdExpiresAt TEXT,
        createdAt TEXT NOT NULL,
        checkInAt TEXT,
        checkInActor TEXT,
        completedAt TEXT,
        completedActor TEXT,
        cancelledAt TEXT,
        cancelledBy TEXT,
        cancellationReason TEXT,
        refundEligibility TEXT,
        UNIQUE(customerId, idempotencyKey)
      );
      CREATE INDEX IF NOT EXISTS idx_bookings_listing_status ON bookings(listingId, status, startIso, endIso);
      CREATE INDEX IF NOT EXISTS idx_bookings_provider ON bookings(providerId, createdAt);
      CREATE INDEX IF NOT EXISTS idx_bookings_customer ON bookings(customerId, createdAt);

      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        bookingId TEXT NOT NULL,
        customerId TEXT NOT NULL,
        providerId TEXT NOT NULL,
        method TEXT NOT NULL,
        amountInr REAL NOT NULL,
        status TEXT NOT NULL,
        gatewayOrderId TEXT NOT NULL,
        gatewayPaymentRef TEXT,
        idempotencyKey TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(bookingId);

      CREATE TABLE IF NOT EXISTS webhook_events (
        id TEXT PRIMARY KEY,
        gatewayEventId TEXT NOT NULL UNIQUE,
        provider TEXT NOT NULL,
        eventType TEXT NOT NULL,
        payloadHash TEXT NOT NULL,
        status TEXT NOT NULL,
        processedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS reviews (
        id TEXT PRIMARY KEY,
        listingId TEXT NOT NULL,
        bookingId TEXT NOT NULL UNIQUE,
        customerId TEXT NOT NULL,
        customerName TEXT NOT NULL,
        rating INTEGER NOT NULL,
        comment TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_reviews_listing ON reviews(listingId);

      CREATE TABLE IF NOT EXISTS support_cases (
        id TEXT PRIMARY KEY,
        trackingRef TEXT NOT NULL UNIQUE,
        bookingReference TEXT,
        listingId TEXT,
        reporterId TEXT NOT NULL,
        reporterName TEXT NOT NULL,
        category TEXT NOT NULL,
        message TEXT NOT NULL,
        status TEXT NOT NULL,
        resolutionNotes TEXT,
        assignedTo TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_events (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        actorId TEXT NOT NULL,
        actorName TEXT NOT NULL,
        actorRole TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL,
        reason TEXT NOT NULL,
        correlationId TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notification_log (
        id TEXT PRIMARY KEY,
        eventType TEXT NOT NULL,
        recipientUserId TEXT NOT NULL,
        channel TEXT NOT NULL,
        referenceId TEXT NOT NULL,
        status TEXT NOT NULL,
        error TEXT,
        createdAt TEXT NOT NULL
      );
    `);
  }

  public runInTransactionSync<T>(fn: () => T): T {
    if (this.inTransaction) {
      return fn();
    }
    this.sqlite.exec('BEGIN IMMEDIATE');
    this.inTransaction = true;
    try {
      const result = fn();
      this.sqlite.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.sqlite.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    } finally {
      this.inTransaction = false;
    }
  }

  public async runInTransaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.inTransaction) {
      return fn();
    }
    const prev = this.txChain;
    let release!: () => void;
    this.txChain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    this.sqlite.exec('BEGIN IMMEDIATE');
    this.inTransaction = true;
    try {
      const result = await fn();
      this.sqlite.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.sqlite.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    } finally {
      this.inTransaction = false;
      release();
    }
  }

  public async close(): Promise<void> {
    this.sqlite.close();
  }
}
