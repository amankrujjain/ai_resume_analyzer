import { z } from 'zod';
import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { bulletsService } from './bullets.service.js';

const updateStatusSchema = z.object({
  status: z.enum(['ACCEPTED', 'REJECTED', 'REGENERATED']),
});

export const bulletsController = {
  rewrite: asyncHandler(async (req: Request, res: Response) => {
    const results = await bulletsService.rewriteForAnalysis(
      req.user!.id,
      req.params['id'] as string,
    );
    sendSuccess(res, results, `${results.length} bullet(s) rewritten`);
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    const { status } = updateStatusSchema.parse(req.body);
    const bullet = await bulletsService.updateStatus(
      req.user!.id,
      req.params['bulletId'] as string,
      status,
    );
    sendSuccess(res, bullet, 'Suggestion updated');
  }),
};
