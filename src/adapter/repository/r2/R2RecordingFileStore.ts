import type { RecordingFileStore } from '../../../domain/usecase/adapter-interface/RecordingFileStore';

export const r2RecordingFileStore = (bucket: Pick<R2Bucket, 'put' | 'get' | 'delete'>): RecordingFileStore => ({
  async put(storageKey, bytes) {
    await bucket.put(storageKey, bytes);
  },
  async get(storageKey) {
    const object = await bucket.get(storageKey);
    return object === null ? null : new Uint8Array(await object.arrayBuffer());
  },
  async delete(storageKey) {
    await bucket.delete(storageKey);
  },
});
