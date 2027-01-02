import { describe, expect, it } from 'vitest';
import type {
  PhoneNumberAssignment,
  PhoneNumberAssignmentConsent,
} from '../../entity/phone-number-pool/PhoneNumberPool';
import { PHONE_NUMBER_COOLDOWN_DAYS } from '../../entity/phone-number-pool/PhoneNumberPool';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { PhoneNumberPoolRepository } from '../adapter-interface/repository/PhoneNumberPoolRepository';
import { phoneNumberReclaim } from './PhoneNumberReclaim';

const NOW = '2027-01-02T00:00:00.000Z';
const TENANT = 'tenant-a';
const ACTOR = 'user-owner';
const CONSENT: PhoneNumberAssignmentConsent = {
  consentUserId: ACTOR,
  consentedAt: '2026-06-01T00:00:00.000Z',
  consentTextVersion: 'v1',
};
const activeAssignment: PhoneNumberAssignment = {
  id: 'assignment-1',
  tenantId: TENANT,
  phoneNumber: '+810000000001',
  phoneLineId: 'line-1',
  consent: CONSENT,
  assignedAt: '2026-06-01T00:00:00.000Z',
  releasedAt: null,
  cooldownUntil: null,
};

const unexpected = (name: string) => (): never => {
  throw new Error(`${name} must not be called by this test`);
};

const setup = (releaseResult: PhoneNumberAssignment | null) => {
  const releaseCalls: { tenantId: string; releasedAtIso: string; cooldownUntilIso: string }[] = [];
  const audits: {
    tenantId: string | null;
    actorUserId: string | null;
    action: string;
    targetId: string | null;
    result: string;
  }[] = [];
  const pool: PhoneNumberPoolRepository = {
    findPoolNumber: unexpected('findPoolNumber'),
    registerPoolNumber: unexpected('registerPoolNumber'),
    listPool: unexpected('listPool'),
    findVacantCandidates: unexpected('findVacantCandidates'),
    countVacancies: unexpected('countVacancies'),
    findActiveAssignment: unexpected('findActiveAssignment'),
    claimNumber: unexpected('claimNumber'),
    releaseAssignment: async (tenantId, releasedAtIso, cooldownUntilIso) => {
      releaseCalls.push({ tenantId, releasedAtIso, cooldownUntilIso });
      return releaseResult;
    },
  };
  const auditLogRepository: Pick<AuditLogRepository, 'append'> = {
    append: async (log) => {
      audits.push({
        tenantId: log.tenantId,
        actorUserId: log.actorUserId,
        action: log.action,
        targetId: log.targetId,
        result: log.result,
      });
    },
  };
  const runtime: RuntimePort = {
    nowIso: () => NOW,
    newId: () => 'audit-id-1',
    newSecret: unexpected('newSecret'),
    hashSecret: unexpected('hashSecret'),
  };
  const reclaim = phoneNumberReclaim({ phoneNumberPoolRepository: pool, auditLogRepository, runtime });
  return { reclaim, releaseCalls, audits };
};

describe('phoneNumberReclaim', () => {
  it('releases the assignment with a cooldown of the configured days and writes a reclaim audit row', async () => {
    const t = setup({ ...activeAssignment, releasedAt: NOW, cooldownUntil: '2027-04-02T00:00:00.000Z' });

    const result = await t.reclaim(TENANT, ACTOR);

    const expectedCooldown = new Date(Date.parse(NOW) + PHONE_NUMBER_COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();
    expect(t.releaseCalls).toEqual([{ tenantId: TENANT, releasedAtIso: NOW, cooldownUntilIso: expectedCooldown }]);
    expect(result.ok && result.value.status).toBe('reclaimed');
    expect(t.audits).toEqual([
      {
        tenantId: TENANT,
        actorUserId: ACTOR,
        action: 'phone_number.reclaim',
        targetId: activeAssignment.id,
        result: 'success',
      },
    ]);
  });

  it('writes the reclaim audit row with no actor when reclaimed by the system', async () => {
    const t = setup({ ...activeAssignment, releasedAt: NOW, cooldownUntil: '2027-04-02T00:00:00.000Z' });

    await t.reclaim(TENANT, null);

    expect(t.audits.map((a) => a.actorUserId)).toEqual([null]);
  });

  it('reports not_assigned and writes no audit row when the tenant has no active number', async () => {
    const t = setup(null);

    const result = await t.reclaim(TENANT, ACTOR);

    expect(result).toEqual({ ok: true, value: { status: 'not_assigned' } });
    expect(t.audits).toEqual([]);
  });
});
