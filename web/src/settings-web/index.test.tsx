import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSettingsPage } from './index';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('web settings page', () => {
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
        if (path.includes('/settings/web')) {
          return Promise.resolve(
            Response.json({ siteCode: 'tenant', allowedOrigins: [], acceptingState: 'paused', organizationId: null }),
          );
        }
        return Promise.resolve(Response.json({ error: { message: '組織を読み込めませんでした。' } }, { status: 500 }));
      }),
    );

    render(
      <MemoryRouter>
        <WebSettingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('組織を読み込めませんでした。');
    expect(screen.getByRole('button', { name: '再読み込み' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '保存' })).toBeNull();
  });
});
