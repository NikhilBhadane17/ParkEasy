import { createAppAsync } from './app.ts';
import { config } from './config/env.ts';
import { logger } from './config/logger.ts';

async function main() {
  const { app, db, workerJobs } = await createAppAsync();

  const server = app.listen(config.port, () => {
    logger.info('parkease_api_started', {
      port: config.port,
      nodeEnv: config.nodeEnv,
      storageDriver: db.driver,
    });
  });

  const sweepTimer = setInterval(async () => {
    try {
      await workerJobs.sweepExpiredHolds();
      await workerJobs.flushNotificationQueue();
    } catch (err) {
      logger.error('background_sweep_error', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }, 60 * 1000);
  sweepTimer.unref();

  function shutdown(signal: string): void {
    logger.info('shutdown_initiated', { signal });
    clearInterval(sweepTimer);
    server.close(() => {
      db.close()
        .catch(() => {})
        .finally(() => process.exit(0));
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error('parkease_api_boot_failed', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
