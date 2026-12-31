import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_SAMPLE_KOBO,
} from '../../../src/adapter/endpoint/rest/testing/AppFixture';
import { AdminTenantDetail } from './adapter/presentation/AdminTenantDetail';
import type { TenantUsage } from './adapter/repository/useAdminTenantDetail';

describe('SuperAdmin tenant call duration', () => {
  it('returns the tenant call duration and renders it on the detail screen', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance)
      VALUES ('join-g-line', '${TENANT_SAMPLE_KOBO}', '+15550100002', '{}', '');
      INSERT INTO inquiries (id, tenant_id, channel, phone_line_id, status, created_at)
      VALUES ('join-g-one', '${TENANT_SAMPLE_KOBO}', 'phone', 'join-g-line', 'answered', '2026-12-29T00:00:00.000Z'),
        ('join-g-two', '${TENANT_SAMPLE_KOBO}', 'phone', 'join-g-line', 'answered', '2026-12-29T00:01:00.000Z');
      INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent)
      VALUES ('join-g-one', 'join-g-one', '2026-12-29T00:00:00.000Z', '2026-12-29T00:00:45.000Z', 1, 1),
        ('join-g-two', 'join-g-two', '2026-12-29T00:01:00.000Z', '2026-12-29T00:01:30.000Z', 1, 1);
    `);
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const response = await app.request(`/api/v1/admin/tenants/${TENANT_SAMPLE_KOBO}`, { headers: { cookie } });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      tenant: Parameters<typeof AdminTenantDetail>[0]['tenant'];
      aiUsage: Parameters<typeof AdminTenantDetail>[0]['aiUsage'];
      usage: TenantUsage & { callDurationSeconds: number };
    };
    expect(body.usage.callDurationSeconds).toBe(75);

    render(
      <MemoryRouter>
        <AdminTenantDetail
          tenant={body.tenant}
          usage={body.usage}
          aiUsage={body.aiUsage}
          message={null}
          onStatus={async () => {}}
          expiredOwnerInvitation={null}
          resendingOwnerInvitation={false}
          onResendOwnerInvitation={async () => {}}
          phoneNumbers={[]}
          onRegisterPhoneNumber={() => {}}
          onRemovePhoneNumber={() => {}}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('通話時間')).toBeTruthy();
    expect(screen.getByText('1分15秒')).toBeTruthy();
  });
});
