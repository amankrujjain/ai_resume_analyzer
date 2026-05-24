import { prisma } from '../../database/prisma.js';
import { Prisma } from '@prisma/client';
import { ApiError } from '../../utils/ApiError.js';
import { parseJD } from '../../lib/jd-parser.js';
import type { CreateJDDto, UpdateJDDto } from './jds.schemas.js';

export const jdsService = {
  async create(userId: string, dto: CreateJDDto) {
    const parsed = parseJD(dto.rawText);
    return prisma.jobDescription.create({
      data: {
        userId,
        rawText: dto.rawText,
        title: dto.title ?? null,
        company: dto.company ?? null,
        parsed: parsed as unknown as Prisma.InputJsonValue,
      },
    });
  },

  async list(userId: string) {
    return prisma.jobDescription.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        company: true,
        parsed: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  },

  async getOne(userId: string, id: string) {
    const jd = await prisma.jobDescription.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!jd) throw ApiError.notFound('Job description not found');
    return jd;
  },

  async update(userId: string, id: string, dto: UpdateJDDto) {
    const existing = await prisma.jobDescription.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw ApiError.notFound('Job description not found');

    const newRawText = dto.rawText ?? existing.rawText;
    const parsed = dto.rawText ? parseJD(newRawText) : existing.parsed;

    return prisma.jobDescription.update({
      where: { id },
      data: {
        rawText: newRawText,
        title: dto.title !== undefined ? dto.title : existing.title,
        company: dto.company !== undefined ? dto.company : existing.company,
        parsed: (dto.rawText ? parseJD(newRawText) : existing.parsed) as unknown as Prisma.InputJsonValue,
      },
    });
  },

  async softDelete(userId: string, id: string): Promise<void> {
    const existing = await prisma.jobDescription.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw ApiError.notFound('Job description not found');
    await prisma.jobDescription.update({ where: { id }, data: { deletedAt: new Date() } });
  },
};
