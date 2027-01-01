import { describe, expect, it } from 'vitest';
import { draftRequestFromTextFile, isAcceptedKnowledgeUploadFileName } from './KnowledgeUploadFile';

describe('isAcceptedKnowledgeUploadFileName', () => {
  it.each([
    { name: 'accepts a .txt file', fileName: '営業時間の案内.txt', expected: true },
    { name: 'accepts a .md file', fileName: 'parking.md', expected: true },
    { name: 'accepts a .md file whose base name contains a dot', fileName: 'v1.2 notes.md', expected: true },
    { name: 'rejects a .pdf file', fileName: '会社概要.pdf', expected: false },
    { name: 'rejects a .docx file', fileName: 'proposal.docx', expected: false },
    { name: 'rejects a .png image', fileName: 'photo.png', expected: false },
    { name: 'rejects a file without an extension', fileName: 'README', expected: false },
    { name: 'rejects a name that only ends with txt without a dot', fileName: 'mytxt', expected: false },
    { name: 'rejects .txt used as an inner extension', fileName: 'notes.txt.zip', expected: false },
  ])('$name', ({ fileName, expected }) => {
    expect(isAcceptedKnowledgeUploadFileName(fileName)).toBe(expected);
  });
});

describe('draftRequestFromTextFile', () => {
  it('makes a draft request whose title is the file name without its extension and whose body is the text', () => {
    const result = draftRequestFromTextFile('営業時間の案内.txt', '平日の9時から18時まで受け付けます。');

    expect(result).toEqual({
      ok: true,
      request: {
        title: '営業時間の案内',
        body: '平日の9時から18時まで受け付けます。',
        organizationId: null,
        sourceUrl: null,
      },
    });
  });

  it('keeps the Markdown text as the body of a .md file', () => {
    const text = '# 駐車場\n\n建物の裏に来客用の駐車場があります。\n';
    const result = draftRequestFromTextFile('parking.md', text);

    expect(result).toEqual({
      ok: true,
      request: {
        title: 'parking',
        body: text,
        organizationId: null,
        sourceUrl: null,
      },
    });
  });

  it('removes only the last extension from the title', () => {
    const result = draftRequestFromTextFile('notes.md.txt', '本文');

    expect(result).toMatchObject({ ok: true, request: { title: 'notes.md', body: '本文' } });
  });

  it('rejects an empty text file with a message and no request', () => {
    const result = draftRequestFromTextFile('empty.txt', '');

    expect(result.ok).toBe(false);
    expect(result).toHaveProperty('message');
    expect(typeof (result as { message: unknown }).message).toBe('string');
    expect((result as { message: string }).message.length).toBeGreaterThan(0);
    expect(result).not.toHaveProperty('request');
  });

  it.each([
    { name: 'a .pdf file', fileName: '会社概要.pdf' },
    { name: 'a .docx file', fileName: 'proposal.docx' },
    { name: 'a file without an extension', fileName: 'README' },
  ])('rejects $name with a message and no request', ({ fileName }) => {
    const result = draftRequestFromTextFile(fileName, '本文があっても受け付けません');

    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty('request');
    expect((result as { message?: unknown }).message).toEqual(expect.any(String));
    expect((result as { message: string }).message.length).toBeGreaterThan(0);
  });
});
