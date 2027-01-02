import { describe, expect, it } from 'vitest';
import { emptyReceptionIntakeAnswers, nextReceptionIntakeItem, type ReceptionIntakeAnswers } from './ReceptionIntake';

const answered = (items: Partial<ReceptionIntakeAnswers>): ReceptionIntakeAnswers => ({
  ...emptyReceptionIntakeAnswers,
  ...items,
});

describe('nextReceptionIntakeItem', () => {
  const cases: ReadonlyArray<{ name: string; answers: ReceptionIntakeAnswers; expected: string | null }> = [
    { name: 'nothing answered asks the purpose first', answers: emptyReceptionIntakeAnswers, expected: 'purpose' },
    {
      name: 'skips items already answered',
      answers: answered({ purpose: 'quote', companyName: 'Sample Company' }),
      expected: 'personName',
    },
    {
      name: 'asks the callback number last',
      answers: answered({ purpose: 'quote', companyName: 'Sample Company', personName: 'Sample Person' }),
      expected: 'callbackPhoneNumber',
    },
    {
      name: 'returns null when every item is answered',
      answers: answered({
        purpose: 'quote',
        companyName: 'Sample Company',
        personName: 'Sample Person',
        callbackPhoneNumber: '0312345678',
      }),
      expected: null,
    },
  ];
  it.each(cases)('$name', ({ answers, expected }) => {
    expect(nextReceptionIntakeItem(answers)).toBe(expected);
  });
});
