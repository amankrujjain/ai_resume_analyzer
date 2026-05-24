import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { analysesController } from './analyses.controller.js';
import { analysisIdParamSchema, createAnalysisSchema } from './analyses.schemas.js';
import { bulletsController } from './bullets.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate({ body: createAnalysisSchema }), analysesController.create);
router.get('/', analysesController.list);
router.get('/:id', validate({ params: analysisIdParamSchema }), analysesController.getOne);
router.delete('/:id', validate({ params: analysisIdParamSchema }), analysesController.delete);

// AI bullet rewrite sub-resource
router.post('/:id/bullets/rewrite', validate({ params: analysisIdParamSchema }), bulletsController.rewrite);
router.patch('/bullets/:bulletId', bulletsController.updateStatus);

export default router;
