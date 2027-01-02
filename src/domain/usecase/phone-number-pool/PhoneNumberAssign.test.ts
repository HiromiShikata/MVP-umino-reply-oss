import { describe, expect, it } from 'vitest';
import type {
  PhoneNumberAssignment,
  PhoneNumberAssignmentConsent,
  PhoneNumberPoolEntry,
} from '../../entity/phone-number-pool/PhoneNumberPool';
import { PHONE_NUMBER_VACANCY_WARNING_THRESHOLD } from '../../entity/phone-number-pool/PhoneNumberPool';
import type { PhoneNumberVacancyNotifier } from '../adapter-interface/PhoneNumberVacancyNotifier';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { ClaimResult, PhoneNumberPoolRepository } from '../adapter-interface/repository/PhoneNumberPoolRepository';
import { CANDIDATES_PER_ATTEMPT, CLAIM_ATTEMPTS, phoneNumberAssign } from './PhoneNumberAssign';

const NOW = '2027-01-02T00:00:00.000Z';
const TENANT = 'tenant-a';
const CONSENT: PhoneNumberAssignmentConsent = {
  consentUserId: 'user-owner',
  consentedAt: NOW,
  consentTextVersion: 'v1',
};
const candidate = (phoneNumber: string): PhoneNumberPoolEntry => ({
  id: `pool-${phoneNumber}`,
  phoneNumber,
  providerNumberId: `provider-${phoneNumber}`,
  assignableFrom: '2026-01-01T00:00:00.000Z',
});
const existingAssignment: PhoneNumberAssignment = {
  id: 'assignment-existing',
  tenantId: TENANT,
  phoneNumber: '+810000000001',
  phoneLineId: 'line-existing',
  consent: CONSENT,
  assignedAt: '2026-06-01T00:00:00.000Z',
  releasedAt: null,
  cooldownUntil: null,
};

const unexpected = (name: string) => (): never => {
  throw new Error(`${name} must not be called by this test`);
};

interface PoolScript {
  // Returned in call order by findActiveAssignment; the last value repeats.
  readonly activeReads: readonly (PhoneNumberAssignment | null)[];
  readonly vacancies: number;
  readonly candidates: readonly PhoneNumberPoolEntry[];
  // Returned in call order by claimNumber; once exhausted, every claim is 'number_taken'.
  readonly claims: readonly ClaimResult[];
}

const fakeRuntime = (): RuntimePort => {
  let next = 0;
  return {
    nowIso: () => NOW,
    newId: () => {
      next += 1;
      return `id-${next}`;
    },
    newSecret: unexpected('newSecret'),
    hashSecret: unexpected('hashSecret'),
  };
};

const setup = (script: PoolScript) => {
  const claimedPhoneNumbers: string[] = [];
  let activeReadCount = 0;
  let claimCount = 0;
  const audits: { tenantId: string | null; actorUserId: string | null; action: string; targetId: string | null }[] = [];
  const lowVacancyNotices: number[] = [];
  let noVacancyCount = 0;

  const pool: PhoneNumberPoolRepository = {
    findPoolNumber: unexpected('findPoolNumber'),
    registerPoolNumber: unexpected('registerPoolNumber'),
    listPool: unexpected('listPool'),
    releaseAssignment: unexpected('releaseAssignment'),
    findActiveAssignment: async () => {
      const value = script.activeReads[Math.min(activeReadCount, script.activeReads.length - 1)] ?? null;
      activeReadCount += 1;
      return value;
    },
    countVacancies: async () => script.vacancies,
    findVacantCandidates: async () => [...script.candidates],
    claimNumber: async (assignment: PhoneNumberAssignment): Promise<ClaimResult> => {
      const result: ClaimResult = script.claims[claimCount] ?? 'number_taken';
      claimCount += 1;
      if (result === 'claimed') claimedPhoneNumbers.push(assignment.phoneNumber);
      return result;
    },
  };
  const auditLogRepository: Pick<AuditLogRepository, 'append'> = {
    append: async (log) => {
      audits.push({
        tenantId: log.tenantId,
        actorUserId: log.actorUserId,
        action: log.action,
        targetId: log.targetId,
      });
    },
  };
  const vacancyNotifier: PhoneNumberVacancyNotifier = {
    notifyNoVacancy: async () => {
      noVacancyCount += 1;
    },
    notifyLowVacancy: async (remaining) => {
      lowVacancyNotices.push(remaining);
    },
  };
  const assign = phoneNumberAssign({
    phoneNumberPoolRepository: pool,
    auditLogRepository,
    runtime: fakeRuntime(),
    vacancyNotifier,
  });
  return {
    assign,
    claimedPhoneNumbers,
    claimCount: () => claimCount,
    audits,
    lowVacancyNotices,
    noVacancyCount: () => noVacancyCount,
  };
};

describe('phoneNumberAssign', () => {
  it('refuses to assign without consent and touches nothing', async () => {
    const t = setup({
      activeReads: [null],
      vacancies: 2,
      candidates: [candidate('+810000000002')],
      claims: ['claimed'],
    });

    const result = await t.assign({ tenantId: TENANT, consent: null });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected failure');
    expect(result.error.code).toBe('invalid_input');
    expect(t.claimCount()).toBe(0);
    expect(t.audits).toEqual([]);
    expect(t.lowVacancyNotices).toEqual([]);
    expect(t.noVacancyCount()).toBe(0);
  });

  it('returns the existing assignment without claiming again', async () => {
    const t = setup({ activeReads: [existingAssignment], vacancies: 5, candidates: [], claims: [] });

    const result = await t.assign({ tenantId: TENANT, consent: CONSENT });

    expect(result).toEqual({ ok: true, value: { status: 'already_assigned', assignment: existingAssignment } });
    expect(t.claimCount()).toBe(0);
    expect(t.audits).toEqual([]);
  });

  it('reports no vacancy and notifies the operator when the pool is empty', async () => {
    const t = setup({ activeReads: [null], vacancies: 0, candidates: [], claims: [] });

    const result = await t.assign({ tenantId: TENANT, consent: CONSENT });

    expect(result).toEqual({ ok: true, value: { status: 'no_vacancy' } });
    expect(t.noVacancyCount()).toBe(1);
    expect(t.claimCount()).toBe(0);
  });

  it('skips a number taken by another company and assigns the next candidate', async () => {
    const t = setup({
      activeReads: [null],
      vacancies: 9,
      candidates: [candidate('+810000000003'), candidate('+810000000004')],
      claims: ['number_taken', 'claimed'],
    });

    const result = await t.assign({ tenantId: TENANT, consent: CONSENT });

    expect(result.ok && result.value.status === 'assigned' ? result.value.assignment.phoneNumber : null).toBe(
      '+810000000004',
    );
    expect(t.claimCount()).toBe(2);
    expect(t.claimedPhoneNumbers).toEqual(['+810000000004']);
  });

  it('gives up after the claim attempts are exhausted and notifies no vacancy', async () => {
    const candidates = Array.from({ length: CANDIDATES_PER_ATTEMPT }, (_, i) => candidate(`+8100000001${i}`));
    const t = setup({
      activeReads: [null],
      vacancies: 9,
      candidates,
      claims: Array.from({ length: CLAIM_ATTEMPTS * CANDIDATES_PER_ATTEMPT }, () => 'number_taken' as const),
    });

    const result = await t.assign({ tenantId: TENANT, consent: CONSENT });

    expect(result).toEqual({ ok: true, value: { status: 'no_vacancy' } });
    expect(t.claimCount()).toBe(CLAIM_ATTEMPTS * CANDIDATES_PER_ATTEMPT);
    expect(t.noVacancyCount()).toBe(1);
    expect(t.audits).toEqual([]);
  });

  it('returns the assignment the company already got when a concurrent claim wins', async () => {
    const t = setup({
      activeReads: [null, existingAssignment],
      vacancies: 9,
      candidates: [candidate('+810000000006')],
      claims: ['tenant_already_assigned'],
    });

    const result = await t.assign({ tenantId: TENANT, consent: CONSENT });

    expect(result).toEqual({ ok: true, value: { status: 'already_assigned', assignment: existingAssignment } });
    expect(t.audits).toEqual([]);
  });

  it('writes one assign audit row attributed to the consenting user on success', async () => {
    const t = setup({
      activeReads: [null],
      vacancies: 9,
      candidates: [candidate('+810000000007')],
      claims: ['claimed'],
    });

    await t.assign({ tenantId: TENANT, consent: CONSENT });

    // runtime ids: id-1 = assignment id, id-2 = phone line id, id-3 = audit row id
    expect(t.audits).toEqual([
      {
        tenantId: TENANT,
        actorUserId: CONSENT.consentUserId,
        action: 'phone_number.assign',
        targetId: 'id-1',
      },
    ]);
  });

  it.each([
    {
      name: 'crossing from 4 to 3 notifies low vacancy with the remaining count',
      vacancyBefore: PHONE_NUMBER_VACANCY_WARNING_THRESHOLD + 1,
      expectedNotices: [PHONE_NUMBER_VACANCY_WARNING_THRESHOLD],
    },
    {
      name: 'staying at the threshold does not notify again',
      vacancyBefore: PHONE_NUMBER_VACANCY_WARNING_THRESHOLD,
      expectedNotices: [],
    },
    {
      name: 'the last number does not notify low vacancy',
      vacancyBefore: 1,
      expectedNotices: [],
    },
  ])('$name', async ({ vacancyBefore, expectedNotices }) => {
    const t = setup({
      activeReads: [null],
      vacancies: vacancyBefore,
      candidates: [candidate('+810000000008')],
      claims: ['claimed'],
    });

    await t.assign({ tenantId: TENANT, consent: CONSENT });

    expect(t.lowVacancyNotices).toEqual(expectedNotices);
  });
});
