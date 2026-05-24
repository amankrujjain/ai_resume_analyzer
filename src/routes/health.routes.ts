import { Router } from 'express';
import { healthController } from '../controllers/health.controller.js';

const router = Router();

router.get('/live', healthController.liveness);
router.get('/ready', healthController.readiness);

export default router;
