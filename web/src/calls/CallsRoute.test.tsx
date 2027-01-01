import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentSessionState } from '../shell/adapter/repository/useCurrentSession';

const session = vi.hoisted(() => ({ current: { kind: 'loading' } as CurrentSessionState }));

vi.mock('../shell/adapter/repository/useCurrentSession', () => ({
  useCurrentSession: () => session.current,
}));

import { CallsRoute } from './index';

describe('CallsRoute', () => {
  beforeEach(() => {
    session.current = { kind: 'loading' };
  });

  it('shows the loading text, not the no-tenant message, while the session is loading', () => {
    render(<CallsRoute />);

    expect(screen.getByText('読み込み中')).toBeTruthy();
    expect(screen.queryByText(/テナントに所属していない/)).toBeNull();
  });

  it('shows the no-tenant message for a signed-in user without a tenant', () => {
    session.current = {
      kind: 'signedIn',
      user: { tenantId: null } as unknown as Extract<CurrentSessionState, { kind: 'signedIn' }>['user'],
    };
    render(<CallsRoute />);

    expect(screen.getByText(/テナントに所属していない/)).toBeTruthy();
  });
});
