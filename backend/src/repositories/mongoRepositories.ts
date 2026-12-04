import { MongoDatabase } from '../config/mongoDatabase.ts';
import {
  AccountStatus,
  AuditEvent,
  AvailabilityBlock,
  Booking,
  ListingApprovalStatus,
  NotificationLogRecord,
  ParkingListing,
  PasswordResetRecord,
  PaymentRecord,
  PaymentStatus,
  ProviderProfile,
  ProviderStatus,
  RefreshTokenRecord,
  Review,
  SavedVehicle,
  SupportCase,
  UserRecord,
  WebhookEventRecord,
} from '../models/types.ts';
import {
  IBookingRepository,
  IProviderListingRepository,
  ISupportAuditRepository,
  IUserRepository,
} from './interfaces.ts';

function stripMongoId<T>(doc: (T & { _id?: unknown }) | null): T | null {
  if (!doc) return null;
  const { _id: _, ...rest } = doc;
  return rest as T;
}

function stripMongoIds<T>(docs: Array<T & { _id?: unknown }>): T[] {
  return docs.map((d) => stripMongoId(d)!);
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class MongoUserRepository implements IUserRepository {
  constructor(private readonly db: MongoDatabase) {}

  private col<T = UserRecord>(name = 'users') {
    return this.db.mongoDb.collection<T>(name);
  }

  async findById(id: string): Promise<UserRecord | null> {
    return stripMongoId(await this.col().findOne({ id }, this.db.sessionOptions()));
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return stripMongoId(
      await this.col().findOne({ email: email.trim().toLowerCase() }, this.db.sessionOptions())
    );
  }

  async listAll(): Promise<UserRecord[]> {
    return stripMongoIds(await this.col().find({}, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray());
  }

  async searchForAdmin(query: string): Promise<UserRecord[]> {
    const rx = { $regex: escapeRegex(query.trim()), $options: 'i' };
    return stripMongoIds(
      await this.col()
        .find({ $or: [{ name: rx }, { email: rx }, { phone: rx }] }, this.db.sessionOptions())
        .sort({ createdAt: -1 })
        .toArray()
    );
  }

  async create(user: UserRecord): Promise<UserRecord> {
    const doc = { ...user, email: user.email.toLowerCase() };
    await this.col().insertOne(doc, this.db.sessionOptions());
    return doc;
  }

  async updateProfile(userId: string, name: string, phone: string, updatedAt: string): Promise<UserRecord | null> {
    await this.col().updateOne({ id: userId }, { $set: { name, phone, updatedAt } }, this.db.sessionOptions());
    return this.findById(userId);
  }

  async recordFailedLogin(userId: string, attempts: number, lockedUntil: string | null, updatedAt: string): Promise<void> {
    await this.col().updateOne(
      { id: userId },
      { $set: { failedLoginAttempts: attempts, lockedUntil: lockedUntil ?? undefined, updatedAt } },
      this.db.sessionOptions()
    );
  }

  async resetFailedLogin(userId: string, updatedAt: string): Promise<void> {
    await this.col().updateOne(
      { id: userId },
      { $set: { failedLoginAttempts: 0, updatedAt }, $unset: { lockedUntil: '' } },
      this.db.sessionOptions()
    );
  }

  async updatePasswordAndBumpVersion(userId: string, passwordHash: string, updatedAt: string): Promise<void> {
    await this.col().updateOne(
      { id: userId },
      {
        $set: { passwordHash, failedLoginAttempts: 0, updatedAt },
        $unset: { lockedUntil: '' },
        $inc: { tokenVersion: 1 },
      },
      this.db.sessionOptions()
    );
  }

  async updateStatus(userId: string, status: AccountStatus, updatedAt: string): Promise<UserRecord | null> {
    await this.col().updateOne(
      { id: userId },
      {
        $set: { status, updatedAt },
        ...(status === 'suspended' ? { $inc: { tokenVersion: 1 } } : {}),
      },
      this.db.sessionOptions()
    );
    return this.findById(userId);
  }

  async createRefreshToken(rec: RefreshTokenRecord): Promise<void> {
    await this.col<RefreshTokenRecord>('refresh_tokens').insertOne({ ...rec }, this.db.sessionOptions());
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return stripMongoId(
      await this.col<RefreshTokenRecord>('refresh_tokens').findOne({ tokenHash }, this.db.sessionOptions())
    );
  }

  async revokeRefreshToken(id: string, revokedAt: string, replacedById?: string): Promise<void> {
    await this.col<RefreshTokenRecord>('refresh_tokens').updateOne(
      { id },
      { $set: { revokedAt, ...(replacedById ? { replacedById } : {}) } },
      this.db.sessionOptions()
    );
  }

  async revokeRefreshFamily(familyId: string, revokedAt: string): Promise<void> {
    await this.col<RefreshTokenRecord>('refresh_tokens').updateMany(
      { familyId, revokedAt: { $exists: false } },
      { $set: { revokedAt } },
      this.db.sessionOptions()
    );
  }

  async revokeAllUserRefreshTokens(userId: string, revokedAt: string): Promise<void> {
    await this.col<RefreshTokenRecord>('refresh_tokens').updateMany(
      { userId, revokedAt: { $exists: false } },
      { $set: { revokedAt } },
      this.db.sessionOptions()
    );
  }

  async createPasswordReset(rec: PasswordResetRecord): Promise<void> {
    await this.col<PasswordResetRecord>('password_resets').insertOne({ ...rec }, this.db.sessionOptions());
  }

  async findPasswordResetByHash(tokenHash: string): Promise<PasswordResetRecord | null> {
    return stripMongoId(
      await this.col<PasswordResetRecord>('password_resets').findOne({ tokenHash }, this.db.sessionOptions())
    );
  }

  async markPasswordResetUsed(id: string, usedAt: string): Promise<void> {
    await this.col<PasswordResetRecord>('password_resets').updateOne(
      { id },
      { $set: { usedAt } },
      this.db.sessionOptions()
    );
  }
}

export class MongoProviderListingRepository implements IProviderListingRepository {
  constructor(private readonly db: MongoDatabase) {}

  private providers() {
    return this.db.mongoDb.collection<ProviderProfile>('provider_profiles');
  }

  private listings() {
    return this.db.mongoDb.collection<ParkingListing>('parking_listings');
  }

  private blocks() {
    return this.db.mongoDb.collection<AvailabilityBlock>('availability_blocks');
  }

  async createProvider(profile: ProviderProfile): Promise<ProviderProfile> {
    await this.providers().insertOne({ ...profile }, this.db.sessionOptions());
    return profile;
  }

  async findProviderById(id: string): Promise<ProviderProfile | null> {
    return stripMongoId(await this.providers().findOne({ id }, this.db.sessionOptions()));
  }

  async findProviderByUserId(userId: string): Promise<ProviderProfile | null> {
    return stripMongoId(await this.providers().findOne({ userId }, this.db.sessionOptions()));
  }

  async listAllProvidersForAdmin(): Promise<ProviderProfile[]> {
    return stripMongoIds(
      await this.providers().find({}, this.db.sessionOptions()).sort({ submittedAt: -1 }).toArray()
    );
  }

  async updateProviderStatusForAdmin(
    providerId: string,
    status: ProviderStatus,
    reviewReason: string
  ): Promise<ProviderProfile | null> {
    await this.providers().updateOne(
      { id: providerId },
      { $set: { status, reviewReason } },
      this.db.sessionOptions()
    );
    return this.findProviderById(providerId);
  }

  async listApprovedActive(): Promise<ParkingListing[]> {
    return stripMongoIds(
      await this.listings()
        .find({ approvalStatus: 'approved', isActive: true }, this.db.sessionOptions())
        .sort({ distanceMeters: 1 })
        .toArray()
    );
  }

  async findApprovedActiveById(listingId: string): Promise<ParkingListing | null> {
    return stripMongoId(
      await this.listings().findOne(
        { id: listingId, approvalStatus: 'approved', isActive: true },
        this.db.sessionOptions()
      )
    );
  }

  async listByTenant(providerId: string): Promise<ParkingListing[]> {
    return stripMongoIds(
      await this.listings().find({ providerId }, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async findByIdInTenant(listingId: string, providerId: string): Promise<ParkingListing | null> {
    return stripMongoId(
      await this.listings().findOne({ id: listingId, providerId }, this.db.sessionOptions())
    );
  }

  async createListing(listing: ParkingListing): Promise<ParkingListing> {
    await this.listings().insertOne({ ...listing }, this.db.sessionOptions());
    return listing;
  }

  async updateListingInTenant(
    listingId: string,
    providerId: string,
    patch: Partial<ParkingListing>
  ): Promise<ParkingListing | null> {
    const res = await this.listings().updateOne(
      { id: listingId, providerId },
      { $set: { ...patch, updatedAt: new Date().toISOString() } },
      this.db.sessionOptions()
    );
    if (!res.matchedCount) return null;
    return this.findByIdInTenant(listingId, providerId);
  }

  async listAllForAdmin(): Promise<ParkingListing[]> {
    return stripMongoIds(
      await this.listings().find({}, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async findByIdForAdmin(listingId: string): Promise<ParkingListing | null> {
    return stripMongoId(await this.listings().findOne({ id: listingId }, this.db.sessionOptions()));
  }

  async searchForAdmin(query: string): Promise<ParkingListing[]> {
    const rx = { $regex: escapeRegex(query.trim()), $options: 'i' };
    return stripMongoIds(
      await this.listings()
        .find(
          { $or: [{ name: rx }, { refCode: rx }, { area: rx }, { providerName: rx }] },
          this.db.sessionOptions()
        )
        .sort({ createdAt: -1 })
        .toArray()
    );
  }

  async updateListingStatusForAdmin(
    listingId: string,
    approvalStatus: ListingApprovalStatus,
    isActive: boolean,
    reviewReason: string
  ): Promise<ParkingListing | null> {
    await this.listings().updateOne(
      { id: listingId },
      { $set: { approvalStatus, isActive, reviewReason, updatedAt: new Date().toISOString() } },
      this.db.sessionOptions()
    );
    return this.findByIdForAdmin(listingId);
  }

  async updateListingRating(listingId: string, rating: number, reviewCount: number): Promise<void> {
    await this.listings().updateOne(
      { id: listingId },
      { $set: { rating, reviewCount, updatedAt: new Date().toISOString() } },
      this.db.sessionOptions()
    );
  }

  async listBlocksForListing(listingId: string): Promise<AvailabilityBlock[]> {
    return stripMongoIds(
      await this.blocks().find({ listingId }, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async listBlocksForListings(listingIds: string[]): Promise<AvailabilityBlock[]> {
    if (listingIds.length === 0) return [];
    return stripMongoIds(
      await this.blocks().find({ listingId: { $in: listingIds } }, this.db.sessionOptions()).toArray()
    );
  }

  async listBlocksByTenant(providerId: string): Promise<AvailabilityBlock[]> {
    return stripMongoIds(
      await this.blocks().find({ providerId }, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async createBlock(block: AvailabilityBlock): Promise<AvailabilityBlock> {
    await this.blocks().insertOne({ ...block }, this.db.sessionOptions());
    return block;
  }

  async deleteBlockInTenant(blockId: string, providerId: string): Promise<boolean> {
    const res = await this.blocks().deleteOne({ id: blockId, providerId }, this.db.sessionOptions());
    return Boolean(res.deletedCount && res.deletedCount > 0);
  }
}

export class MongoBookingRepository implements IBookingRepository {
  constructor(private readonly db: MongoDatabase) {}

  private vehicles() {
    return this.db.mongoDb.collection<SavedVehicle>('vehicles');
  }

  private bookings() {
    return this.db.mongoDb.collection<Booking>('bookings');
  }

  private payments() {
    return this.db.mongoDb.collection<PaymentRecord>('payments');
  }

  private webhooks() {
    return this.db.mongoDb.collection<WebhookEventRecord>('webhook_events');
  }

  async listVehiclesByCustomer(customerId: string): Promise<SavedVehicle[]> {
    return stripMongoIds(
      await this.vehicles().find({ customerId }, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async createVehicle(vehicle: SavedVehicle): Promise<SavedVehicle> {
    await this.vehicles().insertOne({ ...vehicle }, this.db.sessionOptions());
    return vehicle;
  }

  async deleteVehicleByCustomer(vehicleId: string, customerId: string): Promise<boolean> {
    const res = await this.vehicles().deleteOne({ id: vehicleId, customerId }, this.db.sessionOptions());
    return Boolean(res.deletedCount && res.deletedCount > 0);
  }

  async listOccupyingBookingsForListing(listingId: string): Promise<Booking[]> {
    return stripMongoIds(
      await this.bookings()
        .find(
          { listingId, status: { $in: ['held', 'payment_pending', 'confirmed', 'in_progress'] } },
          this.db.sessionOptions()
        )
        .toArray()
    );
  }

  async listOccupyingBookingsForListings(listingIds: string[]): Promise<Booking[]> {
    if (listingIds.length === 0) return [];
    return stripMongoIds(
      await this.bookings()
        .find(
          {
            listingId: { $in: listingIds },
            status: { $in: ['held', 'payment_pending', 'confirmed', 'in_progress'] },
          },
          this.db.sessionOptions()
        )
        .toArray()
    );
  }

  async listByCustomer(customerId: string): Promise<Booking[]> {
    return stripMongoIds(
      await this.bookings().find({ customerId }, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async findByIdForCustomer(bookingId: string, customerId: string): Promise<Booking | null> {
    return stripMongoId(
      await this.bookings().findOne({ id: bookingId, customerId }, this.db.sessionOptions())
    );
  }

  async findByIdempotencyKey(customerId: string, idempotencyKey: string): Promise<Booking | null> {
    return stripMongoId(
      await this.bookings().findOne({ customerId, idempotencyKey }, this.db.sessionOptions())
    );
  }

  async listByTenant(providerId: string): Promise<Booking[]> {
    return stripMongoIds(
      await this.bookings().find({ providerId }, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async findByIdInTenant(bookingId: string, providerId: string): Promise<Booking | null> {
    return stripMongoId(
      await this.bookings().findOne({ id: bookingId, providerId }, this.db.sessionOptions())
    );
  }

  async findByIdSystem(bookingId: string): Promise<Booking | null> {
    return stripMongoId(await this.bookings().findOne({ id: bookingId }, this.db.sessionOptions()));
  }

  async listAllForAdmin(): Promise<Booking[]> {
    return stripMongoIds(
      await this.bookings().find({}, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async searchForAdmin(query: string): Promise<Booking[]> {
    const rx = { $regex: escapeRegex(query.trim()), $options: 'i' };
    return stripMongoIds(
      await this.bookings()
        .find(
          { $or: [{ reference: rx }, { paymentReference: rx }, { customerName: rx }, { listingName: rx }] },
          this.db.sessionOptions()
        )
        .sort({ createdAt: -1 })
        .toArray()
    );
  }

  async createBooking(booking: Booking): Promise<Booking> {
    await this.bookings().insertOne({ ...booking }, this.db.sessionOptions());
    return booking;
  }

  async updateBooking(booking: Booking): Promise<Booking> {
    const { id, ...rest } = booking;
    await this.bookings().updateOne({ id }, { $set: rest }, this.db.sessionOptions());
    return booking;
  }

  async expireStaleHolds(nowIso: string): Promise<number> {
    const res = await this.bookings().updateMany(
      {
        status: { $in: ['held', 'payment_pending'] },
        holdExpiresAt: { $exists: true, $ne: null, $lte: nowIso },
      },
      { $set: { status: 'expired' } },
      this.db.sessionOptions()
    );
    return res.modifiedCount || 0;
  }

  async createPayment(payment: PaymentRecord): Promise<PaymentRecord> {
    await this.payments().insertOne({ ...payment }, this.db.sessionOptions());
    return payment;
  }

  async findLatestPaymentByBooking(bookingId: string): Promise<PaymentRecord | null> {
    const docs = await this.payments()
      .find({ bookingId }, this.db.sessionOptions())
      .sort({ createdAt: -1 })
      .limit(1)
      .toArray();
    return stripMongoId(docs[0] ?? null);
  }

  async updatePaymentStatus(
    paymentId: string,
    status: PaymentStatus,
    gatewayPaymentRef: string | undefined,
    updatedAt: string
  ): Promise<void> {
    await this.payments().updateOne(
      { id: paymentId },
      { $set: { status, updatedAt, ...(gatewayPaymentRef ? { gatewayPaymentRef } : {}) } },
      this.db.sessionOptions()
    );
  }

  async findWebhookEventByGatewayId(gatewayEventId: string): Promise<WebhookEventRecord | null> {
    return stripMongoId(
      await this.webhooks().findOne({ gatewayEventId }, this.db.sessionOptions())
    );
  }

  async recordWebhookEvent(ev: WebhookEventRecord): Promise<void> {
    await this.webhooks().insertOne({ ...ev }, this.db.sessionOptions());
  }
}

export class MongoSupportAuditRepository implements ISupportAuditRepository {
  constructor(private readonly db: MongoDatabase) {}

  private cases() {
    return this.db.mongoDb.collection<SupportCase>('support_cases');
  }

  private reviews() {
    return this.db.mongoDb.collection<Review>('reviews');
  }

  private audits() {
    return this.db.mongoDb.collection<AuditEvent>('audit_events');
  }

  private notifications() {
    return this.db.mongoDb.collection<NotificationLogRecord>('notification_log');
  }

  async createSupportCase(sc: SupportCase): Promise<SupportCase> {
    await this.cases().insertOne({ ...sc }, this.db.sessionOptions());
    return sc;
  }

  async listSupportCasesByReporter(reporterId: string): Promise<SupportCase[]> {
    return stripMongoIds(
      await this.cases().find({ reporterId }, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async listAllSupportCasesForAdmin(): Promise<SupportCase[]> {
    return stripMongoIds(
      await this.cases().find({}, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async findSupportCaseById(caseId: string): Promise<SupportCase | null> {
    return stripMongoId(await this.cases().findOne({ id: caseId }, this.db.sessionOptions()));
  }

  async resolveSupportCase(
    caseId: string,
    resolutionNotes: string,
    assignedTo: string,
    updatedAt: string
  ): Promise<SupportCase | null> {
    await this.cases().updateOne(
      { id: caseId },
      { $set: { status: 'resolved', resolutionNotes, assignedTo, updatedAt } },
      this.db.sessionOptions()
    );
    return this.findSupportCaseById(caseId);
  }

  async listReviewsByListing(listingId: string): Promise<Review[]> {
    return stripMongoIds(
      await this.reviews().find({ listingId }, this.db.sessionOptions()).sort({ createdAt: -1 }).toArray()
    );
  }

  async findReviewByBookingId(bookingId: string): Promise<Review | null> {
    return stripMongoId(await this.reviews().findOne({ bookingId }, this.db.sessionOptions()));
  }

  async createReview(rev: Review): Promise<Review> {
    await this.reviews().insertOne({ ...rev }, this.db.sessionOptions());
    return rev;
  }

  async appendAuditEvent(ev: AuditEvent): Promise<AuditEvent> {
    await this.audits().insertOne({ ...ev }, this.db.sessionOptions());
    return ev;
  }

  async listAuditEventsForAdmin(limit = 100): Promise<AuditEvent[]> {
    return stripMongoIds(
      await this.audits().find({}, this.db.sessionOptions()).sort({ timestamp: -1 }).limit(limit).toArray()
    );
  }

  async recordNotification(log: NotificationLogRecord): Promise<void> {
    await this.notifications().insertOne({ ...log }, this.db.sessionOptions());
  }

  async listQueuedNotifications(limit = 20): Promise<NotificationLogRecord[]> {
    return stripMongoIds(
      await this.notifications()
        .find({ status: 'queued' }, this.db.sessionOptions())
        .sort({ createdAt: 1 })
        .limit(limit)
        .toArray()
    );
  }

  async markNotificationStatus(id: string, status: 'sent' | 'failed', error?: string): Promise<void> {
    await this.notifications().updateOne(
      { id },
      { $set: { status, ...(error ? { error } : {}) } },
      this.db.sessionOptions()
    );
  }
}
