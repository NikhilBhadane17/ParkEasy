import { createApp } from './app.ts';
import { config } from './config/env.ts';
import { logger } from './config/logger.ts';

const { app, db, workerJobs } = createApp();

const server = app.listen(config.port, () => {
  logger.info('parkease_api_started', {
    port: config.port,
    nodeEnv: config.nodeEnv,
    storageDriver: config.storageDriver,
  });
});

// Lightweight in-process sweep fallback when worker process isn't run separately
const sweepTimer = setInterval(() => {
  try {
    workerJobs.sweepExpiredHolds();
    workerJobs.flushNotificationQueue();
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
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
