import { z } from 'zod';

export const createAnalysisSchema = z.object({
  resumeId: z.string().cuid(),
  jobDescriptionId: z.string().cuid(),
});

export const analysisIdParamSchema = z.object({
  id: z.string().cuid(),
});

export type CreateAnalysisDto = z.infer<typeof createAnalysisSchema>;
