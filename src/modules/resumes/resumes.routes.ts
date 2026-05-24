import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { resumesController } from './resumes.controller.js';
import { resumeIdParamSchema, updateResumeSchema } from './resumes.schemas.js';
import versionsRoutes from '../versions/versions.routes.js';

const router = Router();

router.use(requireAuth);

// Upload a PDF/DOCX and create a resume in one shot.
router.post('/upload', ...resumesController.upload);

router.get('/', resumesController.list);
router.get('/:id', validate({ params: resumeIdParamSchema }), resumesController.getOne);
router.patch(
  '/:id',
  validate({ params: resumeIdParamSchema, body: updateResumeSchema }),
  resumesController.update,
);
router.delete('/:id', validate({ params: resumeIdParamSchema }), resumesController.delete);

// Raw file serve — matches /resumes/serve/* (wildcard).
router.get('/serve/*', resumesController.serveFile);

// Version management nested under /:resumeId/versions
router.use('/:resumeId/versions', versionsRoutes);

export default router;
