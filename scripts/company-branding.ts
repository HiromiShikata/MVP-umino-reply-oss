export const SAMPLE_COMPANY_NAME = '株式会社星砂ラボ';
export const SAMPLE_COMPANY_LOGO_SRC = '/logo-ja.svg';

export interface CompanyBranding {
  readonly name: string;
  readonly logoSrc: string;
}

type ConfiguredBranding = { readonly name?: string; readonly logoSvg?: string };

const trimmedOrEmpty = (value: string | undefined): string => value?.trim() ?? '';

// The logo is embedded as an SVG data URL and is only ever used as an <img> source.
// It is never inlined into the page, because the SVG is untrusted content.
export const companyBrandingOf = (configured: ConfiguredBranding): CompanyBranding => {
  const name = trimmedOrEmpty(configured.name);
  const logoSvg = trimmedOrEmpty(configured.logoSvg);
  return {
    name: name === '' ? SAMPLE_COMPANY_NAME : name,
    logoSrc:
      logoSvg === ''
        ? SAMPLE_COMPANY_LOGO_SRC
        : `data:image/svg+xml;base64,${Buffer.from(logoSvg, 'utf8').toString('base64')}`,
  };
};
