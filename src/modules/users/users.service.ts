import type { User } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { tokenService } from '../auth/token.service.js';
import type { PublicUser } from '../auth/auth.service.js';
import type { ChangePasswordDto, UpdateProfileDto } from './users.schemas.js';

function toPublic(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    role: user.role,
    emailVerified: Boolean(user.emailVerifiedAt),
  };
}

export interface UserStats {
  resumes: number;
  jobDescriptions: number;
  analyses: number;
  coverLetters: number;
  exports: number;
  activeSessions: number;
  aiCallsLast30Days: number;
  avgAtsScore: number | null;
}

export interface ActivityItem {
  id: string;
  type: 'analysis' | 'cover_letter' | 'version' | 'resume';
  title: string;
  subtitle: string | null;
  link: string;
  score: number | null;
  createdAt: string;
}

export const usersService = {
  async getProfile(userId: string): Promise<PublicUser> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw ApiError.notFound('User not found');
    return toPublic(user);
  },

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<PublicUser> {
    const data: Partial<Pick<User, 'fullName' | 'avatarUrl'>> = {};
    if (dto.fullName !== undefined) data.fullName = dto.fullName;
    if (dto.avatarUrl !== undefined) data.avatarUrl = dto.avatarUrl;

    if (Object.keys(data).length === 0) {
      return this.getProfile(userId);
    }
    const updated = await prisma.user.update({ where: { id: userId }, data });
    return toPublic(updated);
  },

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw ApiError.notFound('User not found');

    if (!user.passwordHash) {
      // Users created via OAuth have no password yet — block here; they should
      // use the password-reset flow to set one.
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Account has no password set. Use "forgot password" to create one.', { errorCode: ERROR_CODES.BAD_REQUEST });
    }

    const ok = await verifyPassword(dto.currentPassword, user.passwordHash);
    if (!ok) {
      throw ApiError.unauthorized(
        'Current password is incorrect',
        ERROR_CODES.INVALID_CREDENTIALS,
      );
    }
    if (dto.currentPassword === dto.newPassword) {
      throw ApiError.badRequest('New password must be different');
    }

    const passwordHash = await hashPassword(dto.newPassword);
    await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    // Defence-in-depth: revoke every other active session (keep none — user must
    // re-authenticate everywhere).
    await tokenService.revokeAllForUser(userId);
  },

  async getStats(userId: string): Promise<UserStats> {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [
      resumes,
      jobDescriptions,
      analyses,
      coverLetters,
      exportsCount,
      activeSessions,
      aiCallsLast30Days,
      atsScores,
    ] = await Promise.all([
      prisma.resume.count({ where: { userId, deletedAt: null } }),
      prisma.jobDescription.count({ where: { userId } }).catch(() => 0),
      prisma.resumeAnalysis.count({ where: { userId } }).catch(() => 0),
      prisma.coverLetter.count({ where: { userId } }).catch(() => 0),
      prisma.resumeExport.count({ where: { userId } }).catch(() => 0),
      prisma.session.count({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      }),
      prisma.aIUsage
        .count({ where: { userId, createdAt: { gte: since } } })
        .catch(() => 0),
      prisma.aTSScore
        .findMany({
          where: { analysis: { userId } },
          select: { overall: true },
        })
        .catch(() => [] as { overall: number }[]),
    ]);

    const avgAtsScore =
      atsScores.length > 0
        ? Math.round(
            atsScores.reduce((sum, s) => sum + s.overall, 0) / atsScores.length,
          )
        : null;

    return {
      resumes,
      jobDescriptions,
      analyses,
      coverLetters,
      exports: exportsCount,
      activeSessions,
      aiCallsLast30Days,
      avgAtsScore,
    };
  },

  async getActivity(userId: string): Promise<ActivityItem[]> {
    const [recentAnalyses, recentCoverLetters, recentResumes] = await Promise.all([
      prisma.resumeAnalysis.findMany({
        where: { userId, status: 'COMPLETED' },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          createdAt: true,
          resume: { select: { title: true } },
          jobDescription: { select: { title: true, company: true } },
          atsScore: { select: { overall: true } },
        },
      }),
      prisma.coverLetter.findMany({
        where: { userId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, title: true, createdAt: true },
      }),
      prisma.resume.findMany({
        where: { userId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, title: true, status: true, createdAt: true },
      }),
    ]);

    const items: ActivityItem[] = [
      ...recentAnalyses.map((a) => ({
        id: a.id,
        type: 'analysis' as const,
        title: `Analysis: ${a.resume.title}`,
        subtitle: a.jobDescription.title
          ? `${a.jobDescription.title}${a.jobDescription.company ? ` @ ${a.jobDescription.company}` : ''}`
          : null,
        link: `/dashboard/analysis/${a.id}`,
        score: a.atsScore ? Math.round(a.atsScore.overall) : null,
        createdAt: a.createdAt.toISOString(),
      })),
      ...recentCoverLetters.map((c) => ({
        id: c.id,
        type: 'cover_letter' as const,
        title: c.title ?? 'Cover Letter',
        subtitle: null,
        link: `/dashboard/cover-letters/${c.id}`,
        score: null,
        createdAt: c.createdAt.toISOString(),
      })),
      ...recentResumes.map((r) => ({
        id: r.id,
        type: 'resume' as const,
        title: r.title,
        subtitle: r.status,
        link: `/dashboard/resumes/${r.id}`,
        score: null,
        createdAt: r.createdAt.toISOString(),
      })),
    ];

    items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return items.slice(0, 10);
  },

  async deleteAccount(userId: string): Promise<void> {
    await prisma.$transaction([
      prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { deletedAt: new Date(), email: `deleted+${userId}@invalid.local` },
      }),
    ]);
  },
};
