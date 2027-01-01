import { describe, expect, it } from 'vitest';
import type { AuditLog } from '../../entity/audit-log/AuditLog';
import type { Tenant } from '../../entity/tenant/Tenant';
import type { WebWidget, WebWidgetAcceptingState } from '../../entity/web-widget/WebWidget';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import type { WebWidgetRepository } from '../adapter-interface/repository/WebWidgetRepository';
import { webWidgetRead } from './WebWidgetRead';
import { webWidgetUpdate } from './WebWidgetUpdate';

const NOW = '2026-12-28T00:00:00.000Z';
const TENANT_ID = 'tenant-new';

const tenant: Tenant = { id: TENANT_ID, name: 'Acme Clinic', status: 'active', createdAt: NOW };

const actor: AuthenticatedActor = { userId: 'user-owner', tenantId: TENANT_ID, roleKind: 'owner', permissions: [] };

type WidgetInput = { readonly acceptingState: WebWidgetAcceptingState; readonly allowedOrigins: readonly string[] };

const tenantRepositoryWith = (tenants: readonly Tenant[]): TenantRepository => ({
  findById: async (tenantId) => tenants.find((candidate) => candidate.id === tenantId) ?? null,
  list: async () => [...tenants],
  updateStatus: async () => undefined,
  insert: async () => undefined,
  usageCounts: async () => ({ users: 0, organizations: 0, inquiries: 0, calls: 0, answerDocuments: 0 }),
  listUsageCounts: async () => new Map(),
});

const distinctIdRuntime = (): RuntimePort => {
  let counter = 0;
  return {
    nowIso: () => NOW,
    newId: () => {
      counter += 1;
      return `id-${counter}`;
    },
    newSecret: () => 'secret',
    hashSecret: async (secret) => `hash-${secret}`,
  };
};

const inMemoryWebWidgetRepository = () => {
  const widgets = new Map<string, WebWidget>();
  const repository: WebWidgetRepository = {
    findBySiteCode: async () => null,
    findById: async () => null,
    findByTenant: async (tenantId) => widgets.get(tenantId) ?? null,
    save: async (widget) => {
      widgets.set(widget.tenantId, widget);
    },
  };
  return { repository, widgets };
};

const inMemoryAuditLogRepository = () => {
  const logs: AuditLog[] = [];
  const repository: AuditLogRepository = {
    append: async (log) => {
      logs.push(log);
    },
    listByTenant: async (tenantId, _filter, limit, offset) =>
      logs
        .filter((log) => log.tenantId === tenantId)
        .slice(offset, offset + limit)
        .map((log) => ({ ...log, actorName: null, targetName: null })),
  };
  return { repository, logs };
};

const creationCases: ReadonlyArray<{
  readonly name: string;
  readonly input: WidgetInput;
  readonly later: WidgetInput;
}> = [
  {
    name: 'accepting with one allowed site',
    input: { acceptingState: 'accepting', allowedOrigins: ['https://sample-kobo.example'] },
    later: { acceptingState: 'paused', allowedOrigins: [] },
  },
  {
    name: 'paused with no allowed site',
    input: { acceptingState: 'paused', allowedOrigins: [] },
    later: { acceptingState: 'accepting', allowedOrigins: ['https://a.example', 'https://b.example'] },
  },
];

describe('webWidgetUpdate', () => {
  it('creates the widget row for a tenant with none, assigns a site code that a later save keeps, and audits each save', async () => {
    for (const testCase of creationCases) {
      const widgets = inMemoryWebWidgetRepository();
      const audit = inMemoryAuditLogRepository();
      const deps = {
        webWidgetRepository: widgets.repository,
        tenantRepository: tenantRepositoryWith([tenant]),
        organizationRepository: { listByTenant: async () => [] },
        auditLogRepository: audit.repository,
        runtime: distinctIdRuntime(),
      };
      const update = webWidgetUpdate(deps);

      const created = await update(actor, TENANT_ID, testCase.input);

      expect(created.ok, testCase.name).toBe(true);
      const siteCodeAtCreation = widgets.widgets.get(TENANT_ID)?.siteCode;
      expect(siteCodeAtCreation, testCase.name).toEqual(expect.any(String));
      expect(siteCodeAtCreation, testCase.name).not.toBe('');
      expect(widgets.widgets.get(TENANT_ID), testCase.name).toMatchObject({
        tenantId: TENANT_ID,
        acceptingState: testCase.input.acceptingState,
        allowedOrigins: testCase.input.allowedOrigins,
      });

      const laterSave = await update(actor, TENANT_ID, testCase.later);

      expect(laterSave.ok, testCase.name).toBe(true);
      expect(widgets.widgets.get(TENANT_ID), testCase.name).toMatchObject({
        siteCode: siteCodeAtCreation,
        acceptingState: testCase.later.acceptingState,
        allowedOrigins: testCase.later.allowedOrigins,
      });
      const read = await webWidgetRead({
        webWidgetRepository: widgets.repository,
        tenantRepository: deps.tenantRepository,
      })(TENANT_ID);
      expect(read, testCase.name).toMatchObject({
        ok: true,
        value: { siteCode: siteCodeAtCreation, acceptingState: testCase.later.acceptingState },
      });
      expect(
        audit.logs.map((log) => log.action),
        testCase.name,
      ).toEqual(['web_widget.update', 'web_widget.update']);
    }
  });
});
