import { describe, expect, it } from 'vitest';
import { isAllowedParentOrigin } from './VisitorSiteAccess';

const ALLOWED = ['https://sample-kobo.example.com', 'http://localhost:8802'];

describe('isAllowedParentOrigin', () => {
  it.each([
    { name: 'exact allowed origin', parent: 'https://sample-kobo.example.com', expected: true },
    {
      name: 'allowed origin with a trailing path is compared by origin',
      parent: 'https://sample-kobo.example.com/inquiry',
      expected: true,
    },
    { name: 'other scheme is refused', parent: 'http://sample-kobo.example.com', expected: false },
    { name: 'subdomain is refused', parent: 'https://evil.sample-kobo.example.com', expected: false },
    { name: 'other port is refused', parent: 'http://localhost:9999', expected: false },
    { name: 'missing header is refused', parent: null, expected: false },
    { name: 'malformed value is refused', parent: 'not a url', expected: false },
    { name: 'empty string is refused', parent: '', expected: false },
  ])('$name', ({ parent, expected }) => {
    expect(isAllowedParentOrigin(ALLOWED, parent)).toBe(expected);
  });

  it('refuses everything when the widget allows no origin', () => {
    expect(isAllowedParentOrigin([], 'https://sample-kobo.example.com')).toBe(false);
  });
});
