export interface AiGate {
  readonly url: string;
  readonly answerInstantly: (enabled: boolean) => void;
  readonly close: () => Promise<void>;
}

export declare const startAiGate: (options: { readonly forwardBaseUrl: string }) => Promise<AiGate>;
