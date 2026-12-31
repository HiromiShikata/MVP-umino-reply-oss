import { describe, expect, it } from 'vitest';
import { r2RecordingFileStore } from './R2RecordingFileStore';

class R2ObjectFake {
  constructor(private readonly bytes: Uint8Array) {}
  async arrayBuffer(): Promise<ArrayBuffer> {
    return this.bytes.slice().buffer;
  }
}

class R2BucketFake {
  readonly objects = new Map<string, Uint8Array>();
  async put(key: string, value: ArrayBuffer | Uint8Array): Promise<void> {
    this.objects.set(
      key,
      new Uint8Array(
        value instanceof ArrayBuffer
          ? value
          : value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength),
      ),
    );
  }
  async get(key: string): Promise<R2ObjectFake | null> {
    const value = this.objects.get(key);
    return value ? new R2ObjectFake(value) : null;
  }
  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

describe('r2RecordingFileStore', () => {
  it('round-trips bytes and deletes the requested recording object', async () => {
    const bucket = new R2BucketFake();
    const recordings = r2RecordingFileStore(bucket as never);
    await recordings.put('tenants/tenant-1/calls/inquiry-1/recording.mulaw', new Uint8Array([0, 1, 255]));
    expect(await recordings.get('tenants/tenant-1/calls/inquiry-1/recording.mulaw')).toEqual(
      new Uint8Array([0, 1, 255]),
    );
    expect([...bucket.objects.keys()]).toEqual(['tenants/tenant-1/calls/inquiry-1/recording.mulaw']);
    await recordings.delete('tenants/tenant-1/calls/inquiry-1/recording.mulaw');
    expect(await recordings.get('tenants/tenant-1/calls/inquiry-1/recording.mulaw')).toBeNull();
  });

  it('propagates a bucket deletion failure', async () => {
    const deletionError = new Error('bucket deletion failed');
    const bucket = {
      put: async () => undefined,
      get: async () => null,
      delete: async () => {
        throw deletionError;
      },
    };
    await expect(
      r2RecordingFileStore(bucket as unknown as Pick<R2Bucket, 'put' | 'get' | 'delete'>).delete(
        'recordings/expired.wav',
      ),
    ).rejects.toBe(deletionError);
  });
});
