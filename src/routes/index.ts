import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from '../modules/auth/auth.routes.js';
import usersRoutes from '../modules/users/users.routes.js';
import resumesRoutes from '../modules/resumes/resumes.routes.js';
import jdsRoutes from '../modules/jds/jds.routes.js';
import analysesRoutes from '../modules/analyses/analyses.routes.js';
import coverLettersRoutes from '../modules/cover-letters/cover-letters.routes.js';
import billingRoutes from '../modules/billing/billing.routes.js';
import notificationsRoutes from '../modules/notifications/notifications.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/resumes', resumesRoutes);
router.use('/jds', jdsRoutes);
router.use('/analyses', analysesRoutes);
router.use('/cover-letters', coverLettersRoutes);
router.use('/billing', billingRoutes);
router.use('/notifications', notificationsRoutes);

export default router;
