import { ParkEaseDatabase } from './config/database.ts';
import { logger } from './config/logger.ts';
import { WorkerJobs } from './jobs/workerJobs.ts';
import { BookingRepository } from './repositories/bookingRepository.ts';
import { SupportAuditRepository } from './repositories/supportRepository.ts';

const db = new ParkEaseDatabase();
const jobs = new WorkerJobs(db, new BookingRepository(db), new SupportAuditRepository(db));

logger.info('parkease_worker_started');

function runCycle(): void {
  try {
    jobs.sweepExpiredHolds();
    jobs.flushNotificationQueue();
  } catch (err) {
    logger.error('worker_cycle_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

runCycle();
const timer = setInterval(runCycle, 30 * 1000);

function shutdown(signal: string): void {
  logger.info('worker_shutdown', { signal });
  clearInterval(timer);
  db.close();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
