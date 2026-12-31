import { render, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useGoogleIdentityButton } from './useGoogleIdentityButton';
import { useGoogleClientId, useGoogleCredential } from './useGoogleSignIn';

afterEach(() => vi.restoreAllMocks());
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const Probe = ({ configured }: { configured: boolean }) => {
  const clientId = useGoogleClientId();
  const credential = useGoogleCredential();
  const container = useRef<HTMLDivElement>(null);
  useGoogleIdentityButton(container, configured ? clientId : null, credential.signInWithCredential);
  return (
    <>
      <output>{clientId ?? 'none'}</output>
      <div ref={container} />
    </>
  );
};

describe('Google sign-in', () => {
  it('uses the configured client id and returned credential', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ googleClientId: 'client-id' }))
      .mockResolvedValueOnce(json({ user: {} }));
    vi.stubGlobal('fetch', fetchMock);
    let callback: ((response: { credential: string }) => void) | undefined;
    const google = {
      accounts: {
        id: {
          initialize: vi.fn((options) => {
            callback = options.callback;
          }),
          renderButton: vi.fn(),
        },
      },
    };
    vi.stubGlobal('google', google);
    render(<Probe configured />);
    await waitFor(() => expect(document.querySelector('output')?.textContent).toBe('client-id'));
    await waitFor(() => expect(google.accounts.id.initialize).toHaveBeenCalled());
    callback?.({ credential: 'token' });
    await waitFor(() =>
      expect(fetchMock.mock.calls.some((call) => String(call[0]).includes('/session/google'))).toBe(true),
    );
  });

  it('does not render a Google button when client id is absent', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ googleClientId: null }));
    vi.stubGlobal('fetch', fetchMock);
    const google = { accounts: { id: { initialize: vi.fn(), renderButton: vi.fn() } } };
    vi.stubGlobal('google', google);
    render(<Probe configured />);
    await waitFor(() => expect(document.querySelector('output')?.textContent).toBe('none'));
    expect(google.accounts.id.renderButton).not.toHaveBeenCalled();
  });
});
