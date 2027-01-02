import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhoneSettingsPage } from './index';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('phone settings page', () => {
  it('shows the organization loading failure with reload instead of an editor', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: string | URL | Request) => {
        const path = String(input);
        if (path.endsWith('/session')) {
          return Promise.resolve(
            Response.json({ user: { id: 'user', tenantId: 'tenant', tenantName: 'テナント', roleKind: 'owner' } }),
          );
        }
        if (path.includes('/settings/phone')) {
          return Promise.resolve(
            Response.json({
              phoneNumbers: [],
              receptionStartTime: '09:00',
              receptionEndTime: '22:00',
              outOfHoursGuidance: '',
              handoffDestination: null,
              greetingText: '',
              recordingConsentText: '',
              transcriptConsentText: '',
              organizationId: null,
            }),
          );
        }
        return Promise.resolve(Response.json({ error: { message: '組織を読み込めませんでした。' } }, { status: 500 }));
      }),
    );

    render(
      <MemoryRouter>
        <PhoneSettingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('組織を読み込めませんでした。');
    expect(screen.getByRole('button', { name: '再読み込み' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '保存' })).toBeNull();
  });
});

const stubPhoneSettingsPageFetch = (assignmentResponse: Response) => {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string | URL | Request) => {
      const path = String(input);
      if (path.endsWith('/session')) {
        return Promise.resolve(
          Response.json({ user: { id: 'user', tenantId: 'tenant', tenantName: 'テナント', roleKind: 'owner' } }),
        );
      }
      if (path.includes('/settings/phone')) {
        return Promise.resolve(
          Response.json({
            phoneNumbers: [],
            receptionStartTime: '09:00',
            receptionEndTime: '22:00',
            outOfHoursGuidance: '',
            handoffDestination: null,
            greetingText: '',
            recordingConsentText: '',
            transcriptConsentText: '',
            organizationId: null,
          }),
        );
      }
      if (path.includes('/phone-number-assignment')) return Promise.resolve(assignmentResponse);
      if (path.includes('/organizations')) return Promise.resolve(Response.json({ organizations: [] }));
      return Promise.resolve(Response.json({ error: { message: 'unexpected request' } }, { status: 500 }));
    }),
  );
};

describe('phone number assignment section on the phone settings page', () => {
  it('shows the assigned transfer destination number', async () => {
    stubPhoneSettingsPageFetch(
      Response.json({ assignment: { phoneNumber: '+815000000001', assignedAt: '2027-01-01T00:00:00.000Z' } }),
    );

    render(
      <MemoryRouter>
        <PhoneSettingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /転送先の番号/ })).toBeInTheDocument();
    expect(screen.getByText('+815000000001')).toBeInTheDocument();
  });

  it('does not show the assignment section when there is no active assignment', async () => {
    stubPhoneSettingsPageFetch(Response.json({ assignment: null }));

    render(
      <MemoryRouter>
        <PhoneSettingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('button', { name: '保存' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /転送先の番号/ })).toBeNull();
  });

  it('keeps the rest of the page when the assignment endpoint is absent', async () => {
    stubPhoneSettingsPageFetch(
      Response.json({ error: { code: 'not_found', message: '見つかりません。' } }, { status: 404 }),
    );

    render(
      <MemoryRouter>
        <PhoneSettingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('button', { name: '保存' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /転送先の番号/ })).toBeNull();
  });

  it('shows an assignment loading error while keeping the phone settings page visible', async () => {
    stubPhoneSettingsPageFetch(
      Response.json(
        { error: { code: 'unexpected', message: '転送先の番号を読み込めませんでした。' } },
        { status: 500 },
      ),
    );

    render(
      <MemoryRouter>
        <PhoneSettingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('転送先の番号を読み込めませんでした。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存' })).toBeInTheDocument();
  });
});
