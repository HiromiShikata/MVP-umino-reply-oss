export const BOT_ICON_MAX_BYTES = 140 * 1024;

export const ACCEPTED_BOT_ICON_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

export const botIconProblem = (file: { readonly type: string; readonly size: number }): string | null => {
  if (!ACCEPTED_BOT_ICON_TYPES.includes(file.type)) {
    return 'アイコンは PNG、JPEG、WebP の画像にしてください。';
  }
  if (file.size > BOT_ICON_MAX_BYTES) {
    return 'アイコンは 140KB 以下にしてください。';
  }
  return null;
};

export const readAsDataUrl = (file: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('画像を読み込めませんでした。'));
    reader.readAsDataURL(file);
  });
