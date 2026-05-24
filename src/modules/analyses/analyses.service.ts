import { Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { runAnalysis } from '../../lib/analysis-engine.js';
import type { ParsedResume } from '../../lib/resume-parser.js';
import type { ParsedJD } from '../../lib/jd-parser.js';
import { createNotification } from '../notifications/notifications.service.js';
import type { CreateAnalysisDto } from './analyses.schemas.js';

export const analysesService = {
  async create(userId: string, dto: CreateAnalysisDto) {
    // 1. Fetch resume + JD owned by this user
    const [resume, jd] = await Promise.all([
      prisma.resume.findFirst({
        where: { id: dto.resumeId, userId, deletedAt: null },
      }),
      prisma.jobDescription.findFirst({
        where: { id: dto.jobDescriptionId, userId, deletedAt: null },
      }),
    ]);

    if (!resume) throw ApiError.notFound('Resume not found');
    if (!resume.parsed) throw ApiError.badRequest('Resume has not been parsed yet. Upload the file first.');
    if (!jd) throw ApiError.notFound('Job description not found');
    if (!jd.parsed) throw ApiError.badRequest('Job description has not been parsed yet.');

    // 2. Run algorithmic analysis
    const parsedResume = resume.parsed as unknown as ParsedResume;
    // rawText may be absent in parsed JSON for resumes uploaded before the fix;
    // fall back to the dedicated rawText column so scoring functions never receive undefined.
    const parsedResumeWithText: ParsedResume = {
      ...parsedResume,
      rawText: parsedResume.rawText ?? resume.rawText ?? '',
    };
    const parsedJD = jd.parsed as unknown as ParsedJD;
    const result = runAnalysis(parsedResumeWithText, parsedJD);

    // 3. Persist in a transaction
    const analysis = await prisma.$transaction(async (tx) => {
      const analysis = await tx.resumeAnalysis.create({
        data: {
          userId,
          resumeId: dto.resumeId,
          jobDescriptionId: dto.jobDescriptionId,
          status: 'COMPLETED',
          summary: {
            matchedKeywords: result.matchedKeywords,
            missingKeywords: result.missingKeywords,
            matchedSkills: result.matchedSkills,
            missingSkills: result.missingSkills,
            warnings: result.warnings,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.aTSScore.create({
        data: {
          analysisId: analysis.id,
          overall: result.overall,
          keywordMatch: result.keywordMatch,
          skillCoverage: result.skillCoverage,
          experienceAlign: result.experienceAlign,
          semanticRelevance: result.semanticRelevance,
          readability: result.readability,
          formatting: result.formatting,
          actionVerbs: result.actionVerbs,
          details: {
            matchedKeywords: result.matchedKeywords,
            missingKeywords: result.missingKeywords,
            matchedSkills: result.matchedSkills,
            missingSkills: result.missingSkills,
            warnings: result.warnings,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      // Create bullet suggestions for weak bullets
      if (result.weakBullets.length > 0) {
        await tx.bulletSuggestion.createMany({
          data: result.weakBullets.map((wb) => ({
            analysisId: analysis.id,
            section: wb.section,
            originalText: wb.text,
            suggestedText: wb.text, // placeholder; AI rewrite is Phase 7
            rationale: issueLabel(wb.issue),
            status: 'PENDING' as const,
          })),
        });
      }

      return analysis;
    });

    const full = await analysesService.getOne(userId, analysis.id);
    void createNotification({
      userId,
      type: 'SUCCESS',
      title: 'Analysis complete',
      body: `ATS score: ${full.atsScore ? Math.round(full.atsScore.overall) : 'N/A'}%`,
      link: `/dashboard/analysis/${analysis.id}`,
    });
    return full;
  },

  async list(userId: string) {
    return prisma.resumeAnalysis.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        resume: { select: { id: true, title: true, status: true } },
        jobDescription: { select: { id: true, title: true, company: true } },
        atsScore: {
          select: {
            overall: true,
            keywordMatch: true,
            skillCoverage: true,
          },
        },
      },
    });
  },

  async getOne(userId: string, id: string) {
    const analysis = await prisma.resumeAnalysis.findFirst({
      where: { id, userId },
      include: {
        resume: { select: { id: true, title: true, status: true } },
        jobDescription: { select: { id: true, title: true, company: true } },
        atsScore: true,
        bulletSuggestions: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!analysis) throw ApiError.notFound('Analysis not found');
    return analysis;
  },

  async delete(userId: string, id: string): Promise<void> {
    const existing = await prisma.resumeAnalysis.findFirst({ where: { id, userId } });
    if (!existing) throw ApiError.notFound('Analysis not found');
    await prisma.resumeAnalysis.delete({ where: { id } });
  },
};

function issueLabel(issue: 'no_action_verb' | 'too_short' | 'no_metric'): string {
  switch (issue) {
    case 'no_action_verb': return 'Bullet does not start with a strong action verb.';
    case 'too_short': return 'Bullet is too short to be impactful.';
    case 'no_metric': return 'Bullet lacks a quantifiable achievement or metric.';
  }
}
