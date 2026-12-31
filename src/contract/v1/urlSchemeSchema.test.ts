import { describe, expect, it } from 'vitest';
import { knowledgeDocumentWriteSchema, webSettingsSchema } from './schemas';

const knowledgeDocumentBase = {
  title: 'Knowledge document',
  body: 'Document body',
  organizationId: null,
};

const webSettingsBase = {
  siteCode: 'site-code',
  acceptingState: 'accepting' as const,
};

describe('knowledgeDocumentWriteSchema sourceUrl', () => {
  const cases = [
    { name: 'accepts an https URL', sourceUrl: 'https://example.com/docs', expected: true },
    { name: 'accepts an http URL', sourceUrl: 'http://example.com/docs', expected: true },
    { name: 'accepts an http localhost URL', sourceUrl: 'http://localhost:5173', expected: true },
    { name: 'accepts null', sourceUrl: null, expected: true },
    { name: 'rejects a non-URL string', sourceUrl: 'not a URL', expected: false },
    { name: 'rejects a javascript URL regardless of case', sourceUrl: 'JaVaScRiPt:alert(1)', expected: false },
    { name: 'rejects a data URL regardless of case', sourceUrl: 'DaTa:text/html,<p>unsafe</p>', expected: false },
    { name: 'rejects a file URL regardless of case', sourceUrl: 'FiLe:///tmp/document', expected: false },
    { name: 'rejects a vbscript URL regardless of case', sourceUrl: 'VbScRiPt:msgbox(1)', expected: false },
    { name: 'rejects an ftp URL regardless of case', sourceUrl: 'FtP://example.com/document', expected: false },
  ];

  it.each(cases)('$name', ({ sourceUrl, expected }) => {
    expect(knowledgeDocumentWriteSchema.safeParse({ ...knowledgeDocumentBase, sourceUrl }).success).toBe(expected);
  });
});

describe('webSettingsSchema allowedOrigins', () => {
  const cases = [
    { name: 'accepts an https URL', allowedOrigins: ['https://example.com'], expected: true },
    { name: 'accepts an http URL', allowedOrigins: ['http://example.com'], expected: true },
    { name: 'accepts an http localhost URL', allowedOrigins: ['http://localhost:5173'], expected: true },
    { name: 'accepts an empty list', allowedOrigins: [], expected: true },
    { name: 'rejects a non-URL string', allowedOrigins: ['not a URL'], expected: false },
    { name: 'rejects a javascript URL regardless of case', allowedOrigins: ['JaVaScRiPt:alert(1)'], expected: false },
    {
      name: 'rejects a data URL regardless of case',
      allowedOrigins: ['DaTa:text/html,<p>unsafe</p>'],
      expected: false,
    },
    { name: 'rejects a file URL regardless of case', allowedOrigins: ['FiLe:///tmp/document'], expected: false },
    { name: 'rejects a vbscript URL regardless of case', allowedOrigins: ['VbScRiPt:msgbox(1)'], expected: false },
    { name: 'rejects an ftp URL regardless of case', allowedOrigins: ['FtP://example.com/document'], expected: false },
  ];

  it.each(cases)('$name', ({ allowedOrigins, expected }) => {
    expect(webSettingsSchema.safeParse({ ...webSettingsBase, allowedOrigins }).success).toBe(expected);
  });
});
