export const phoneReceptionModes = ['listen_only', 'answer_registered'] as const;
export type PhoneReceptionMode = (typeof phoneReceptionModes)[number];

export const phoneRecordingModes = ['announce_recording', 'ask_consent'] as const;
export type PhoneRecordingMode = (typeof phoneRecordingModes)[number];

export const currentPhoneReceptionMode: PhoneReceptionMode = 'answer_registered';
export const currentPhoneRecordingMode: PhoneRecordingMode = 'ask_consent';

export const parsePhoneReceptionMode = (value: string): PhoneReceptionMode => {
  const found = phoneReceptionModes.find((mode) => mode === value);
  if (found === undefined) throw new Error(`Invalid phone reception mode: ${value}`);
  return found;
};

export const parsePhoneRecordingMode = (value: string): PhoneRecordingMode => {
  const found = phoneRecordingModes.find((mode) => mode === value);
  if (found === undefined) throw new Error(`Invalid phone recording mode: ${value}`);
  return found;
};
