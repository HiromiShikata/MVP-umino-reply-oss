export const spokenPhoneNumber = (text: string): string | null => {
  const normalized = text
    .replace(/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0))
    .replace(/[\s\-ー－]/g, '');
  const match = /0\d{9,10}/.exec(normalized);
  return match === null ? null : match[0];
};
