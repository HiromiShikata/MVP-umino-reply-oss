import type {
  AnswerEngineEvent,
  AnswerEnginePort,
  AnswerEngineRequest,
  AnswerEngineUsage,
} from '../../domain/usecase/adapter-interface/AnswerEnginePort';
import { createAnswerJsonStreamParser } from './AnswerJsonStreamParser';
import {
  ANSWER_INSTRUCTIONS,
  ANSWER_RESPONSE_SCHEMA_NAME,
  answerInstructionsForCompany,
  answerResponseSchema,
} from './OpenAIResponsesAnswerSchema';
import { readServerSentEventData } from './ServerSentEvents';

export interface OpenAIResponsesOptions {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly model: string;
  readonly fetch?: typeof fetch;
}

const ESTIMATED_CHARACTERS_PER_TOKEN = 1.5;

export const openAIResponsesAnswerEngine = (options: OpenAIResponsesOptions): AnswerEnginePort => ({
  stream: (request) => streamAnswer(options, request),
});

async function* streamAnswer(
  options: OpenAIResponsesOptions,
  request: AnswerEngineRequest,
): AsyncGenerator<AnswerEngineEvent> {
  const send = options.fetch ?? fetch;
  const body = JSON.stringify(buildResponsesRequest(options.model, request));
  const response = await send(`${options.baseUrl.replace(/\/+$/, '')}/v1/responses`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${options.apiKey}`,
      'content-type': 'application/json',
      accept: 'text/event-stream',
    },
    body,
  });
  if (!response.ok || response.body === null) {
    throw new Error(`OpenAI Responses API returned HTTP ${response.status}`);
  }

  const parser = createAnswerJsonStreamParser();
  let reportedUsage: AnswerEngineUsage | null = null;
  for await (const data of readServerSentEventData(response.body)) {
    const event = JSON.parse(data) as ResponsesStreamEvent;
    if (event.type === 'response.output_text.delta') {
      yield* parser.push(event.delta ?? '');
    } else if (event.type === 'response.completed') {
      reportedUsage = toUsage(event.response?.usage);
    } else if (event.type === 'response.failed' || event.type === 'error') {
      throw new Error(`OpenAI Responses API stream failed: ${event.type}`);
    }
  }
  const remaining = parser.finish();
  yield* remaining.events;
  yield {
    kind: 'completed',
    usage: reportedUsage ?? estimatedUsage(body, parser.outputText()),
  };
}

export const buildResponsesRequest = (model: string, request: AnswerEngineRequest) => ({
  model,
  store: false,
  stream: true,
  instructions: request.companyName ? answerInstructionsForCompany(request.companyName) : ANSWER_INSTRUCTIONS,
  input: [
    {
      role: 'user',
      content: JSON.stringify({
        question: request.question,
        conversation: request.conversation,
        documents: request.documents,
      }),
    },
  ],
  text: {
    format: {
      type: 'json_schema',
      name: ANSWER_RESPONSE_SCHEMA_NAME,
      strict: true,
      schema: answerResponseSchema,
    },
  },
});

interface ResponsesStreamEvent {
  readonly type: string;
  readonly delta?: string;
  readonly response?: { readonly usage?: { readonly input_tokens?: number; readonly output_tokens?: number } };
}

const toUsage = (usage: { readonly input_tokens?: number; readonly output_tokens?: number } | undefined) =>
  usage?.input_tokens === undefined || usage.output_tokens === undefined
    ? null
    : { inputTokens: usage.input_tokens, outputTokens: usage.output_tokens };

const estimatedUsage = (requestBody: string, outputText: string): AnswerEngineUsage => ({
  inputTokens: Math.ceil(requestBody.length / ESTIMATED_CHARACTERS_PER_TOKEN),
  outputTokens: Math.ceil(outputText.length / ESTIMATED_CHARACTERS_PER_TOKEN),
});
