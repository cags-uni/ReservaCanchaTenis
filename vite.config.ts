import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';
import { serwist } from '@serwist/vite';
import path from 'path';
import { clubBranding } from './vite.club-branding';

export default defineConfig(({ mode }) => ({
  plugins: [
    // Name of the club in the page title and in the manifest of the installed app
    clubBranding(loadEnv(mode, process.cwd(), 'VITE_')),
    serwist({
      swSrc: 'src/sw.ts',
      swDest: 'sw.js',
      globDirectory: 'dist',
    }),
    react(),
    tailwindcss()
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@components': path.resolve(__dirname, './src/components'),
      '@hooks': path.resolve(__dirname, './src/hooks'),
      '@lib': path.resolve(__dirname, './src/lib'),
      '@pages': path.resolve(__dirname, './src/pages'),
      '@types': path.resolve(__dirname, './src/types')
    }
  },
  build: {
    target: 'es2015',
    cssCodeSplit: true,
    chunkSizeWarningLimit: 1000,
    minify: 'terser',
    terserOptions: {
      compress: {
        // console.error and console.warn must survive in production: they are the only way to
        // see the technical detail of a failure reported from a phone. Only the debugging
        // output (log, info, debug, trace) is removed.
        drop_console: false,
        drop_debugger: true,
        pure_funcs: ['console.log', 'console.info', 'console.debug', 'console.trace'],
        passes: 2,
      },
      mangle: {
        safari10: true,
      },
      format: {
        comments: false,
      },
    },
    rollupOptions: {
      output: {
        // Libraries that rarely change go in their own files, so browsers keep them
        // cached between deploys. (manualChunks must live inside `output`.)
        manualChunks(id) {
          const path = id.replace(/\\/g, '/');
          if (!path.includes('/node_modules/')) return undefined;
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(path)) return 'vendor';
          if (/\/node_modules\/(react-router|react-router-dom|@remix-run)\//.test(path)) return 'router';
          if (path.includes('/node_modules/@supabase/')) return 'supabase';
          return undefined;
        },
        assetFileNames: (assetInfo) => {
          const info = assetInfo.name.split('.');
          const ext = info[info.length - 1];
          if (/\.(png|jpe?g|gif|svg|webp|ico)$/.test(assetInfo.name)) {
            return 'assets/images/[name]-[hash][extname]';
          }
          if (/\.(css)$/.test(assetInfo.name)) {
            return 'assets/css/[name]-[hash][extname]';
          }
          return 'assets/[name]-[hash][extname]';
        },
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
      },
    },
    manifest: true,
    sourcemap: false,
  },
  optimizeDeps: {
    include: [
      '@asamuzakjp/css-color',
    ],
  },
  test: {
    environment: 'jsdom',
    include: ['src/components/**/*.{test,spec}.{ts,tsx}', 'src/utils/__tests__/*.test.ts'],
    globals: false,
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
    }
  }
}));
