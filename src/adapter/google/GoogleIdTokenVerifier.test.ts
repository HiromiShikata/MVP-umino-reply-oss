import { beforeAll, describe, expect, it } from 'vitest';
import { createGoogleIdTokenVerifier } from './GoogleIdTokenVerifier';

type Claims = { aud?: string; iss?: string; exp?: number; email?: string; email_verified?: boolean };
const encoder = new TextEncoder();
const base64Url = (bytes: ArrayBuffer | Uint8Array) =>
  Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString('base64url');
const jsonPart = (value: unknown) => base64Url(encoder.encode(JSON.stringify(value)));

const createToken = async (privateKey: CryptoKey, header: Record<string, unknown>, claims: Claims) => {
  const encodedHeader = jsonPart(header);
  const encodedClaims = jsonPart(claims);
  const input = `${encodedHeader}.${encodedClaims}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, encoder.encode(input));
  return `${input}.${base64Url(signature)}`;
};

describe('createGoogleIdTokenVerifier', () => {
  let keyPair: CryptoKeyPair;
  let otherKeyPair: CryptoKeyPair;
  let publicJwk: JsonWebKey;
  const generateKeyPair = async () =>
    (await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair;

  beforeAll(async () => {
    keyPair = await generateKeyPair();
    otherKeyPair = await generateKeyPair();
    publicJwk = {
      ...((await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey),
      kid: 'known',
    } as JsonWebKey;
  });

  it('returns the email only for valid RS256 claims', async () => {
    const token = await createToken(
      keyPair.privateKey,
      { alg: 'RS256', kid: 'known' },
      {
        aud: 'test-client',
        iss: 'https://accounts.google.com',
        exp: 101,
        email: 'owner@example.com',
        email_verified: true,
      },
    );
    const verifier = createGoogleIdTokenVerifier({
      clientId: 'test-client',
      issuers: ['https://accounts.google.com'],
      fetchJwks: async (): Promise<readonly JsonWebKey[]> => [publicJwk],
      nowSeconds: () => 100,
    });
    await expect(verifier.verify(token)).resolves.toEqual({ email: 'owner@example.com' });
  });

  it.each([
    [
      'signed by another key',
      {
        header: { alg: 'RS256', kid: 'known' },
        claims: {
          aud: 'test-client',
          iss: 'https://accounts.google.com',
          exp: 101,
          email: 'a@example.com',
          email_verified: true,
        },
      },
      'other',
    ],
    [
      'wrong audience',
      {
        header: { alg: 'RS256', kid: 'known' },
        claims: {
          aud: 'wrong',
          iss: 'https://accounts.google.com',
          exp: 101,
          email: 'a@example.com',
          email_verified: true,
        },
      },
      'known',
    ],
    [
      'wrong issuer',
      {
        header: { alg: 'RS256', kid: 'known' },
        claims: { aud: 'test-client', iss: 'wrong', exp: 101, email: 'a@example.com', email_verified: true },
      },
      'known',
    ],
    [
      'expired',
      {
        header: { alg: 'RS256', kid: 'known' },
        claims: {
          aud: 'test-client',
          iss: 'https://accounts.google.com',
          exp: 100,
          email: 'a@example.com',
          email_verified: true,
        },
      },
      'known',
    ],
    [
      'email not verified',
      {
        header: { alg: 'RS256', kid: 'known' },
        claims: {
          aud: 'test-client',
          iss: 'https://accounts.google.com',
          exp: 101,
          email: 'a@example.com',
          email_verified: false,
        },
      },
      'known',
    ],
    [
      'email_verified missing',
      {
        header: { alg: 'RS256', kid: 'known' },
        claims: { aud: 'test-client', iss: 'https://accounts.google.com', exp: 101, email: 'a@example.com' },
      },
      'known',
    ],
    [
      'unknown kid',
      {
        header: { alg: 'RS256', kid: 'unknown' },
        claims: {
          aud: 'test-client',
          iss: 'https://accounts.google.com',
          exp: 101,
          email: 'a@example.com',
          email_verified: true,
        },
      },
      'known',
    ],
    [
      'HS256 header',
      {
        header: { alg: 'HS256', kid: 'known' },
        claims: {
          aud: 'test-client',
          iss: 'https://accounts.google.com',
          exp: 101,
          email: 'a@example.com',
          email_verified: true,
        },
      },
      'known',
    ],
    [
      'none header',
      {
        header: { alg: 'none', kid: 'known' },
        claims: {
          aud: 'test-client',
          iss: 'https://accounts.google.com',
          exp: 101,
          email: 'a@example.com',
          email_verified: true,
        },
      },
      'known',
    ],
    [
      'missing email',
      {
        header: { alg: 'RS256', kid: 'known' },
        claims: { aud: 'test-client', iss: 'https://accounts.google.com', exp: 101, email_verified: true },
      },
      'known',
    ],
  ])('returns null for %s', async (_name, input, signer) => {
    const token = await createToken(
      signer === 'other' ? otherKeyPair.privateKey : keyPair.privateKey,
      input.header,
      input.claims,
    );
    const verifier = createGoogleIdTokenVerifier({
      clientId: 'test-client',
      issuers: ['https://accounts.google.com'],
      fetchJwks: async (): Promise<readonly JsonWebKey[]> => [publicJwk],
      nowSeconds: () => 100,
    });
    await expect(verifier.verify(token)).resolves.toBeNull();
  });

  it('returns null for malformed tokens', async () => {
    const verifier = createGoogleIdTokenVerifier({
      clientId: 'test-client',
      issuers: ['https://accounts.google.com'],
      fetchJwks: async () => [],
      nowSeconds: () => 100,
    });
    await expect(verifier.verify('not-a-token')).resolves.toBeNull();
  });
});
