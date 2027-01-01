import { constantTimeEquals } from '../../../domain/policy/ConstantTimeEquals';

export interface TwilioSignatureInput {
  readonly url: string;
  readonly params: Record<string, string>;
  readonly authToken: string;
}

export const computeTwilioSignature = async (input: TwilioSignatureInput): Promise<string> => {
  const canonical =
    input.url +
    Object.keys(input.params)
      .sort()
      .map((key) => key + input.params[key])
      .join('');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(input.authToken),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(canonical)));
  return btoa(String.fromCharCode(...signature));
};

export const verifyTwilioSignature = async (
  input: TwilioSignatureInput & { readonly signature: string | null },
): Promise<boolean> => {
  if (input.signature === null) return false;
  const expected = await computeTwilioSignature(input);
  return constantTimeEquals(expected, input.signature);
};
