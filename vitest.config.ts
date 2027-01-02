import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import { companyBrandingOf } from './scripts/company-branding.ts';
import { productNameOf } from './src/domain/policy/ProductName.ts';

const companyBranding = companyBrandingOf({
  name: process.env.COMPANY_NAME,
  logoSvg: process.env.COMPANY_LOGO_SVG,
  symbolSvg: process.env.COMPANY_SYMBOL_SVG,
  symbolReverseSvg: process.env.COMPANY_SYMBOL_REVERSE_SVG,
});

const webSourceAlias = { '@': fileURLToPath(new URL('./web/src', import.meta.url)) };

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'web',
          environment: 'jsdom',
          include: ['web/**/*.test.{ts,tsx}'],
          setupFiles: ['./web/test/setup.ts'],
          alias: webSourceAlias,
        },
        define: {
          __PRODUCT_NAME__: JSON.stringify(productNameOf(process.env.PRODUCT_NAME)),
          __COMPANY_NAME__: JSON.stringify(companyBranding.name),
          __COMPANY_LOGO_SRC__: JSON.stringify(companyBranding.logoSrc),
          __COMPANY_SYMBOL_SRC__: JSON.stringify(companyBranding.symbolSrc),
          __COMPANY_SYMBOL_REVERSE_SRC__: JSON.stringify(companyBranding.symbolReverseSrc),
        },
      },
    ],
  },
});
