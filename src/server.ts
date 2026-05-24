import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './database/prisma.js';
import { connectRedis, disconnectRedis } from './database/redis.js';

async function bootstrap(): Promise<void> {
  const app = createApp();

  await connectDatabase();
  try {
    await connectRedis();
  } catch (err) {
    logger.warn({ err }, 'Redis unavailable at startup — continuing without it');
  }

  const server = app.listen(env.PORT, () => {
    logger.info(`🚀 ${env.APP_NAME} listening on http://localhost:${env.PORT}${env.API_PREFIX}`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info(`Received ${signal}, shutting down gracefully…`);
    server.close(() => logger.info('HTTP server closed'));
    try {
      await disconnectDatabase();
      await disconnectRedis();
    } catch (err) {
      logger.error({ err }, 'Error during shutdown');
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled rejection');
  });
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception — exiting');
    process.exit(1);
  });
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to bootstrap application');
  process.exit(1);
});
