import { logger } from '../config/logger.ts';
import {
  IBookingRepository,
  IDatabase,
  ISupportAuditRepository,
} from '../repositories/interfaces.ts';

export class WorkerJobs {
  constructor(
    private readonly db: IDatabase,
    private readonly bookingRepo: IBookingRepository,
    private readonly supportRepo: ISupportAuditRepository
  ) {}

  async sweepExpiredHolds(nowIso: string = new Date().toISOString()): Promise<number> {
    const expiredCount = await this.db.runInTransaction(() =>
      this.bookingRepo.expireStaleHolds(nowIso)
    );
    if (expiredCount > 0) {
      logger.info('worker_hold_expiry_swept', { expiredCount, nowIso });
    }
    return expiredCount;
  }

  async flushNotificationQueue(): Promise<number> {
    const queued = await this.supportRepo.listQueuedNotifications(25);
    let processed = 0;
    for (const n of queued) {
      try {
        logger.info('worker_notification_dispatched', {
          notificationId: n.id,
          eventType: n.eventType,
          recipientUserId: n.recipientUserId,
          referenceId: n.referenceId,
        });
        await this.supportRepo.markNotificationStatus(n.id, 'sent');
        processed += 1;
      } catch (err) {
        await this.supportRepo.markNotificationStatus(
          n.id,
          'failed',
          err instanceof Error ? err.message : String(err)
        );
      }
    }
    return processed;
  }
}
