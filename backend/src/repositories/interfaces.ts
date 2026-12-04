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
  SupportCase,
  UserRecord,
  SavedVehicle,
  WebhookEventRecord,
} from '../models/types.ts';

export interface IDatabase {
  readonly driver: 'sqlite' | 'mongodb';
  runInTransaction<T>(fn: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface IUserRepository {
  findById(id: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  listAll(): Promise<UserRecord[]>;
  searchForAdmin(query: string): Promise<UserRecord[]>;
  create(user: UserRecord): Promise<UserRecord>;
  updateProfile(userId: string, name: string, phone: string, updatedAt: string): Promise<UserRecord | null>;
  recordFailedLogin(userId: string, attempts: number, lockedUntil: string | null, updatedAt: string): Promise<void>;
  resetFailedLogin(userId: string, updatedAt: string): Promise<void>;
  updatePasswordAndBumpVersion(userId: string, passwordHash: string, updatedAt: string): Promise<void>;
  updateStatus(userId: string, status: AccountStatus, updatedAt: string): Promise<UserRecord | null>;
  createRefreshToken(rec: RefreshTokenRecord): Promise<void>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshToken(id: string, revokedAt: string, replacedById?: string): Promise<void>;
  revokeRefreshFamily(familyId: string, revokedAt: string): Promise<void>;
  revokeAllUserRefreshTokens(userId: string, revokedAt: string): Promise<void>;
  createPasswordReset(rec: PasswordResetRecord): Promise<void>;
  findPasswordResetByHash(tokenHash: string): Promise<PasswordResetRecord | null>;
  markPasswordResetUsed(id: string, usedAt: string): Promise<void>;
}

export interface IProviderListingRepository {
  createProvider(profile: ProviderProfile): Promise<ProviderProfile>;
  findProviderById(id: string): Promise<ProviderProfile | null>;
  findProviderByUserId(userId: string): Promise<ProviderProfile | null>;
  listAllProvidersForAdmin(): Promise<ProviderProfile[]>;
  updateProviderStatusForAdmin(providerId: string, status: ProviderStatus, reviewReason: string): Promise<ProviderProfile | null>;
  listApprovedActive(): Promise<ParkingListing[]>;
  findApprovedActiveById(listingId: string): Promise<ParkingListing | null>;
  listByTenant(providerId: string): Promise<ParkingListing[]>;
  findByIdInTenant(listingId: string, providerId: string): Promise<ParkingListing | null>;
  createListing(listing: ParkingListing): Promise<ParkingListing>;
  updateListingInTenant(listingId: string, providerId: string, patch: Partial<ParkingListing>): Promise<ParkingListing | null>;
  listAllForAdmin(): Promise<ParkingListing[]>;
  findByIdForAdmin(listingId: string): Promise<ParkingListing | null>;
  searchForAdmin(query: string): Promise<ParkingListing[]>;
  updateListingStatusForAdmin(listingId: string, approvalStatus: ListingApprovalStatus, isActive: boolean, reviewReason: string): Promise<ParkingListing | null>;
  updateListingRating(listingId: string, rating: number, reviewCount: number): Promise<void>;
  listBlocksForListing(listingId: string): Promise<AvailabilityBlock[]>;
  listBlocksForListings(listingIds: string[]): Promise<AvailabilityBlock[]>;
  listBlocksByTenant(providerId: string): Promise<AvailabilityBlock[]>;
  createBlock(block: AvailabilityBlock): Promise<AvailabilityBlock>;
  deleteBlockInTenant(blockId: string, providerId: string): Promise<boolean>;
}

export interface IBookingRepository {
  listVehiclesByCustomer(customerId: string): Promise<SavedVehicle[]>;
  createVehicle(vehicle: SavedVehicle): Promise<SavedVehicle>;
  deleteVehicleByCustomer(vehicleId: string, customerId: string): Promise<boolean>;
  listOccupyingBookingsForListing(listingId: string): Promise<Booking[]>;
  listOccupyingBookingsForListings(listingIds: string[]): Promise<Booking[]>;
  listByCustomer(customerId: string): Promise<Booking[]>;
  findByIdForCustomer(bookingId: string, customerId: string): Promise<Booking | null>;
  findByIdempotencyKey(customerId: string, idempotencyKey: string): Promise<Booking | null>;
  listByTenant(providerId: string): Promise<Booking[]>;
  findByIdInTenant(bookingId: string, providerId: string): Promise<Booking | null>;
  findByIdSystem(bookingId: string): Promise<Booking | null>;
  listAllForAdmin(): Promise<Booking[]>;
  searchForAdmin(query: string): Promise<Booking[]>;
  createBooking(booking: Booking): Promise<Booking>;
  updateBooking(booking: Booking): Promise<Booking>;
  expireStaleHolds(nowIso: string): Promise<number>;
  createPayment(payment: PaymentRecord): Promise<PaymentRecord>;
  findLatestPaymentByBooking(bookingId: string): Promise<PaymentRecord | null>;
  updatePaymentStatus(paymentId: string, status: PaymentStatus, gatewayPaymentRef: string | undefined, updatedAt: string): Promise<void>;
  findWebhookEventByGatewayId(gatewayEventId: string): Promise<WebhookEventRecord | null>;
  recordWebhookEvent(ev: WebhookEventRecord): Promise<void>;
}

export interface ISupportAuditRepository {
  createSupportCase(sc: SupportCase): Promise<SupportCase>;
  listSupportCasesByReporter(reporterId: string): Promise<SupportCase[]>;
  listAllSupportCasesForAdmin(): Promise<SupportCase[]>;
  findSupportCaseById(caseId: string): Promise<SupportCase | null>;
  resolveSupportCase(caseId: string, resolutionNotes: string, assignedTo: string, updatedAt: string): Promise<SupportCase | null>;
  listReviewsByListing(listingId: string): Promise<Review[]>;
  findReviewByBookingId(bookingId: string): Promise<Review | null>;
  createReview(rev: Review): Promise<Review>;
  appendAuditEvent(ev: AuditEvent): Promise<AuditEvent>;
  listAuditEventsForAdmin(limit?: number): Promise<AuditEvent[]>;
  recordNotification(log: NotificationLogRecord): Promise<void>;
  listQueuedNotifications(limit?: number): Promise<NotificationLogRecord[]>;
  markNotificationStatus(id: string, status: 'sent' | 'failed', error?: string): Promise<void>;
}
