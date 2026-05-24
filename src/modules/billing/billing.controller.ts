import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { ApiError } from '../../utils/ApiError.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { createCheckoutSchema, createPortalSchema } from './billing.schemas.js';
import { billingService } from './billing.service.js';
import { env } from '../../config/env.js';

export const billingController = {
  getSubscription: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const sub = await billingService.getSubscription(userId);
    sendSuccess(res, sub);
  }),

  createCheckout: [
    validate({ body: createCheckoutSchema }),
    asyncHandler(async (req: Request, res: Response) => {
      const userId = req.user!.id;
      const result = await billingService.createCheckoutSession(userId, req.body);
      sendSuccess(res, result, 'Created', HTTP_STATUS.CREATED);
    }),
  ],

  createPortal: [
    validate({ body: createPortalSchema }),
    asyncHandler(async (req: Request, res: Response) => {
      const userId = req.user!.id;
      const result = await billingService.createPortalSession(userId, req.body);
      sendSuccess(res, result);
    }),
  ],

  webhook: asyncHandler(async (req: Request, res: Response) => {
    if (!env.STRIPE_WEBHOOK_SECRET) {
      throw ApiError.badRequest('Webhook secret not configured');
    }
    const sig = req.headers['stripe-signature'];
    if (!sig || typeof sig !== 'string') {
      throw ApiError.badRequest('Missing stripe-signature header');
    }
    const result = await billingService.handleWebhook(
      req.body as Buffer,
      sig,
      env.STRIPE_WEBHOOK_SECRET,
    );
    res.json(result);
  }),
};
