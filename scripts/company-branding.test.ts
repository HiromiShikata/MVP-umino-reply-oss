import { describe, expect, it } from 'vitest';
import {
  companyBrandingOf,
  SAMPLE_COMPANY_LOGO_SRC,
  SAMPLE_COMPANY_NAME,
  SAMPLE_COMPANY_SYMBOL_REVERSE_SRC,
  SAMPLE_COMPANY_SYMBOL_SRC,
} from './company-branding';

const SVG_PREFIX = 'data:image/svg+xml;base64,';
const decodedOf = (dataUrl: string): string => Buffer.from(dataUrl.slice(SVG_PREFIX.length), 'base64').toString('utf8');

describe('companyBrandingOf', () => {
  it('shows the sample company name, logo and symbols when no value is configured', () => {
    const sample = {
      name: SAMPLE_COMPANY_NAME,
      logoSrc: SAMPLE_COMPANY_LOGO_SRC,
      symbolSrc: SAMPLE_COMPANY_SYMBOL_SRC,
      symbolReverseSrc: SAMPLE_COMPANY_SYMBOL_REVERSE_SRC,
    };
    expect(companyBrandingOf({})).toEqual(sample);
    expect(companyBrandingOf({ name: '  ', logoSvg: '', symbolSvg: ' ', symbolReverseSvg: '' })).toEqual(sample);
  });

  it('uses the sample symbols that the repository ships for a local start', () => {
    expect(SAMPLE_COMPANY_SYMBOL_SRC).toBe('/symbol.svg');
    expect(SAMPLE_COMPANY_SYMBOL_REVERSE_SRC).toBe('/symbol-reverse.svg');
  });

  it('uses the configured name and an SVG data URL for the configured logo', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
    const branding = companyBrandingOf({ name: ' Example Co. ', logoSvg: svg });
    expect(branding.name).toBe('Example Co.');
    expect(branding.logoSrc.startsWith(SVG_PREFIX)).toBe(true);
    expect(decodedOf(branding.logoSrc)).toBe(svg);
  });

  it('uses each configured symbol as its own SVG data URL, for a white and for a coloured background', () => {
    const symbolSvg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>';
    const symbolReverseSvg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="2"/></svg>';
    const branding = companyBrandingOf({ symbolSvg: ` ${symbolSvg} `, symbolReverseSvg });
    expect(branding.symbolSrc.startsWith(SVG_PREFIX)).toBe(true);
    expect(decodedOf(branding.symbolSrc)).toBe(symbolSvg);
    expect(branding.symbolReverseSrc.startsWith(SVG_PREFIX)).toBe(true);
    expect(decodedOf(branding.symbolReverseSrc)).toBe(symbolReverseSvg);
    expect(branding.symbolSrc).not.toBe(branding.symbolReverseSrc);
  });

  it('falls back to the sample symbol that matches each background when only the other symbol is configured', () => {
    const symbolReverseSvg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
    const branding = companyBrandingOf({ symbolReverseSvg });
    expect(branding.symbolSrc).toBe(SAMPLE_COMPANY_SYMBOL_SRC);
    expect(decodedOf(branding.symbolReverseSrc)).toBe(symbolReverseSvg);
  });
});
