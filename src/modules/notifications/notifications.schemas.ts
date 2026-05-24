import { z } from 'zod';

export const markReadSchema = z.object({});

export const listQuerySchema = z.object({
  unreadOnly: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  limit: z
    .string()
    .optional()
    .transform((v) => (v ? Math.min(parseInt(v, 10), 100) : 50)),
});

export type ListNotificationsQuery = z.infer<typeof listQuerySchema>;
