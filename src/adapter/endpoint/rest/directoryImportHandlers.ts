import type { DirectoryImportUsersResponse } from '../../../contract/v1/dto';
import { directoryImportValidateSchema } from '../../../contract/v1/schemas';
import { auditLogAppend } from '../../../domain/usecase/audit-log/AuditLogAppend';
import { invitationDeliver } from '../../../domain/usecase/invitation/InvitationDeliver';
import { apiError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { buildRestDependencies, type RestHandler, type RestHandlerDependencies } from './restDependencies';

const directoryImportHandlersFor = (deps: RestHandlerDependencies): Record<string, RestHandler> => {
  const handler = async (c: Parameters<RestHandler>[0], apply: boolean): Promise<Response> => {
    const session = deps.requireSession(c);
    if (!session) return apiError(c, 'unauthenticated');
    const parsed = await deps.parseJson(c, directoryImportValidateSchema);
    if (!parsed.ok) return parsed.response;
    const tenantId = c.req.param('tenantId') ?? '';
    const lines = parsed.value.csvText.split(/\r?\n/);
    const rows: {
      lineNumber: number;
      result: 'valid' | 'registered' | 'invalid' | 'invited';
      email: string;
      displayName: string;
      roleName: string;
      organizationNames: string[];
      errors: string[];
    }[] = [];
    const headerValid = lines[0] === 'name,email,role,organizations';
    const seen = new Set<string>();
    const organizations = await deps.organizationRepository.listByTenant(tenantId);
    const roles = await deps.roleRepository.listByTenant(tenantId);
    const roleByName = new Map(roles.map((role) => [role.name, role]));
    for (let index = 1; index < lines.length; index += 1) {
      const cells = (lines[index] ?? '').split(',');
      if (cells.length === 1 && cells[0] === '') continue;
      const [displayName = '', rawEmail = '', roleName = '', rawOrganizations = ''] = cells;
      const email = rawEmail.trim().toLowerCase();
      const organizationNames = rawOrganizations
        .split(';')
        .map((value) => value.trim())
        .filter(Boolean);
      const errors: string[] = [];
      if (email === '') errors.push('メールアドレスなし');
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('メールアドレス不正');
      if (seen.has(email)) errors.push('メールアドレス重複');
      seen.add(email);
      const role = roleByName.get(roleName);
      if (!role) errors.push('ロールなし');
      else if (role.kind === 'owner' && session.user.roleKind !== 'owner') errors.push('権限外のロール');
      else if (
        !(await deps.roleRepository.listPermissions(role.id)).every((permission) =>
          session.permissions.includes(permission),
        )
      )
        errors.push('権限外のロール');
      const registered = await deps.userRepository.findByEmail(email);
      if (organizationNames.some((name) => !organizations.some((organization) => organization.name === name)))
        errors.push('組織なし');
      rows.push({
        lineNumber: index + 1,
        result: errors.length ? 'invalid' : registered ? 'registered' : 'valid',
        email,
        displayName,
        roleName,
        organizationNames,
        errors,
      });
    }
    if (!headerValid && rows.length === 0)
      rows.push({
        lineNumber: 1,
        result: 'invalid',
        email: '',
        displayName: '',
        roleName: '',
        organizationNames: [],
        errors: ['見出し不正'],
      });
    else if (!headerValid && rows[0]) {
      rows[0].result = 'invalid';
      rows[0].errors.push('見出し不正');
    }
    const hasInvalidRows = rows.some((row) => row.result === 'invalid');
    let invitedCount = 0;
    if (apply && !hasInvalidRows)
      for (const row of rows.filter((item) => item.result === 'valid')) {
        const role = roleByName.get(row.roleName);
        if (!role) continue;
        const delivered = await invitationDeliver({
          mail: deps.mail ?? null,
          runtime: deps.runtime,
          publicBaseUrl: deps.publicBaseUrl,
          productName: deps.productName,
        })({ tenantId, email: row.email, roleId: role.id, createdAt: deps.runtime.nowIso() });
        if (!delivered.ok) {
          row.result = 'invalid';
          row.errors.push('招待メールを送れませんでした');
          continue;
        }
        const invitation = delivered.value;
        await deps.invitationRepository.insert(invitation);
        await deps.invitationRepository.addOrganizations(
          invitation.id,
          organizations
            .filter((organization) => row.organizationNames.includes(organization.name))
            .map((organization) => organization.id),
        );
        row.result = 'invited';
        invitedCount += 1;
      }
    const rejected = apply && (hasInvalidRows || (rows.length > 0 && invitedCount === 0));
    const errorCount = rows.filter((row) => row.result === 'invalid').length;
    const importId = deps.runtime.newId();
    const createdAt = deps.runtime.nowIso();
    await deps.directoryImportRepository.insert({
      id: importId,
      tenantId,
      kind: 'users',
      status: rejected ? 'rejected' : apply ? 'applied' : 'validated',
      rowCount: headerValid ? rows.length : 0,
      errorCount,
      createdByUserId: session.user.id,
      createdAt,
    });
    await auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime })({
      tenantId,
      actorUserId: session.user.id,
      action: apply ? 'directoryImport.users.apply' : 'directoryImport.users.validate',
      targetType: 'directory_import',
      targetId: importId,
      result: 'success',
    });
    const response: DirectoryImportUsersResponse = {
      importId,
      rowCount: headerValid ? rows.length : 0,
      errorCount,
      status: rejected ? 'rejected' : apply ? 'applied' : 'validated',
      createdAt,
      rows,
    };
    return c.json(response, 200);
  };
  return {
    'directoryImport.users.validate': (c) => handler(c, false),
    'directoryImport.users.apply': (c) => handler(c, true),
  };
};

export const directoryImportHandlers = (base: HandlerDependencies): HandlerMap =>
  directoryImportHandlersFor(buildRestDependencies(base));
