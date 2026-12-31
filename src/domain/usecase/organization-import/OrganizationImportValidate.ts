import type { DirectoryImport } from '../../entity/directory-import/DirectoryImport';
import type { DirectoryImportRepository } from '../adapter-interface/repository/DirectoryImportRepository';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import { type Result, success } from '../Result';
import {
  missingParentErrors,
  type OrganizationCsvError,
  parseOrganizationCsv,
  registeredOrganizationRows,
  validateOrganizationRows,
} from './OrganizationImportCsv';
export interface ImportResult {
  readonly record: DirectoryImport;
  readonly errors: readonly OrganizationCsvError[];
  readonly rows: ReturnType<typeof parseOrganizationCsv>;
  readonly registeredRows: readonly number[];
}
export const organizationImportValidate =
  (deps: {
    organizationRepository: OrganizationRepository;
    directoryImportRepository: DirectoryImportRepository;
    runtime: { newId(): string; nowIso(): string };
  }) =>
  async (input: { tenantId: string; actorUserId: string; csvText: string }): Promise<Result<ImportResult>> => {
    const rows = parseOrganizationCsv(input.csvText);
    const errors = validateOrganizationRows(rows);
    const existing = await deps.organizationRepository.listByTenant(input.tenantId);
    const existingNames = new Set(existing.map((organization) => organization.name));
    errors.push(...missingParentErrors(rows, existingNames));
    const registeredRows = registeredOrganizationRows(rows, existingNames);
    const record = {
      id: deps.runtime.newId(),
      tenantId: input.tenantId,
      kind: 'organizations' as const,
      status: errors.length ? ('rejected' as const) : ('validated' as const),
      rowCount: rows.length,
      errorCount: errors.length,
      createdByUserId: input.actorUserId,
      createdAt: deps.runtime.nowIso(),
    };
    await deps.directoryImportRepository.insert(record);
    return success({ record, errors, rows, registeredRows });
  };
