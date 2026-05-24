import multer, { type FileFilterCallback } from 'multer';
import type { Request } from 'express';
import {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
} from '../../lib/upload.js';
import { ApiError } from '../../utils/ApiError.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import path from 'node:path';

const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback,
) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mimeOk = (ALLOWED_MIME_TYPES as string[]).includes(file.mimetype);
  const extOk = ALLOWED_EXTENSIONS.includes(ext);
  if (mimeOk && extOk) {
    cb(null, true);
    return;
  }
  cb(
    new ApiError(HTTP_STATUS.BAD_REQUEST, `Only PDF and DOCX files are accepted. Got: ${file.mimetype}`, {
      errorCode: ERROR_CODES.FILE_TYPE_NOT_ALLOWED,
    }),
  );
};

/** Memory-storage multer — single file field named "file". */
export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter,
}).single('file');
