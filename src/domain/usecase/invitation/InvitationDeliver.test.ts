import { describe, expect, it } from 'vitest';
import { SAMPLE_PRODUCT_NAME } from '../../policy/ProductName';
import type { MailMessage, MailPort } from '../adapter-interface/MailPort';
import { invitationSend } from './InvitationDeliver';

const recordingMail = (): { mail: MailPort; sent: MailMessage[] } => {
  const sent: MailMessage[] = [];
  return { mail: { send: async (message) => void sent.push(message) }, sent };
};

describe('invitationSend', () => {
  it.each([
    { name: 'a configured product name', productName: 'Example Reply', expected: 'Example Reply' },
    { name: 'no product name', productName: undefined, expected: SAMPLE_PRODUCT_NAME },
  ])('names $name in the invitation mail body', async ({ productName, expected }) => {
    const { mail, sent } = recordingMail();
    const result = await invitationSend({ mail, publicBaseUrl: 'https://reply.example.test', productName })({
      email: 'invitee@example.test',
      token: 'token-1',
    });
    expect(result.ok).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body.startsWith(`${expected} に招待されました。`)).toBe(true);
    expect(sent[0]?.body).toContain('https://reply.example.test/invitations/token-1');
  });
});
