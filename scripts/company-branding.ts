export const SAMPLE_COMPANY_NAME = '株式会社星砂ラボ';
export const SAMPLE_COMPANY_LOGO_SRC = '/logo-ja.svg';
export const SAMPLE_COMPANY_SYMBOL_SRC = '/symbol.svg';
export const SAMPLE_COMPANY_SYMBOL_REVERSE_SRC = '/symbol-reverse.svg';

export interface CompanyBranding {
  readonly name: string;
  readonly logoSrc: string;
  readonly symbolSrc: string;
  readonly symbolReverseSrc: string;
}

type ConfiguredBranding = {
  readonly name?: string;
  readonly logoSvg?: string;
  readonly symbolSvg?: string;
  readonly symbolReverseSvg?: string;
};

const trimmedOrEmpty = (value: string | undefined): string => value?.trim() ?? '';

const svgSrcOf = (svg: string, sampleSrc: string): string =>
  svg === '' ? sampleSrc : `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;

export const companyBrandingOf = (configured: ConfiguredBranding): CompanyBranding => {
  const name = trimmedOrEmpty(configured.name);
  return {
    name: name === '' ? SAMPLE_COMPANY_NAME : name,
    logoSrc: svgSrcOf(trimmedOrEmpty(configured.logoSvg), SAMPLE_COMPANY_LOGO_SRC),
    symbolSrc: svgSrcOf(trimmedOrEmpty(configured.symbolSvg), SAMPLE_COMPANY_SYMBOL_SRC),
    symbolReverseSrc: svgSrcOf(trimmedOrEmpty(configured.symbolReverseSvg), SAMPLE_COMPANY_SYMBOL_REVERSE_SRC),
  };
};
