import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { serwist } from '@serwist/vite';
import path from 'path';

export default defineConfig({
  plugins: [
    serwist({
      swSrc: 'src/sw.ts',
      swDest: 'sw.js',
      globDirectory: 'dist',
    }),
    react()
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
  // Production build optimization
  build: {
    // Target modern browsers for optimal bundle size
    target: 'es2015',
    // Enable CSS code splitting for better caching
    cssCodeSplit: true,
    // Chunk size warning threshold in kB
    chunkSizeWarningLimit: 1000,
    // Enable minification with terser
    minify: 'terser',
    terserOptions: {
      compress: {
        // Remove console statements in production
        drop_console: true,
        // Remove debugger statements
        drop_debugger: true,
        // Remove console.debug and console.trace
        pure_funcs: ['console.debug', 'console.trace'],
        // Passes for better compression
        passes: 2,
      },
      mangle: {
        // Safari 10 compatibility
        safari10: true,
      },
      format: {
        // Remove comments
        comments: false,
      },
    },
    rollupOptions: {
      // Manual chunking for better code splitting
      output: {
        // Separate vendor chunk for react and react-dom
        manualChunks: {
          vendor: ['react', 'react-dom'],
          // Router chunk
          router: ['react-router-dom'],
          // Supabase client
          supabase: ['@supabase/supabase-js'],
        },
        // Asset file names with content hashing for cache busting
        assetFileNames: (assetInfo) => {
          const info = assetInfo.name.split('.');
          const ext = info[info.length - 1];
          if (/\.(png|jpe?g|gif|svg|webp|ico)$/.test(assetInfo.name)) {
            return `assets/images/[name]-[hash][extname]`;
          }
          if (/\.(css)$/.test(assetInfo.name)) {
            return `assets/css/[name]-[hash][extname]`;
          }
          return `assets/[name]-[hash][extname]`;
        },
        // Chunk file names
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
      },
    },
    // Generate manifest for PWA
    manifest: true,
    // Disable sourcemap in production for smaller bundles
    sourcemap: false,
  },
  // Image optimization for dev server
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
});