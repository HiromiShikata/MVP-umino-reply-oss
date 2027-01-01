import { describe, expect, it } from 'vitest';
import type { AuditLog } from '../../entity/audit-log/AuditLog';
import type { PhoneLine } from '../../entity/phone-line/PhoneLine';
import type { Tenant } from '../../entity/tenant/Tenant';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { PhoneLineRepository } from '../adapter-interface/repository/PhoneLineRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import { phoneLineRead } from './PhoneLineRead';
import { type PhoneLineUpdateInput, phoneLineUpdate } from './PhoneLineUpdate';

const NOW = '2026-12-28T00:00:00.000Z';
const TENANT_ID = 'tenant-new';

const tenant: Tenant = { id: TENANT_ID, name: 'Acme Clinic', status: 'active', createdAt: NOW };

const actor: AuthenticatedActor = { userId: 'user-owner', tenantId: TENANT_ID, roleKind: 'owner', permissions: [] };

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

const inMemoryPhoneLineRepository = () => {
  const lines = new Map<string, PhoneLine>();
  const repository: PhoneLineRepository = {
    findByTenant: async (tenantId) => lines.get(tenantId) ?? null,
    listByTenant: async (tenantId) => [...lines.values()].filter((line) => line.tenantId === tenantId),
    updateBusinessHoursByTenant: async (tenantId, businessHoursJson) => {
      for (const [lineId, line] of lines) {
        if (line.tenantId === tenantId) lines.set(lineId, { ...line, businessHoursJson });
      }
    },
    save: async (line) => {
      lines.set(line.tenantId, line);
    },
  };
  return { repository, lines };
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

const submittedInputs: ReadonlyArray<{ readonly name: string; readonly input: PhoneLineUpdateInput }> = [
  {
    name: 'without a handoff destination',
    input: {
      businessHoursJson: '{"start":"10:00","end":"18:00"}',
      outOfHoursGuidance: 'Please call again during business hours.',
      handoffDestination: null,
      greetingText: 'Hello, this is Acme Clinic.',
      recordingConsentText: 'This call is recorded.',
      transcriptConsentText: 'This call is transcribed.',
    },
  },
  {
    name: 'with a handoff destination and empty texts',
    input: {
      businessHoursJson: '{"start":"09:30","end":"21:00"}',
      outOfHoursGuidance: '',
      handoffDestination: '+81-3-0000-0000',
      greetingText: '',
      recordingConsentText: '',
      transcriptConsentText: '',
    },
  },
];

describe('phoneLineUpdate', () => {
  it('creates the line row for a tenant with none with a null phone number, audits it, and reads back the submitted values', async () => {
    for (const submitted of submittedInputs) {
      const lines = inMemoryPhoneLineRepository();
      const audit = inMemoryAuditLogRepository();
      const deps = {
        phoneLineRepository: lines.repository,
        tenantRepository: tenantRepositoryWith([tenant]),
        organizationRepository: { listByTenant: async () => [] },
        auditLogRepository: audit.repository,
        runtime: distinctIdRuntime(),
      };

      const result = await phoneLineUpdate(deps)(actor, TENANT_ID, submitted.input);

      expect(result, submitted.name).toMatchObject({
        ok: true,
        value: { tenantId: TENANT_ID, phoneNumber: null, ...submitted.input },
      });
      expect(lines.lines.get(TENANT_ID), submitted.name).toMatchObject({
        tenantId: TENANT_ID,
        phoneNumber: null,
        ...submitted.input,
      });
      const read = await phoneLineRead({
        phoneLineRepository: lines.repository,
        tenantRepository: deps.tenantRepository,
      })(TENANT_ID);
      expect(read, submitted.name).toMatchObject({
        ok: true,
        value: { phoneNumber: null, ...submitted.input },
      });
      expect(audit.logs, submitted.name).toHaveLength(1);
      expect(audit.logs[0]?.action, submitted.name).toBe('phone_line.update');
    }
  });
});
