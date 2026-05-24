import { z } from 'zod';

export const createCheckoutSchema = z.object({
  priceId: z.string().min(1, 'Price ID required'),
  successUrl: z.string().url('Must be a valid URL'),
  cancelUrl: z.string().url('Must be a valid URL'),
});

export const createPortalSchema = z.object({
  returnUrl: z.string().url('Must be a valid URL'),
});

export type CreateCheckoutDto = z.infer<typeof createCheckoutSchema>;
export type CreatePortalDto = z.infer<typeof createPortalSchema>;
