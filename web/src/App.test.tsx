import { cleanup, render, screen } from '@testing-library/react';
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

describe('application routing', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the login screen for an unknown route', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) =>
        String(input).includes('/service-release')
          ? Response.json({ inquiryServiceState: 'released' })
          : Response.json({ error: { code: 'unauthorized', message: '認証に失敗しました。' } }, { status: 401 }),
      ),
    );
    window.history.pushState({}, '', '/unknown');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Stellar Dune Reply' })).toBeTruthy();
  });

  it('shows the inquiry screen for the inquiry route', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation((input: string | URL | Request) =>
          Promise.resolve(
            String(input).includes('/service-release')
              ? Response.json({ inquiryServiceState: 'released' })
              : new Response(JSON.stringify({ user }), { status: 200 }),
          ),
        ),
    );
    window.history.pushState({}, '', '/inquiries');
    render(<App />);
    expect(await screen.findByRole('heading', { name: '問い合わせ' })).toBeTruthy();
  });

  it('shows the call list on the calls route', async () => {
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
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) =>
        Response.json(
          String(input).includes('/service-release')
            ? { inquiryServiceState: 'released' }
            : String(input).includes('/calls')
              ? { calls: [] }
              : { user },
        ),
      ),
    );
    window.history.pushState({}, '', '/calls');
    render(<App />);
    expect(await screen.findByRole('heading', { name: '通話' })).toBeTruthy();
  });
});
