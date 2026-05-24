export const AI_PROMPTS = {
  /**
   * Rewrite a weak resume bullet into a strong, quantified, action-verb-led version.
   */
  bulletRewrite(bullet: string, jobContext: string): string {
    return `You are an expert resume coach. Rewrite the following resume bullet point to be stronger.

Rules:
- Start with a powerful action verb (e.g. Engineered, Reduced, Launched)
- Include a quantified result if plausible (e.g. "by 30%", "for 50+ users")
- Keep it concise (10–20 words)
- Match the job context provided
- Return ONLY the rewritten bullet — no explanation, no quotes

Job Context: ${jobContext.slice(0, 400)}

Original Bullet: ${bullet}

Rewritten Bullet:`.trim();
  },

  /**
   * Generate a professional cover letter.
   */
  coverLetter(opts: {
    resumeSummary: string;
    jobTitle: string;
    company: string;
    jdSummary: string;
    tone: 'professional' | 'enthusiastic' | 'concise';
    userName: string;
  }): string {
    const toneGuide = {
      professional: 'formal and polished',
      enthusiastic: 'warm, energetic and genuinely excited',
      concise: 'clear, direct and no longer than 3 short paragraphs',
    }[opts.tone];

    return `You are an expert career coach. Write a compelling cover letter.

Style: ${toneGuide}
Candidate Name: ${opts.userName}
Applying for: ${opts.jobTitle} at ${opts.company}

Resume Summary:
${opts.resumeSummary.slice(0, 800)}

Job Description Summary:
${opts.jdSummary.slice(0, 600)}

Instructions:
- Open with a strong hook that connects candidate strengths to the role
- Highlight 2-3 specific accomplishments from the resume that match the JD
- Close with a confident call to action
- Do NOT include date, address blocks, or placeholders like [Company Name]
- Return ONLY the cover letter body (no subject line, no "Dear Hiring Manager" salutation unless natural)

Cover Letter:`.trim();
  },
};
