import { describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './worker';

type MailOutboxRow = {
  id: string;
  to_address: string;
  subject: string;
  body: string;
  kind: string;
  created_at: string;
};

const createEnvironment = (mailOutbox: MailOutboxRow[]): Env => {
  const database = {
    prepare(sql: string) {
      return {
        bind(...parameters: unknown[]) {
          return {
            async all() {
              throw new Error('route query failed with private details');
            },
            async first() {
              throw new Error('route query failed with private details');
            },
            async run() {
              if (sql.includes('mail_outbox')) {
                const [id, toAddress, subject, body, kind, createdAt] = parameters;
                mailOutbox.push({
                  id: String(id),
                  to_address: String(toAddress),
                  subject: String(subject),
                  body: String(body),
                  kind: String(kind),
                  created_at: String(createdAt),
                });
              }
              return { success: true, meta: {} };
            },
          };
        },
      };
    },
  } as unknown as D1Database;
  return {
    DB: database,
    ASSETS: { fetch: vi.fn() } as unknown as Fetcher,
    RECORDINGS: {} as R2Bucket,
    INQUIRY_CALL_SESSION: {} as DurableObjectNamespace,
    TWILIO_AUTH_TOKEN: '',
    OPENAI_API_KEY: '',
    EMAIL: { send: async () => undefined },
    MAIL_FROM: 'noreply@reply.example.test',
    PUBLIC_BASE_URL: 'https://reply.example.test',
    INQUIRY_SERVICE_STATE: 'released',
    OPERATOR_ERROR_MAIL_TO: 'operator@example.test',
  } as Env;
};

describe('worker unexpected exception handling', () => {
  it('returns 500 and queues one sanitized operator error mail for an API exception', async () => {
    const mailOutbox: MailOutboxRow[] = [];

    const response = await worker.fetch(
      new Request('https://reply.example.test/api/v1/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'visitor@example.test', password: 'password' }),
      }),
      createEnvironment(mailOutbox),
    );

    expect(response.status).toBe(500);
    expect(mailOutbox).toHaveLength(1);
    expect(mailOutbox[0]).toMatchObject({ to_address: 'operator@example.test', kind: 'operatorError' });
    expect(mailOutbox[0]?.body).toContain('種類: unexpected exception');
    expect(mailOutbox[0]?.body).not.toContain('route query failed with private details');
  });

  it('does not queue an operator error mail for a deliberate client error response', async () => {
    const mailOutbox: MailOutboxRow[] = [];

    const response = await worker.fetch(
      new Request('https://reply.example.test/api/v1/unknown'),
      createEnvironment(mailOutbox),
    );

    expect(response.status).toBe(404);
    expect(mailOutbox).toEqual([]);
  });
});
