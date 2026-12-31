export interface RecordingFileStore {
  put(storageKey: string, bytes: Uint8Array): Promise<void>;
  get(storageKey: string): Promise<Uint8Array | null>;
  delete(storageKey: string): Promise<void>;
}
