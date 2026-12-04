import { ParkEaseDatabase } from '../config/database.ts';
import { AuditEvent, NotificationLogRecord, Review, SupportCase } from '../models/types.ts';
import { ISupportAuditRepository } from './interfaces.ts';

function toSupportCase(row: Record<string, unknown> | undefined): SupportCase | null {
  if (!row) return null;
  return {
    id: String(row.id),
    trackingRef: String(row.trackingRef),
    bookingReference: row.bookingReference ? String(row.bookingReference) : undefined,
    listingId: row.listingId ? String(row.listingId) : undefined,
    reporterId: String(row.reporterId),
    reporterName: String(row.reporterName),
    category: row.category as SupportCase['category'],
    message: String(row.message),
    status: row.status as SupportCase['status'],
    resolutionNotes: row.resolutionNotes ? String(row.resolutionNotes) : undefined,
    assignedTo: row.assignedTo ? String(row.assignedTo) : undefined,
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

function toReview(row: Record<string, unknown> | undefined): Review | null {
  if (!row) return null;
  return {
    id: String(row.id),
    listingId: String(row.listingId),
    bookingId: String(row.bookingId),
    customerId: String(row.customerId),
    customerName: String(row.customerName),
    rating: Number(row.rating),
    comment: String(row.comment),
    createdAt: String(row.createdAt),
  };
}

function toAuditEvent(row: Record<string, unknown> | undefined): AuditEvent | null {
  if (!row) return null;
  return {
    id: String(row.id),
    timestamp: String(row.timestamp),
    actorId: String(row.actorId),
    actorName: String(row.actorName),
    actorRole: row.actorRole as AuditEvent['actorRole'],
    action: String(row.action),
    target: String(row.target),
    reason: String(row.reason),
    correlationId: String(row.correlationId),
  };
}

export class SupportAuditRepository implements ISupportAuditRepository {
  constructor(private readonly db: ParkEaseDatabase) {}

  async createSupportCase(sc: SupportCase): Promise<SupportCase> {
    this.db.sqlite
      .prepare(
        `INSERT INTO support_cases (id, trackingRef, bookingReference, listingId, reporterId, reporterName, category, message, status, resolutionNotes, assignedTo, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sc.id,
        sc.trackingRef,
        sc.bookingReference ?? null,
        sc.listingId ?? null,
        sc.reporterId,
        sc.reporterName,
        sc.category,
        sc.message,
        sc.status,
        sc.resolutionNotes ?? null,
        sc.assignedTo ?? null,
        sc.createdAt,
        sc.updatedAt
      );
    return sc;
  }

  async listSupportCasesByReporter(reporterId: string): Promise<SupportCase[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM support_cases WHERE reporterId = ? ORDER BY createdAt DESC')
      .all(reporterId) as Record<string, unknown>[];
    return rows.map((r) => toSupportCase(r)!);
  }

  async listAllSupportCasesForAdmin(): Promise<SupportCase[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM support_cases ORDER BY createdAt DESC')
      .all() as Record<string, unknown>[];
    return rows.map((r) => toSupportCase(r)!);
  }

  async findSupportCaseById(caseId: string): Promise<SupportCase | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM support_cases WHERE id = ?')
      .get(caseId) as Record<string, unknown> | undefined;
    return toSupportCase(row);
  }

  async resolveSupportCase(
    caseId: string,
    resolutionNotes: string,
    assignedTo: string,
    updatedAt: string
  ): Promise<SupportCase | null> {
    this.db.sqlite
      .prepare(
        `UPDATE support_cases SET status = 'resolved', resolutionNotes = ?, assignedTo = ?, updatedAt = ? WHERE id = ?`
      )
      .run(resolutionNotes, assignedTo, updatedAt, caseId);
    return this.findSupportCaseById(caseId);
  }

  async listReviewsByListing(listingId: string): Promise<Review[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM reviews WHERE listingId = ? ORDER BY createdAt DESC')
      .all(listingId) as Record<string, unknown>[];
    return rows.map((r) => toReview(r)!);
  }

  async findReviewByBookingId(bookingId: string): Promise<Review | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM reviews WHERE bookingId = ?')
      .get(bookingId) as Record<string, unknown> | undefined;
    return toReview(row);
  }

  async createReview(rev: Review): Promise<Review> {
    this.db.sqlite
      .prepare(
        `INSERT INTO reviews (id, listingId, bookingId, customerId, customerName, rating, comment, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        rev.id,
        rev.listingId,
        rev.bookingId,
        rev.customerId,
        rev.customerName,
        rev.rating,
        rev.comment,
        rev.createdAt
      );
    return rev;
  }

  async appendAuditEvent(ev: AuditEvent): Promise<AuditEvent> {
    this.db.sqlite
      .prepare(
        `INSERT INTO audit_events (id, timestamp, actorId, actorName, actorRole, action, target, reason, correlationId)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        ev.id,
        ev.timestamp,
        ev.actorId,
        ev.actorName,
        ev.actorRole,
        ev.action,
        ev.target,
        ev.reason,
        ev.correlationId
      );
    return ev;
  }

  async listAuditEventsForAdmin(limit = 100): Promise<AuditEvent[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM audit_events ORDER BY timestamp DESC LIMIT ?')
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => toAuditEvent(r)!);
  }

  async recordNotification(log: NotificationLogRecord): Promise<void> {
    this.db.sqlite
      .prepare(
        `INSERT INTO notification_log (id, eventType, recipientUserId, channel, referenceId, status, error, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        log.id,
        log.eventType,
        log.recipientUserId,
        log.channel,
        log.referenceId,
        log.status,
        log.error ?? null,
        log.createdAt
      );
  }

  async listQueuedNotifications(limit = 20): Promise<NotificationLogRecord[]> {
    const rows = this.db.sqlite
      .prepare(`SELECT * FROM notification_log WHERE status = 'queued' ORDER BY createdAt ASC LIMIT ?`)
      .all(limit) as Record<string, unknown>[];
    return rows.map((row) => ({
      id: String(row.id),
      eventType: String(row.eventType),
      recipientUserId: String(row.recipientUserId),
      channel: row.channel as NotificationLogRecord['channel'],
      referenceId: String(row.referenceId),
      status: row.status as NotificationLogRecord['status'],
      error: row.error ? String(row.error) : undefined,
      createdAt: String(row.createdAt),
    }));
  }

  async markNotificationStatus(id: string, status: 'sent' | 'failed', error?: string): Promise<void> {
    this.db.sqlite
      .prepare('UPDATE notification_log SET status = ?, error = ? WHERE id = ?')
      .run(status, error ?? null, id);
  }
}
