import { type RefObject, useEffect } from 'react';

const GSI_SCRIPT = 'https://accounts.google.com/gsi/client';

type GoogleIdentity = {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
      renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
    };
  };
};

const loadGoogleScript = (): Promise<GoogleIdentity> =>
  new Promise((resolve, reject) => {
    const existing = (window as unknown as { google?: GoogleIdentity }).google;
    if (existing !== undefined) {
      resolve(existing);
      return;
    }
    const script = document.createElement('script');
    script.src = GSI_SCRIPT;
    script.async = true;
    script.onload = () => resolve((window as unknown as { google: GoogleIdentity }).google);
    script.onerror = () => reject(new Error('Google の読み込みに失敗しました。'));
    document.head.appendChild(script);
  });

export const useGoogleIdentityButton = (
  container: RefObject<HTMLDivElement | null>,
  clientId: string | null | undefined,
  onCredential: (idToken: string) => void,
) => {
  useEffect(() => {
    if (clientId === undefined || clientId === null) return undefined;
    let cancelled = false;
    void loadGoogleScript()
      .then((google) => {
        if (cancelled || container.current === null) return;
        google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => onCredential(response.credential),
        });
        google.accounts.id.renderButton(container.current, {
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          locale: 'ja',
          width: 320,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [clientId, onCredential, container]);
};
