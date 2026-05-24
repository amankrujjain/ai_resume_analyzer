/** Common English stop-words to exclude from keyword extraction. */
const STOP_WORDS = new Set([
  'a','an','the','and','or','but','in','on','at','to','for','of','with',
  'by','from','up','out','is','are','was','were','be','been','being','have',
  'has','had','do','does','did','will','would','could','should','may','might',
  'shall','can','not','this','that','these','those','i','we','you','he','she',
  'it','they','what','which','who','how','when','where','why','all','any',
  'both','each','few','more','most','other','some','such','than','too','very',
  'just','as','if','its','also','our','your','their','into','through','during',
  'before','after','above','below','between','under','about','against','within',
  'without','across','while','using','able','new','good','strong','excellent',
  'great','well','work','team','role','job','company','position','required',
  'must','need','needs','require','experience','knowledge','understanding',
  'proven','strong','preferred','plus','desired','including','responsible',
  'responsibilities','qualifications','requirements','skills','etc',
  'including','such','various','key','highly','hands','on','day',
  // JD boilerplate that pollutes keyword lists
  'will','help','make','take','get','give','want','look','looking','find',
  'best','ability','self','one','two','three','first','second','years','year',
  'time','full','part','remote','hybrid','onsite','office','location','based',
  'eligible','candidate','candidates','applicant','applicants','opportunity',
  'opportunities','benefits','salary','compensation','perks','culture',
  'diverse','diversity','equal','employer','minority','veteran','disability',
  'apply','application','today','join','us','people','world','mission',
  'vision','values','passionate','love','enjoy','fun','exciting','growing',
  'fast','paced','dynamic','environment','across','among','etc','eg','ie',
  'including','etc','like','around','over','high','low','large','small',
  'level','levels','area','areas','part','parts','use','used','provide',
  'provides','build','building','works','working','include','includes',
  'related','similar','etc','within','via','per','also','either','neither',
]);

/** Curated list of recognized tech / professional skills. */
const SKILL_DICTIONARY = new Set([
  // Languages
  'javascript','typescript','python','java','kotlin','swift','go','golang',
  'rust','c++','c#','ruby','php','scala','r','matlab','dart','bash','shell',
  'powershell','sql','plsql','html','css','sass','less',
  // Frameworks / libs
  'react','next.js','nextjs','vue','angular','svelte','node.js','nodejs',
  'express','fastapi','django','flask','spring','spring boot','laravel',
  'rails','ruby on rails','nestjs','graphql','rest','grpc','websockets',
  'tailwindcss','bootstrap','material ui','mui','shadcn',
  // Data / AI
  'pytorch','tensorflow','keras','scikit-learn','pandas','numpy','spark',
  'hadoop','kafka','rabbitmq','elasticsearch','opensearch','pinecone',
  'langchain','openai','llm','machine learning','deep learning',
  'natural language processing','nlp','computer vision','mlops',
  // Databases
  'postgresql','postgres','mysql','mariadb','mongodb','redis','dynamodb',
  'cassandra','couchdb','firebase','supabase','prisma','typeorm','sequelize',
  // DevOps / cloud
  'aws','azure','gcp','google cloud','docker','kubernetes','k8s','terraform',
  'ansible','jenkins','github actions','gitlab ci','circleci','argocd',
  'helm','istio','nginx','apache','linux','ubuntu','debian',
  // Testing
  'jest','vitest','cypress','playwright','selenium','pytest','junit',
  'mocha','chai','testing','unit testing','integration testing','e2e',
  // Practices
  'agile','scrum','kanban','ci/cd','devops','devsecops','microservices',
  'monorepo','solid','design patterns','clean architecture','tdd','bdd',
  'code review','pair programming','system design',
]);

export interface ParsedJD {
  keywords: string[];
  requiredSkills: string[];
  niceToHaveSkills: string[];
  minYearsExp: number | null;
  education: string | null;
  jobLevel: 'entry' | 'mid' | 'senior' | 'lead' | 'executive' | null;
  wordCount: number;
}

const YEARS_EXP_RE = /(\d+)\+?\s*(?:to\s*\d+\s*)?years?\s+(?:of\s+)?experience/i;
const NICE_SECTION_RE =
  /(?:nice[\s-]to[\s-]have|preferred|bonus|plus|advantage|desired|ideal)[\s:]*([^.]+)/gi;
const REQUIRED_SECTION_RE =
  /(?:required|must have|mandatory|essential)[\s:]*([^.]+)/gi;

const LEVEL_PATTERNS: [RegExp, ParsedJD['jobLevel']][] = [
  [/\b(vp|vice[\s-]president|director|head\s+of|chief)\b/i, 'executive'],
  [/\b(lead|principal|staff|architect|tech\s+lead)\b/i, 'lead'],
  [/\b(senior|sr\.?)\b/i, 'senior'],
  [/\b(junior|jr\.?|entry[\s-]level|associate)\b/i, 'entry'],
  [/\b(mid[\s-]?level|intermediate)\b/i, 'mid'],
];

/**
 * RAKE-style keyphrase extraction.
 *
 * Algorithm (Rapid Automatic Keyword Extraction, Rose et al. 2010):
 *  1. Split text on stop-words and punctuation → "candidate phrases" (1-3 grams).
 *  2. For every content word build a co-occurrence graph: deg(w) = sum of phrase
 *     lengths it appears in, freq(w) = times it appears.
 *  3. word_score(w) = deg(w) / freq(w)  (favours words that co-occur in long phrases).
 *  4. phrase_score = sum of word_scores of its members.
 *  5. Boost phrases that appear inside Requirements / Must-have / Responsibilities
 *     sections (these are the real signal in a JD).
 *  6. Drop junk: pure numbers, single chars, currency, dates, generic verbs.
 *
 * This is what KeyBERT/YAKE/RAKE family algorithms do — it's the same family of
 * unsupervised keyphrase miners used by Indeed/Greenhouse/LinkedIn as a
 * pre-processing step before their NER models. Much higher precision than the
 * old "any word that appears twice" approach.
 */

const PHRASE_BOOST_RE =
  /(requirements?|responsibilities|must[\s-]?have|qualifications?|what you'?ll do|what we'?re looking for|key skills|technical skills|required|essential|mandatory)[:\s]([\s\S]*?)(?=\n\s*\n|\n[A-Z][A-Za-z\s]{2,40}:|$)/gi;

const JUNK_TOKEN_RE = /^(?:\d+|\d+[a-z]{1,3}|[a-z]|[-+#.])$/i;

function isContentToken(tok: string): boolean {
  if (!tok || tok.length < 2) return false;
  if (STOP_WORDS.has(tok)) return false;
  if (JUNK_TOKEN_RE.test(tok)) return false;
  // must contain at least one letter
  if (!/[a-z]/i.test(tok)) return false;
  return true;
}

function extractCandidatePhrases(text: string, maxLen = 3): string[][] {
  // Normalise. Keep tech punctuation (. # + -) inside tokens but split on others.
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9.#+\-\s\n]/g, ' ');

  // Split on stop-words and whitespace runs to get candidate spans.
  const phrases: string[][] = [];
  for (const line of normalized.split(/[\n.;:!?,()/]+/)) {
    const tokens = line.split(/\s+/).filter(Boolean);
    let current: string[] = [];
    for (const tok of tokens) {
      if (STOP_WORDS.has(tok) || !isContentToken(tok)) {
        if (current.length) {
          // Slice into n-grams up to maxLen
          for (let i = 0; i < current.length; i++) {
            for (let j = i + 1; j <= Math.min(current.length, i + maxLen); j++) {
              phrases.push(current.slice(i, j));
            }
          }
          current = [];
        }
      } else {
        current.push(tok);
      }
    }
    if (current.length) {
      for (let i = 0; i < current.length; i++) {
        for (let j = i + 1; j <= Math.min(current.length, i + maxLen); j++) {
          phrases.push(current.slice(i, j));
        }
      }
    }
  }
  return phrases;
}

function getBoostedRegions(text: string): string {
  const parts: string[] = [];
  let m: RegExpExecArray | null;
  PHRASE_BOOST_RE.lastIndex = 0;
  while ((m = PHRASE_BOOST_RE.exec(text)) !== null) {
    if (m[2]) parts.push(m[2]);
  }
  return parts.join(' \n ').toLowerCase();
}

function extractKeywords(text: string, topN = 25): string[] {
  const phrases = extractCandidatePhrases(text);
  if (!phrases.length) return [];

  // Build word stats (degree & frequency) over the candidate phrases.
  const freq = new Map<string, number>();
  const degree = new Map<string, number>();
  for (const phrase of phrases) {
    const len = phrase.length;
    for (const w of phrase) {
      freq.set(w, (freq.get(w) ?? 0) + 1);
      degree.set(w, (degree.get(w) ?? 0) + len); // RAKE: degree includes self
    }
  }

  const wordScore = new Map<string, number>();
  for (const [w, f] of freq) wordScore.set(w, (degree.get(w) ?? 0) / f);

  // Aggregate phrase scores. Sum of word scores, length-normalised slightly
  // so 1-word skills can still surface but 2-3-word phrases get preference.
  const boostedText = getBoostedRegions(text);
  const phraseScores = new Map<string, number>();
  for (const phrase of phrases) {
    const key = phrase.join(' ');
    if (phraseScores.has(key)) continue;
    let s = 0;
    for (const w of phrase) s += wordScore.get(w) ?? 0;
    // Length bonus: bi/tri-grams are usually more informative than unigrams
    if (phrase.length >= 2) s *= 1.25;
    // Section boost: phrase appears inside Requirements / Must-have block
    if (boostedText && boostedText.includes(key)) s *= 1.6;
    phraseScores.set(key, s);
  }

  // Sort, then drop sub-phrases that are dominated by a higher-scoring superset.
  const ranked = [...phraseScores.entries()].sort((a, b) => b[1] - a[1]);

  const kept: string[] = [];
  for (const [phrase] of ranked) {
    // skip if a longer kept phrase already contains this one with a higher score
    if (kept.some((k) => k !== phrase && k.includes(phrase))) continue;
    kept.push(phrase);
    if (kept.length >= topN) break;
  }
  return kept;
}

function matchSkills(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const skill of SKILL_DICTIONARY) {
    // Word-boundary-like: skill surrounded by non-alphanumeric (or start/end).
    const re = new RegExp(`(?<![a-z0-9])${skill.replace(/[.+#]/g, '\\$&')}(?![a-z0-9])`, 'i');
    if (re.test(lower)) found.push(skill);
  }
  return found;
}

function extractNiceToHave(text: string, allSkills: string[]): string[] {
  const nice = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = NICE_SECTION_RE.exec(text)) !== null) {
    const segment = m[1] ?? '';
    const segSkills = matchSkills(segment);
    for (const s of segSkills) nice.add(s);
  }
  // A skill is nice-to-have only if NOT already in required section.
  const required = extractRequiredSkills(text);
  for (const r of required) nice.delete(r);
  // If we found nothing in explicit nice sections, subtract from full skill list.
  if (nice.size === 0) return [];
  return [...nice];
}

function extractRequiredSkills(text: string): string[] {
  const skills = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = REQUIRED_SECTION_RE.exec(text)) !== null) {
    const segment = m[1] ?? '';
    for (const s of matchSkills(segment)) skills.add(s);
  }
  return [...skills];
}

const EDU_RE =
  /(?:bachelor'?s?|master'?s?|phd|doctorate|b\.?s\.?|m\.?s\.?|m\.?e\.?|b\.?e\.?|mba|degree\s+in\s+[a-z\s]+)/i;

export function parseJD(rawText: string): ParsedJD {
  const wordCount = rawText.split(/\s+/).filter(Boolean).length;

  const yearsMatch = rawText.match(YEARS_EXP_RE);
  const minYearsExp = yearsMatch ? parseInt(yearsMatch[1] ?? '0', 10) : null;

  const eduMatch = rawText.match(EDU_RE);
  const education = eduMatch ? eduMatch[0].trim() : null;

  let jobLevel: ParsedJD['jobLevel'] = null;
  for (const [re, lvl] of LEVEL_PATTERNS) {
    if (re.test(rawText)) { jobLevel = lvl; break; }
  }

  const allSkills = matchSkills(rawText);
  const requiredExplicit = extractRequiredSkills(rawText);
  const niceToHaveSkills = extractNiceToHave(rawText, allSkills);
  const niceSet = new Set(niceToHaveSkills);

  // Required = explicit required + remaining skills not in nice-to-have.
  const requiredSkills = [
    ...new Set([
      ...requiredExplicit,
      ...allSkills.filter((s) => !niceSet.has(s)),
    ]),
  ];

  const keywords = extractKeywords(rawText);

  return { keywords, requiredSkills, niceToHaveSkills, minYearsExp, education, jobLevel, wordCount };
}
