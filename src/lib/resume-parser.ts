import { createHash } from 'node:crypto';

export interface ParsedResume {
  rawText: string;
  wordCount: number;
  sections: ResumeSection[];
  skills: string[];
}

export interface ResumeSection {
  heading: string;
  type: SectionType;
  text: string;
  bullets: string[];
}

export type SectionType =
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'certifications'
  | 'awards'
  | 'publications'
  | 'languages'
  | 'other';

const HEADING_MAP: Record<string, SectionType> = {
  summary: 'summary',
  'professional summary': 'summary',
  objective: 'summary',
  profile: 'summary',
  'career objective': 'summary',
  about: 'summary',
  experience: 'experience',
  'work experience': 'experience',
  'professional experience': 'experience',
  'employment history': 'experience',
  'work history': 'experience',
  career: 'experience',
  education: 'education',
  'educational background': 'education',
  qualifications: 'education',
  skills: 'skills',
  'technical skills': 'skills',
  'core competencies': 'skills',
  competencies: 'skills',
  technologies: 'skills',
  expertise: 'skills',
  projects: 'projects',
  'key projects': 'projects',
  certifications: 'certifications',
  'licenses & certifications': 'certifications',
  'licenses and certifications': 'certifications',
  awards: 'awards',
  'honors & awards': 'awards',
  publications: 'publications',
  languages: 'languages',
};

const SECTION_HEADING_RE =
  /^([A-Z][A-Za-z\s&/]+?)(?:\s*:)?\s*$/m;

function classifyHeading(heading: string): SectionType {
  return HEADING_MAP[heading.trim().toLowerCase()] ?? 'other';
}

function splitIntoSections(text: string): ResumeSection[] {
  const lines = text.split(/\r?\n/);
  const sections: ResumeSection[] = [];
  let current: ResumeSection | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      current?.text && (current.text += '\n');
      continue;
    }
    // Heuristic: all-caps or title-cased short line (2-6 words) = heading.
    const isHeading =
      line.length < 60 &&
      (line === line.toUpperCase() || SECTION_HEADING_RE.test(line)) &&
      /^[A-Za-z]/.test(line);

    if (isHeading) {
      if (current) sections.push(finalise(current));
      current = { heading: line, type: classifyHeading(line), text: '', bullets: [] };
    } else if (current) {
      current.text += (current.text ? '\n' : '') + line;
      if (line.startsWith('•') || line.startsWith('-') || line.startsWith('*')) {
        current.bullets.push(line.replace(/^[•\-*]\s*/, '').trim());
      }
    } else {
      // Text before first heading → implicit summary
      current = { heading: 'Summary', type: 'summary', text: line, bullets: [] };
    }
  }
  if (current) sections.push(finalise(current));
  return sections;
}

function finalise(s: ResumeSection): ResumeSection {
  return { ...s, text: s.text.trim() };
}

function extractSkills(sections: ResumeSection[], rawText: string): string[] {
  const skillSection = sections.find(
    (s) => s.type === 'skills' || s.type === 'certifications',
  );
  const sourceText = skillSection?.text ?? rawText;

  // Extract comma/pipe/slash separated tokens that look like skills.
  const tokens = sourceText
    .split(/[,|/\n•\-*]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && t.length < 50 && !/^\d+$/.test(t));

  return [...new Set(tokens)].slice(0, 60);
}

export function checksumBuffer(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

/**
 * Extract raw text + structure from a PDF buffer.
 * Uses pdf-parse (dynamic import to avoid canvas side-effects).
 */
export async function parsePdf(buffer: Buffer): Promise<ParsedResume> {
  // Dynamic import avoids pdf-parse's problematic top-level test file require.
  const pdfParse = (await import('pdf-parse')).default;
  const result = await pdfParse(buffer);
  const rawText = result.text ?? '';
  const sections = splitIntoSections(rawText);
  return {
    rawText,
    wordCount: rawText.split(/\s+/).filter(Boolean).length,
    sections,
    skills: extractSkills(sections, rawText),
  };
}

/**
 * Extract raw text + structure from a DOCX buffer.
 */
export async function parseDocx(buffer: Buffer): Promise<ParsedResume> {
  const mammoth = await import('mammoth');
  const result = await mammoth.extractRawText({ buffer });
  const rawText = result.value ?? '';
  const sections = splitIntoSections(rawText);
  return {
    rawText,
    wordCount: rawText.split(/\s+/).filter(Boolean).length,
    sections,
    skills: extractSkills(sections, rawText),
  };
}

export async function parseFile(
  buffer: Buffer,
  mimeType: string,
): Promise<ParsedResume> {
  if (mimeType === 'application/pdf') return parsePdf(buffer);
  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )
    return parseDocx(buffer);
  throw new Error(`Unsupported MIME type: ${mimeType}`);
}
