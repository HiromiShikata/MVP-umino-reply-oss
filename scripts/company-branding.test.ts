import { describe, expect, it } from 'vitest';
import { companyBrandingOf, SAMPLE_COMPANY_LOGO_SRC, SAMPLE_COMPANY_NAME } from './company-branding';

describe('companyBrandingOf', () => {
  it('shows the sample company name and logo when no value is configured', () => {
    expect(companyBrandingOf({})).toEqual({ name: SAMPLE_COMPANY_NAME, logoSrc: SAMPLE_COMPANY_LOGO_SRC });
    expect(companyBrandingOf({ name: '  ', logoSvg: '' })).toEqual({
      name: SAMPLE_COMPANY_NAME,
      logoSrc: SAMPLE_COMPANY_LOGO_SRC,
    });
  });

  it('uses the configured name and an SVG data URL for the configured logo', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
    const branding = companyBrandingOf({ name: ' Example Co. ', logoSvg: svg });
    expect(branding.name).toBe('Example Co.');
    expect(branding.logoSrc.startsWith('data:image/svg+xml;base64,')).toBe(true);
    const encoded = branding.logoSrc.slice('data:image/svg+xml;base64,'.length);
    expect(Buffer.from(encoded, 'base64').toString('utf8')).toBe(svg);
  });
});
