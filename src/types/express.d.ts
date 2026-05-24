/**
 * Express type augmentation. Add request-scoped fields here as the app grows
 * (e.g. authenticated user, tenant, parsed token claims).
 */
import 'express';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
      };
    }
  }
}

export {};
