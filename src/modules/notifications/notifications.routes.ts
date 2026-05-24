import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { notificationsController } from './notifications.controller.js';
import { listQuerySchema } from './notifications.schemas.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate({ query: listQuerySchema }), notificationsController.list);
router.get('/unread-count', notificationsController.unreadCount);
router.post('/read-all', notificationsController.markAllRead);
router.patch('/:id/read', notificationsController.markRead);
router.delete('/:id', notificationsController.delete);

export default router;
