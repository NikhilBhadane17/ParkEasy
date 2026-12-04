import { ParkEaseDatabase } from '../config/database.ts';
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
import { BookingRepository } from '../repositories/bookingRepository.ts';
import { ProviderListingRepository } from '../repositories/providerRepository.ts';
import { SupportAuditRepository } from '../repositories/supportRepository.ts';
import { toPublicUserDTO, UserRepository } from '../repositories/userRepository.ts';
import { generateId } from '../utils/crypto.ts';
import { ForbiddenError, NotFoundError } from '../utils/errors.ts';

export class AdminService {
  constructor(
    private readonly db: ParkEaseDatabase,
    private readonly userRepo: UserRepository,
    private readonly providerRepo: ProviderListingRepository,
    private readonly bookingRepo: BookingRepository,
    private readonly supportRepo: SupportAuditRepository
  ) {}

  private requireAdmin(ctx: RequestContext): void {
    if (ctx.role !== 'admin') {
      throw new ForbiddenError('Admin authorization required.');
    }
  }

  getOverview(ctx: RequestContext): {
    users: PublicUserDTO[];
    providers: ProviderProfile[];
    listings: ParkingListing[];
    bookings: Booking[];
    supportCases: SupportCase[];
    auditEvents: AuditEvent[];
  } {
    this.requireAdmin(ctx);
    return {
      users: this.userRepo.listAll().map(toPublicUserDTO),
      providers: this.providerRepo.listAllProvidersForAdmin(),
      listings: this.providerRepo.listAllForAdmin(),
      bookings: this.bookingRepo.listAllForAdmin(),
      supportCases: this.supportRepo.listAllSupportCasesForAdmin(),
      auditEvents: this.supportRepo.listAuditEventsForAdmin(100),
    };
  }

  searchCrossTenant(ctx: RequestContext, query: string) {
    this.requireAdmin(ctx);
    const clean = query.trim();
    const users = clean ? this.userRepo.searchForAdmin(clean).map(toPublicUserDTO) : [];
    const listings = clean ? this.providerRepo.searchForAdmin(clean) : [];
    const bookings = clean ? this.bookingRepo.searchForAdmin(clean) : [];

    if (clean) {
      this.supportRepo.appendAuditEvent({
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

    return { users, listings, bookings };
  }

  reviewProvider(
    ctx: RequestContext,
    providerId: string,
    decision: 'approved' | 'rejected',
    reason: string
  ): ProviderProfile {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(() => {
      const existing = this.providerRepo.findProviderById(providerId);
      if (!existing) throw new NotFoundError('Provider profile not found.');

      const updated = this.providerRepo.updateProviderStatusForAdmin(providerId, decision, reason);
      if (!updated) throw new NotFoundError('Provider profile not found.');

      this.supportRepo.appendAuditEvent({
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

  reviewListing(
    ctx: RequestContext,
    listingId: string,
    decision: Extract<ListingApprovalStatus, 'approved' | 'rejected' | 'changes_requested'>,
    reason: string
  ): ParkingListing {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(() => {
      const existing = this.providerRepo.findByIdForAdmin(listingId);
      if (!existing) throw new NotFoundError('Listing not found.');

      const updated = this.providerRepo.updateListingStatusForAdmin(
        listingId,
        decision,
        decision === 'approved',
        reason
      );
      if (!updated) throw new NotFoundError('Listing not found.');

      this.supportRepo.appendAuditEvent({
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

  toggleListingSuspension(
    ctx: RequestContext,
    listingId: string,
    suspend: boolean,
    reason: string
  ): ParkingListing {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(() => {
      const existing = this.providerRepo.findByIdForAdmin(listingId);
      if (!existing) throw new NotFoundError('Listing not found.');

      const updated = this.providerRepo.updateListingStatusForAdmin(
        listingId,
        suspend ? 'suspended' : 'approved',
        !suspend,
        reason
      );
      if (!updated) throw new NotFoundError('Listing not found.');

      this.supportRepo.appendAuditEvent({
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

  toggleUserSuspension(
    ctx: RequestContext,
    userId: string,
    suspend: boolean,
    reason: string
  ): PublicUserDTO {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(() => {
      const existing = this.userRepo.findById(userId);
      if (!existing) throw new NotFoundError('User not found.');

      const nowIso = new Date().toISOString();
      const updated = this.userRepo.updateStatus(userId, suspend ? 'suspended' : 'active', nowIso);
      if (!updated) throw new NotFoundError('User not found.');
      if (suspend) {
        this.userRepo.revokeAllUserRefreshTokens(userId, nowIso);
      }

      this.supportRepo.appendAuditEvent({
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

  resolveSupportCase(ctx: RequestContext, caseId: string, notes: string): SupportCase {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(() => {
      const existing = this.supportRepo.findSupportCaseById(caseId);
      if (!existing) throw new NotFoundError('Support case not found.');

      const nowIso = new Date().toISOString();
      const updated = this.supportRepo.resolveSupportCase(caseId, notes, ctx.userName, nowIso);
      if (!updated) throw new NotFoundError('Support case not found.');

      this.supportRepo.appendAuditEvent({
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

  reconcileBooking(
    ctx: RequestContext,
    bookingId: string,
    action: 'confirm' | 'refund',
    reason: string
  ): Booking {
    this.requireAdmin(ctx);
    return this.db.runInTransaction(() => {
      const existing = this.bookingRepo.findByIdSystem(bookingId);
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

      this.bookingRepo.updateBooking(updated);

      const latestPay = this.bookingRepo.findLatestPaymentByBooking(existing.id);
      if (latestPay) {
        this.bookingRepo.updatePaymentStatus(
          latestPay.id,
          action === 'confirm' ? 'paid' : 'refunded',
          undefined,
          nowIso
        );
      }

      this.supportRepo.appendAuditEvent({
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

  listAuditEvents(ctx: RequestContext): AuditEvent[] {
    this.requireAdmin(ctx);
    return this.supportRepo.listAuditEventsForAdmin(200);
  }
}
