import { describe, expect, it } from 'vitest';
import { buildRealtimeSessionUpdate, knowledgeInstructions, openAiRealtimeUrl } from './OpenAiRealtimeConnection';

describe('OpenAI realtime adapter', () => {
  it('builds the websocket URL with the realtime model', () => {
    expect(openAiRealtimeUrl({ baseUrl: 'https://api.openai.com', model: 'gpt-realtime-2.1' })).toBe(
      'wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1',
    );
  });

  it('builds the required PCMU audio session update with the answer_grounding tool', () => {
    const message = JSON.parse(buildRealtimeSessionUpdate({ instructions: 'answer only from published sources' }));
    expect(message.session).toEqual(
      expect.objectContaining({
        type: 'realtime',
        audio: {
          input: {
            format: { type: 'audio/pcmu' },
            transcription: { model: 'gpt-transcribe', languages: ['ja'] },
            turn_detection: { type: 'server_vad', create_response: false, interrupt_response: true },
          },
          output: { format: { type: 'audio/pcmu' } },
        },
        output_modalities: ['audio'],
      }),
    );
    expect(message.session).not.toHaveProperty('input_audio_format');
    expect(message.session).not.toHaveProperty('output_audio_format');
    expect(message.session.tools).toEqual([expect.objectContaining({ name: 'answer_grounding', type: 'function' })]);
  });

  it('puts each published document with its id into the instructions', () => {
    const instructions = knowledgeInstructions([{ id: 'kd-1', title: '営業電話', body: 'かかってきません。' }]);
    expect(instructions).toContain('[id=kd-1] 営業電話\nかかってきません。');
    expect(instructions).toContain('call answer_grounding');
  });
});
