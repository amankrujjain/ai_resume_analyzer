import type { Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import type {
  CreateVersionDto,
  CreateFromAnalysisDto,
  VersionContent,
} from './versions.schemas.js';

export const versionsService = {
  async list(userId: string, resumeId: string) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
    });
    if (!resume) throw ApiError.notFound('Resume not found');

    return prisma.resumeVersion.findMany({
      where: { resumeId },
      orderBy: { versionNo: 'desc' },
      select: {
        id: true,
        versionNo: true,
        label: true,
        createdAt: true,
        atsScoreId: true,
        atsScore: { select: { overall: true } },
      },
    });
  },

  async getOne(userId: string, resumeId: string, versionId: string) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
    });
    if (!resume) throw ApiError.notFound('Resume not found');

    const version = await prisma.resumeVersion.findFirst({
      where: { id: versionId, resumeId },
      include: { atsScore: { select: { overall: true, keywordMatch: true, skillCoverage: true } } },
    });
    if (!version) throw ApiError.notFound('Version not found');
    return version;
  },

  async create(userId: string, resumeId: string, dto: CreateVersionDto) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
    });
    if (!resume) throw ApiError.notFound('Resume not found');

    const last = await prisma.resumeVersion.findFirst({
      where: { resumeId },
      orderBy: { versionNo: 'desc' },
    });
    const nextNo = (last?.versionNo ?? 0) + 1;

    return prisma.resumeVersion.create({
      data: {
        resumeId,
        versionNo: nextNo,
        label: dto.label,
        content: dto.content as unknown as Prisma.InputJsonValue,
      },
    });
  },

  async snapshot(userId: string, resumeId: string, label?: string) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
    });
    if (!resume) throw ApiError.notFound('Resume not found');
    if (!resume.parsed) throw ApiError.badRequest('Resume has no parsed content to snapshot');

    const last = await prisma.resumeVersion.findFirst({
      where: { resumeId },
      orderBy: { versionNo: 'desc' },
    });
    const nextNo = (last?.versionNo ?? 0) + 1;

    return prisma.resumeVersion.create({
      data: {
        resumeId,
        versionNo: nextNo,
        label: label ?? `Snapshot v${nextNo} — ${new Date().toLocaleDateString()}`,
        content: resume.parsed as unknown as Prisma.InputJsonValue,
      },
    });
  },

  async createFromAnalysis(
    userId: string,
    resumeId: string,
    dto: CreateFromAnalysisDto,
  ) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
    });
    if (!resume) throw ApiError.notFound('Resume not found');
    if (!resume.parsed) throw ApiError.badRequest('Resume has no parsed content');

    const analysis = await prisma.resumeAnalysis.findFirst({
      where: { id: dto.analysisId, userId, resumeId },
      include: {
        bulletSuggestions: { where: { status: 'ACCEPTED' } },
        atsScore: true,
      },
    });
    if (!analysis) throw ApiError.notFound('Analysis not found');

    const parsed = resume.parsed as {
      sections: Array<{ heading: string; bullets: string[] }>;
      skills: string[];
    };

    const sections = parsed.sections.map((sec, idx) => {
      let bullets = [...sec.bullets];
      for (const suggestion of analysis.bulletSuggestions) {
        const i = bullets.indexOf(suggestion.originalText);
        if (i !== -1) bullets[i] = suggestion.suggestedText;
      }
      return {
        id: `section-${idx}`,
        type: 'custom' as const,
        title: sec.heading,
        bullets,
      };
    });

    const content: VersionContent = {
      sections,
      skills: parsed.skills,
    };

    const last = await prisma.resumeVersion.findFirst({
      where: { resumeId },
      orderBy: { versionNo: 'desc' },
    });
    const nextNo = (last?.versionNo ?? 0) + 1;

    return prisma.resumeVersion.create({
      data: {
        resumeId,
        versionNo: nextNo,
        label: dto.label ?? `From analysis — v${nextNo}`,
        content: content as unknown as Prisma.InputJsonValue,
        atsScoreId: analysis.atsScore?.id ?? null,
      },
    });
  },

  async restore(userId: string, resumeId: string, versionId: string) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
    });
    if (!resume) throw ApiError.notFound('Resume not found');

    const version = await prisma.resumeVersion.findFirst({
      where: { id: versionId, resumeId },
    });
    if (!version) throw ApiError.notFound('Version not found');

    await prisma.resume.update({
      where: { id: resumeId },
      data: { parsed: version.content as Prisma.InputJsonValue },
    });

    return { restored: true, versionNo: version.versionNo };
  },

  async delete(userId: string, resumeId: string, versionId: string) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
    });
    if (!resume) throw ApiError.notFound('Resume not found');

    const version = await prisma.resumeVersion.findFirst({
      where: { id: versionId, resumeId },
    });
    if (!version) throw ApiError.notFound('Version not found');

    await prisma.resumeVersion.delete({ where: { id: versionId } });
  },
};
