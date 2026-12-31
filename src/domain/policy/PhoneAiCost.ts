export interface RealtimeUsage {
  readonly input_token_details?: {
    readonly text_tokens?: number;
    readonly audio_tokens?: number;
    readonly cached_tokens?: number;
    readonly cached_tokens_details?: { readonly text_tokens?: number; readonly audio_tokens?: number };
  };
  readonly output_token_details?: { readonly text_tokens?: number; readonly audio_tokens?: number };
}

export const realtimeResponseCostMicroYen = (usage: RealtimeUsage): number => {
  const input = usage.input_token_details;
  const output = usage.output_token_details;
  const cachedAudio = input?.cached_tokens_details?.audio_tokens ?? 0;
  const cachedText =
    input?.cached_tokens_details?.text_tokens ?? Math.max((input?.cached_tokens ?? 0) - cachedAudio, 0);
  return (
    ((input?.text_tokens ?? 0) - cachedText) * 600 +
    ((input?.audio_tokens ?? 0) - cachedAudio) * 4800 +
    (cachedText + cachedAudio) * 60 +
    (output?.text_tokens ?? 0) * 3600 +
    (output?.audio_tokens ?? 0) * 9600
  );
};

const TRANSCRIPTION_MICRO_YEN_PER_SECOND = 675000 / 60;

export const transcriptionCostMicroYen = (receivedAudioSeconds: number): number =>
  Math.ceil(receivedAudioSeconds * TRANSCRIPTION_MICRO_YEN_PER_SECOND);
