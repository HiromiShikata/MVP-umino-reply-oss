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

  it('loads the unreleased app and keeps the inquiry screen as not yet available', async () => {
    vi.stubGlobal('fetch', stubFetch('unreleased'));
    window.history.pushState({}, '', '/inquiries');
    render(<App />);
    expect(await screen.findByRole('heading', { name: '準備中' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /テナント/ })).toBeNull();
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
    expect(await screen.findByRole('heading', { name: '準備中' })).toBeTruthy();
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
    await waitFor(() => expect(screen.getByRole('heading', { name: '準備中' })).toBeTruthy());
  });

  it('shows caller company and industry navigation only when phone reception is released', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const path = String(input);
        if (path.includes('/service-release'))
          return Response.json({ inquiryServiceState: 'released', phoneReceptionState: 'released' });
        if (path.includes('/session'))
          return Response.json({ user: { ...user, permissions: ['KnowledgeManagement'] } });
        return Response.json({ industries: [], callerCompanies: [], knowledgeDocuments: [] });
      }),
    );
    window.history.pushState({}, '', '/caller-companies');
    render(<App />);
    expect(await screen.findByRole('link', { name: '会社と業種' })).toBeTruthy();

    cleanup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        if (String(input).includes('/service-release'))
          return Response.json({ inquiryServiceState: 'released', phoneReceptionState: 'unreleased' });
        if (String(input).includes('/session'))
          return Response.json({ user: { ...user, permissions: ['KnowledgeManagement'] } });
        return Response.json({});
      }),
    );
    window.history.pushState({}, '', '/caller-companies');
    render(<App />);
    await screen.findByRole('heading', { name: '準備中' });
    expect(screen.queryByRole('link', { name: '会社と業種' })).toBeNull();
  });

  it('renders the caller company and industry management screen with several phone numbers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const path = String(input);
        if (path.includes('/service-release'))
          return Response.json({ inquiryServiceState: 'released', phoneReceptionState: 'released' });
        if (path.includes('/session'))
          return Response.json({ user: { ...user, permissions: ['KnowledgeManagement'] } });
        if (path.includes('/caller-companies') && init?.method === 'POST')
          return Response.json({ id: 'company-a' }, { status: 201 });
        if (path.includes('/caller-companies'))
          return Response.json({
            callerCompanies: [
              {
                id: 'company-a',
                name: 'Blue Comet',
                industryId: 'industry-a',
                phoneNumbers: ['+81312340000', '+81312340001'],
              },
            ],
          });
        if (path.includes('/industries'))
          return Response.json({ industries: [{ id: 'industry-a', name: 'Fictional Retail' }] });
        return Response.json({});
      }),
    );
    window.history.pushState({}, '', '/caller-companies');
    render(<App />);
    expect(await screen.findByText('Blue Comet')).toBeTruthy();
    expect(await screen.findByText('+81312340000')).toBeTruthy();
    expect(await screen.findByText('+81312340001')).toBeTruthy();
    expect(await screen.findByText(/Fictional Retail/)).toBeTruthy();
    expect(await screen.findByRole('button', { name: '会社を追加' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: '編集' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: '削除' })).toBeTruthy();
  });
});
