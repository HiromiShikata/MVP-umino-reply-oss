export const recordingConsentQuestion = '通話内容を録音し、文字にして対応に利用してもよろしいでしょうか。';
export const transcriptConsentQuestion = '通話内容を文字にして対応に利用してもよろしいでしょうか。';

type ConsentTopic = 'recording' | 'transcript';

const refusalExpressions = [
  'いいえ',
  'いえ',
  'いや',
  'だめ',
  'ダメ',
  '駄目',
  '嫌',
  '遠慮',
  '控え',
  'なし',
  '不要',
  'しない',
  'しません',
  'しないで',
  'やめ',
  '断',
  '困',
  '結構',
  '必要ない',
  '必要はない',
  '無し',
];
const yesWords = ['はい', 'ええ', 'うん'];
const affirmativeEndings = [
  'いいです',
  'いいですよ',
  '大丈夫です',
  '大丈夫',
  'お願いします',
  'お願いいたします',
  'よろしくお願いします',
  'どうぞ',
  '構いません',
  'もちろんです',
  'もちろん',
  'そうです',
];

const normalize = (text: string): string => text.replace(/[\s\p{P}\p{S}]/gu, '');

const isClearYes = (text: string, askedTopic: ConsentTopic): boolean => {
  if (affirmativeEndings.includes(text) || yesWords.includes(text)) return true;
  if (/^(はい|ええ|うん)+$/.test(text)) return true;
  const yesPrefix = yesWords.find((word) => text.startsWith(word));
  const remainder = yesPrefix === undefined ? text : text.slice(yesPrefix.length);
  const askedObjects = askedTopic === 'recording' ? ['録音'] : ['文字起こし', '文字'];
  const otherObjects = askedTopic === 'recording' ? ['文字起こし', '文字'] : ['録音'];
  const hasOther = otherObjects.some((object) => remainder.includes(object));
  const hasAsked = askedObjects.some((object) => remainder.includes(object));
  const bothTopics = remainder.includes('録音') && (remainder.includes('文字起こし') || remainder.includes('文字'));
  const bothRecordingTopics =
    askedTopic === 'recording' && (remainder.includes('文字起こし') || remainder.includes('文字'));
  if (
    askedTopic === 'transcript' &&
    yesPrefix !== undefined &&
    (remainder.includes('録音も文字起こしも') ||
      remainder.includes('録音と文字起こし') ||
      remainder.includes('録音を大丈夫') ||
      remainder.includes('録音して大丈夫')) &&
    affirmativeEndings.some((ending) => remainder.endsWith(ending))
  )
    return true;
  if (hasOther && !bothTopics) return false;
  if (yesPrefix === undefined && !affirmativeEndings.some((ending) => text.endsWith(ending))) return false;
  if (hasAsked || bothRecordingTopics) return affirmativeEndings.some((ending) => remainder.endsWith(ending));
  return affirmativeEndings.some((ending) => remainder.endsWith(ending)) || remainder === '';
};

export const parseYesNo = (text: string, askedTopic?: ConsentTopic): boolean | null => {
  const normalized = normalize(text);
  if (normalized === 'いいえ構いません') return null;
  if (askedTopic === undefined) {
    if (
      ['いいえ', 'いえ', 'いや', 'だめ', '結構', '困'].some((expression) => normalized.includes(expression)) &&
      normalized !== 'いいえ構いません'
    )
      return false;
  } else if (refusalExpressions.some((expression) => normalized.includes(expression))) return false;
  const topic = askedTopic ?? 'recording';
  const otherObjects = topic === 'recording' ? ['文字起こし', '文字'] : ['録音'];
  if (otherObjects.some((object) => normalized.includes(object)) && !isClearYes(normalized, topic)) return null;
  return isClearYes(normalized, topic) ? true : null;
};
