import path from 'node:path';
import { Prisma } from '@prisma/client';
import type { Resume, UploadedFile } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { storage } from '../../lib/storage/index.js';
import { buildStorageKey, checksumForBuffer } from '../../lib/upload.js';
import { parseFile } from '../../lib/resume-parser.js';
import type { UpdateResumeDto } from './resumes.schemas.js';

export interface UploadedFileInfo {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  checksum: string;
}

export interface ResumeWithFile extends Resume {
  sourceFile: UploadedFile | null;
}

export const resumesService = {
  /**
   * Upload a file buffer, persist metadata, parse it, and create a Resume + v1 snapshot.
   * Returns the created Resume row.
   */
  async uploadAndCreate(opts: {
    userId: string;
    buffer: Buffer;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    titleOverride?: string;
  }): Promise<Resume> {
    const { userId, buffer, originalName, mimeType, sizeBytes, titleOverride } = opts;

    // Persist the raw file.
    const storageKey = buildStorageKey(userId, originalName);
    await storage.put(storageKey, buffer, mimeType);

    const checksum = checksumForBuffer(buffer);
    const fileTitle =
      titleOverride ??
      path.basename(originalName, path.extname(originalName)).replace(/[-_]+/g, ' ').trim();

    // Parse text.
    let parsed: Awaited<ReturnType<typeof parseFile>> | null = null;
    let status: 'PARSED' | 'FAILED' = 'PARSED';
    try {
      parsed = await parseFile(buffer, mimeType);
    } catch {
      status = 'FAILED';
    }

    // Transactionally create UploadedFile + Resume + ResumeVersion(1).
    const resume = await prisma.$transaction(async (tx) => {
      const uploadedFile = await tx.uploadedFile.create({
        data: {
          userId,
          storageKey,
          originalName,
          mimeType,
          sizeBytes,
          checksum,
          purpose: 'resume_source',
        },
      });

      const resume = await tx.resume.create({
        data: {
          userId,
          title: fileTitle,
          status,
          rawText: parsed?.rawText ?? null,
          parsed: parsed
            ? ({
                rawText: parsed.rawText,
                sections: parsed.sections,
                skills: parsed.skills,
                wordCount: parsed.wordCount,
              } as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          sourceFileId: uploadedFile.id,
        },
      });

      if (parsed) {
        await tx.resumeVersion.create({
          data: {
            resumeId: resume.id,
            versionNo: 1,
            label: 'Original',
            content: ({
              rawText: parsed.rawText,
              sections: parsed.sections,
              skills: parsed.skills,
            } as unknown as Prisma.InputJsonValue),
          },
        });
      }

      return resume;
    });

    return resume;
  },

  async list(userId: string) {
    return prisma.resume.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: { sourceFile: { select: { originalName: true, mimeType: true, sizeBytes: true } } },
    });
  },

  async getOne(userId: string, resumeId: string) {
    const resume = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
      include: {
        sourceFile: true,
        versions: { orderBy: { versionNo: 'desc' }, take: 10 },
      },
    });
    if (!resume) throw ApiError.notFound('Resume not found');
    return resume;
  },

  async update(userId: string, resumeId: string, dto: UpdateResumeDto) {
    const existing = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
    });
    if (!existing) throw ApiError.notFound('Resume not found');
    return prisma.resume.update({ where: { id: resumeId }, data: dto });
  },

  async softDelete(userId: string, resumeId: string): Promise<void> {
    const existing = await prisma.resume.findFirst({
      where: { id: resumeId, userId, deletedAt: null },
    });
    if (!existing) throw ApiError.notFound('Resume not found');
    await prisma.resume.update({ where: { id: resumeId }, data: { deletedAt: new Date() } });
  },

  /** Serve the raw file buffer for a storage key (scoped to owner). */
  async serveFile(userId: string, storageKey: string): Promise<{ buffer: Buffer; mimeType: string; originalName: string }> {
    const file = await prisma.uploadedFile.findFirst({
      where: { userId, storageKey },
    });
    if (!file) throw ApiError.notFound('File not found');
    const buffer = await storage.get(storageKey);
    return { buffer, mimeType: file.mimeType, originalName: file.originalName };
  },
};
