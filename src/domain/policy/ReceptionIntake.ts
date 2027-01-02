import { parseYesNo } from './PhoneConsentQuestion';

export const receptionIntakeItems = ['purpose', 'companyName', 'personName', 'callbackPhoneNumber'] as const;
export type ReceptionIntakeItem = (typeof receptionIntakeItems)[number];

export type ReceptionIntakeAnswers = Readonly<Record<ReceptionIntakeItem, string | null>>;

export const emptyReceptionIntakeAnswers: ReceptionIntakeAnswers = {
  purpose: null,
  companyName: null,
  personName: null,
  callbackPhoneNumber: null,
};

export const nextReceptionIntakeItem = (answers: ReceptionIntakeAnswers): ReceptionIntakeItem | null =>
  receptionIntakeItems.find((item) => answers[item] === null) ?? null;

export const maxReceptionIntakeAsks = 2;

export const maxReceptionCallMs = 10 * 60 * 1000;

const itemNames: ReadonlyArray<readonly [RegExp, ReceptionIntakeItem]> = [
  [/用件/, 'purpose'],
  [/会社/, 'companyName'],
  [/名前/, 'personName'],
  [/番号|折り返|電話/, 'callbackPhoneNumber'],
];

export const receptionIntakeItemNamed = (text: string): ReceptionIntakeItem | null =>
  itemNames.find(([pattern]) => pattern.test(text))?.[1] ?? null;

export const isReadbackRejected = (text: string): boolean => parseYesNo(text) === false || /違|ちが|間違/.test(text);
