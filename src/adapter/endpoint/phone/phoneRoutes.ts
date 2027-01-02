import { d1InquiryCallRepository } from '../../repository/d1/D1InquiryCallRepository';
import { d1PhoneLineRepository } from '../../repository/d1/D1PhoneLineRepository';
import { d1SqlClient } from '../../repository/d1/D1SqlClient';
import {
  mediaStreamPath,
  mediaStreamToken,
  parseMediaStreamPath,
  TWILIO_MEDIA_PATH,
  verifyMediaStreamToken,
} from './mediaStreamToken';
import type { PhoneEnv } from './PhoneEnv';
import { handleTwilioVoiceWebhook } from './twilioVoiceWebhook';

export const TWILIO_VOICE_PATH = '/api/phone/twilio/voice';

const toWebSocketBase = (publicBaseUrl: string): string => publicBaseUrl.replace(/^http/, 'ws').replace(/\/$/, '');

const voiceResponse = (body: { status: number; contentType: string; body: string }): Response =>
  new Response(body.body, { status: body.status, headers: { 'content-type': body.contentType } });

export const handlePhoneRoute = async (request: Request, env: PhoneEnv): Promise<Response | null> => {
  const url = new URL(request.url);
  if (url.pathname === TWILIO_VOICE_PATH && request.method === 'POST') {
    if (!env.PUBLIC_BASE_URL) throw new Error('PUBLIC_BASE_URL is required');
    const params = Object.fromEntries(new URLSearchParams(await request.text()));
    const publicUrl = `${env.PUBLIC_BASE_URL.replace(/\/$/, '')}${TWILIO_VOICE_PATH}`;
    const sql = d1SqlClient(env.DB);
    const result = await handleTwilioVoiceWebhook({
      url: publicUrl,
      params,
      signature: request.headers.get('X-Twilio-Signature'),
      authToken: env.TWILIO_AUTH_TOKEN,
      startCall: async (callParams) => {
        const line = await d1PhoneLineRepository(sql).findByPhoneNumber(callParams.To ?? '');
        if (line === null) return null;
        const inquiryId = `inq-${crypto.randomUUID()}`;
        await d1InquiryCallRepository(sql).createInboundCall({
          inquiryId,
          tenantId: line.tenantId,
          organizationId: line.organizationId,
          phoneLineId: line.id,
          startedAt: new Date().toISOString(),
          callerPhoneNumber: callParams.From ?? null,
        });
        const token = await mediaStreamToken(env.TWILIO_AUTH_TOKEN, inquiryId);
        return `${toWebSocketBase(env.PUBLIC_BASE_URL)}${mediaStreamPath(inquiryId, token)}`;
      },
    });
    return voiceResponse(result);
  }
  if (url.pathname === TWILIO_MEDIA_PATH) {
    return new Response('invalid media stream path', { status: 404 });
  }
  const media = parseMediaStreamPath(url.pathname);
  if (media !== null) {
    const { inquiryId, token } = media;
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('WebSocket upgrade required', { status: 426 });
    if (!(await verifyMediaStreamToken(env.TWILIO_AUTH_TOKEN, inquiryId, token)))
      return new Response('forbidden', { status: 403 });
    const id = env.INQUIRY_CALL_SESSION.idFromName(inquiryId);
    return env.INQUIRY_CALL_SESSION.get(id).fetch(request);
  }
  return null;
};
