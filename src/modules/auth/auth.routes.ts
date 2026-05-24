import { Router } from 'express';
import { authController } from './auth.controller.js';
import { googleOAuthController } from './google.controller.js';
import { authRateLimiter } from './auth.rateLimit.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerifySchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from './auth.schemas.js';

const router = Router();

router.post(
  '/register',
  authRateLimiter,
  validate({ body: registerSchema }),
  authController.register,
);

router.post('/login', authRateLimiter, validate({ body: loginSchema }), authController.login);

// Refresh uses HTTP-only cookie only. No rate limiter so silent refresh stays smooth.
router.post('/refresh', authController.refresh);

router.post('/logout', authController.logout);
router.post('/logout-all', requireAuth, authController.logoutAll);

router.get('/me', requireAuth, authController.me);

router.post(
  '/forgot-password',
  authRateLimiter,
  validate({ body: forgotPasswordSchema }),
  authController.forgotPassword,
);

router.post(
  '/reset-password',
  authRateLimiter,
  validate({ body: resetPasswordSchema }),
  authController.resetPassword,
);

router.post('/verify-email', validate({ body: verifyEmailSchema }), authController.verifyEmail);

router.post(
  '/resend-verification',
  authRateLimiter,
  validate({ body: resendVerifySchema }),
  authController.resendVerification,
);

// Google OAuth — start + callback. Disabled cleanly when env not set.
router.get('/google', googleOAuthController.start);
router.get('/google/callback', googleOAuthController.callback);

export default router;
