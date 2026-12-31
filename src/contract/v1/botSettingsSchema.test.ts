import { describe, expect, it } from 'vitest';
import { BOT_ICON_MAX_BYTES, botSettingsSchema, decodedDataUrlBytes } from './schemas';

const base = {
  botName: 'Stellar Dune Reply',
  companyName: '株式会社星砂ラボ',
  accentColor: '#2F5E9E',
  firstGreeting: 'ご用件をお聞かせください。',
};

const dataUrlOfBytes = (bytes: number, mime = 'png') =>
  `data:image/${mime};base64,${'A'.repeat(Math.ceil(bytes / 3) * 4)}`;

describe('botSettingsSchema icon', () => {
  it('accepts a png, jpeg or webp icon within the size limit', () => {
    for (const mime of ['png', 'jpeg', 'webp']) {
      expect(botSettingsSchema.safeParse({ ...base, iconDataUrl: dataUrlOfBytes(1024, mime) }).success).toBe(true);
    }
  });

  it('accepts no icon', () => {
    expect(botSettingsSchema.safeParse({ ...base, iconDataUrl: null }).success).toBe(true);
  });

  it('rejects an image type other than png, jpeg or webp', () => {
    expect(botSettingsSchema.safeParse({ ...base, iconDataUrl: 'data:image/gif;base64,AAAA' }).success).toBe(false);
    expect(botSettingsSchema.safeParse({ ...base, iconDataUrl: 'data:text/html;base64,AAAA' }).success).toBe(false);
  });

  it('rejects an icon whose decoded image is larger than the limit', () => {
    const tooLarge = dataUrlOfBytes(BOT_ICON_MAX_BYTES + 3 * 1024);
    expect(botSettingsSchema.safeParse({ ...base, iconDataUrl: tooLarge }).success).toBe(false);
  });

  it('measures the decoded bytes, not the length of the text', () => {
    expect(decodedDataUrlBytes('data:image/png;base64,AAAA')).toBe(3);
    expect(decodedDataUrlBytes('data:image/png;base64,AA==')).toBe(1);
    expect(decodedDataUrlBytes('data:image/png;base64,AAA=')).toBe(2);
  });
});
