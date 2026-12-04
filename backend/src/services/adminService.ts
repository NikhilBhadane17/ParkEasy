import {
  AuditEvent,
  Booking,
  ListingApprovalStatus,
  ParkingListing,
  ProviderProfile,
  PublicUserDTO,
  RequestContext,
  SupportCase,
} from '../models/types.ts';
import {
  IBookingRepository,
  IDatabase,
  IProviderListingRepository,
  ISupportAuditRepository,
  IUserRepository,
} from '../repositories/interfaces.ts';
import { toPublicUserDTO } from '../repositories/userRepository.ts';
import { generateId } from '../utils/crypto.ts';
import { ForbiddenError, NotFoundError } from '../utils/errors.ts';

export class AdminService {
  constructor(
    private readonly db: IDatabase,
    private readonly userRepo: IUserRepository,
    private readonly providerRepo: IProviderListingRepository,
    private readonly bookingRepo: IBookingRepository,
    private readonly supportRepo: ISupportAuditRepository
  ) {}

  private requireAdmin(ctx: RequestContext): void {
    if (ctx.role !== 'admin') {
      throw new ForbiddenError('Admin authorization required.');
    }
  }

  async getOverview(ctx: RequestContext): Promise<{
    users: PublicUserDTO[];
    providers: ProviderProfile[];
    listings: ParkingListing[];
    bookings: Booking[];
    supportCases: SupportCase[];
    auditEvents: AuditEvent[];
  }> {
    this.requireAdmin(ctx);
    const [users, providers, listings, bookings, supportCases, auditEvents] = await Promise.all([
      this.userRepo.listAll(),
      this.providerRepo.listAllProvidersForAdmin(),
      this.providerRepo.listAllForAdmin(),
      this.bookingRepo.listAllForAdmin(),
      this.supportRepo.listAllSupportCasesForAdmin(),
      this.supportRepo.listAuditEventsForAdmin(100),
    ]);
    return {
      users: users.map(toPublicUserDTO),
      providers,
      listings,
      bookings,
      supportCases,
      auditEvents,
    };
  }

  async searchCrossTenant(ctx: RequestContext, query: string) {
    this.requireAdmin(ctx);
    const clean = query.trim();
    const [rawUsers, listings, bookings] = clean
      ? await Promise.all([
          this.userRepo.searchForAdmin(clean),
          this.providerRepo.searchForAdmin(clean),
          this.bookingRepo.searchForAdmin(clean),
        ])
      : [[], [], []];

    if (clean) {
      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: new Date().toISOString(),
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: 'admin.cross_tenant_search',
        target: `query="${clean.slice(0, 60)}"`,
        reason: 'Support lookup across users/listings/bookings',
        correlationId: ctx.correlationId,
      });
    }

    return { users: rawUsers.map(toPublicUserDTO), listings, bookings };
  }

  async reviewProvider(
    ctx: RequestContext,
    providerId: string,
    decision: 'approved' | 'rejected',
    reason: string
  ): Promise<ProviderProfile> {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(async () => {
      const existing = await this.providerRepo.findProviderById(providerId);
      if (!existing) throw new NotFoundError('Provider profile not found.');

      const updated = await this.providerRepo.updateProviderStatusForAdmin(
        providerId,
        decision,
        reason
      );
      if (!updated) throw new NotFoundError('Provider profile not found.');

      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: new Date().toISOString(),
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: `provider.${decision}`,
        target: `${existing.businessName} (${existing.ownerName})`,
        reason,
        correlationId: ctx.correlationId,
      });

      return updated;
    });
  }

  async reviewListing(
    ctx: RequestContext,
    listingId: string,
    decision: Extract<ListingApprovalStatus, 'approved' | 'rejected' | 'changes_requested'>,
    reason: string
  ): Promise<ParkingListing> {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(async () => {
      const existing = await this.providerRepo.findByIdForAdmin(listingId);
      if (!existing) throw new NotFoundError('Listing not found.');

      const updated = await this.providerRepo.updateListingStatusForAdmin(
        listingId,
        decision,
        decision === 'approved',
        reason
      );
      if (!updated) throw new NotFoundError('Listing not found.');

      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: new Date().toISOString(),
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: `listing.${decision}`,
        target: `${existing.refCode} (${existing.name})`,
        reason,
        correlationId: ctx.correlationId,
      });

      return updated;
    });
  }

  async toggleListingSuspension(
    ctx: RequestContext,
    listingId: string,
    suspend: boolean,
    reason: string
  ): Promise<ParkingListing> {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(async () => {
      const existing = await this.providerRepo.findByIdForAdmin(listingId);
      if (!existing) throw new NotFoundError('Listing not found.');

      const updated = await this.providerRepo.updateListingStatusForAdmin(
        listingId,
        suspend ? 'suspended' : 'approved',
        !suspend,
        reason
      );
      if (!updated) throw new NotFoundError('Listing not found.');

      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: new Date().toISOString(),
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: suspend ? 'listing.suspended' : 'listing.reactivated',
        target: `${existing.refCode} (${existing.name})`,
        reason,
        correlationId: ctx.correlationId,
      });

      return updated;
    });
  }

  async toggleUserSuspension(
    ctx: RequestContext,
    userId: string,
    suspend: boolean,
    reason: string
  ): Promise<PublicUserDTO> {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(async () => {
      const existing = await this.userRepo.findById(userId);
      if (!existing) throw new NotFoundError('User not found.');

      const nowIso = new Date().toISOString();
      const updated = await this.userRepo.updateStatus(
        userId,
        suspend ? 'suspended' : 'active',
        nowIso
      );
      if (!updated) throw new NotFoundError('User not found.');
      if (suspend) {
        await this.userRepo.revokeAllUserRefreshTokens(userId, nowIso);
      }

      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: suspend ? 'user.suspended' : 'user.reactivated',
        target: `${existing.email} (${existing.role})`,
        reason,
        correlationId: ctx.correlationId,
      });

      return toPublicUserDTO(updated);
    });
  }

  async resolveSupportCase(ctx: RequestContext, caseId: string, notes: string): Promise<SupportCase> {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(async () => {
      const existing = await this.supportRepo.findSupportCaseById(caseId);
      if (!existing) throw new NotFoundError('Support case not found.');

      const nowIso = new Date().toISOString();
      const updated = await this.supportRepo.resolveSupportCase(caseId, notes, ctx.userName, nowIso);
      if (!updated) throw new NotFoundError('Support case not found.');

      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: 'support_case.resolved',
        target: existing.trackingRef,
        reason: notes,
        correlationId: ctx.correlationId,
      });

      return updated;
    });
  }

  async reconcileBooking(
    ctx: RequestContext,
    bookingId: string,
    action: 'confirm' | 'refund',
    reason: string
  ): Promise<Booking> {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(async () => {
      const existing = await this.bookingRepo.findByIdSystem(bookingId);
      if (!existing) throw new NotFoundError('Booking not found.');

      const nowIso = new Date().toISOString();
      const updated: Booking =
        action === 'confirm'
          ? {
              ...existing,
              status: 'confirmed',
              paymentStatus: 'paid',
              holdExpiresAt: undefined,
            }
          : {
              ...existing,
              status: 'cancelled',
              paymentStatus: 'refunded',
              cancelledAt: nowIso,
              cancelledBy: ctx.userName,
              cancellationReason: reason,
              refundEligibility: `Admin override refund ₹${existing.totalAmount.toFixed(2)} processed`,
            };

      await this.bookingRepo.updateBooking(updated);

      const latestPay = await this.bookingRepo.findLatestPaymentByBooking(existing.id);
      if (latestPay) {
        await this.bookingRepo.updatePaymentStatus(
          latestPay.id,
          action === 'confirm' ? 'paid' : 'refunded',
          undefined,
          nowIso
        );
      }

      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: action === 'confirm' ? 'booking.reconciled_confirmed' : 'booking.reconciled_refunded',
        target: `${existing.reference} (${existing.paymentReference})`,
        reason,
        correlationId: ctx.correlationId,
      });

      return updated;
    });
  }

  async listAuditEvents(ctx: RequestContext): Promise<AuditEvent[]> {
    this.requireAdmin(ctx);
    return this.supportRepo.listAuditEventsForAdmin(200);
  }
}
