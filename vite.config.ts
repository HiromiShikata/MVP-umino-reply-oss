import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { companyBrandingOf } from './scripts/company-branding.ts';
import { productNameOf } from './src/domain/policy/ProductName.ts';

const productName = productNameOf(process.env.PRODUCT_NAME);
const companyBranding = companyBrandingOf({
  name: process.env.COMPANY_NAME,
  logoSvg: process.env.COMPANY_LOGO_SVG,
  symbolSvg: process.env.COMPANY_SYMBOL_SVG,
  symbolReverseSvg: process.env.COMPANY_SYMBOL_REVERSE_SVG,
});

const productNamePlugin = (): Plugin => ({
  name: 'product-name',
  transformIndexHtml: (html) => html.replaceAll('%PRODUCT_NAME%', productName),
});

export default defineConfig({
  root: 'web',
  resolve: { alias: { '@': fileURLToPath(new URL('./web/src', import.meta.url)) } },
  plugins: [react(), tailwindcss(), productNamePlugin()],
  define: {
    __PRODUCT_NAME__: JSON.stringify(productName),
    __COMPANY_NAME__: JSON.stringify(companyBranding.name),
    __COMPANY_LOGO_SRC__: JSON.stringify(companyBranding.logoSrc),
    __COMPANY_SYMBOL_SRC__: JSON.stringify(companyBranding.symbolSrc),
    __COMPANY_SYMBOL_REVERSE_SRC__: JSON.stringify(companyBranding.symbolReverseSrc),
  },
  build: {
    outDir: '../dist/web',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8787',
    },
  },
});
