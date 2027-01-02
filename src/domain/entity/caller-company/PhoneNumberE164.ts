export type E164PhoneNumber = string & { readonly __brand: 'E164PhoneNumber' };

const E164_PATTERN = /^\+[1-9]\d{7,14}$/;
const JAPAN_DOMESTIC_PATTERN = /^0\d{9,10}$/;

export const toE164PhoneNumber = (input: string): E164PhoneNumber | null => {
  const compact = input.replace(/[\s-]/g, '');
  if (E164_PATTERN.test(compact)) return compact as E164PhoneNumber;
  if (JAPAN_DOMESTIC_PATTERN.test(compact)) return `+81${compact.slice(1)}` as E164PhoneNumber;
  return null;
};
