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
