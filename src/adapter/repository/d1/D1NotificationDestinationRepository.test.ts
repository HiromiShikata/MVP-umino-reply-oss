import { describe, expect, it } from 'vitest';
import { createFixtureDatabase, TENANT_OTHER, TENANT_SAMPLE_KOBO } from '../../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1NotificationDestinationRepository } from './D1NotificationDestinationRepository';

describe('d1NotificationDestinationRepository.findSecret', () => {
  it('returns a secret only when the destination belongs to the requested tenant', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO notification_destinations (id, tenant_id, kind, name, email_address, webhook_url_encrypted, webhook_url_tail, state, created_at)
      VALUES
        ('destination-sample', '${TENANT_SAMPLE_KOBO}', 'slack', 'Sample Slack', NULL, 'encrypted-sample', '...sample', 'active', '2026-12-28T00:00:00.000Z'),
        ('destination-other', '${TENANT_OTHER}', 'slack', 'Other Slack', NULL, 'encrypted-other', '...other', 'active', '2026-12-28T00:00:00.000Z');
    `);

    const repository = d1NotificationDestinationRepository(nodeSqliteClient(db));

    expect(
      await repository.findSecret({ tenantId: TENANT_SAMPLE_KOBO, destinationId: 'destination-sample' }),
    ).toBe('encrypted-sample');
    expect(
      await repository.findSecret({ tenantId: TENANT_SAMPLE_KOBO, destinationId: 'destination-other' }),
    ).toBeNull();
  });
});
