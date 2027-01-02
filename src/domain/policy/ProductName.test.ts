import { describe, expect, it } from 'vitest';
import { productNameOf, SAMPLE_PRODUCT_NAME } from './ProductName';

describe('productNameOf', () => {
  it.each([
    { name: 'a configured name', configured: 'Example Reply', expected: 'Example Reply' },
    { name: 'a configured name with spaces around it', configured: '  Example Reply  ', expected: 'Example Reply' },
    { name: 'no value', configured: undefined, expected: SAMPLE_PRODUCT_NAME },
    { name: 'an empty value', configured: '', expected: SAMPLE_PRODUCT_NAME },
    { name: 'a blank value', configured: '   ', expected: SAMPLE_PRODUCT_NAME },
  ])('returns the product name for $name', ({ configured, expected }) => {
    expect(productNameOf(configured)).toBe(expected);
  });
});
