import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFixtureApp,
  ORG_PRODUCTION,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_SAMPLE_KOBO,
  USER_STAFF,
} from '../../../src/adapter/endpoint/rest/testing/AppFixture';
import { CallDetailPage } from './index';

describe('call detail assignment', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the selected assignee through the handler and shows the saved value', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance)
      VALUES ('join-a-line', '${TENANT_SAMPLE_KOBO}', '+15550100001', '{}', '');
      INSERT INTO inquiries (id, tenant_id, organization_id, channel, phone_line_id, status, created_at)
      VALUES ('join-a-inquiry', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'join-a-line', 'answered', '2026-12-29T00:00:00.000Z');
      INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent)
      VALUES ('join-a-inquiry', 'join-a-inquiry', '2026-12-29T00:00:00.000Z', '2026-12-29T00:00:30.000Z', 1, 1);
    `);
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(new URL(String(input), 'http://localhost'), {
        ...init,
        headers: { ...(init?.headers ?? {}), cookie },
      });
      return app.fetch(request);
    });

    render(
      <MemoryRouter initialEntries={['/calls/join-a-inquiry']}>
        <Routes>
          <Route path="/calls/:inquiryId" element={<CallDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const assignee = await screen.findByLabelText('担当者');
    await waitFor(() => expect(assignee.querySelector(`option[value="${USER_STAFF}"]`)).not.toBeNull());
    fireEvent.change(assignee, { target: { value: USER_STAFF } });

    await waitFor(() =>
      expect(
        (
          db.prepare('SELECT assignee_user_id AS assigneeUserId FROM inquiries WHERE id = ?').get('join-a-inquiry') as {
            assigneeUserId: string;
          }
        ).assigneeUserId,
      ).toBe(USER_STAFF),
    );
    await waitFor(() => expect((screen.getByLabelText('担当者') as HTMLSelectElement).value).toBe(USER_STAFF));
  });
});
