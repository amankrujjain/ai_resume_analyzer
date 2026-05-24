import { z } from 'zod';

export const createCoverLetterSchema = z.object({
  resumeId: z.string().cuid(),
  jobDescriptionId: z.string().cuid(),
  title: z.string().min(1).max(200).trim().optional(),
  tone: z.enum(['professional', 'enthusiastic', 'concise']).default('professional'),
});

export const updateCoverLetterSchema = z.object({
  title: z.string().min(1).max(200).trim().optional(),
  content: z.string().min(10).max(10_000).optional(),
});

export const coverLetterIdParamSchema = z.object({
  id: z.string().cuid(),
});

export type CreateCoverLetterDto = z.infer<typeof createCoverLetterSchema>;
export type UpdateCoverLetterDto = z.infer<typeof updateCoverLetterSchema>;
