import type { NextFunction, Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { ApiError } from '../../utils/ApiError.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { resumesService } from './resumes.service.js';
import type { UpdateResumeDto } from './resumes.schemas.js';
import { uploadMiddleware } from './upload.middleware.js';

function multerUpload(req: Request, res: Response, next: NextFunction): void {
  uploadMiddleware(req, res, (err) => {
    if (!err) return next();
    if ((err as { code?: string }).code === 'LIMIT_FILE_SIZE') {
      return next(
        new ApiError(HTTP_STATUS.BAD_REQUEST, 'File exceeds 10 MB limit', {
          errorCode: ERROR_CODES.FILE_TOO_LARGE,
        }),
      );
    }
    next(err);
  });
}

export const resumesController = {
  upload: [
    multerUpload,
    asyncHandler(async (req: Request, res: Response) => {
      const file = req.file;
      if (!file) throw ApiError.badRequest('No file attached');

      const resume = await resumesService.uploadAndCreate({
        userId: req.user!.id,
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        titleOverride: typeof req.body.title === 'string' ? req.body.title.trim() || undefined : undefined,
      });

      sendSuccess(res, resume, 'Resume uploaded', HTTP_STATUS.CREATED);
    }),
  ],

  list: asyncHandler(async (req: Request, res: Response) => {
    const resumes = await resumesService.list(req.user!.id);
    sendSuccess(res, resumes);
  }),

  getOne: asyncHandler(async (req: Request, res: Response) => {
    const resume = await resumesService.getOne(req.user!.id, req.params['id'] as string);
    sendSuccess(res, resume);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const resume = await resumesService.update(
      req.user!.id,
      req.params['id'] as string,
      req.body as UpdateResumeDto,
    );
    sendSuccess(res, resume, 'Resume updated');
  }),

  delete: asyncHandler(async (req: Request, res: Response) => {
    await resumesService.softDelete(req.user!.id, req.params['id'] as string);
    sendSuccess(res, null, 'Resume deleted');
  }),

  serveFile: asyncHandler(async (req: Request, res: Response) => {
    // Decode the key that was encoded in publicUrl().
    const key = decodeURIComponent(req.params['0'] ?? '');
    const { buffer, mimeType, originalName } = await resumesService.serveFile(
      req.user!.id,
      key,
    );
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(originalName)}"`,
    );
    res.send(buffer);
  }),
};
