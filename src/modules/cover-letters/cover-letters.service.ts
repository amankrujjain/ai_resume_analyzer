import { Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { getOpenAIClient } from '../../lib/openai.js';
import { AI_PROMPTS } from '../../lib/ai-prompts.js';
import { trackAIUsage } from '../../lib/ai-usage.js';
import { env } from '../../config/env.js';
import { createNotification } from '../notifications/notifications.service.js';
import type { CreateCoverLetterDto, UpdateCoverLetterDto } from './cover-letters.schemas.js';

export const coverLettersService = {
  async generate(userId: string, dto: CreateCoverLetterDto) {
    const [resume, jd, user] = await Promise.all([
      prisma.resume.findFirst({
        where: { id: dto.resumeId, userId, deletedAt: null },
        select: { rawText: true, title: true },
      }),
      prisma.jobDescription.findFirst({
        where: { id: dto.jobDescriptionId, userId, deletedAt: null },
        select: { rawText: true, title: true, company: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { fullName: true, email: true },
      }),
    ]);

    if (!resume) throw ApiError.notFound('Resume not found');
    if (!resume.rawText) throw ApiError.badRequest('Resume has no parsed text yet.');
    if (!jd) throw ApiError.notFound('Job description not found');

    const openai = getOpenAIClient();
    const prompt = AI_PROMPTS.coverLetter({
      resumeSummary: resume.rawText.slice(0, 1200),
      jobTitle: jd.title ?? 'the role',
      company: jd.company ?? 'the company',
      jdSummary: jd.rawText.slice(0, 800),
      tone: dto.tone,
      userName: user?.fullName ?? 'Candidate',
    });

    const completion = await openai.chat.completions.create({
      model: env.OPENAI_MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.8,
      max_tokens: 600,
    });

    const content =
      completion.choices[0]?.message?.content?.trim() ??
      'Unable to generate cover letter. Please try again.';

    const usage = completion.usage;
    if (usage) {
      await trackAIUsage({
        userId,
        feature: 'cover_letter',
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        metadata: {
          resumeId: dto.resumeId,
          jobDescriptionId: dto.jobDescriptionId,
        },
      });
    }

    return prisma.coverLetter.create({
      data: {
        userId,
        resumeId: dto.resumeId,
        jobDescriptionId: dto.jobDescriptionId,
        title: dto.title ?? `Cover Letter — ${jd.title ?? 'Position'}`,
        content,
        metadata: {
          tone: dto.tone,
          model: env.OPENAI_MODEL,
          promptTokens: usage?.prompt_tokens ?? 0,
          completionTokens: usage?.completion_tokens ?? 0,
        } as unknown as Prisma.InputJsonValue,
      },
    }).then((cl) => {
      void createNotification({
        userId,
        type: 'SUCCESS',
        title: 'Cover letter generated',
        body: cl.title ?? undefined,
        link: `/dashboard/cover-letters/${cl.id}`,
      });
      return cl;
    });
  },

  async list(userId: string) {
    return prisma.coverLetter.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        metadata: true,
        createdAt: true,
        updatedAt: true,
        resumeId: true,
        jobDescriptionId: true,
      },
    });
  },

  async getOne(userId: string, id: string) {
    const cl = await prisma.coverLetter.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!cl) throw ApiError.notFound('Cover letter not found');
    return cl;
  },

  async update(userId: string, id: string, dto: UpdateCoverLetterDto) {
    const existing = await prisma.coverLetter.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw ApiError.notFound('Cover letter not found');
    return prisma.coverLetter.update({
      where: { id },
      data: {
        title: dto.title !== undefined ? dto.title : existing.title,
        content: dto.content !== undefined ? dto.content : existing.content,
      },
    });
  },

  async softDelete(userId: string, id: string): Promise<void> {
    const existing = await prisma.coverLetter.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw ApiError.notFound('Cover letter not found');
    await prisma.coverLetter.update({ where: { id }, data: { deletedAt: new Date() } });
  },
};
