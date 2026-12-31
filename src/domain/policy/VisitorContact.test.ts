import { describe, expect, it } from 'vitest';
import { validateVisitorContact, validateVisitorQuestion } from './VisitorContact';

describe('validateVisitorQuestion', () => {
  it.each([
    { question: '  営業時間を教えてください。  ', expected: '営業時間を教えてください。' },
    { question: 'a', expected: 'a' },
  ])('accepts $question after trimming', ({ question, expected }) => {
    expect(validateVisitorQuestion(question)).toEqual({ ok: true, value: expected });
  });

  it.each([
    { question: '', reason: 'empty' },
    { question: '   ', reason: 'blank' },
    { question: 'a'.repeat(1001), reason: 'too long' },
  ])('refuses a $reason question', ({ question }) => {
    expect(validateVisitorQuestion(question).ok).toBe(false);
  });
});

describe('validateVisitorContact with one contact value', () => {
  it.each([
    {
      name: 'mail address is stored as the email',
      input: { name: null, contact: 'visitor@example.com' },
      expected: { name: null, email: 'visitor@example.com', phone: null },
    },
    {
      name: 'phone number is stored as the phone',
      input: { name: null, contact: '090-1234-5678' },
      expected: { name: null, email: null, phone: '090-1234-5678' },
    },
    {
      name: 'name stays optional next to a mail address',
      input: { name: '山田', contact: 'visitor@example.com' },
      expected: { name: '山田', email: 'visitor@example.com', phone: null },
    },
  ])('accepts: $name', ({ input, expected }) => {
    expect(validateVisitorContact(input)).toEqual({ ok: true, value: expected });
  });

  it.each([
    { name: 'text that is neither a mail address nor a phone number', input: { name: null, contact: 'abc' } },
    { name: 'blank contact with no name', input: { name: null, contact: '' } },
    { name: 'blank contact with a name', input: { name: '山田', contact: '' } },
    { name: 'name only, no contact', input: { name: '山田', contact: null } },
  ])('refuses: $name', ({ input }) => {
    expect(validateVisitorContact(input).ok).toBe(false);
  });
});
