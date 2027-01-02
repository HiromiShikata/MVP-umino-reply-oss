export declare const withDatabaseSnapshot: <T>(
  databaseFile: string,
  read: (snapshotFile: string) => T,
  parentDirectory?: string,
) => T;
