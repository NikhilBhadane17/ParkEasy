import { config } from '../config/env.ts';
import {
  Booking,
  PaymentMethod,
  PaymentRecord,
  RequestContext,
  SimulatedGatewayMode,
} from '../models/types.ts';
import {
  IBookingRepository,
  IDatabase,
  IProviderListingRepository,
  ISupportAuditRepository,
} from '../repositories/interfaces.ts';
import { computeListingAvailability } from '../utils/availability.ts';
import { generateId, sha256Hex, verifyHmacHex } from '../utils/crypto.ts';
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from '../utils/errors.ts';

export class PaymentService {
  constructor(
    private readonly db: IDatabase,
    private readonly bookingRepo: IBookingRepository,
    private readonly providerRepo: IProviderListingRepository,
    private readonly supportRepo: ISupportAuditRepository
  ) {}

  async processCheckout(
    ctx: RequestContext,
    input: {
      bookingId: string;
      vehicleReg: string;
      paymentMethod: PaymentMethod;
      acceptedPolicy: boolean;
      gatewayMode: SimulatedGatewayMode;
    }
  ): Promise<{ booking: Booking; payment: PaymentRecord | null; outcomeMessage?: string }> {
    return this.db.runInTransaction(async () => {
      const booking = await this.bookingRepo.findByIdForCustomer(input.bookingId, ctx.userId);
      if (!booking) {
        throw new NotFoundError('Reservation hold not found.');
      }

      if (booking.status === 'confirmed' && booking.paymentStatus === 'paid') {
        return {
          booking,
          payment: await this.bookingRepo.findLatestPaymentByBooking(booking.id),
        };
      }

      if (
        booking.status !== 'held' &&
        booking.status !== 'payment_pending' &&
        booking.status !== 'payment_failed'
      ) {
        throw new ConflictError(`Booking cannot be paid in state '${booking.status}'.`);
      }

      const listing = await this.providerRepo.findApprovedActiveById(booking.listingId);
      if (!listing) {
        throw new ConflictError('This listing was suspended or deactivated during checkout.');
      }

      const nowIso = new Date().toISOString();
      const payRef = `PAY-${input.paymentMethod === 'upi' ? 'UPI' : 'CRD'}-${Math.floor(
        100000 + Math.random() * 899999
      )}`;
      const cleanReg = input.vehicleReg.trim().toUpperCase();

      const payment: PaymentRecord = {
        id: generateId('pay'),
        bookingId: booking.id,
        customerId: ctx.userId,
        providerId: booking.providerId,
        method: input.paymentMethod,
        amountInr: booking.totalAmount,
        status: 'pending',
        gatewayOrderId: `ord_${Date.now()}`,
        gatewayPaymentRef: payRef,
        idempotencyKey: `${booking.idempotencyKey}_${Date.now()}`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (input.gatewayMode === 'gateway_failed') {
        payment.status = 'failed';
        await this.bookingRepo.createPayment(payment);
        const updated: Booking = {
          ...booking,
          vehicleReg: cleanReg,
          paymentMethod: input.paymentMethod,
          paymentReference: payRef,
          status: 'payment_failed',
          paymentStatus: 'failed',
        };
        await this.bookingRepo.updateBooking(updated);
        await this.supportRepo.appendAuditEvent({
          id: generateId('aud'),
          timestamp: nowIso,
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.role,
          action: 'payment.failed',
          target: `${booking.reference} (${payRef})`,
          reason: 'Gateway declined or timed out',
          correlationId: ctx.correlationId,
        });
        return {
          booking: updated,
          payment,
          outcomeMessage:
            'Payment gateway declined or timed out. Your hold was released; no amount was charged.',
        };
      }

      if (input.gatewayMode === 'gateway_pending') {
        payment.status = 'pending';
        await this.bookingRepo.createPayment(payment);
        const updated: Booking = {
          ...booking,
          vehicleReg: cleanReg,
          paymentMethod: input.paymentMethod,
          paymentReference: payRef,
          status: 'payment_pending',
          paymentStatus: 'pending',
        };
        await this.bookingRepo.updateBooking(updated);
        return { booking: updated, payment };
      }

      if (input.gatewayMode === 'paid_conflict') {
        payment.status = 'paid';
        await this.bookingRepo.createPayment(payment);
        const updated: Booking = {
          ...booking,
          vehicleReg: cleanReg,
          paymentMethod: input.paymentMethod,
          paymentReference: payRef,
          status: 'reconciliation_required',
          paymentStatus: 'paid',
        };
        await this.bookingRepo.updateBooking(updated);
        await this.supportRepo.appendAuditEvent({
          id: generateId('aud'),
          timestamp: nowIso,
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.role,
          action: 'payment.flagged_reconcile',
          target: `${booking.reference} (${payRef})`,
          reason: 'Payment succeeded at gateway but confirmation failed; queued for ops reconciliation',
          correlationId: ctx.correlationId,
        });
        return { booking: updated, payment };
      }

      const [occupying, blocks] = await Promise.all([
        this.bookingRepo.listOccupyingBookingsForListing(listing.id),
        this.providerRepo.listBlocksForListing(listing.id),
      ]);
      const avail = computeListingAvailability(
        listing,
        booking.startIso,
        booking.endIso,
        occupying,
        blocks,
        booking.id
      );

      payment.status = 'paid';
      await this.bookingRepo.createPayment(payment);

      if (!avail.validWindow || avail.availableSpaces <= 0) {
        const reconciled: Booking = {
          ...booking,
          vehicleReg: cleanReg,
          paymentMethod: input.paymentMethod,
          paymentReference: payRef,
          status: 'reconciliation_required',
          paymentStatus: 'paid',
        };
        await this.bookingRepo.updateBooking(reconciled);
        await this.supportRepo.appendAuditEvent({
          id: generateId('aud'),
          timestamp: nowIso,
          actorId: ctx.userId,
          actorName: ctx.userName,
          actorRole: ctx.role,
          action: 'payment.flagged_reconcile',
          target: `${booking.reference} (${payRef})`,
          reason: 'Capacity changed before confirmation; marked for ops reconciliation',
          correlationId: ctx.correlationId,
        });
        return {
          booking: reconciled,
          payment,
          outcomeMessage:
            'Capacity changed before confirmation. Marked for operations reconciliation without charging twice.',
        };
      }

      const confirmed: Booking = {
        ...booking,
        vehicleReg: cleanReg,
        paymentMethod: input.paymentMethod,
        paymentReference: payRef,
        status: 'confirmed',
        paymentStatus: 'paid',
        holdExpiresAt: undefined,
        accessInstructions: listing.accessInstructions.includes(booking.reference)
          ? listing.accessInstructions
          : `${listing.accessInstructions} Quote reference ${booking.reference} at entry.`,
      };
      await this.bookingRepo.updateBooking(confirmed);

      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: ctx.userId,
        actorName: ctx.userName,
        actorRole: ctx.role,
        action: 'booking.confirmed',
        target: `${booking.reference} (${payRef})`,
        reason: 'Payment verified and capacity reserved',
        correlationId: ctx.correlationId,
      });

      await this.supportRepo.recordNotification({
        id: generateId('ntf'),
        eventType: 'BookingConfirmed',
        recipientUserId: ctx.userId,
        channel: 'email',
        referenceId: booking.reference,
        status: 'queued',
        createdAt: nowIso,
      });

      return { booking: confirmed, payment };
    });
  }

  async handleWebhook(params: {
    rawBody: string;
    signatureHeader: string | undefined;
    correlationId: string;
  }): Promise<{ deduped: boolean; bookingStatus?: string }> {
    if (!params.signatureHeader) {
      throw new UnauthorizedError('Missing webhook signature.');
    }
    if (!verifyHmacHex(params.rawBody, params.signatureHeader, config.paymentWebhookSecret)) {
      throw new UnauthorizedError('Invalid webhook HMAC signature.');
    }

    let payload: {
      eventId?: string;
      eventType?: string;
      bookingId?: string;
      paymentReference?: string;
      status?: 'paid' | 'failed' | 'refunded';
      amount?: number;
    };

    try {
      payload = JSON.parse(params.rawBody);
    } catch {
      throw new ValidationError('Invalid webhook JSON payload.');
    }

    if (!payload.eventId || !payload.bookingId || !payload.status) {
      throw new ValidationError('eventId, bookingId, and status are required.');
    }

    return this.db.runInTransaction(async () => {
      const existingEvent = await this.bookingRepo.findWebhookEventByGatewayId(payload.eventId!);
      if (existingEvent) {
        return { deduped: true };
      }

      const nowIso = new Date().toISOString();
      const booking = await this.bookingRepo.findByIdSystem(payload.bookingId!);
      if (!booking) {
        await this.bookingRepo.recordWebhookEvent({
          id: generateId('whk'),
          gatewayEventId: payload.eventId!,
          provider: 'parkease_gateway',
          eventType: payload.eventType || `payment.${payload.status}`,
          payloadHash: sha256Hex(params.rawBody),
          status: 'ignored',
          processedAt: nowIso,
        });
        return { deduped: false };
      }

      const latestPay = await this.bookingRepo.findLatestPaymentByBooking(booking.id);
      let nextBooking = booking;

      if (payload.status === 'paid') {
        if (booking.status === 'confirmed' && booking.paymentStatus === 'paid') {
          await this.bookingRepo.recordWebhookEvent({
            id: generateId('whk'),
            gatewayEventId: payload.eventId!,
            provider: 'parkease_gateway',
            eventType: payload.eventType || 'payment.paid',
            payloadHash: sha256Hex(params.rawBody),
            status: 'ignored',
            processedAt: nowIso,
          });
          return { deduped: false, bookingStatus: booking.status };
        }

        const listing = await this.providerRepo.findApprovedActiveById(booking.listingId);
        const occupying = listing
          ? await this.bookingRepo.listOccupyingBookingsForListing(listing.id)
          : [];
        const blocks = listing ? await this.providerRepo.listBlocksForListing(listing.id) : [];
        const avail = listing
          ? computeListingAvailability(
              listing,
              booking.startIso,
              booking.endIso,
              occupying,
              blocks,
              booking.id
            )
          : { validWindow: false, availableSpaces: 0 };

        const canConfirm =
          Boolean(listing) &&
          avail.validWindow &&
          avail.availableSpaces > 0 &&
          (booking.status === 'held' || booking.status === 'payment_pending');

        nextBooking = {
          ...booking,
          status: canConfirm ? 'confirmed' : 'reconciliation_required',
          paymentStatus: 'paid',
          paymentReference: payload.paymentReference || booking.paymentReference,
          holdExpiresAt: canConfirm ? undefined : booking.holdExpiresAt,
          accessInstructions:
            canConfirm && listing && !listing.accessInstructions.includes(booking.reference)
              ? `${listing.accessInstructions} Quote reference ${booking.reference} at entry.`
              : booking.accessInstructions,
        };
        await this.bookingRepo.updateBooking(nextBooking);
        if (latestPay) {
          await this.bookingRepo.updatePaymentStatus(
            latestPay.id,
            'paid',
            payload.paymentReference,
            nowIso
          );
        }
      } else if (payload.status === 'failed' && booking.paymentStatus !== 'paid') {
        nextBooking = {
          ...booking,
          status: 'payment_failed',
          paymentStatus: 'failed',
          paymentReference: payload.paymentReference || booking.paymentReference,
        };
        await this.bookingRepo.updateBooking(nextBooking);
        if (latestPay) {
          await this.bookingRepo.updatePaymentStatus(
            latestPay.id,
            'failed',
            payload.paymentReference,
            nowIso
          );
        }
      } else if (payload.status === 'refunded') {
        nextBooking = {
          ...booking,
          status: 'cancelled',
          paymentStatus: 'refunded',
        };
        await this.bookingRepo.updateBooking(nextBooking);
        if (latestPay) {
          await this.bookingRepo.updatePaymentStatus(
            latestPay.id,
            'refunded',
            payload.paymentReference,
            nowIso
          );
        }
      }

      await this.bookingRepo.recordWebhookEvent({
        id: generateId('whk'),
        gatewayEventId: payload.eventId!,
        provider: 'parkease_gateway',
        eventType: payload.eventType || `payment.${payload.status}`,
        payloadHash: sha256Hex(params.rawBody),
        status: 'processed',
        processedAt: nowIso,
      });

      await this.supportRepo.appendAuditEvent({
        id: generateId('aud'),
        timestamp: nowIso,
        actorId: 'system_webhook',
        actorName: 'Payment Webhook',
        actorRole: 'admin',
        action: `webhook.payment_${payload.status}`,
        target: `${booking.reference} (${payload.eventId})`,
        reason: `Webhook transitioned booking to ${nextBooking.status}`,
        correlationId: params.correlationId,
      });

      return { deduped: false, bookingStatus: nextBooking.status };
    });
  }
}
