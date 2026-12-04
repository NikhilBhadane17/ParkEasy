import { ParkEaseDatabase } from './config/database.ts';
import { config } from './config/env.ts';
import { logger } from './config/logger.ts';
import { MongoDatabase } from './config/mongoDatabase.ts';
import { WorkerJobs } from './jobs/workerJobs.ts';
import { BookingRepository } from './repositories/bookingRepository.ts';
import { IDatabase } from './repositories/interfaces.ts';
import { MongoBookingRepository, MongoSupportAuditRepository } from './repositories/mongoRepositories.ts';
import { SupportAuditRepository } from './repositories/supportRepository.ts';

async function main() {
  let db: IDatabase;
  let jobs: WorkerJobs;

  if (config.storageDriver === 'mongodb') {
    const mdb = await MongoDatabase.connect(config.mongodbUri);
    db = mdb;
    jobs = new WorkerJobs(
      mdb,
      new MongoBookingRepository(mdb),
      new MongoSupportAuditRepository(mdb)
    );
  } else {
    const sdb = new ParkEaseDatabase();
    db = sdb;
    jobs = new WorkerJobs(sdb, new BookingRepository(sdb), new SupportAuditRepository(sdb));
  }

  logger.info('parkease_worker_started', { storageDriver: db.driver });

  async function runCycle(): Promise<void> {
    try {
      await jobs.sweepExpiredHolds();
      await jobs.flushNotificationQueue();
    } catch (err) {
      logger.error('worker_cycle_failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  await runCycle();
  const timer = setInterval(() => {
    void runCycle();
  }, 30 * 1000);

  function shutdown(signal: string): void {
    logger.info('worker_shutdown', { signal });
    clearInterval(timer);
    db.close()
      .catch(() => {})
      .finally(() => process.exit(0));
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error('parkease_worker_boot_failed', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
