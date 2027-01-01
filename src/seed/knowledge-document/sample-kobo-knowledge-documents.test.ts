import { describe, expect, it } from 'vitest';
import { SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS } from './sample-kobo-knowledge-documents';

describe('Stellar Dune knowledge document seeds', () => {
  it('contains 15 documents with unique non-empty titles and non-empty bodies', () => {
    expect(SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS).toHaveLength(15);

    const titles = SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.map(({ title }) => title);
    expect(titles.every((title) => title.length > 0)).toBe(true);
    expect(new Set(titles).size).toBe(titles.length);
    expect(SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.every(({ body }) => body.length > 0)).toBe(true);
  });

  it('uses only approved source URLs', () => {
    const approvedSourceUrls = new Set([
      'https://sample-kobo.example.com/',
      'https://sample-kobo.example.com/about.html',
      'https://sample-kobo.example.com/lp-preview/system-development/',
      'https://sample-kobo.example.com/lp-preview/generative-ai/',
      'https://sample-kobo.example.com/privacypolicy.html',
      'https://sample-kobo.example.com/termsofservice.html',
    ]);

    expect(SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.every(({ sourceUrl }) => approvedSourceUrls.has(sourceUrl))).toBe(true);
  });

  it('marks every yen amount sentence as tax excluded', () => {
    const yenAmount = /\d[\d,.]*(万|億)?円/;

    for (const { body } of SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS) {
      for (const sentence of body.split('。')) {
        if (yenAmount.test(sentence)) {
          expect(sentence).toContain('税抜');
        }
      }
    }
  });

  it('includes the advisory contract prices', () => {
    const document = SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.find(({ title }) => title.includes('顧問契約'));

    expect(document).toBeDefined();
    expect(document?.body).toContain('月14万円（税抜）');
    expect(document?.body).toContain('月19万円（税抜）');
  });

  it('includes the AI implementation results refund commitment', () => {
    const document = SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.find(({ title }) => title.includes('AI導入の成果コミット'));

    expect(document).toBeDefined();
    expect(document?.body).toContain('主要マイルストーン未達時は、終了後14日以内に30%返金を請求できる。');
  });

  it('includes the confidentiality agreement timing', () => {
    const document = SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.find(({ body }) => body.includes('秘密保持契約'));

    expect(document).toBeDefined();
    expect(document?.body).toContain('秘密保持契約は、初回の資料共有が必要な場合に相談前に締結できます。');
  });

  it('includes business hours contact methods without an inquiry field', () => {
    const document = SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.find(({ title }) => title.includes('営業時間'));

    expect(document).toBeDefined();
    expect(document?.body).toContain('10:00〜18:00');
    expect(document?.body).toContain('メール');
    expect(document?.body).toContain('電話');
    expect(document?.body).not.toContain('お問い合わせ欄');
  });

  it('includes the payment delay annual interest rate', () => {
    const document = SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.find(({ title }) => title.includes('利用料金の支払遅滞'));

    expect(document).toBeDefined();
    expect(document?.body).toContain('年8.5％');
  });

  it('includes deletion in the personal information document', () => {
    const document = SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.find(({ title }) => title.includes('個人情報'));

    expect(document).toBeDefined();
    expect(document?.body).toContain('消去');
  });
});
