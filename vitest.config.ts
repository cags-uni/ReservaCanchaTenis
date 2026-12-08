import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/components/**/*.{test,spec}.{ts,tsx}', 'src/utils/__tests__/*.test.ts', 'src/api/__tests__/*.test.ts', 'src/hooks/__tests__/*.test.ts', 'src/__tests__/whatsappUtils.test.ts', 'src/pages/__tests__/*.test.tsx', 'src/context/__tests__/*.test.tsx'],
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
    },
    deps: {
      inline: [
        '@asamuzakjp/css-color',
        '@csstools/css-calc',
        '@csstools/css-color-parser',
        'cssstyle'
      ]
    }
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@components': path.resolve(__dirname, './src/components'),
      '@hooks': path.resolve(__dirname, './src/hooks'),
      '@lib': path.resolve(__dirname, './src/lib'),
      '@pages': path.resolve(__dirname, './src/pages'),
      '@types': path.resolve(__dirname, './src/types')
    }
  }
});