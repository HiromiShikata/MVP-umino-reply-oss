import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type R2ObjectScan = { objectCount: number; hits: string[] };
export type R2BucketDirectory = { blobDirectory: string; objectDatabaseFiles: string[] };

const containsWord = (text: string, words: readonly string[]): boolean => {
  const lowered = text.toLocaleLowerCase();
  return words.some((word) => lowered.includes(word.toLocaleLowerCase()));
};

const filesUnder = (directory: string): string[] => {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
};

export const r2BucketDirectories = (persistDirectory: string): R2BucketDirectory[] => {
  const r2Directory = join(persistDirectory, 'v3', 'r2');
  const blobDirectory = join(r2Directory, 'sample-kobo-reply-recordings', 'blobs');
  if (!existsSync(blobDirectory)) return [];
  const objectDatabaseDirectory = join(r2Directory, 'miniflare-R2BucketObject');
  const objectDatabaseFiles = existsSync(objectDatabaseDirectory)
    ? readdirSync(objectDatabaseDirectory, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.sqlite') && entry.name !== 'metadata.sqlite')
        .map((entry) => join(objectDatabaseDirectory, entry.name))
    : [];
  return [{ blobDirectory, objectDatabaseFiles }];
};

export const scanR2Objects = (
  bucketDirectories: readonly R2BucketDirectory[],
  words: readonly string[],
): R2ObjectScan => {
  const hits: string[] = [];
  const blobs = bucketDirectories.flatMap(({ blobDirectory }) => filesUnder(blobDirectory));
  let objectCount = 0;
  for (const { objectDatabaseFiles } of bucketDirectories) {
    for (const objectDatabaseFile of objectDatabaseFiles) {
      const database = new DatabaseSync(objectDatabaseFile, { readOnly: true });
      try {
        const rows = database.prepare('SELECT key FROM _mf_objects').all() as Array<{ key: string }>;
        objectCount += rows.length;
        if (rows.some(({ key }) => containsWord(key, words))) hits.push(`${objectDatabaseFile}:key`);
      } finally {
        database.close();
      }
    }
  }
  if (blobs.length > 0 && objectCount === 0) throw new Error('R2 blobs exist but no stored object key could be read');
  for (const blob of blobs) {
    if (statSync(blob).isFile()) {
      if (containsWord(readFileSync(blob).toString('utf8'), words)) hits.push(`${blob}:content`);
    }
  }
  return { objectCount, hits };
};
