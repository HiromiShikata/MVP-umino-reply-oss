import { describe, expect, it } from 'vitest';
import type { AuditLog } from '../../entity/audit-log/AuditLog';
import type { BotProfile } from '../../entity/bot-profile/BotProfile';
import type { Tenant } from '../../entity/tenant/Tenant';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { BotProfileRepository } from '../adapter-interface/repository/BotProfileRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import { botProfileRead } from './BotProfileRead';
import { type BotProfileUpdateInput, botProfileUpdate } from './BotProfileUpdate';

const NOW = '2026-12-28T00:00:00.000Z';
const TENANT_ID = 'tenant-new';
const TENANT_NAME = 'Acme Clinic';

const tenant: Tenant = { id: TENANT_ID, name: TENANT_NAME, status: 'active', createdAt: NOW };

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

const inMemoryBotProfileRepository = () => {
  const profiles = new Map<string, BotProfile>();
  const repository: BotProfileRepository = {
    findByTenantId: async (tenantId) => profiles.get(tenantId) ?? null,
    findByTenant: async (tenantId) => profiles.get(tenantId) ?? null,
    save: async (profile) => {
      profiles.set(profile.tenantId, profile);
    },
  };
  return { repository, profiles };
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

const submittedInputs: ReadonlyArray<{ readonly name: string; readonly input: BotProfileUpdateInput }> = [
  {
    name: 'without an icon',
    input: {
      botName: 'Sample Bot',
      companyName: 'Stellar Dune Lab Ltd.',
      iconDataUrl: null,
      accentColor: '#112233',
      firstGreeting: 'Hello',
    },
  },
  {
    name: 'with an icon and an empty greeting',
    input: {
      botName: 'Front Desk',
      companyName: 'Acme Clinic Group',
      iconDataUrl: 'data:image/png;base64,AAAA',
      accentColor: '#AABBCC',
      firstGreeting: '',
    },
  },
];

describe('botProfileUpdate', () => {
  it('creates the profile row for a tenant with none, audits it once, and reads back the submitted values', async () => {
    for (const submitted of submittedInputs) {
      const profiles = inMemoryBotProfileRepository();
      const audit = inMemoryAuditLogRepository();
      const deps = {
        botProfileRepository: profiles.repository,
        tenantRepository: tenantRepositoryWith([tenant]),
        auditLogRepository: audit.repository,
        runtime: distinctIdRuntime(),
      };

      const result = await botProfileUpdate(deps)(actor, TENANT_ID, submitted.input);

      expect(result, submitted.name).toEqual({ ok: true, value: { tenantId: TENANT_ID, ...submitted.input } });
      expect(profiles.profiles.get(TENANT_ID), submitted.name).toEqual({ tenantId: TENANT_ID, ...submitted.input });
      const read = await botProfileRead({
        botProfileRepository: profiles.repository,
        tenantRepository: deps.tenantRepository,
      })(TENANT_ID);
      expect(read, submitted.name).toEqual({ ok: true, value: { tenantId: TENANT_ID, ...submitted.input } });
      expect(audit.logs, submitted.name).toHaveLength(1);
      expect(audit.logs[0]?.action, submitted.name).toBe('bot_profile.update');
    }
  });
});
