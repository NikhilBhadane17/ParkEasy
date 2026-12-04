import { config } from '../config/env.ts';
import { Booking, PaymentMethod, RequestContext, VehicleType } from '../models/types.ts';
import {
  IBookingRepository,
  IDatabase,
  IProviderListingRepository,
  ISupportAuditRepository,
} from '../repositories/interfaces.ts';
import {
  computeListingAvailability,
  computePriceBreakdown,
  evaluateCancellationEligibility,
} from '../utils/availability.ts';
import { generateId } from '../utils/crypto.ts';
import { ConflictError, NotFoundError, UnprocessableError } from '../utils/errors.ts';

export class BookingService {
  constructor(
    private readonly db: IDatabase,
    private readonly bookingRepo: IBookingRepository,
    private readonly providerRepo: IProviderListingRepository,
    private readonly supportRepo: ISupportAuditRepository
  ) {}

  async listMyBookings(ctx: RequestContext): Promise<Booking[]> {
    return this.bookingRepo.listByCustomer(ctx.userId);
  }

  async getMyBooking(ctx: RequestContext, bookingId: string): Promise<Booking> {
    const booking = await this.bookingRepo.findByIdForCustomer(bookingId, ctx.userId);
    if (!booking) {
      throw new NotFoundError('Booking not found.');
    }
    return booking;
  }

  async createHoldBooking(
    ctx: RequestContext,
    input: {
      listingId: string;
      arrivalIso: string;
      departureIso: string;
      vehicleType: VehicleType;
      vehicleReg?: string;
      idempotencyKey?: string;
    }
  ): Promise<{ booking: Booking; replayed: boolean }> {
    const key =
      input.idempotencyKey ||
      `idem_${ctx.userId}_${input.listingId}_${input.arrivalIso}_${input.departureIso}_${input.vehicleType}`;

    return this.db.runInTransaction(async () => {
      const existing = await this.bookingRepo.findByIdempotencyKey(ctx.userId, key);
      if (existing) {
        return { booking: existing, replayed: true };
      }

      const listing = await this.providerRepo.findApprovedActiveById(input.listingId);
      if (!listing) {
        throw new NotFoundError('This parking listing is currently unavailable for booking.');
      }

      if (!listing.supportedVehicles.includes(input.vehicleType)) {
        throw new UnprocessableError('Selected vehicle type is not supported at this facility.');
      }

      const now = new Date();
      const nowMs = now.getTime();
      const [occupying, blocks] = await Promise.all([
        this.bookingRepo.listOccupyingBookingsForListing(listing.id),
        this.providerRepo.listBlocksForListing(listing.id),
      ]);

      const avail = computeListingAvailability(
        listing,
        input.arrivalIso,
        input.departureIso,
        occupying,
        blocks,
        undefined,
        nowMs
      );

      if (!avail.validWindow) {
        throw new UnprocessableError(avail.windowError || 'Invalid time window.');
      }

      if (avail.availableSpaces <= 0) {
        throw new ConflictError(
          'Availability changed: no spaces remain for the selected time window.'
        );
      }

      const breakdown = computePriceBreakdown(listing, input.arrivalIso, input.departureIso);
      const customerVehicles = await this.bookingRepo.listVehiclesByCustomer(ctx.userId);
      const matchingVehicle = customerVehicles.find((v) => v.type === input.vehicleType);
      const vehicleReg = (
        input.vehicleReg ||
        matchingVehicle?.registrationNumber ||
        'KA 03 MG 4821'
      )
        .trim()
        .toUpperCase();

      const refDigits = Math.floor(1000 + Math.random() * 8999);
      const reference = `PK-2026-${refDigits}`;
      const holdExpiresAt = new Date(nowMs + config.holdTtlMinutes * 60 * 1000).toISOString();

      const booking: Booking = {
        id: generateId('bk'),
        reference,
        customerId: ctx.userId,
        customerName: ctx.userName,
        listingId: listing.id,
        providerId: listing.providerId,
        listingName: listing.name,
        listingArea: listing.area,
        listingAddress: listing.address,
        listingImageUrl: listing.imageUrl,
        vehicleType: input.vehicleType,
        vehicleReg,
        startIso: input.arrivalIso,
        endIso: input.departureIso,
        durationHours: breakdown.durationHours,
        hourlyRate: breakdown.hourlyRate,
        baseAmount: breakdown.baseAmount,
        platformFee: breakdown.platformFee,
        gstAmount: breakdown.gstAmount,
        totalAmount: breakdown.totalAmount,
        cancellationPolicyText: breakdown.cancellationPolicyText,
        cancellationCutoffHours: listing.cancellationCutoffHours,
        accessInstructions: listing.accessInstructions,
        status: 'held',
        paymentStatus: 'pending',
        paymentMethod: 'upi' as PaymentMethod,
        paymentReference: `PAY-INIT-${refDigits}`,
        idempotencyKey: key,
        holdExpiresAt,
        createdAt: now.toISOString(),
      };

      const created = await this.bookingRepo.createBooking(booking);
      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: now.toISOString(),
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: 'booking.hold_created',
        target: created.reference,
        reason: `10-min hold created on ${listing.refCode}`,
        correlationId: ctx.correlationId,
      });

      return { booking: created, replayed: false };
    });
  }

  async cancelBooking(ctx: RequestContext, bookingId: string, reason: string): Promise<Booking> {
    return this.db.runInTransaction(async () => {
      const booking = await this.bookingRepo.findByIdForCustomer(bookingId, ctx.userId);
      if (!booking) {
        throw new NotFoundError('Booking not found.');
      }

      if (
        booking.status !== 'confirmed' &&
        booking.status !== 'held' &&
        booking.status !== 'payment_pending'
      ) {
        throw new ConflictError('This booking cannot be cancelled in its current state.');
      }

      const evalRes = evaluateCancellationEligibility(booking);
      const nowIso = new Date().toISOString();

      const updated: Booking = {
        ...booking,
        status: 'cancelled',
        paymentStatus:
          booking.paymentStatus === 'paid' && evalRes.eligibleForRefund
            ? 'refunded'
            : booking.paymentStatus,
        cancelledAt: nowIso,
        cancelledBy: ctx.userName,
        cancellationReason: reason.trim() || 'Cancelled by customer',
        refundEligibility:
          booking.paymentStatus === 'paid'
            ? evalRes.eligibleForRefund
              ? `Full refund ₹${booking.totalAmount.toFixed(2)} initiated via ${booking.paymentMethod.toUpperCase()}`
              : 'No refund — cancelled after policy cutoff'
            : 'No payment captured',
      };

      await this.bookingRepo.updateBooking(updated);

      const latestPay = await this.bookingRepo.findLatestPaymentByBooking(booking.id);
      if (latestPay && booking.paymentStatus === 'paid' && evalRes.eligibleForRefund) {
        await this.bookingRepo.updatePaymentStatus(latestPay.id, 'refunded', undefined, nowIso);
      }

      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: 'booking.cancelled',
        target: booking.reference,
        reason: updated.cancellationReason || 'Cancelled by customer',
        correlationId: ctx.correlationId,
      });

      await this.supportRepo.recordNotification({
        id: generateId('ntf'),
        eventType: 'BookingCancelled',
        recipientUserId: ctx.userId,
        channel: 'email',
        referenceId: booking.reference,
        status: 'queued',
        createdAt: nowIso,
      });

      return updated;
    });
  }
}
