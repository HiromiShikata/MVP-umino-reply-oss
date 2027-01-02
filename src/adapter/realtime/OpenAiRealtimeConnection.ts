import { answerGroundingTool } from '../endpoint/phone/InquiryCallSession';

export const openAiRealtimeUrl = (input: { readonly baseUrl: string; readonly model: string }): string => {
  const base = input.baseUrl.replace(/^http/, 'ws').replace(/\/$/, '').replace(/\/v1$/, '');
  return `${base}/v1/realtime?model=${encodeURIComponent(input.model)}`;
};

export interface RealtimeSessionUpdateInput {
  readonly instructions: string;
  readonly claimedIndustries?: readonly string[];
}

export const buildRealtimeSessionUpdate = (input: RealtimeSessionUpdateInput): string =>
  JSON.stringify({
    type: 'session.update',
    session: {
      type: 'realtime',
      instructions: input.instructions,
      audio: {
        input: {
          format: { type: 'audio/pcmu' },
          transcription: { model: 'gpt-transcribe', languages: ['ja'] },
          turn_detection: { type: 'server_vad', create_response: false, interrupt_response: true },
        },
        output: { format: { type: 'audio/pcmu' } },
      },
      output_modalities: ['audio'],
      tools: [
        {
          type: 'function',
          name: answerGroundingTool,
          description:
            'Call before answering. Set isQuestion to false for a remark that is not a question. For a question, pass the id of the published document the answer is based on, or null.',
          parameters: {
            type: 'object',
            properties: {
              isQuestion: { type: 'boolean' },
              knowledgeDocumentId: { type: ['string', 'null'] },
            },
            required: ['isQuestion', 'knowledgeDocumentId'],
          },
        },
        ...(input.claimedIndustries && input.claimedIndustries.length > 0
          ? [
              {
                type: 'function',
                name: 'declare_industry',
                description: 'Declare the caller industry when asked.',
                parameters: {
                  type: 'object',
                  properties: { industryName: { type: 'string', enum: input.claimedIndustries } },
                  required: ['industryName'],
                },
              },
            ]
          : []),
      ],
    },
  });

export const knowledgeInstructions = (documents: readonly { id: string; title: string; body: string }[]): string =>
  [
    'You answer telephone inquiries for the company, in Japanese.',
    'Answer only from the published documents below. Before answering, call answer_grounding with the id of the document you use.',
    'If no document answers the question, call answer_grounding with null and say nothing else.',
    "If the caller's words are not a question, call answer_grounding with isQuestion false and say nothing.",
    ...documents.map((document) => `[id=${document.id}] ${document.title}\n${document.body}`),
  ].join('\n');

export const connectOpenAiRealtime = async (input: {
  readonly baseUrl: string;
  readonly model: string;
  readonly apiKey: string;
}): Promise<WebSocket> => {
  const url = openAiRealtimeUrl(input).replace(/^wss/, 'https').replace(/^ws/, 'http');
  const response = await fetch(url, {
    headers: { Upgrade: 'websocket', Authorization: `Bearer ${input.apiKey}` },
  });
  const socket = response.webSocket;
  if (response.status !== 101 || socket === null || socket === undefined) {
    throw new Error(`Realtime connection failed with status ${response.status}`);
  }
  socket.accept();
  return socket;
};

export interface OpenAiRealtimeConnectionOptions {
  readonly socket: WebSocket;
}

export class OpenAiRealtimeConnection {
  private readonly socket: WebSocket;
  constructor(options: OpenAiRealtimeConnectionOptions) {
    this.socket = options.socket;
  }
  send(event: string): void {
    this.socket.send(event);
  }
  onEvent(handler: (event: string) => void): void {
    this.socket.addEventListener('message', (event) => handler(String(event.data)));
  }
  close(): void {
    this.socket.close();
  }
}
