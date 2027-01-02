export type PhoneReceptionState = 'released' | 'unreleased';

export const phoneReceptionStateOf = (value: string | null): PhoneReceptionState =>
  value === 'released' ? 'released' : 'unreleased';
