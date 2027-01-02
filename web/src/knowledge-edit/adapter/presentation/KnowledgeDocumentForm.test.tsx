import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CallerCompanySummary } from '../../../../../src/contract/v1/dto';
import { KnowledgeDocumentForm } from './KnowledgeDocumentForm';

const company: CallerCompanySummary = {
  id: 'company-a',
  name: '株式会社星砂ラボ',
  industryId: null,
  phoneNumbers: [],
  updatedAt: '2027-01-02T00:00:00.000Z',
};

describe('KnowledgeDocumentForm', () => {
  it('places company choices between the company and industry audience options', () => {
    render(
      <KnowledgeDocumentForm
        draft={{
          title: '',
          body: '',
          sourceUrl: '',
          organizationId: null,
          answerAudience: { kind: 'caller_companies', callerCompanyIds: [] },
        }}
        onDraftChange={() => undefined}
        organizations={[]}
        isNew
        published={false}
        saving={false}
        message={null}
        onSave={() => undefined}
        onPublishedChange={() => undefined}
        companies={[company]}
        phoneReceptionReleased
      />,
    );

    const companyAudience = screen.getByRole('radio', { name: '会社を選ぶ' });
    const companyChoice = screen.getByRole('checkbox', { name: company.name });
    const industryAudience = screen.getByRole('radio', { name: '業種を選ぶ' });

    expect(companyAudience.compareDocumentPosition(companyChoice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(companyChoice.compareDocumentPosition(industryAudience) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
