import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import { productNameOf } from './src/domain/policy/ProductName.ts';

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
        define: { __PRODUCT_NAME__: JSON.stringify(productNameOf(process.env.PRODUCT_NAME)) },
      },
    ],
  },
});
