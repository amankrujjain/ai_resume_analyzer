import { z } from 'zod';

export const createJDSchema = z.object({
  rawText: z.string().min(50, 'Job description must be at least 50 characters').max(50_000).trim(),
  title: z.string().min(1).max(200).trim().optional(),
  company: z.string().min(1).max(200).trim().optional(),
});

export const updateJDSchema = z.object({
  rawText: z.string().min(50).max(50_000).trim().optional(),
  title: z.string().min(1).max(200).trim().optional(),
  company: z.string().min(1).max(200).trim().optional(),
});

export const jdIdParamSchema = z.object({
  id: z.string().cuid(),
});

export type CreateJDDto = z.infer<typeof createJDSchema>;
export type UpdateJDDto = z.infer<typeof updateJDSchema>;
