import { z } from 'zod';

export const createResumeSchema = z.object({
  title: z.string().min(1).max(200).trim(),
});

export const updateResumeSchema = z.object({
  title: z.string().min(1).max(200).trim().optional(),
});

export const resumeIdParamSchema = z.object({
  id: z.string().cuid(),
});

export type CreateResumeDto = z.infer<typeof createResumeSchema>;
export type UpdateResumeDto = z.infer<typeof updateResumeSchema>;
