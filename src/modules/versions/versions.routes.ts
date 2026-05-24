import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { versionsController } from './versions.controller.js';

// Mounted at /resumes/:resumeId/versions  (mergeParams: true on parent)
const router = Router({ mergeParams: true });

router.use(requireAuth);

router.get('/', versionsController.list);
router.post('/', ...versionsController.create);
router.post('/snapshot', versionsController.snapshot);
router.post('/from-analysis', ...versionsController.createFromAnalysis);
router.get('/:versionId', versionsController.getOne);
router.post('/:versionId/restore', versionsController.restore);
router.delete('/:versionId', versionsController.delete);

export default router;
