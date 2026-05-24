import { z } from 'zod';

const contactInfoSchema = z.object({
  name: z.string().max(100).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(30).optional(),
  location: z.string().max(100).optional(),
  linkedIn: z.string().url().optional(),
  website: z.string().url().optional(),
}).optional();

export const sectionTypeSchema = z.enum([
  'experience',
  'education',
  'skills',
  'summary',
  'projects',
  'certifications',
  'custom',
]);

const sectionSchema = z.object({
  id: z.string(),
  type: sectionTypeSchema,
  title: z.string().max(100),
  bullets: z.array(z.string().max(1000)),
  meta: z.record(z.unknown()).optional(),
});

export const versionContentSchema = z.object({
  sections: z.array(sectionSchema),
  skills: z.array(z.string().max(60)),
  contactInfo: contactInfoSchema,
});

export const createVersionSchema = z.object({
  label: z.string().max(100).optional(),
  content: versionContentSchema,
});

export const createFromAnalysisSchema = z.object({
  analysisId: z.string().cuid('Invalid analysis ID'),
  label: z.string().max(100).optional(),
});

export type VersionContent = z.infer<typeof versionContentSchema>;
export type CreateVersionDto = z.infer<typeof createVersionSchema>;
export type CreateFromAnalysisDto = z.infer<typeof createFromAnalysisSchema>;
