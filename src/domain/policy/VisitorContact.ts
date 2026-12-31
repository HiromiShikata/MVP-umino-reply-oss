export type ValidationResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

const QUESTION_MAX_LENGTH = 1000;
const NAME_MAX_LENGTH = 60;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+\-() ]+$/;

export const validateVisitorQuestion = (question: string): ValidationResult<string> => {
  const trimmed = question.trim();
  if (trimmed === '') {
    return { ok: false, message: '質問を入力してください。' };
  }
  if (trimmed.length > QUESTION_MAX_LENGTH) {
    return { ok: false, message: '1000 文字以内で入力してください。' };
  }
  return { ok: true, value: trimmed };
};

export interface VisitorContactInput {
  readonly name: string | null;
  readonly contact: string | null;
}

export interface VisitorContactValue {
  readonly name: string | null;
  readonly email: string | null;
  readonly phone: string | null;
}

export const validateVisitorContact = (input: VisitorContactInput): ValidationResult<VisitorContactValue> => {
  const name = blankToNull(input.name);
  const contact = blankToNull(input.contact);
  if (name !== null && name.length > NAME_MAX_LENGTH) {
    return { ok: false, message: 'お名前は 60 文字以内で入力してください。' };
  }
  if (contact === null) {
    return { ok: false, message: 'メールアドレスか電話番号を入力してください。' };
  }
  if (contact.length <= 254 && EMAIL_PATTERN.test(contact)) {
    return { ok: true, value: { name, email: contact, phone: null } };
  }
  if (isPhone(contact)) {
    return { ok: true, value: { name, email: null, phone: contact } };
  }
  return { ok: false, message: 'メールアドレスか電話番号を確かめてください。' };
};

const isPhone = (phone: string): boolean => {
  if (!PHONE_PATTERN.test(phone) || phone.length > 20) {
    return false;
  }
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
};

const blankToNull = (value: string | null): string | null => {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};
