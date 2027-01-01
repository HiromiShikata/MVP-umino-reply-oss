import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { productNameOf } from './src/domain/policy/ProductName.ts';

const productName = productNameOf(process.env.PRODUCT_NAME);

const productNamePlugin = (): Plugin => ({
  name: 'product-name',
  transformIndexHtml: (html) => html.replaceAll('%PRODUCT_NAME%', productName),
});

export default defineConfig({
  root: 'web',
  resolve: { alias: { '@': fileURLToPath(new URL('./web/src', import.meta.url)) } },
  plugins: [react(), tailwindcss(), productNamePlugin()],
  define: { __PRODUCT_NAME__: JSON.stringify(productName) },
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
