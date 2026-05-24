import { randomUUID, createHash } from 'node:crypto';
import path from 'node:path';

export type SupportedMimeType =
  | 'application/pdf'
  | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const ALLOWED_MIME_TYPES: SupportedMimeType[] = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export const ALLOWED_EXTENSIONS = ['.pdf', '.docx'];
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

/** Generate a stable, collision-free storage key for a user upload. */
export function buildStorageKey(userId: string, originalName: string): string {
  const ext = path.extname(originalName).toLowerCase() || '';
  const uuid = randomUUID();
  return `uploads/${userId}/${uuid}${ext}`;
}

export function checksumForBuffer(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}
