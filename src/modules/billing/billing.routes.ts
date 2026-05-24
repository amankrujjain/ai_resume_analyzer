import { Router } from 'express';
import express from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { billingController } from './billing.controller.js';

const router = Router();

// Stripe webhook — needs raw body BEFORE json parsing; mounted unauthenticated.
router.post(
  '/webhook',
  express.raw({ type: 'application/json' }),
  billingController.webhook,
);

// All other billing routes require auth.
router.use(requireAuth);

router.get('/subscription', billingController.getSubscription);
router.post('/checkout', ...billingController.createCheckout);
router.post('/portal', ...billingController.createPortal);

export default router;
