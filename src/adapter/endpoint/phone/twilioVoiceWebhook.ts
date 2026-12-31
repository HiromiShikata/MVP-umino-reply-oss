import { verifyTwilioSignature } from '../../telephony/twilio/TwilioRequestSignature';

export interface TwilioVoiceWebhookInput {
  readonly url: string;
  readonly params: Record<string, string>;
  readonly signature: string | null;
  readonly authToken: string;
  readonly startCall: (params: Record<string, string>) => Promise<string | null>;
}

export interface TwilioWebhookResponse {
  readonly status: number;
  readonly contentType: string;
  readonly body: string;
}

export const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const handleTwilioVoiceWebhook = async (input: TwilioVoiceWebhookInput): Promise<TwilioWebhookResponse> => {
  const valid = await verifyTwilioSignature({
    url: input.url,
    params: input.params,
    signature: input.signature,
    authToken: input.authToken,
  });
  if (!valid) return { status: 403, contentType: 'text/xml', body: '<Response></Response>' };
  const streamUrl = await input.startCall(input.params);
  if (streamUrl === null) return { status: 200, contentType: 'text/xml', body: '<Response><Reject/></Response>' };
  return {
    status: 200,
    contentType: 'text/xml',
    body: `<Response><Connect><Stream url="${escapeXml(streamUrl)}" /></Connect></Response>`,
  };
};
