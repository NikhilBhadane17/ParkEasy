import { ParkEaseDatabase } from '../config/database.ts';
import {
  AvailabilityBlock,
  Booking,
  FacilityKind,
  ParkingListing,
  ProviderProfile,
  RequestContext,
  VehicleType,
} from '../models/types.ts';
import { BookingRepository } from '../repositories/bookingRepository.ts';
import { ProviderListingRepository } from '../repositories/providerRepository.ts';
import { SupportAuditRepository } from '../repositories/supportRepository.ts';
import { computeListingAvailability, isBookingOccupyingCapacity } from '../utils/availability.ts';
import { generateId } from '../utils/crypto.ts';
import { ConflictError, ForbiddenError, NotFoundError, UnprocessableError } from '../utils/errors.ts';

export class ProviderService {
  constructor(
    private readonly db: ParkEaseDatabase,
    private readonly providerRepo: ProviderListingRepository,
    private readonly bookingRepo: BookingRepository,
    private readonly supportRepo: SupportAuditRepository
  ) {}

  private requireTenantId(ctx: RequestContext): string {
    if (ctx.role !== 'provider' || !ctx.tenantId) {
      throw new ForbiddenError('Provider tenant authorization required.');
    }
    return ctx.tenantId;
  }

  getProfile(ctx: RequestContext): ProviderProfile {
    const tenantId = this.requireTenantId(ctx);
    const profile = this.providerRepo.findProviderById(tenantId);
    if (!profile) throw new NotFoundError('Provider profile not found.');
    return profile;
  }

  listListings(ctx: RequestContext): ParkingListing[] {
    const tenantId = this.requireTenantId(ctx);
    return this.providerRepo.listByTenant(tenantId);
  }

  createListing(
    ctx: RequestContext,
    payload: {
      name: string;
      area: string;
      address: string;
      landmark: string;
      totalCapacity: number;
      pricePerHourInr: number;
      openHour: number;
      closeHour: number;
      openLabel: string;
      supportedVehicles: VehicleType[];
      accessInstructions: string;
      securityNotes: string;
      facilityKind: FacilityKind;
      facilityLabel: string;
    }
  ): ParkingListing {
    const tenantId = this.requireTenantId(ctx);
    const profile = this.providerRepo.findProviderById(tenantId);
    if (!profile) throw new NotFoundError('Provider profile not found.');

    const nowIso = new Date().toISOString();
    const refDigits = Math.floor(2100 + Math.random() * 7899);

    const listing: ParkingListing = {
      id: generateId('lst'),
      refCode: `LST-${refDigits}`,
      providerId: tenantId,
      providerName: profile.businessName,
      name: payload.name,
      area: payload.area,
      address: payload.address,
      city: 'Bengaluru',
      landmark: payload.landmark,
      distanceMeters: 350,
      mapPosition: { x: 45, y: 45 },
      facilityKind: payload.facilityKind,
      facilityLabel: payload.facilityLabel,
      description: `${payload.facilityLabel} facility managed by ${profile.businessName}.`,
      totalCapacity: payload.totalCapacity,
      pricePerHourInr: payload.pricePerHourInr,
      operatingHours: {
        openHour: payload.openHour,
        closeHour: payload.closeHour,
        label: payload.openLabel,
      },
      supportedVehicles: payload.supportedVehicles,
      cancellationCutoffHours: 1,
      accessInstructions: payload.accessInstructions,
      securityNotes: payload.securityNotes,
      highlights: [payload.facilityLabel, `${payload.totalCapacity} bays`],
      imageUrl: '/src/assets/images/lot_indiranagar_plaza_1796286965953.jpg',
      approvalStatus: 'pending_review',
      isActive: false,
      instantConfirm: true,
      rating: 0,
      reviewCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    return this.db.runInTransaction(() => {
      const created = this.providerRepo.createListing(listing);
      this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: 'listing.submitted',
        target: `${created.refCode} (${created.name})`,
        reason: 'Provider submitted new listing for admin review',
        correlationId: ctx.correlationId,
      });
      return created;
    });
  }

  updateListing(
    ctx: RequestContext,
    listingId: string,
    updates: Partial<
      Pick<
        ParkingListing,
        'name' | 'totalCapacity' | 'pricePerHourInr' | 'accessInstructions' | 'securityNotes' | 'isActive'
      >
    >
  ): ParkingListing {
    const tenantId = this.requireTenantId(ctx);
    return this.db.runInTransaction(() => {
      const existing = this.providerRepo.findByIdInTenant(listingId, tenantId);
      if (!existing) {
        throw new NotFoundError('Listing not found in your provider tenant scope.');
      }

      if (updates.totalCapacity !== undefined) {
        const nowMs = Date.now();
        const committedCount = this.bookingRepo
          .listOccupyingBookingsForListing(listingId)
          .filter((b) => isBookingOccupyingCapacity(b, nowMs)).length;

        if (updates.totalCapacity < committedCount) {
          throw new ConflictError(
            `Capacity cannot fall below ${committedCount} currently committed booking(s).`
          );
        }
      }

      const materialChange =
        (updates.name !== undefined && updates.name !== existing.name) ||
        (updates.accessInstructions !== undefined &&
          updates.accessInstructions !== existing.accessInstructions);

      const nextStatus =
        materialChange && existing.approvalStatus === 'approved'
          ? 'pending_review'
          : existing.approvalStatus;

      const nextActive =
        nextStatus === 'pending_review'
          ? false
          : updates.isActive !== undefined
          ? updates.isActive
          : existing.isActive;

      const updated = this.providerRepo.updateListingInTenant(listingId, tenantId, {
        ...updates,
        approvalStatus: nextStatus,
        isActive: nextActive,
      });
      if (!updated) throw new NotFoundError('Listing not found.');

      this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: new Date().toISOString(),
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: 'listing.updated',
        target: `${updated.refCode} (${updated.name})`,
        reason: materialChange
          ? 'Material edit triggered re-review (FR-LIST-04)'
          : 'Provider updated listing details/capacity/price',
        correlationId: ctx.correlationId,
      });

      return updated;
    });
  }

  listBlocks(ctx: RequestContext): AvailabilityBlock[] {
    const tenantId = this.requireTenantId(ctx);
    return this.providerRepo.listBlocksByTenant(tenantId);
  }

  createBlock(
    ctx: RequestContext,
    payload: {
      listingId: string;
      startIso: string;
      endIso: string;
      blockedSpaces: number;
      reason: string;
    }
  ): AvailabilityBlock {
    const tenantId = this.requireTenantId(ctx);
    return this.db.runInTransaction(() => {
      const listing = this.providerRepo.findByIdInTenant(payload.listingId, tenantId);
      if (!listing) {
        throw new NotFoundError('Listing not found in your provider scope.');
      }

      const bookings = this.bookingRepo.listOccupyingBookingsForListing(listing.id);
      const blocks = this.providerRepo.listBlocksForListing(listing.id);
      const avail = computeListingAvailability(
        listing,
        payload.startIso,
        payload.endIso,
        bookings,
        blocks
      );

      if (!avail.validWindow) {
        throw new UnprocessableError(avail.windowError || 'Invalid block window.');
      }

      if (payload.blockedSpaces > avail.availableSpaces) {
        throw new ConflictError(
          `Cannot block ${payload.blockedSpaces} spaces: only ${avail.availableSpaces} unbooked space(s) remain in that window.`
        );
      }

      const block: AvailabilityBlock = {
        id: generateId('blk'),
        listingId: listing.id,
        providerId: tenantId,
        startIso: payload.startIso,
        endIso: payload.endIso,
        blockedSpaces: payload.blockedSpaces,
        reason: payload.reason,
        createdAt: new Date().toISOString(),
      };

      return this.providerRepo.createBlock(block);
    });
  }

  deleteBlock(ctx: RequestContext, blockId: string): void {
    const tenantId = this.requireTenantId(ctx);
    const deleted = this.providerRepo.deleteBlockInTenant(blockId, tenantId);
    if (!deleted) {
      throw new NotFoundError('Availability block not found in your provider scope.');
    }
  }

  listBookings(ctx: RequestContext): Booking[] {
    const tenantId = this.requireTenantId(ctx);
    return this.bookingRepo.listByTenant(tenantId);
  }

  updateBookingStatus(
    ctx: RequestContext,
    bookingId: string,
    nextStatus: 'in_progress' | 'completed'
  ): Booking {
    const tenantId = this.requireTenantId(ctx);
    return this.db.runInTransaction(() => {
      const booking = this.bookingRepo.findByIdInTenant(bookingId, tenantId);
      if (!booking) {
        throw new NotFoundError('Booking not found in your provider scope.');
      }

      if (
        (nextStatus === 'in_progress' && booking.status !== 'confirmed') ||
        (nextStatus === 'completed' &&
          booking.status !== 'confirmed' &&
          booking.status !== 'in_progress')
      ) {
        throw new ConflictError(`Cannot transition booking from ${booking.status} to ${nextStatus}.`);
      }

      const nowIso = new Date().toISOString();
      const updated: Booking =
        nextStatus === 'in_progress'
          ? {
              ...booking,
              status: 'in_progress',
              checkInAt: nowIso,
              checkInActor: ctx.userName,
            }
          : {
              ...booking,
              status: 'completed',
              checkInAt: booking.checkInAt || nowIso,
              checkInActor: booking.checkInActor || ctx.userName,
              completedAt: nowIso,
              completedActor: ctx.userName,
            };

      this.bookingRepo.updateBooking(updated);
      this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: `booking.${nextStatus}`,
        target: booking.reference,
        reason: `Provider updated booking status to ${nextStatus}`,
        correlationId: ctx.correlationId,
      });

      return updated;
    });
  }
}
