import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { env } from '../../config/env.js';
import type { StorageDriver } from './types.js';

const ROOT = path.resolve(env.STORAGE_LOCAL_DIR);

function fullPath(key: string): string {
  // Prevent directory traversal: strip leading slashes, normalise.
  const safe = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, '');
  return path.join(ROOT, safe);
}

export const localDriver: StorageDriver = {
  async put(key, data) {
    const dest = fullPath(key);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, data);
  },

  async get(key) {
    return readFile(fullPath(key));
  },

  async delete(key) {
    const p = fullPath(key);
    if (existsSync(p)) await unlink(p);
  },

  publicUrl(key) {
    // Served via GET /api/v1/files/serve/:key
    return `${env.API_PREFIX}/files/serve/${encodeURIComponent(key)}`;
  },
};
