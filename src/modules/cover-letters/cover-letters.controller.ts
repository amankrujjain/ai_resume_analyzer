import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { coverLettersService } from './cover-letters.service.js';
import type { CreateCoverLetterDto, UpdateCoverLetterDto } from './cover-letters.schemas.js';

export const coverLettersController = {
  generate: asyncHandler(async (req: Request, res: Response) => {
    const cl = await coverLettersService.generate(
      req.user!.id,
      req.body as CreateCoverLetterDto,
    );
    sendSuccess(res, cl, 'Cover letter generated', HTTP_STATUS.CREATED);
  }),

  list: asyncHandler(async (req: Request, res: Response) => {
    const list = await coverLettersService.list(req.user!.id);
    sendSuccess(res, list);
  }),

  getOne: asyncHandler(async (req: Request, res: Response) => {
    const cl = await coverLettersService.getOne(
      req.user!.id,
      req.params['id'] as string,
    );
    sendSuccess(res, cl);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const cl = await coverLettersService.update(
      req.user!.id,
      req.params['id'] as string,
      req.body as UpdateCoverLetterDto,
    );
    sendSuccess(res, cl, 'Cover letter updated');
  }),

  delete: asyncHandler(async (req: Request, res: Response) => {
    await coverLettersService.softDelete(req.user!.id, req.params['id'] as string);
    sendSuccess(res, null, 'Cover letter deleted');
  }),
};
