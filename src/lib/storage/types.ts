export interface StorageDriver {
  /** Persist a buffer under the given storage key. */
  put(key: string, data: Buffer, mimeType: string): Promise<void>;
  /** Read back a stored file. */
  get(key: string): Promise<Buffer>;
  /** Remove a stored file (silent if not found). */
  delete(key: string): Promise<void>;
  /** Public-accessible URL (or path) for the given key. */
  publicUrl(key: string): string;
}
