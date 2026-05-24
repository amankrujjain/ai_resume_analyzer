import { prisma } from '../database/prisma.js';
import { env } from '../config/env.js';

interface TrackUsageOpts {
  userId: string;
  feature: string;
  promptTokens: number;
  completionTokens: number;
  metadata?: Record<string, unknown>;
}

// Cost per 1 M tokens for gpt-4o-mini (as of 2025). Adjust per model.
const COST_PER_M: Record<string, { prompt: number; completion: number }> = {
  'gpt-4o-mini': { prompt: 0.15, completion: 0.60 },
  'gpt-4o':      { prompt: 5.00, completion: 15.00 },
  'gpt-3.5-turbo': { prompt: 0.50, completion: 1.50 },
};

function estimateCost(model: string, promptTokens: number, completionTokens: number): number {
  const rates = COST_PER_M[model] ?? { prompt: 1, completion: 3 };
  return (promptTokens / 1_000_000) * rates.prompt +
         (completionTokens / 1_000_000) * rates.completion;
}

export async function trackAIUsage(opts: TrackUsageOpts): Promise<void> {
  const model = env.OPENAI_MODEL;
  await prisma.aIUsage.create({
    data: {
      userId: opts.userId,
      feature: opts.feature,
      model,
      promptTokens: opts.promptTokens,
      completionTokens: opts.completionTokens,
      totalTokens: opts.promptTokens + opts.completionTokens,
      costUsd: estimateCost(model, opts.promptTokens, opts.completionTokens),
      metadata: (opts.metadata ?? null) as Parameters<typeof prisma.aIUsage.create>[0]['data']['metadata'],
    },
  });
}
