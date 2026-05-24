import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { getOpenAIClient } from '../../lib/openai.js';
import { AI_PROMPTS } from '../../lib/ai-prompts.js';
import { trackAIUsage } from '../../lib/ai-usage.js';
import { env } from '../../config/env.js';
import type { ParsedResume } from '../../lib/resume-parser.js';

export const bulletsService = {
  /**
   * Rewrite all PENDING BulletSuggestions for an analysis using OpenAI.
   * If no pre-created suggestions exist, generates them from the resume's parsed sections first.
   */
  async rewriteForAnalysis(userId: string, analysisId: string) {
    const analysis = await prisma.resumeAnalysis.findFirst({
      where: { id: analysisId, userId },
      include: {
        bulletSuggestions: { where: { status: 'PENDING' } },
        jobDescription: { select: { rawText: true, title: true } },
        resume: { select: { parsed: true } },
      },
    });
    if (!analysis) throw ApiError.notFound('Analysis not found');

    let pending = analysis.bulletSuggestions;

    // If no pending bullets, create them from the resume's parsed sections
    if (!pending.length) {
      const parsedResume = analysis.resume.parsed as unknown as ParsedResume | null;
      const allBullets: { section: string; text: string }[] = [];

      for (const section of parsedResume?.sections ?? []) {
        for (const bullet of section.bullets) {
          if (bullet.trim().length > 5) {
            allBullets.push({ section: section.heading, text: bullet.trim() });
          }
        }
      }

      if (!allBullets.length) return [];

      await prisma.bulletSuggestion.createMany({
        data: allBullets.map((b) => ({
          analysisId,
          section: b.section,
          originalText: b.text,
          suggestedText: b.text, // placeholder until AI rewrites it
          rationale: 'AI will improve this bullet point.',
          status: 'PENDING' as const,
        })),
      });

      pending = await prisma.bulletSuggestion.findMany({
        where: { analysisId, status: 'PENDING' },
        orderBy: { createdAt: 'asc' },
      });
    }

    if (!pending.length) return [];

    const openai = getOpenAIClient();
    const jobContext = `${analysis.jobDescription.title ?? ''} — ${analysis.jobDescription.rawText.slice(0, 400)}`;

    const updated = await Promise.all(
      pending.map(async (bullet) => {
        const prompt = AI_PROMPTS.bulletRewrite(bullet.originalText, jobContext);
        const completion = await openai.chat.completions.create({
          model: env.OPENAI_MODEL,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
          max_tokens: 80,
        });

        const suggestedText =
          completion.choices[0]?.message?.content?.trim() ?? bullet.originalText;
        const usage = completion.usage;

        if (usage) {
          await trackAIUsage({
            userId,
            feature: 'bullet_rewrite',
            promptTokens: usage.prompt_tokens,
            completionTokens: usage.completion_tokens,
          });
        }

        return prisma.bulletSuggestion.update({
          where: { id: bullet.id },
          data: { suggestedText, status: 'PENDING' }, // stays PENDING until user accepts
        });
      }),
    );

    return updated;
  },

  /**
   * Accept a bullet suggestion — caller can decide to apply it to the resume.
   */
  async updateStatus(
    userId: string,
    bulletId: string,
    status: 'ACCEPTED' | 'REJECTED' | 'REGENERATED',
  ) {
    const bullet = await prisma.bulletSuggestion.findFirst({
      where: { id: bulletId, analysis: { userId } },
    });
    if (!bullet) throw ApiError.notFound('Suggestion not found');
    return prisma.bulletSuggestion.update({ where: { id: bulletId }, data: { status } });
  },
};
