const escaped = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const forbiddenHitLine = (file, line, words) => {
  const lowered = file.toLocaleLowerCase();
  const redacted = words.some((word) => lowered.includes(word.toLocaleLowerCase())) ? '<redacted path>' : file;
  return `forbidden-word hit: ${redacted}:${line}`;
};

export const forbiddenPath = (file, words) =>
  words.reduce((value, word) => value.replace(new RegExp(escaped(word), 'gi'), '[redacted]'), file);
