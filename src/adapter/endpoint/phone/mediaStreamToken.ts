const encoder = new TextEncoder();
export const TWILIO_MEDIA_PATH = '/api/phone/twilio/media';

export const mediaStreamPath = (inquiryId: string, token: string): string =>
  `${TWILIO_MEDIA_PATH}/${encodeURIComponent(inquiryId)}/${encodeURIComponent(token)}`;

export const parseMediaStreamPath = (pathname: string): { inquiryId: string; token: string } | null => {
  const match = new RegExp(`^${TWILIO_MEDIA_PATH}/([^/]+)/([^/]+)$`).exec(pathname);
  if (match === null || match[1] === undefined || match[2] === undefined) return null;
  return { inquiryId: decodeURIComponent(match[1]), token: decodeURIComponent(match[2]) };
};

const hmacHex = async (secret: string, message: string): Promise<string> => {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

export const mediaStreamToken = (authToken: string, inquiryId: string): Promise<string> =>
  hmacHex(authToken, `media-stream:${inquiryId}`);

export const verifyMediaStreamToken = async (authToken: string, inquiryId: string, token: string): Promise<boolean> => {
  const expected = await mediaStreamToken(authToken, inquiryId);
  if (expected.length !== token.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ token.charCodeAt(index);
  }
  return difference === 0;
};
