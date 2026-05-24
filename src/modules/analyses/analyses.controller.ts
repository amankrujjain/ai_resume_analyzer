import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { analysesService } from './analyses.service.js';
import type { CreateAnalysisDto } from './analyses.schemas.js';

export const analysesController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const analysis = await analysesService.create(req.user!.id, req.body as CreateAnalysisDto);
    sendSuccess(res, analysis, 'Analysis complete', HTTP_STATUS.CREATED);
  }),

  list: asyncHandler(async (req: Request, res: Response) => {
    const analyses = await analysesService.list(req.user!.id);
    sendSuccess(res, analyses);
  }),

  getOne: asyncHandler(async (req: Request, res: Response) => {
    const analysis = await analysesService.getOne(req.user!.id, req.params['id'] as string);
    sendSuccess(res, analysis);
  }),

  delete: asyncHandler(async (req: Request, res: Response) => {
    await analysesService.delete(req.user!.id, req.params['id'] as string);
    sendSuccess(res, null, 'Analysis deleted');
  }),
};
