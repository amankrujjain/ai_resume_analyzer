import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { jdsController } from './jds.controller.js';
import { createJDSchema, jdIdParamSchema, updateJDSchema } from './jds.schemas.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate({ body: createJDSchema }), jdsController.create);
router.get('/', jdsController.list);
router.get('/:id', validate({ params: jdIdParamSchema }), jdsController.getOne);
router.patch(
  '/:id',
  validate({ params: jdIdParamSchema, body: updateJDSchema }),
  jdsController.update,
);
router.delete('/:id', validate({ params: jdIdParamSchema }), jdsController.delete);

export default router;
