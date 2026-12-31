export const allowedOriginProblem = (value: string, current: readonly string[]): string | null => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'https:// から始まる URL を入力してください。';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return 'https:// から始まる URL を入力してください。';
  }
  if (current.includes(url.origin)) {
    return 'このサイトは既に追加されています。';
  }
  return null;
};
