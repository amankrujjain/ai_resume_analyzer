import { env } from '../../config/env.js';
import { localDriver } from './local.js';
import type { StorageDriver } from './types.js';

// Stub: extend here to add real S3/R2 driver in Phase 9.
function createDriver(): StorageDriver {
  switch (env.STORAGE_DRIVER) {
    case 'local':
    default:
      return localDriver;
  }
}

export const storage: StorageDriver = createDriver();
