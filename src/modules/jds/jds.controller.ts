import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { jdsService } from './jds.service.js';
import type { CreateJDDto, UpdateJDDto } from './jds.schemas.js';

export const jdsController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const jd = await jdsService.create(req.user!.id, req.body as CreateJDDto);
    sendSuccess(res, jd, 'Job description saved', HTTP_STATUS.CREATED);
  }),

  list: asyncHandler(async (req: Request, res: Response) => {
    const jds = await jdsService.list(req.user!.id);
    sendSuccess(res, jds);
  }),

  getOne: asyncHandler(async (req: Request, res: Response) => {
    const jd = await jdsService.getOne(req.user!.id, req.params['id'] as string);
    sendSuccess(res, jd);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const jd = await jdsService.update(req.user!.id, req.params['id'] as string, req.body as UpdateJDDto);
    sendSuccess(res, jd, 'Job description updated');
  }),

  delete: asyncHandler(async (req: Request, res: Response) => {
    await jdsService.softDelete(req.user!.id, req.params['id'] as string);
    sendSuccess(res, null, 'Job description deleted');
  }),
};
