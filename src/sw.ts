// Service Worker with Serwist
import { Serwist } from 'serwist';

// Initialize Serwist with precache entries injected by @serwist/vite during build
const serwist = new Serwist({
  precacheEntries: (globalThis as any).__SERWIST_PRECACHE_MANIFEST ?? [],
  skipWaiting: true,
  clientsClaim: true,
  disableDevLogs: process.env.NODE_ENV === 'development',
});

export default serwist;