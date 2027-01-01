import { createHmac } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const base = process.env.SIMULATOR_BASE_URL ?? 'http://localhost:8807';
const authToken = process.env.SIMULATOR_TWILIO_TOKEN ?? 'local-test-token';
const silence = Buffer.alloc(160, 0xff).toString('base64');
const utterance = (text) => Buffer.from(`UTT:${text}`, 'utf8').toString('base64');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const question = '準委任やSESの契約は受けてもらえますか';
export const scenarios = {
  'recording-consent': {
    line: '+15550100001',
    steps: [{ utt: 'はい' }, { utt: question, silence: 25 }, { utt: 'ありがとうございます', silence: 10 }],
  },
  'transcript-only': {
    line: '+15550100001',
    steps: [{ utt: 'いいえ' }, { utt: 'はい' }, { utt: question }],
  },
  'both-refused': {
    line: '+15550100001',
    steps: [{ utt: 'いいえ' }, { utt: 'いいえ' }, { utt: question, silence: 5 }],
  },
  'handoff-with-transcript': {
    line: '+15550100001',
    steps: [{ utt: 'いいえ' }, { utt: 'はい' }, { utt: '来月の打ち合わせ可能な日時を教えてください', silence: 5 }],
  },
  'recording-withdrawn': {
    line: '+15550100001',
    steps: [{ utt: 'はい' }, { utt: question, silence: 5 }, { dtmf: '9' }, { utt: 'ありがとうございます', silence: 5 }],
  },
  'outside-hours': {
    line: '+15550100002',
    steps: [{ utt: '090-1234-5678' }],
  },
  'no-published-answer': {
    line: '+15550100001',
    steps: [{ utt: 'はい' }, { utt: '来月の打ち合わせ可能な日時を教えてください', silence: 5 }],
  },
};

const twilioSignature = (url, params) => {
  const data =
    url +
    Object.keys(params)
      .sort()
      .map((key) => key + params[key])
      .join('');
  return createHmac('sha1', authToken).update(data, 'utf8').digest('base64');
};

export const placeCall = async (name, scenario) => {
  const url = `${base}/api/phone/twilio/voice`;
  const params = { CallSid: `CA-sim-${name}-${Date.now()}`, To: scenario.line, From: '+15550199999' };
  const webhook = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'X-Twilio-Signature': twilioSignature(url, params),
    },
    body: new URLSearchParams(params).toString(),
  });
  const twiml = await webhook.text();
  const match = /<Stream url="([^"]+)"/.exec(twiml);
  if (webhook.status !== 200 || match === null) return { name, webhookStatus: webhook.status, twiml };
  const streamUrl = match[1].replaceAll('&amp;', '&');
  const inquiryId = streamUrl.match(/\/media\/([^/]+)\/[^/]+$/)?.[1];
  const streamSid = `MZ-${name}`;
  const socket = new WebSocket(streamUrl);
  let outboundMedia = 0;
  let outboundClear = 0;
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data));
    if (message.event === 'media') outboundMedia += 1;
    if (message.event === 'clear') outboundClear += 1;
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', () => reject(new Error(`media stream failed for ${name}`)), { once: true });
  });
  socket.send(JSON.stringify({ event: 'connected', protocol: 'Call', version: '1.0.0' }));
  socket.send(
    JSON.stringify({
      event: 'start',
      sequenceNumber: '1',
      streamSid,
      start: {
        accountSid: 'AC-sim',
        streamSid,
        callSid: params.CallSid,
        customParameters: {},
        mediaFormat: { encoding: 'audio/x-mulaw', sampleRate: 8000, channels: 1 },
      },
    }),
  );
  await sleep(700);
  for (const step of scenario.steps) {
    if (step.dtmf !== undefined) {
      socket.send(JSON.stringify({ event: 'dtmf', streamSid, dtmf: { digit: step.dtmf } }));
      await sleep(3000);
      continue;
    }
    socket.send(
      JSON.stringify({ event: 'media', streamSid, media: { track: 'inbound', payload: utterance(step.utt) } }),
    );
    for (let frame = 0; frame < Math.max(step.silence ?? 0, 3); frame += 1) {
      socket.send(JSON.stringify({ event: 'media', streamSid, media: { track: 'inbound', payload: silence } }));
    }
    for (let frame = 0; frame < 150; frame += 1) {
      socket.send(JSON.stringify({ event: 'media', streamSid, media: { track: 'inbound', payload: silence } }));
      await sleep(20);
    }
  }
  socket.send(JSON.stringify({ event: 'stop', streamSid, stop: { accountSid: 'AC-sim', callSid: params.CallSid } }));
  await sleep(3000);
  socket.close();
  return { name, inquiryId, callSid: params.CallSid, webhookStatus: webhook.status, outboundMedia, outboundClear };
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const requested = process.argv.slice(2);
  const names = requested.length === 0 ? Object.keys(scenarios) : requested;
  const results = [];
  for (const name of names) {
    if (scenarios[name] === undefined) throw new Error(`unknown scenario ${name}`);
    results.push(await placeCall(name, scenarios[name]));
  }
  console.log(JSON.stringify(results, null, 2));
}
