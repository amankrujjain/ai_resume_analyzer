import type { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { prisma } from '../database/prisma.js';
import { redis } from '../database/redis.js';

export const healthController = {
  liveness: asyncHandler(async (_req: Request, res: Response) => {
    sendSuccess(res, { status: 'ok', uptime: process.uptime() }, 'Service is alive');
  }),

  readiness: asyncHandler(async (_req: Request, res: Response) => {
    const [db, cache] = await Promise.allSettled([
      prisma.$queryRaw`SELECT 1`,
      redis.status === 'ready' ? redis.ping() : Promise.resolve('SKIPPED'),
    ]);

    sendSuccess(res, {
      status: 'ok',
      db: db.status === 'fulfilled' ? 'up' : 'down',
      redis: cache.status === 'fulfilled' ? 'up' : 'down',
    });
  }),
};
