import { describe, expect, it } from 'vitest';
import { type AnswerableDocument, type CallerAnswerScopeInput, selectAnswerableDocuments } from './CallerAnswerScope';
import type { E164PhoneNumber } from './PhoneNumberE164';

const TENANT = 'tenant-sample';
const OTHER_TENANT = 'tenant-other';
const CALLER_PHONE = '+81312345678' as E164PhoneNumber;
const UNREGISTERED_PHONE = '+81399999999' as E164PhoneNumber;

const everyone: AnswerableDocument = {
  id: 'doc-everyone',
  tenantId: TENANT,
  title: '公開',
  body: 'everyone',
  audience: { kind: 'everyone' },
};
const limitedToCompany: AnswerableDocument = {
  id: 'doc-company',
  tenantId: TENANT,
  title: '会社限定',
  body: 'company',
  audience: { kind: 'caller_companies', callerCompanyIds: ['company-a'] },
};
const limitedToIndustry: AnswerableDocument = {
  id: 'doc-industry',
  tenantId: TENANT,
  title: '業種限定',
  body: 'industry',
  audience: { kind: 'industries', industryIds: ['industry-x'], answersToClaimedIndustry: false },
};
const limitedClaimedIndustry: AnswerableDocument = {
  id: 'doc-claimed',
  tenantId: TENANT,
  title: '名乗った業種',
  body: 'claimed',
  audience: { kind: 'industries', industryIds: ['industry-y'], answersToClaimedIndustry: true },
};
const limitedRegisteredIndustry: AnswerableDocument = {
  id: 'doc-registered-industry',
  tenantId: TENANT,
  title: '登録業種限定',
  body: 'registered-industry',
  audience: { kind: 'industries', industryIds: ['industry-x'], answersToClaimedIndustry: true },
};
const otherTenantEveryone: AnswerableDocument = {
  ...everyone,
  id: 'doc-other-tenant',
  tenantId: OTHER_TENANT,
};

const baseInput: CallerAnswerScopeInput = {
  tenantId: TENANT,
  callerPhoneNumber: CALLER_PHONE,
  claimedIndustryId: null,
  registeredCallerPhoneNumbers: [
    { tenantId: TENANT, callerCompanyId: 'company-a', industryId: 'industry-x', phoneNumber: CALLER_PHONE },
  ],
  documents: [everyone, limitedToCompany, limitedToIndustry, limitedClaimedIndustry, otherTenantEveryone],
};

const idsOf = (input: CallerAnswerScopeInput): string[] => selectAnswerableDocuments(input).map((d) => d.id);

describe('selectAnswerableDocuments', () => {
  it.each([
    [
      'registered number matches the company and industry',
      { ...baseInput },
      ['doc-everyone', 'doc-company', 'doc-industry'],
    ],
    ['withheld number gets only everyone documents', { ...baseInput, callerPhoneNumber: null }, ['doc-everyone']],
    [
      'unregistered number gets only everyone documents',
      { ...baseInput, callerPhoneNumber: UNREGISTERED_PHONE },
      ['doc-everyone'],
    ],
    [
      'claimed industry alone does not open limited documents when the opt-in is off',
      { ...baseInput, callerPhoneNumber: UNREGISTERED_PHONE, claimedIndustryId: 'industry-x' },
      ['doc-everyone'],
    ],
    [
      'claimed industry opens an opted-in industry document even when the number is unregistered',
      { ...baseInput, callerPhoneNumber: UNREGISTERED_PHONE, claimedIndustryId: 'industry-y' },
      ['doc-everyone', 'doc-claimed'],
    ],
    [
      'registered company industry remains answerable after claiming a different industry',
      {
        ...baseInput,
        claimedIndustryId: 'industry-y',
        documents: [...baseInput.documents, limitedRegisteredIndustry],
      },
      ['doc-everyone', 'doc-company', 'doc-industry', 'doc-claimed', 'doc-registered-industry'],
    ],
    [
      'company-limited documents stay unaffected by claimed industry',
      { ...baseInput, claimedIndustryId: 'industry-y', documents: [everyone, limitedToCompany] },
      ['doc-everyone', 'doc-company'],
    ],
    [
      'claimed industry does not open a document whose flag is off',
      {
        ...baseInput,
        callerPhoneNumber: null,
        claimedIndustryId: 'industry-x',
      },
      ['doc-everyone'],
    ],
    [
      'company with no industry is limited to company-specific documents',
      {
        ...baseInput,
        registeredCallerPhoneNumbers: [
          { tenantId: TENANT, callerCompanyId: 'company-b', industryId: null, phoneNumber: CALLER_PHONE },
        ],
      },
      ['doc-everyone'],
    ],
    [
      'documents of another tenant are never returned',
      { ...baseInput, tenantId: TENANT, registeredCallerPhoneNumbers: [] },
      ['doc-everyone'],
    ],
    [
      'a registration in another tenant does not match',
      {
        ...baseInput,
        registeredCallerPhoneNumbers: [
          { tenantId: OTHER_TENANT, callerCompanyId: 'company-a', industryId: 'industry-x', phoneNumber: CALLER_PHONE },
        ],
      },
      ['doc-everyone'],
    ],
  ])('%s', (_label, input, expected) => {
    expect(idsOf(input)).toEqual(expected);
  });

  it('never uses a company name; only phone number and industry are inputs', () => {
    const result = selectAnswerableDocuments({ ...baseInput, callerPhoneNumber: null, claimedIndustryId: null });
    expect(result.map((d) => d.body)).toEqual(['everyone']);
  });
});
