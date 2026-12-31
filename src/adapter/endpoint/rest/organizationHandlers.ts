import type {
  DirectoryImportListResponse,
  DirectoryImportResponse,
  DirectoryImportValidateRequest,
  OrganizationListResponse,
  OrganizationSummary,
  OrganizationWriteRequest,
} from '../../../contract/v1/dto';
import { directoryImportCsvSchema, organizationWriteSchema } from '../../../contract/v1/schemas';
import type { DirectoryImport } from '../../../domain/entity/directory-import/DirectoryImport';
import type { Organization } from '../../../domain/entity/organization/Organization';
import { auditLogAppend } from '../../../domain/usecase/audit-log/AuditLogAppend';
import { organizationCreate } from '../../../domain/usecase/organization/OrganizationCreate';
import { organizationDelete } from '../../../domain/usecase/organization/OrganizationDelete';
import { organizationListViewable } from '../../../domain/usecase/organization/OrganizationListViewable';
import { organizationUpdate } from '../../../domain/usecase/organization/OrganizationUpdate';
import { organizationImportApply } from '../../../domain/usecase/organization-import/OrganizationImportApply';
import { organizationImportList } from '../../../domain/usecase/organization-import/OrganizationImportList';
import { organizationImportValidate } from '../../../domain/usecase/organization-import/OrganizationImportValidate';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1DirectoryImportRepository } from '../../repository/d1/D1DirectoryImportRepository';
import { d1OrganizationRepository } from '../../repository/d1/D1OrganizationRepository';
import { d1UserViewableOrganizationRepository } from '../../repository/d1/D1UserViewableOrganizationRepository';
import { apiError, respondUseCaseError } from './errorResponse';
import { type HandlerDependencies, type HandlerMap, parseJson } from './handlerSupport';

const toOrganizationSummary = (organization: Organization, userCount: number): OrganizationSummary => ({
  id: organization.id,
  name: organization.name,
  parentOrganizationId: organization.parentOrganizationId,
  userCount,
});

const toImportResponse = (
  record: DirectoryImport,
  errors: DirectoryImportResponse['errors'],
): DirectoryImportResponse => ({
  importId: record.id,
  rowCount: record.rowCount,
  errorCount: record.errorCount,
  status: record.status,
  errors,
});

export const organizationHandlers = (deps: HandlerDependencies): HandlerMap => {
  const { sql, runtime } = deps;
  const organizationRepository = d1OrganizationRepository(sql);
  const userViewableOrganizationRepository = d1UserViewableOrganizationRepository(sql);
  const auditLogRepository = d1AuditLogRepository(sql);
  const directoryImportRepository = d1DirectoryImportRepository(sql);

  const userCountOf = async (tenantId: string, organizationId: string): Promise<number> =>
    (await organizationRepository.memberCountsByTenant(tenantId)).get(organizationId) ?? 0;

  return {
    'organization.list': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const organizations = await organizationListViewable({
        organizationRepository,
        userViewableOrganizationRepository,
      })(session.actor);
      const memberCounts = await organizationRepository.memberCountsByTenant(c.req.param('tenantId') ?? '');
      const summaries = organizations.map((organization) =>
        toOrganizationSummary(organization, memberCounts.get(organization.id) ?? 0),
      );
      const response: OrganizationListResponse = { organizations: summaries };
      return c.json(response, 200);
    },
    'organization.create': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, organizationWriteSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: OrganizationWriteRequest = body.value;
      const result = await organizationCreate({ organizationRepository, auditLogRepository, runtime })({
        actorUserId: session.user.id,
        tenantId: c.req.param('tenantId') ?? '',
        name: input.name,
        parentOrganizationId: input.parentOrganizationId,
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(
        toOrganizationSummary(result.value, await userCountOf(result.value.tenantId, result.value.id)),
        201,
      );
    },
    'organization.update': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, organizationWriteSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: OrganizationWriteRequest = body.value;
      const result = await organizationUpdate({ organizationRepository, auditLogRepository, runtime })({
        actorUserId: session.user.id,
        tenantId: c.req.param('tenantId') ?? '',
        organizationId: c.req.param('organizationId') ?? '',
        name: input.name,
        parentOrganizationId: input.parentOrganizationId,
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.json(
        toOrganizationSummary(result.value, await userCountOf(result.value.tenantId, result.value.id)),
        200,
      );
    },
    'organization.delete': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const result = await organizationDelete({ organizationRepository, auditLogRepository, runtime })({
        actorUserId: session.user.id,
        tenantId: c.req.param('tenantId') ?? '',
        organizationId: c.req.param('organizationId') ?? '',
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      return c.body(null, 204);
    },
    'directoryImport.organizations.validate': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, directoryImportCsvSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: DirectoryImportValidateRequest = body.value;
      const tenantId = c.req.param('tenantId') ?? '';
      const result = await organizationImportValidate({
        organizationRepository,
        directoryImportRepository,
        runtime,
      })({ tenantId, actorUserId: session.user.id, csvText: input.csvText });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      await auditLogAppend({ auditLogRepository, runtime })({
        tenantId,
        actorUserId: session.user.id,
        action: 'directoryImport.organizations.validate',
        targetType: 'directoryImport',
        targetId: result.value.record.id,
        result: result.value.record.status === 'validated' ? 'success' : 'failure',
      });
      return c.json(
        {
          ...toImportResponse(result.value.record, result.value.errors),
          registeredRows: result.value.registeredRows,
        },
        200,
      );
    },
    'directoryImport.organizations.apply': async (c) => {
      const session = c.get('session');
      if (session === null) {
        return apiError(c, 'unauthenticated');
      }
      const body = await parseJson(c, directoryImportCsvSchema);
      if (!body.ok) {
        return body.response;
      }
      const input: DirectoryImportValidateRequest = body.value;
      const tenantId = c.req.param('tenantId') ?? '';
      const result = await organizationImportApply({ organizationRepository, directoryImportRepository, runtime })({
        tenantId,
        actorUserId: session.user.id,
        csvText: input.csvText,
      });
      if (!result.ok) {
        return respondUseCaseError(c, result.error);
      }
      await auditLogAppend({ auditLogRepository, runtime })({
        tenantId,
        actorUserId: session.user.id,
        action: 'directoryImport.organizations.apply',
        targetType: 'directoryImport',
        targetId: result.value.record.id,
        result: result.value.record.status === 'applied' ? 'success' : 'failure',
      });
      return c.json(toImportResponse(result.value.record, result.value.errors), 200);
    },
    'directoryImport.list': async (c) => {
      const tenantId = c.req.param('tenantId') ?? '';
      const records = await organizationImportList({ directoryImportRepository })(tenantId);
      const response: DirectoryImportListResponse = {
        imports: records.map((record) => ({
          importId: record.id,
          kind: record.kind,
          rowCount: record.rowCount,
          errorCount: record.errorCount,
          status: record.status,
          createdAt: record.createdAt,
        })),
      };
      return c.json(response, 200);
    },
  };
};
