import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';

const toHex = (buffer: ArrayBuffer): string =>
  [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
};

export const webCryptoRuntime = (now: () => Date = () => new Date()): RuntimePort => ({
  nowIso: () => now().toISOString(),
  newId: () => crypto.randomUUID(),
  newSecret: () => toBase64Url(crypto.getRandomValues(new Uint8Array(32))),
  hashSecret: async (secret) => toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))),
});
