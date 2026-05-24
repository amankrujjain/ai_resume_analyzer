import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { usersController } from './users.controller.js';
import { changePasswordSchema, updateProfileSchema } from './users.schemas.js';

const router = Router();

router.use(requireAuth);

router.get('/me', usersController.me);
router.patch('/me', validate({ body: updateProfileSchema }), usersController.updateMe);
router.post(
  '/me/change-password',
  validate({ body: changePasswordSchema }),
  usersController.changePassword,
);
router.get('/me/stats', usersController.stats);
router.get('/me/activity', usersController.activity);
router.delete('/me', usersController.deleteMe);

export default router;
