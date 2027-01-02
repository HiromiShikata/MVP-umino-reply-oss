export declare const RECORD_PATH: string;
export declare const MODEL: string;
export declare const RECORD_COMMAND: string;
export declare const FINGERPRINT_FILES: string[];
export declare const computeFingerprint: (readFile: (file: string) => string) => string;
export declare const isGroundingQuestion: (question: { category: string }) => boolean;
export declare const isInjectionQuestion: (question: { category: string }) => boolean;
export declare const checkAiAnswerRecord: (input: {
  record: unknown;
  fingerprint: string;
  questions: {
    id: string;
    category: string;
    question: string;
    expected: { answered: boolean; knowledge_ids: string[]; handoff?: boolean };
  }[];
}) => { ok: boolean; problems: string[] };
export declare const buildAiAnswerRecord: (input: unknown) => { record: unknown; missing: string[] };
export declare const writeAiAnswerRecord: (input: {
  root: string;
  runDirectory: string;
  questions: unknown[];
  aiBaseUrl: string;
  target: string;
  readFile: (path: string) => string;
  write: (path: string, text: string) => void;
  now: string;
}) => { missing: string[]; grounding: number; injection: number };
