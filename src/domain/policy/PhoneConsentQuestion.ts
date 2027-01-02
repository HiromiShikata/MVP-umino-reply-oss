export const recordingConsentQuestion = '通話内容を録音し、文字にして対応に利用してもよろしいでしょうか。';
export const transcriptConsentQuestion = '通話内容を文字にして対応に利用してもよろしいでしょうか。';

const ignoredInReply = /[\s、。，．！!？?…・]/g;
const yesWords = ['はい', 'ええ', 'うん'];
const yesPhrases = [
  'いいです',
  'いいですよ',
  'どうぞ',
  'お願いします',
  'お願いいたします',
  'よろしくお願いします',
  '大丈夫です',
  '構いません',
  'もちろんです',
  'もちろん',
  'そうです',
];
const clearYesReplies: ReadonlySet<string> = new Set([
  ...yesWords,
  ...yesPhrases,
  ...yesWords.flatMap((word) => yesPhrases.map((phrase) => `${word}${phrase}`)),
]);
const clearNoReplies: ReadonlySet<string> = new Set([
  'いいえ',
  'いえ',
  'いや',
  'だめ',
  '結構です',
  '困ります',
  'いいえ結構です',
]);
const consentObjects = ['録音も文字起こしも', '録音と文字起こし', '録音', '文字起こし'];
const consentParticles = ['は', 'も', 'まで', 'を', 'で', 'して'];
const affirmativeEndings = [
  '大丈夫です',
  '大丈夫',
  'いいです',
  'いいですよ',
  'お願いします',
  'お願いいたします',
  'よろしくお願いします',
  '構いません',
  'どうぞ',
  'もちろんです',
];
const yesWithConsentObjectPattern = new RegExp(
  `^(?:${yesWords.join('|')})(?:${consentObjects.join('|')})(?:${consentParticles.join('|')})*(?:${affirmativeEndings.join('|')})$`,
);

export const parseYesNo = (text: string): boolean | null => {
  const normalized = text.replace(ignoredInReply, '');
  if (clearYesReplies.has(normalized)) return true;
  if (clearNoReplies.has(normalized)) return false;
  if (
    [...clearNoReplies].some(
      (word) => normalized.startsWith(word) && !yesPhrases.some((phrase) => normalized.endsWith(phrase)),
    )
  )
    return false;
  if (yesWithConsentObjectPattern.test(normalized)) return true;
  return null;
};
