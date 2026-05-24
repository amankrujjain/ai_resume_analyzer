import { logger } from '../../config/logger.js';
import { env, isProd } from '../../config/env.js';

/**
 * Email sending stub. Replace with a real provider (Resend, SES, etc.) later.
 * In non-production we just log so flows are testable end-to-end.
 */
export const emailService = {
  async sendVerificationEmail(to: string, token: string): Promise<void> {
    const link = `${env.CORS_ORIGIN}/verify-email?token=${encodeURIComponent(token)}`;
    if (!isProd) {
      logger.info({ to, link }, '[email] verification link (dev stub)');
      return;
    }
    // TODO(phase-11): integrate real email provider.
    logger.warn({ to }, '[email] sendVerificationEmail not implemented in production');
  },

  async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    const link = `${env.CORS_ORIGIN}/reset-password?token=${encodeURIComponent(token)}`;
    if (!isProd) {
      logger.info({ to, link }, '[email] password reset link (dev stub)');
      return;
    }
    logger.warn({ to }, '[email] sendPasswordResetEmail not implemented in production');
  },
};
