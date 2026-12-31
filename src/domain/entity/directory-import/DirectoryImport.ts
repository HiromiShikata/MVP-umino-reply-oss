export type DirectoryImportKind = 'users' | 'organizations';
export type DirectoryImportStatus = 'validated' | 'applied' | 'rejected';

export interface DirectoryImport {
  readonly id: string;
  readonly tenantId: string;
  readonly kind: DirectoryImportKind;
  readonly status: DirectoryImportStatus;
  readonly rowCount: number;
  readonly errorCount: number;
  readonly createdByUserId: string;
  readonly createdAt: string;
}
