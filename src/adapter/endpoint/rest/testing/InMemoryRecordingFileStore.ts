import type { RecordingFileStore } from '../../../../domain/usecase/adapter-interface/RecordingFileStore';

export const createInMemoryRecordingFileStore = (): RecordingFileStore & {
  readonly objects: Map<string, Uint8Array>;
} => {
  const objects = new Map<string, Uint8Array>();
  return {
    objects,
    async put(storageKey, bytes) {
      objects.set(storageKey, bytes);
    },
    async get(storageKey) {
      return objects.get(storageKey) ?? null;
    },
    async delete(storageKey) {
      objects.delete(storageKey);
    },
  };
};
