import { ParkEaseDatabase } from '../config/database.ts';
import {
  Booking,
  BookingStatus,
  PaymentRecord,
  PaymentStatus,
  SavedVehicle,
  WebhookEventRecord,
} from '../models/types.ts';
import { IBookingRepository } from './interfaces.ts';

function toBooking(row: Record<string, unknown> | undefined): Booking | null {
  if (!row) return null;
  return {
    id: String(row.id),
    reference: String(row.reference),
    customerId: String(row.customerId),
    customerName: String(row.customerName),
    listingId: String(row.listingId),
    providerId: String(row.providerId),
    listingName: String(row.listingName),
    listingArea: String(row.listingArea),
    listingAddress: String(row.listingAddress),
    listingImageUrl: String(row.listingImageUrl),
    vehicleType: row.vehicleType as Booking['vehicleType'],
    vehicleReg: String(row.vehicleReg),
    startIso: String(row.startIso),
    endIso: String(row.endIso),
    durationHours: Number(row.durationHours),
    hourlyRate: Number(row.hourlyRate),
    baseAmount: Number(row.baseAmount),
    platformFee: Number(row.platformFee),
    gstAmount: Number(row.gstAmount),
    totalAmount: Number(row.totalAmount),
    cancellationPolicyText: String(row.cancellationPolicyText),
    cancellationCutoffHours: Number(row.cancellationCutoffHours),
    accessInstructions: String(row.accessInstructions),
    status: row.status as BookingStatus,
    paymentStatus: row.paymentStatus as PaymentStatus,
    paymentMethod: row.paymentMethod as Booking['paymentMethod'],
    paymentReference: String(row.paymentReference),
    idempotencyKey: String(row.idempotencyKey),
    holdExpiresAt: row.holdExpiresAt ? String(row.holdExpiresAt) : undefined,
    createdAt: String(row.createdAt),
    checkInAt: row.checkInAt ? String(row.checkInAt) : undefined,
    checkInActor: row.checkInActor ? String(row.checkInActor) : undefined,
    completedAt: row.completedAt ? String(row.completedAt) : undefined,
    completedActor: row.completedActor ? String(row.completedActor) : undefined,
    cancelledAt: row.cancelledAt ? String(row.cancelledAt) : undefined,
    cancelledBy: row.cancelledBy ? String(row.cancelledBy) : undefined,
    cancellationReason: row.cancellationReason ? String(row.cancellationReason) : undefined,
    refundEligibility: row.refundEligibility ? String(row.refundEligibility) : undefined,
  };
}

function toVehicle(row: Record<string, unknown> | undefined): SavedVehicle | null {
  if (!row) return null;
  return {
    id: String(row.id),
    customerId: String(row.customerId),
    type: row.type as SavedVehicle['type'],
    registrationNumber: String(row.registrationNumber),
    nickname: String(row.nickname),
    createdAt: String(row.createdAt),
  };
}

function toPayment(row: Record<string, unknown> | undefined): PaymentRecord | null {
  if (!row) return null;
  return {
    id: String(row.id),
    bookingId: String(row.bookingId),
    customerId: String(row.customerId),
    providerId: String(row.providerId),
    method: row.method as PaymentRecord['method'],
    amountInr: Number(row.amountInr),
    status: row.status as PaymentStatus,
    gatewayOrderId: String(row.gatewayOrderId),
    gatewayPaymentRef: row.gatewayPaymentRef ? String(row.gatewayPaymentRef) : undefined,
    idempotencyKey: String(row.idempotencyKey),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

export class BookingRepository implements IBookingRepository {
  constructor(private readonly db: ParkEaseDatabase) {}

  async listVehiclesByCustomer(customerId: string): Promise<SavedVehicle[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM vehicles WHERE customerId = ? ORDER BY createdAt DESC')
      .all(customerId) as Record<string, unknown>[];
    return rows.map((r) => toVehicle(r)!);
  }

  async createVehicle(vehicle: SavedVehicle): Promise<SavedVehicle> {
    this.db.sqlite
      .prepare(
        `INSERT INTO vehicles (id, customerId, type, registrationNumber, nickname, createdAt)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        vehicle.id,
        vehicle.customerId,
        vehicle.type,
        vehicle.registrationNumber,
        vehicle.nickname,
        vehicle.createdAt
      );
    return vehicle;
  }

  async deleteVehicleByCustomer(vehicleId: string, customerId: string): Promise<boolean> {
    const res = this.db.sqlite
      .prepare('DELETE FROM vehicles WHERE id = ? AND customerId = ?')
      .run(vehicleId, customerId);
    return Number(res.changes) > 0;
  }

  async listOccupyingBookingsForListing(listingId: string): Promise<Booking[]> {
    const rows = this.db.sqlite
      .prepare(
        `SELECT * FROM bookings WHERE listingId = ? AND status IN ('held', 'payment_pending', 'confirmed', 'in_progress')`
      )
      .all(listingId) as Record<string, unknown>[];
    return rows.map((r) => toBooking(r)!);
  }

  async listOccupyingBookingsForListings(listingIds: string[]): Promise<Booking[]> {
    if (listingIds.length === 0) return [];
    const placeholders = listingIds.map(() => '?').join(',');
    const rows = this.db.sqlite
      .prepare(
        `SELECT * FROM bookings WHERE listingId IN (${placeholders}) AND status IN ('held', 'payment_pending', 'confirmed', 'in_progress')`
      )
      .all(...listingIds) as Record<string, unknown>[];
    return rows.map((r) => toBooking(r)!);
  }

  async listByCustomer(customerId: string): Promise<Booking[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM bookings WHERE customerId = ? ORDER BY createdAt DESC')
      .all(customerId) as Record<string, unknown>[];
    return rows.map((r) => toBooking(r)!);
  }

  async findByIdForCustomer(bookingId: string, customerId: string): Promise<Booking | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM bookings WHERE id = ? AND customerId = ?')
      .get(bookingId, customerId) as Record<string, unknown> | undefined;
    return toBooking(row);
  }

  async findByIdempotencyKey(customerId: string, idempotencyKey: string): Promise<Booking | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM bookings WHERE customerId = ? AND idempotencyKey = ?')
      .get(customerId, idempotencyKey) as Record<string, unknown> | undefined;
    return toBooking(row);
  }

  async listByTenant(providerId: string): Promise<Booking[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM bookings WHERE providerId = ? ORDER BY createdAt DESC')
      .all(providerId) as Record<string, unknown>[];
    return rows.map((r) => toBooking(r)!);
  }

  async findByIdInTenant(bookingId: string, providerId: string): Promise<Booking | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM bookings WHERE id = ? AND providerId = ?')
      .get(bookingId, providerId) as Record<string, unknown> | undefined;
    return toBooking(row);
  }

  async findByIdSystem(bookingId: string): Promise<Booking | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM bookings WHERE id = ?')
      .get(bookingId) as Record<string, unknown> | undefined;
    return toBooking(row);
  }

  async listAllForAdmin(): Promise<Booking[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM bookings ORDER BY createdAt DESC')
      .all() as Record<string, unknown>[];
    return rows.map((r) => toBooking(r)!);
  }

  async searchForAdmin(query: string): Promise<Booking[]> {
    const q = `%${query.trim().toLowerCase()}%`;
    const rows = this.db.sqlite
      .prepare(
        `SELECT * FROM bookings WHERE LOWER(reference) LIKE ? OR LOWER(paymentReference) LIKE ? OR LOWER(customerName) LIKE ? OR LOWER(listingName) LIKE ? ORDER BY createdAt DESC`
      )
      .all(q, q, q, q) as Record<string, unknown>[];
    return rows.map((r) => toBooking(r)!);
  }

  async createBooking(booking: Booking): Promise<Booking> {
    this.db.sqlite
      .prepare(
        `INSERT INTO bookings (
          id, reference, customerId, customerName, listingId, providerId, listingName, listingArea,
          listingAddress, listingImageUrl, vehicleType, vehicleReg, startIso, endIso, durationHours,
          hourlyRate, baseAmount, platformFee, gstAmount, totalAmount, cancellationPolicyText,
          cancellationCutoffHours, accessInstructions, status, paymentStatus, paymentMethod,
          paymentReference, idempotencyKey, holdExpiresAt, createdAt, checkInAt, checkInActor,
          completedAt, completedActor, cancelledAt, cancelledBy, cancellationReason, refundEligibility
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        booking.id,
        booking.reference,
        booking.customerId,
        booking.customerName,
        booking.listingId,
        booking.providerId,
        booking.listingName,
        booking.listingArea,
        booking.listingAddress,
        booking.listingImageUrl,
        booking.vehicleType,
        booking.vehicleReg,
        booking.startIso,
        booking.endIso,
        booking.durationHours,
        booking.hourlyRate,
        booking.baseAmount,
        booking.platformFee,
        booking.gstAmount,
        booking.totalAmount,
        booking.cancellationPolicyText,
        booking.cancellationCutoffHours,
        booking.accessInstructions,
        booking.status,
        booking.paymentStatus,
        booking.paymentMethod,
        booking.paymentReference,
        booking.idempotencyKey,
        booking.holdExpiresAt ?? null,
        booking.createdAt,
        booking.checkInAt ?? null,
        booking.checkInActor ?? null,
        booking.completedAt ?? null,
        booking.completedActor ?? null,
        booking.cancelledAt ?? null,
        booking.cancelledBy ?? null,
        booking.cancellationReason ?? null,
        booking.refundEligibility ?? null
      );
    return booking;
  }

  async updateBooking(booking: Booking): Promise<Booking> {
    this.db.sqlite
      .prepare(
        `UPDATE bookings SET
          vehicleReg = ?,
          accessInstructions = ?,
          status = ?,
          paymentStatus = ?,
          paymentMethod = ?,
          paymentReference = ?,
          holdExpiresAt = ?,
          checkInAt = ?,
          checkInActor = ?,
          completedAt = ?,
          completedActor = ?,
          cancelledAt = ?,
          cancelledBy = ?,
          cancellationReason = ?,
          refundEligibility = ?
        WHERE id = ?`
      )
      .run(
        booking.vehicleReg,
        booking.accessInstructions,
        booking.status,
        booking.paymentStatus,
        booking.paymentMethod,
        booking.paymentReference,
        booking.holdExpiresAt ?? null,
        booking.checkInAt ?? null,
        booking.checkInActor ?? null,
        booking.completedAt ?? null,
        booking.completedActor ?? null,
        booking.cancelledAt ?? null,
        booking.cancelledBy ?? null,
        booking.cancellationReason ?? null,
        booking.refundEligibility ?? null,
        booking.id
      );
    return booking;
  }

  async expireStaleHolds(nowIso: string): Promise<number> {
    const res = this.db.sqlite
      .prepare(
        `UPDATE bookings SET status = 'expired'
         WHERE status IN ('held', 'payment_pending') AND holdExpiresAt IS NOT NULL AND holdExpiresAt <= ?`
      )
      .run(nowIso);
    return Number(res.changes);
  }

  async createPayment(payment: PaymentRecord): Promise<PaymentRecord> {
    this.db.sqlite
      .prepare(
        `INSERT INTO payments (id, bookingId, customerId, providerId, method, amountInr, status, gatewayOrderId, gatewayPaymentRef, idempotencyKey, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        payment.id,
        payment.bookingId,
        payment.customerId,
        payment.providerId,
        payment.method,
        payment.amountInr,
        payment.status,
        payment.gatewayOrderId,
        payment.gatewayPaymentRef ?? null,
        payment.idempotencyKey,
        payment.createdAt,
        payment.updatedAt
      );
    return payment;
  }

  async findLatestPaymentByBooking(bookingId: string): Promise<PaymentRecord | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM payments WHERE bookingId = ? ORDER BY createdAt DESC LIMIT 1')
      .get(bookingId) as Record<string, unknown> | undefined;
    return toPayment(row);
  }

  async updatePaymentStatus(
    paymentId: string,
    status: PaymentStatus,
    gatewayPaymentRef: string | undefined,
    updatedAt: string
  ): Promise<void> {
    this.db.sqlite
      .prepare(
        'UPDATE payments SET status = ?, gatewayPaymentRef = COALESCE(?, gatewayPaymentRef), updatedAt = ? WHERE id = ?'
      )
      .run(status, gatewayPaymentRef ?? null, updatedAt, paymentId);
  }

  async findWebhookEventByGatewayId(gatewayEventId: string): Promise<WebhookEventRecord | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM webhook_events WHERE gatewayEventId = ?')
      .get(gatewayEventId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      gatewayEventId: String(row.gatewayEventId),
      provider: String(row.provider),
      eventType: String(row.eventType),
      payloadHash: String(row.payloadHash),
      status: row.status as WebhookEventRecord['status'],
      processedAt: String(row.processedAt),
    };
  }

  async recordWebhookEvent(ev: WebhookEventRecord): Promise<void> {
    this.db.sqlite
      .prepare(
        `INSERT INTO webhook_events (id, gatewayEventId, provider, eventType, payloadHash, status, processedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(ev.id, ev.gatewayEventId, ev.provider, ev.eventType, ev.payloadHash, ev.status, ev.processedAt);
  }
}
