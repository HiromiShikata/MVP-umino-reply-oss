import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

const assignmentPath = `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/phone-number-assignment`;
const assignedAt = '2027-01-01T00:00:00.000Z';

const insertAssignment = (db: { exec: (sql: string) => void }) => {
  db.exec(`
    INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination)
    VALUES ('phone-assignment-sample', '${TENANT_SAMPLE_KOBO}', '+815000000001', '{}', '', NULL);
    INSERT INTO phone_number_assignments
      (id, tenant_id, phone_number, phone_line_id, consent_user_id, consented_at, consent_text_version, assigned_at, released_at)
    VALUES
      ('assignment-sample', '${TENANT_SAMPLE_KOBO}', '+815000000001', 'phone-assignment-sample', 'user-owner', '${assignedAt}', 'v1', '${assignedAt}', NULL);
  `);
};

describe('tenant phone number assignment handler', () => {
  it('returns a null assignment when the phone-number-pool flag is off', async () => {
    const { app, db } = await createFixtureApp();
    insertAssignment(db);
    const response = await app.request(assignmentPath, {
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ assignment: null });
  });

  it('returns the active assignment without exposing consent or user fields', async () => {
    const { app, db } = await createFixtureApp({ phoneNumberPoolEnabled: true });
    insertAssignment(db);
    const response = await app.request(assignmentPath, {
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(['assignment']);
    expect(body.assignment).toEqual({ phoneNumber: '+815000000001', assignedAt });
    expect(Object.keys(body.assignment as object)).toEqual(['phoneNumber', 'assignedAt']);
  });

  it('returns a null assignment when the tenant has no active assignment', async () => {
    const { app } = await createFixtureApp({ phoneNumberPoolEnabled: true });
    const response = await app.request(assignmentPath, {
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ assignment: null });
  });

  it('keeps phone settings authorization when the phone-number-pool flag is off', async () => {
    const { app, db } = await createFixtureApp();
    insertAssignment(db);
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);

    const settingsResponse = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/settings/phone`, {
      headers: { cookie },
    });
    const assignmentResponse = await app.request(assignmentPath, { headers: { cookie } });

    expect(settingsResponse.status).toBe(403);
    expect(assignmentResponse.status).toBe(settingsResponse.status);
  });

  it("uses the phone settings endpoint's authorization for callers without access", async () => {
    const { app, db } = await createFixtureApp({ phoneNumberPoolEnabled: true });
    insertAssignment(db);
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);

    const settingsResponse = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/settings/phone`, {
      headers: { cookie },
    });
    const assignmentResponse = await app.request(assignmentPath, { headers: { cookie } });

    expect(settingsResponse.status).toBe(403);
    expect(assignmentResponse.status).toBe(settingsResponse.status);
  });
});
