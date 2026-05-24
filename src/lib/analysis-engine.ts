import type { ParsedResume } from './resume-parser.js';
import type { ParsedJD } from './jd-parser.js';

// ── Constants ────────────────────────────────────────────────────────────────

const ACTION_VERBS = new Set([
  'achieved','administered','advised','analyzed','architected','automated',
  'built','championed','collaborated','created','defined','delivered',
  'deployed','designed','developed','drove','enhanced','established',
  'executed','facilitated','generated','identified','implemented','improved',
  'increased','integrated','launched','led','managed','mentored','migrated',
  'modernized','optimized','orchestrated','owned','partnered','planned',
  'prioritized','produced','refactored','reduced','released','resolved',
  'reviewed','scaled','shipped','simplified','spearheaded','streamlined',
  'tested','trained','transformed','updated','upgraded','wrote',
]);

const WEIGHTS = {
  keywordMatch:      0.20,
  skillCoverage:     0.20,
  experienceAlign:   0.15,
  semanticRelevance: 0.15,
  formatting:        0.10,
  readability:       0.10,
  actionVerbs:       0.05,
  // remaining 0.05 is headroom / rounding guard
};

// ── Types ────────────────────────────────────────────────────────────────────

export interface WeakBullet {
  section: string;
  text: string;
  issue: 'no_action_verb' | 'too_short' | 'no_metric';
}

export interface AnalysisResult {
  overall: number;
  keywordMatch: number;
  skillCoverage: number;
  experienceAlign: number;
  semanticRelevance: number;
  readability: number;
  formatting: number;
  actionVerbs: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  matchedSkills: string[];
  missingSkills: string[];
  weakBullets: WeakBullet[];
  warnings: string[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function clamp(val: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, val));
}

function tokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );
}

/** Light stemmer: strips common English suffixes so "managing" / "managed" / "manages" → "manag". */
function stem(word: string): string {
  let w = word.toLowerCase();
  if (w.length <= 3) return w;
  for (const suf of ['ingly', 'edly', 'ing', 'ied', 'ies', 'ied', 'ed', 'es', 'ly', 's']) {
    if (w.endsWith(suf) && w.length - suf.length >= 3) {
      w = w.slice(0, -suf.length);
      break;
    }
  }
  return w;
}

/** Escape a string for use inside a RegExp. */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Tokenise + stem, dropping stop-tokens. Used for TF-IDF semantic scoring.
 */
function tokenizeStemmed(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .map(stem);
}

/**
 * Cosine similarity between two TF-IDF vectors built from a 2-document corpus
 * (the resume and the JD). With only 2 docs, IDF degenerates to log(2/df), so
 * shared rare tokens dominate — which is exactly what we want for relevance.
 *
 * This is the same family of lexical-semantic scoring (TF-IDF / BM25) that
 * Lucene / Elasticsearch / every search engine uses. It's a strict upgrade
 * over Jaccard because it weights by term importance, not just presence.
 */
function tfidfCosine(docA: string, docB: string): number {
  const a = tokenizeStemmed(docA);
  const b = tokenizeStemmed(docB);
  if (!a.length || !b.length) return 0;

  const tfA = new Map<string, number>();
  const tfB = new Map<string, number>();
  for (const t of a) tfA.set(t, (tfA.get(t) ?? 0) + 1);
  for (const t of b) tfB.set(t, (tfB.get(t) ?? 0) + 1);

  const vocab = new Set<string>([...tfA.keys(), ...tfB.keys()]);
  // Corpus = 2 documents (resume, JD)
  const N = 2;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const term of vocab) {
    const df = (tfA.has(term) ? 1 : 0) + (tfB.has(term) ? 1 : 0);
    const idf = Math.log(1 + N / df); // smoothed
    const wa = (tfA.get(term) ?? 0) * idf;
    const wb = (tfB.get(term) ?? 0) * idf;
    dot += wa * wb;
    normA += wa * wa;
    normB += wb * wb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// ── Scorers ──────────────────────────────────────────────────────────────────

/**
 * Word-boundary keyword match with light stemming.
 *
 * The old version used `text.includes(kw)` — pure substring — which produced
 * many false positives ("go" matched "going", "react" matched "reacted", a
 * one-letter keyword matched everywhere). This version:
 *   - escapes the keyword for regex safety,
 *   - anchors with non-alphanumeric look-arounds (treats `.`, `#`, `+` as part
 *     of the term so "c++" / "c#" / ".net" still match correctly),
 *   - falls back to a stemmed-token comparison so "manage" matches "managing".
 */
function scoreKeywordMatch(
  resumeText: string,
  jdKeywords: string[],
): { score: number; matched: string[]; missing: string[] } {
  if (!jdKeywords.length) return { score: 70, matched: [], missing: [] };

  const lower = resumeText.toLowerCase();
  const stemmedTokens = new Set(tokenizeStemmed(resumeText));

  const matched: string[] = [];
  const missing: string[] = [];

  for (const kw of jdKeywords) {
    const term = kw.toLowerCase().trim();
    if (!term) continue;

    // 1. Exact phrase / word boundary match (handles multi-word + tech punctuation).
    const escaped = escapeRegExp(term);
    const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
    if (re.test(lower)) { matched.push(kw); continue; }

    // 2. Stemmed fallback (every word of the phrase must appear in stemmed form).
    const parts = term.split(/\s+/).map(stem).filter(Boolean);
    if (parts.length && parts.every((p) => stemmedTokens.has(p))) {
      matched.push(kw);
      continue;
    }

    missing.push(kw);
  }

  return {
    score: clamp((matched.length / jdKeywords.length) * 100),
    matched,
    missing,
  };
}

function scoreSkillCoverage(
  resumeSkills: string[],
  requiredSkills: string[],
): { score: number; matched: string[]; missing: string[] } {
  if (!requiredSkills.length) return { score: 70, matched: [], missing: [] };
  const lower = new Set(resumeSkills.map((s) => s.toLowerCase()));
  const matched: string[] = [];
  const missing: string[] = [];
  for (const skill of requiredSkills) {
    if (lower.has(skill.toLowerCase())) matched.push(skill);
    else missing.push(skill);
  }
  return {
    score: clamp((matched.length / requiredSkills.length) * 100),
    matched,
    missing,
  };
}

function scoreExperienceAlignment(
  resumeText: string,
  minYearsExp: number | null,
): number {
  if (minYearsExp === null) return 70;
  // Extract all year mentions from resume
  const matches = [...resumeText.matchAll(/(\d+)\+?\s*years?/gi)];
  if (!matches.length) return 40;
  const maxMentioned = Math.max(...matches.map((m) => parseInt(m[1] ?? '0', 10)));
  if (maxMentioned >= minYearsExp) return clamp(85 + (maxMentioned - minYearsExp) * 2);
  const gap = minYearsExp - maxMentioned;
  return clamp(85 - gap * 15);
}

function scoreSemanticRelevance(resumeText: string, jdRawText: string): number {
  // TF-IDF cosine ∈ [0, 1]. We map to 0-100 with a gentle curve: real-world
  // resume↔JD cosines tend to sit in 0.15-0.45, so we scale and clamp.
  const cos = tfidfCosine(resumeText, jdRawText);
  return clamp(Math.sqrt(cos) * 100);
}

function scoreReadability(resumeText: string): number {
  const sentences = resumeText.split(/[.!?]+/).filter((s) => s.trim().length > 4);
  if (!sentences.length) return 50;
  const avgLen =
    sentences.reduce((sum, s) => sum + s.split(/\s+/).length, 0) / sentences.length;
  // Ideal: 10–20 words/sentence for resumes. Penalise very long or very short.
  const lengthScore = avgLen >= 8 && avgLen <= 22 ? 85 : avgLen < 5 ? 50 : 65;
  // Vocab richness
  const words = resumeText.toLowerCase().split(/\s+/).filter(Boolean);
  const uniqueRatio = words.length ? new Set(words).size / words.length : 0;
  const vocabScore = clamp(uniqueRatio * 120);
  return clamp((lengthScore + vocabScore) / 2);
}

function scoreFormatting(parsed: ParsedResume): number {
  const sectionTypes = new Set(parsed.sections.map((s) => s.type));
  let score = 40;
  if (sectionTypes.has('experience')) score += 20;
  if (sectionTypes.has('education')) score += 10;
  if (sectionTypes.has('skills')) score += 10;
  if (sectionTypes.has('summary')) score += 5;
  // Check bullet density in experience
  const expSection = parsed.sections.find((s) => s.type === 'experience');
  if (expSection && expSection.bullets.length >= 3) score += 10;
  // Word count guard (300–1200 is ideal)
  if (parsed.wordCount >= 300 && parsed.wordCount <= 1200) score += 5;
  return clamp(score);
}

function scoreActionVerbs(parsed: ParsedResume): { score: number; weak: WeakBullet[] } {
  const expBullets: { text: string; section: string }[] = [];
  for (const sec of parsed.sections) {
    if (sec.type === 'experience' || sec.type === 'projects') {
      for (const b of sec.bullets) {
        expBullets.push({ text: b, section: sec.heading });
      }
    }
  }
  if (!expBullets.length) return { score: 60, weak: [] };

  const weak: WeakBullet[] = [];
  let strongCount = 0;
  for (const { text, section } of expBullets) {
    const firstWord = text.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
    const hasVerb = ACTION_VERBS.has(firstWord);
    const tooShort = text.split(/\s+/).length < 8;
    const hasMetric = /\d/.test(text);

    if (hasVerb) strongCount++;
    else weak.push({ section, text, issue: 'no_action_verb' });
    if (tooShort && !weak.some((w) => w.text === text))
      weak.push({ section, text, issue: 'too_short' });
    else if (!hasMetric && !weak.some((w) => w.text === text))
      weak.push({ section, text, issue: 'no_metric' });
  }
  return {
    score: clamp((strongCount / expBullets.length) * 100),
    weak,
  };
}

// ── Main export ───────────────────────────────────────────────────────────────

export function runAnalysis(parsed: ParsedResume, jd: ParsedJD): AnalysisResult {
  const rawText = parsed.rawText;
  const warnings: string[] = [];

  if (parsed.wordCount < 200) warnings.push('Resume seems very short (under 200 words).');
  if (!parsed.sections.some((s) => s.type === 'experience'))
    warnings.push('No work experience section detected.');

  const kwResult = scoreKeywordMatch(rawText, jd.keywords);
  const skResult = scoreSkillCoverage(parsed.skills, jd.requiredSkills);
  const expScore = scoreExperienceAlignment(rawText, jd.minYearsExp);
  const semScore = scoreSemanticRelevance(rawText, jd.keywords.join(' '));
  const readScore = scoreReadability(rawText);
  const fmtScore = scoreFormatting(parsed);
  const avResult = scoreActionVerbs(parsed);

  const overall = clamp(
    kwResult.score * WEIGHTS.keywordMatch +
    skResult.score * WEIGHTS.skillCoverage +
    expScore * WEIGHTS.experienceAlign +
    semScore * WEIGHTS.semanticRelevance +
    readScore * WEIGHTS.readability +
    fmtScore * WEIGHTS.formatting +
    avResult.score * WEIGHTS.actionVerbs,
  );

  return {
    overall: Math.round(overall * 10) / 10,
    keywordMatch: Math.round(kwResult.score * 10) / 10,
    skillCoverage: Math.round(skResult.score * 10) / 10,
    experienceAlign: Math.round(expScore * 10) / 10,
    semanticRelevance: Math.round(semScore * 10) / 10,
    readability: Math.round(readScore * 10) / 10,
    formatting: Math.round(fmtScore * 10) / 10,
    actionVerbs: Math.round(avResult.score * 10) / 10,
    matchedKeywords: kwResult.matched,
    missingKeywords: kwResult.missing,
    matchedSkills: skResult.matched,
    missingSkills: skResult.missing,
    weakBullets: avResult.weak,
    warnings,
  };
}
