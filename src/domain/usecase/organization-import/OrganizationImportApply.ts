import type { DirectoryImport } from '../../entity/directory-import/DirectoryImport';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { DirectoryImportRepository } from '../adapter-interface/repository/DirectoryImportRepository';
import type { OrganizationRepository } from '../adapter-interface/repository/OrganizationRepository';
import { type Result, success } from '../Result';
import {
  missingParentErrors,
  type OrganizationCsvError,
  parseOrganizationCsv,
  validateOrganizationRows,
} from './OrganizationImportCsv';

export interface OrganizationImportApplyResult {
  readonly record: DirectoryImport;
  readonly errors: readonly OrganizationCsvError[];
}

export const organizationImportApply =
  (deps: {
    organizationRepository: OrganizationRepository;
    directoryImportRepository: DirectoryImportRepository;
    runtime: RuntimePort;
  }) =>
  async (input: {
    tenantId: string;
    actorUserId: string;
    csvText: string;
  }): Promise<Result<OrganizationImportApplyResult>> => {
    const rows = parseOrganizationCsv(input.csvText);
    const errors = validateOrganizationRows(rows);
    const existing = await deps.organizationRepository.listByTenant(input.tenantId);
    errors.push(...missingParentErrors(rows, new Set(existing.map((organization) => organization.name))));
    const record: DirectoryImport = {
      id: deps.runtime.newId(),
      tenantId: input.tenantId,
      kind: 'organizations',
      status: errors.length > 0 ? 'rejected' : 'applied',
      rowCount: rows.length,
      errorCount: errors.length,
      createdByUserId: input.actorUserId,
      createdAt: deps.runtime.nowIso(),
    };
    if (errors.length > 0) {
      await deps.directoryImportRepository.insert(record);
      return success({ record, errors });
    }
    const ids = new Map(existing.map((organization) => [organization.name, organization.id]));
    for (const row of rows) {
      if (ids.has(row.name)) continue;
      const organization = {
        id: deps.runtime.newId(),
        tenantId: input.tenantId,
        parentOrganizationId: row.parent === null ? null : (ids.get(row.parent) ?? null),
        name: row.name,
      };
      await deps.organizationRepository.insert(organization);
      ids.set(row.name, organization.id);
    }
    await deps.directoryImportRepository.insert(record);
    return success({ record, errors });
  };
