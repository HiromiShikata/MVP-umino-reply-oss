import type { GoogleIdTokenVerifier } from '../../domain/usecase/adapter-interface/GoogleIdTokenVerifier';

interface Options {
  readonly clientId: string;
  readonly issuers: readonly string[];
  readonly fetchJwks: () => Promise<readonly (JsonWebKey & { kid?: string })[]>;
  readonly nowSeconds: () => number;
}
const decodeBase64Url = (part: string): Uint8Array => {
  const base64 = part.replaceAll('-', '+').replaceAll('_', '/');
  const padding = (4 - (base64.length % 4)) % 4;
  return Uint8Array.from(atob(`${base64}${'='.repeat(padding)}`), (character) => character.charCodeAt(0));
};
const decode = (part: string): unknown => JSON.parse(new TextDecoder().decode(decodeBase64Url(part)));
export const createGoogleIdTokenVerifier = (options: Options): GoogleIdTokenVerifier => ({
  async verify(idToken) {
    try {
      const parts = idToken.split('.');
      if (parts.length !== 3) return null;
      const header = decode(parts[0] ?? '') as { alg?: string; kid?: string };
      const claims = decode(parts[1] ?? '') as {
        aud?: string;
        iss?: string;
        exp?: number;
        email?: string;
        email_verified?: boolean;
      };
      if (
        header.alg !== 'RS256' ||
        !header.kid ||
        claims.aud !== options.clientId ||
        !claims.iss ||
        !options.issuers.includes(claims.iss) ||
        typeof claims.exp !== 'number' ||
        claims.exp <= options.nowSeconds() ||
        !claims.email ||
        claims.email_verified !== true
      )
        return null;
      const jwks = await options.fetchJwks();
      const jwk = jwks.find((key) => key.kid === header.kid);
      if (!jwk) return null;
      const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, [
        'verify',
      ]);
      const verified = await crypto.subtle.verify(
        'RSASSA-PKCS1-v1_5',
        key,
        decodeBase64Url(parts[2] ?? ''),
        new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
      );
      return verified ? { email: claims.email } : null;
    } catch {
      return null;
    }
  },
});
