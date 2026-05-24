import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { createVersionSchema, createFromAnalysisSchema } from './versions.schemas.js';
import { versionsService } from './versions.service.js';

export const versionsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const resumeId = req.params['resumeId'] as string;
    const versions = await versionsService.list(userId, resumeId);
    sendSuccess(res, versions);
  }),

  getOne: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const resumeId = req.params['resumeId'] as string;
    const versionId = req.params['versionId'] as string;
    const version = await versionsService.getOne(userId, resumeId, versionId);
    sendSuccess(res, version);
  }),

  create: [
    validate({ body: createVersionSchema }),
    asyncHandler(async (req: Request, res: Response) => {
      const userId = req.user!.id;
      const resumeId = req.params['resumeId'] as string;
      const version = await versionsService.create(userId, resumeId, req.body);
      sendSuccess(res, version, 'Created', HTTP_STATUS.CREATED);
    }),
  ],

  snapshot: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const resumeId = req.params['resumeId'] as string;
    const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
    const version = await versionsService.snapshot(userId, resumeId, label);
    sendSuccess(res, version, 'Created', HTTP_STATUS.CREATED);
  }),

  createFromAnalysis: [
    validate({ body: createFromAnalysisSchema }),
    asyncHandler(async (req: Request, res: Response) => {
      const userId = req.user!.id;
      const resumeId = req.params['resumeId'] as string;
      const version = await versionsService.createFromAnalysis(userId, resumeId, req.body);
      sendSuccess(res, version, 'Created', HTTP_STATUS.CREATED);
    }),
  ],

  restore: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const resumeId = req.params['resumeId'] as string;
    const versionId = req.params['versionId'] as string;
    const result = await versionsService.restore(userId, resumeId, versionId);
    sendSuccess(res, result);
  }),

  delete: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const resumeId = req.params['resumeId'] as string;
    const versionId = req.params['versionId'] as string;
    await versionsService.delete(userId, resumeId, versionId);
    res.status(HTTP_STATUS.NO_CONTENT).send();
  }),
};
