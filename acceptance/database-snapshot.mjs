import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const withDatabaseSnapshot = (databaseFile, read, parentDirectory = dirname(databaseFile)) => {
  const snapshotDirectory = mkdtempSync(join(parentDirectory, '.database-snapshot-'));
  const snapshotFile = join(snapshotDirectory, 'database.sqlite');
  try {
    copyFileSync(databaseFile, snapshotFile);
    for (const suffix of ['-wal', '-shm']) {
      try {
        copyFileSync(`${databaseFile}${suffix}`, `${snapshotFile}${suffix}`);
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
    }
    return read(snapshotFile);
  } finally {
    rmSync(snapshotDirectory, { recursive: true, force: true });
  }
};
