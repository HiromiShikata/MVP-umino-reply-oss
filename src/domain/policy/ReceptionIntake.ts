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
