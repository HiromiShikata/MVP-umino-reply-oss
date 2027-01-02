export type AcceptanceInputs = {
  trialQuestions: string;
  canaryFile: string;
  phoneSimulator: string;
};

export declare const resolveInputs: (options: Map<string, string>, acceptanceRoot: string) => AcceptanceInputs;
