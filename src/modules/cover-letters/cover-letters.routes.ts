import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { coverLettersController } from './cover-letters.controller.js';
import {
  coverLetterIdParamSchema,
  createCoverLetterSchema,
  updateCoverLetterSchema,
} from './cover-letters.schemas.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate({ body: createCoverLetterSchema }), coverLettersController.generate);
router.get('/', coverLettersController.list);
router.get('/:id', validate({ params: coverLetterIdParamSchema }), coverLettersController.getOne);
router.patch(
  '/:id',
  validate({ params: coverLetterIdParamSchema, body: updateCoverLetterSchema }),
  coverLettersController.update,
);
router.delete(
  '/:id',
  validate({ params: coverLetterIdParamSchema }),
  coverLettersController.delete,
);

export default router;
