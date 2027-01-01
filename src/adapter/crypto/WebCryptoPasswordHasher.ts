import { constantTimeEquals } from '../../domain/policy/ConstantTimeEquals';
import {
  ABSENT_ACCOUNT_PASSWORD_HASH,
  type PasswordHasherPort,
} from '../../domain/usecase/adapter-interface/PasswordHasherPort';

export const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BITS = 256;

const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

const derive = async (password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    KEY_BITS,
  );
  return new Uint8Array(bits);
};

const equalBytes = (left: Uint8Array, right: Uint8Array): boolean => {
  if (left.length !== right.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
};

export const webCryptoPasswordHasher = (iterations: number = PBKDF2_ITERATIONS): PasswordHasherPort => ({
  async hash(password) {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const digest = await derive(password, salt, iterations);
    return `pbkdf2-sha256$${iterations}$${toBase64(salt)}$${toBase64(digest)}`;
  },
  async verify(password, passwordHash) {
    if (constantTimeEquals(passwordHash, ABSENT_ACCOUNT_PASSWORD_HASH)) {
      await derive(password, new Uint8Array(SALT_BYTES), iterations);
      return false;
    }
    const [scheme, storedIterationsText, saltText, digestText] = passwordHash.split('$');
    const storedIterations = Number(storedIterationsText);
    if (scheme !== 'pbkdf2-sha256' || !Number.isInteger(storedIterations) || !saltText || !digestText) {
      return false;
    }
    const digest = await derive(password, fromBase64(saltText), storedIterations);
    return equalBytes(digest, fromBase64(digestText));
  },
});
