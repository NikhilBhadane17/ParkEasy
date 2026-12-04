import { ParkEaseDatabase } from '../config/database.ts';
import { logger } from '../config/logger.ts';
import { BookingRepository } from '../repositories/bookingRepository.ts';
import { SupportAuditRepository } from '../repositories/supportRepository.ts';

export class WorkerJobs {
  constructor(
    private readonly db: ParkEaseDatabase,
    private readonly bookingRepo: BookingRepository,
    private readonly supportRepo: SupportAuditRepository
  ) {}

  sweepExpiredHolds(nowIso: string = new Date().toISOString()): number {
    const expiredCount = this.db.runInTransaction(() => this.bookingRepo.expireStaleHolds(nowIso));
    if (expiredCount > 0) {
      logger.info('worker_hold_expiry_swept', { expiredCount, nowIso });
    }
    return expiredCount;
  }

  flushNotificationQueue(): number {
    const queued = this.supportRepo.listQueuedNotifications(25);
    let processed = 0;
    for (const n of queued) {
      try {
        // Pilot notification transport logs delivery safely without blocking bookings
        logger.info('worker_notification_dispatched', {
          notificationId: n.id,
          eventType: n.eventType,
          recipientUserId: n.recipientUserId,
          referenceId: n.referenceId,
        });
        this.supportRepo.markNotificationStatus(n.id, 'sent');
        processed += 1;
      } catch (err) {
        this.supportRepo.markNotificationStatus(
          n.id,
          'failed',
          err instanceof Error ? err.message : String(err)
        );
      }
    }
    return processed;
  }
}
