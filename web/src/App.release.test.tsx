import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiSessionUser } from '../../src/contract/v1/dto';
import { App } from './App';

const user: ApiSessionUser = {
  id: 'user',
  email: 'user@example.test',
  displayName: '担当者',
  roleKind: 'custom',
  roleName: '担当者',
  tenantId: 'tenant',
  tenantName: 'テナント',
  permissions: ['InquiryHandling'],
};

const superAdmin: ApiSessionUser = {
  ...user,
  id: 'super-admin',
  roleKind: 'superAdmin',
  tenantId: null,
  tenantName: null,
  permissions: [],
};

const stubFetch = (state: 'released' | 'unreleased' | 'failed', sessionUser: ApiSessionUser = user) =>
  vi.fn(async (input: string | URL | Request) => {
    const path = String(input);
    if (path.includes('/service-release')) {
      return state === 'failed'
        ? new Response('failed', { status: 503 })
        : Response.json({ inquiryServiceState: state });
    }
    if (path.includes('/session')) return Response.json({ user: sessionUser });
    if (path.includes('/account')) return Response.json({ user: sessionUser });
    if (path.includes('/inquiries')) return Response.json({ inquiries: [], total: 0, limit: 50, offset: 0 });
    if (path.includes('/auth/config')) return Response.json({ googleClientId: null });
    return Response.json({});
  });

describe('application inquiry service release states', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('loads the released app and shows the inquiry feature', async () => {
    vi.stubGlobal('fetch', stubFetch('released'));
    window.history.pushState({}, '', '/inquiries');
    render(<App />);
    expect(screen.queryByRole('heading', { name: '問い合わせ' })).toBeNull();
    expect(await screen.findByRole('heading', { name: '問い合わせ' })).toBeTruthy();
  });

  it('shows the released navigation with the inquiry item on the account screen', async () => {
    vi.stubGlobal('fetch', stubFetch('released'));
    window.history.pushState({}, '', '/account');
    render(<App />);
    expect((await screen.findAllByRole('link', { name: '問い合わせ' })).length).toBeGreaterThan(0);
  });

  it.each([
    { path: '/inquiries' },
    { path: '/calls' },
    { path: '/knowledge' },
    { path: '/users' },
    { path: '/organizations' },
    { path: '/roles' },
    { path: '/audit-logs' },
    { path: '/settings/tenant' },
    { path: '/settings/bot' },
    { path: '/settings/web' },
    { path: '/settings/phone' },
    { path: '/inquiries/inquiry-1' },
    { path: '/users/user-1' },
    { path: '/roles/new' },
    { path: '/knowledge/new' },
  ])('sends $path to the account screen in the unreleased state', async ({ path }) => {
    vi.stubGlobal('fetch', stubFetch('unreleased'));
    window.history.pushState({}, '', path);
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'アカウント' })).toBeTruthy();
    expect(window.location.pathname).toBe('/account');
    expect(screen.queryByRole('heading', { name: '準備中' })).toBeNull();
    expect(screen.queryByText('この画面は次の工程で作ります。')).toBeNull();
  });

  it('shows no navigation items in the unreleased state', async () => {
    vi.stubGlobal('fetch', stubFetch('unreleased'));
    window.history.pushState({}, '', '/account');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'アカウント' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: '問い合わせ' })).toBeNull();
    expect(screen.queryByRole('link', { name: '通話' })).toBeNull();
    expect(screen.queryByRole('link', { name: '設定' })).toBeNull();
  });

  it('gates tenant administration and inquiry screens for a superAdmin by release state', async () => {
    vi.stubGlobal('fetch', stubFetch('released', superAdmin));
    window.history.pushState({}, '', '/account');
    render(<App />);
    expect((await screen.findAllByRole('link', { name: 'テナント' })).length).toBeGreaterThan(0);

    cleanup();
    vi.stubGlobal('fetch', stubFetch('unreleased', superAdmin));
    window.history.pushState({}, '', '/account');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'アカウント' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'テナント' })).toBeNull();

    cleanup();
    window.history.pushState({}, '', '/inquiries');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'アカウント' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'テナント画面' })).toBeNull();
  });

  it('shows an error and retry control when the release state cannot be read', async () => {
    const fetch = stubFetch('failed');
    vi.stubGlobal('fetch', fetch);
    window.history.pushState({}, '', '/inquiries');
    render(<App />);
    expect(await screen.findByRole('button', { name: /再試行/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: '問い合わせ' })).toBeNull();
    fetch.mockImplementation(stubFetch('unreleased'));
    screen.getByRole('button', { name: /再試行/ }).click();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'アカウント' })).toBeTruthy());
  });
});
