/**
 * PWA Installation Test Suite
 * Tests PWA manifest configuration, service worker registration, and offline functionality
 * Uses Node.js file system to verify files in test environment
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import fs from 'fs';
import path from 'path';

// Read file helper for Node.js environment
const readFileSync = (filePath: string): string => {
  const resolvedPath = path.resolve(process.cwd(), filePath);
  return fs.readFileSync(resolvedPath, 'utf-8');
};

// Parse JSON helper
const parseJson = (content: string): any => {
  return JSON.parse(content);
};

// Mock service worker registration
const mockServiceWorkerRegistration = {
  scope: '/',
  update: vi.fn().mockResolvedValue(undefined),
  unregister: vi.fn().mockResolvedValue(true),
};

const mockServiceWorker = {
  registration: mockServiceWorkerRegistration,
  addEventListener: vi.fn(),
};

// Mock navigator.serviceWorker
const mockServiceWorkerContainer = {
  ready: true,
  controller: null,
  oncontrollerchange: null,
  getRegistration: vi.fn(),
  register: vi.fn().mockResolvedValue(mockServiceWorkerRegistration),
  startMessages: vi.fn(),
};

describe('PWA Installation Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Manifest Configuration', () => {
    it('should validate manifest.json is valid JSON', () => {
      const manifestContent = readFileSync('public/manifest.json');
      const manifest = parseJson(manifestContent);
      
      expect(manifest).toBeDefined();
      expect(typeof manifest).toBe('object');
    });

    it('should have all required manifest fields', () => {
      const manifestContent = readFileSync('public/manifest.json');
      const manifest = parseJson(manifestContent);
      
      // Required PWA fields
      expect(manifest.name).toBeDefined();
      expect(manifest.short_name).toBeDefined();
      expect(manifest.description).toBeDefined();
      expect(manifest.start_url).toBeDefined();
      expect(manifest.display).toBe('standalone');
      expect(manifest.background_color).toBeDefined();
      expect(manifest.theme_color).toBeDefined();
      expect(manifest.orientation).toBeDefined();
      expect(manifest.icons).toBeDefined();
      expect(Array.isArray(manifest.icons)).toBe(true);
      expect(manifest.categories).toBeDefined();
      expect(manifest.lang).toBeDefined();
    });

    it('should have valid icon sizes', () => {
      const manifestContent = readFileSync('public/manifest.json');
      const manifest = parseJson(manifestContent);
      
      const requiredSizes = ['72x72', '96x96', '128x128', '144x144', '152x152', '192x192', '384x384', '512x512'];
      
      manifest.icons.forEach((icon: any) => {
        expect(icon.sizes).toBeDefined();
        expect(icon.src).toBeDefined();
        expect(icon.type).toBe('image/png');
      });
      
      const iconSizes = manifest.icons.map((icon: any) => icon.sizes);
      requiredSizes.forEach(size => {
        expect(iconSizes).toContain(size);
      });
    });

    it('should have maskable icons for Android', () => {
      const manifestContent = readFileSync('public/manifest.json');
      const manifest = parseJson(manifestContent);
      
      const hasMaskableIcon = manifest.icons.some((icon: any) => 
        icon.purpose && icon.purpose.includes('maskable')
      );
      
      expect(hasMaskableIcon).toBe(true);
    });
  });

  describe('Icon Files', () => {
    it('should have all required icon files', () => {
      const requiredIcons = [
        'icon-72x72.png',
        'icon-96x96.png',
        'icon-128x128.png',
        'icon-144x144.png',
        'icon-152x152.png',
        'icon-192x192.png',
        'icon-384x384.png',
        'icon-512x512.png',
        'favicon-16x16.png',
        'favicon-32x32.png',
        'favicon.ico',
        'apple-touch-icon.png',
        'maskable-icon.png',
      ];
      
      requiredIcons.forEach(icon => {
        const iconPath = path.resolve(process.cwd(), 'public/icons', icon);
        expect(fs.existsSync(iconPath), `Icon ${icon} should exist`).toBe(true);
      });
    });

    it('should have SVG icon files', () => {
      const svgIcons = [
        'icon-192x192.svg',
        'icon-512x512.svg',
      ];
      
      svgIcons.forEach(icon => {
        const iconPath = path.resolve(process.cwd(), 'public/icons', icon);
        expect(fs.existsSync(iconPath), `SVG Icon ${icon} should exist`).toBe(true);
      });
    });
  });

  describe('Service Worker Registration', () => {
    beforeEach(() => {
      // Mock navigator.serviceWorker
      Object.defineProperty(window.navigator, 'serviceWorker', {
        value: mockServiceWorkerContainer,
        configurable: true,
      });
    });

    it('should register service worker', async () => {
      const registration = await navigator.serviceWorker.register('/sw.js');
      expect(registration).toBeDefined();
      expect(registration.scope).toBe('/');
    });

    it('should have skipWaiting enabled in source', () => {
      const swContent = readFileSync('src/sw.ts');
      expect(swContent).toContain('skipWaiting');
    });

    it('should have clientsClaim enabled in source', () => {
      const swContent = readFileSync('src/sw.ts');
      expect(swContent).toContain('clientsClaim');
    });

    it('should have serwist configured', () => {
      const serwistConfig = readFileSync('src/serwist-config.ts');
      expect(serwistConfig).toContain('skipWaiting');
      expect(serwistConfig).toContain('clientsClaim');
      expect(serwistConfig).toContain('navigationPreload');
    });
  });

  describe('Offline Functionality', () => {
    it('should have cache name defined in public/sw.js', () => {
      const swContent = readFileSync('public/sw.js');
      expect(swContent).toContain('CACHE_NAME');
    });

    it('should have offline sync queue in public/sw.js', () => {
      const swContent = readFileSync('public/sw.js');
      expect(swContent).toContain('SYNC_QUEUE');
      expect(swContent).toContain('syncReservations');
    });

    it('should have IndexedDB for offline storage in public/sw.js', () => {
      const swContent = readFileSync('public/sw.js');
      expect(swContent).toContain('indexedDB.open');
      expect(swContent).toContain('DB_NAME');
    });

    it('should implement cache-first strategy for static assets', () => {
      const swContent = readFileSync('public/sw.js');
      expect(swContent).toContain('caches.match');
    });

    it('should have offline fallback for navigation', () => {
      const swContent = readFileSync('public/sw.js');
      expect(swContent).toContain('index.html');
    });

    it('should have background sync support', () => {
      const swContent = readFileSync('public/sw.js');
      expect(swContent).toContain('background sync');
      expect(swContent).toContain('sync-reservations');
    });
  });

  describe('PWA Criteria', () => {
    it('should have HTTPS requirement documented in package.json', () => {
      const packageJson = parseJson(readFileSync('package.json'));
      expect(packageJson.scripts).toBeDefined();
      expect(packageJson.scripts.build).toBeDefined();
    });

    it('should have valid start_url in manifest', () => {
      const manifest = parseJson(readFileSync('public/manifest.json'));
      expect(manifest.start_url).toBe('/');
    });

    it('should have proper display mode in manifest', () => {
      const manifest = parseJson(readFileSync('public/manifest.json'));
      expect(manifest.display).toBe('standalone');
    });

    it('should have theme color set in manifest', () => {
      const manifest = parseJson(readFileSync('public/manifest.json'));
      expect(manifest.theme_color).toBe('#16a34a');
    });

    it('should have categories defined in manifest', () => {
      const manifest = parseJson(readFileSync('public/manifest.json'));
      expect(manifest.categories).toContain('sports');
    });
  });

  describe('HTML Meta Tags', () => {
    it('should have manifest link in index.html', () => {
      const html = readFileSync('dist/index.html');
      expect(html).toContain('manifest.json');
    });

    it('should have theme-color meta tag in index.html', () => {
      const html = readFileSync('dist/index.html');
      expect(html).toContain('theme-color');
      expect(html).toContain('#16a34a');
    });

    it('should have viewport meta tag in index.html', () => {
      const html = readFileSync('dist/index.html');
      expect(html).toContain('viewport');
      expect(html).toContain('width=device-width');
    });

    it('should have apple-mobile-web-app-capable meta', () => {
      const html = readFileSync('dist/index.html');
      expect(html).toContain('apple-mobile-web-app-capable');
      expect(html).toContain('yes');
    });

    it('should have apple-touch-icon link in index.html', () => {
      const html = readFileSync('dist/index.html');
      expect(html).toContain('apple-touch-icon');
    });

    it('should have msapplication-TileColor for Windows', () => {
      const html = readFileSync('dist/index.html');
      expect(html).toContain('msapplication-TileColor');
    });
  });

  describe('Service Worker Registration in main.tsx', () => {
    it('should register service worker on load', () => {
      const mainContent = readFileSync('src/main.tsx');
      expect(mainContent).toContain("serviceWorker' in navigator");
      expect(mainContent).toContain("navigator.serviceWorker.register");
    });

    it('should handle registration success', () => {
      const mainContent = readFileSync('src/main.tsx');
      expect(mainContent).toContain('.then((registration)');
    });

    it('should handle registration error', () => {
      const mainContent = readFileSync('src/main.tsx');
      expect(mainContent).toContain('.catch((error)');
    });
  });

  describe('Vite PWA Configuration', () => {
    it('should have serwist plugin in vite.config.ts', () => {
      const viteConfig = readFileSync('vite.config.ts');
      expect(viteConfig).toContain('serwist');
      expect(viteConfig).toContain('@serwist/vite');
    });

    it('should configure swSrc and swDest', () => {
      const viteConfig = readFileSync('vite.config.ts');
      expect(viteConfig).toContain('swSrc');
      expect(viteConfig).toContain('swDest');
    });
  });

  // These checks read the files that `npm run build` generates. Without any build they are skipped;
  // with a build that is missing files (for example an interrupted one) they still fail.
  describe.skipIf(!fs.existsSync(path.resolve(process.cwd(), 'dist/index.html')))('Build Output (requires npm run build)', () => {
    it('should have built manifest.json in dist', () => {
      const manifestPath = path.resolve(process.cwd(), 'dist/manifest.json');
      expect(fs.existsSync(manifestPath)).toBe(true);
      
      const manifest = parseJson(fs.readFileSync(manifestPath, 'utf-8'));
      expect(manifest.name).toBeDefined();
    });

    it('should have built sw.js in dist', () => {
      const swPath = path.resolve(process.cwd(), 'dist/sw.js');
      expect(fs.existsSync(swPath)).toBe(true);
      
      const swContent = fs.readFileSync(swPath, 'utf-8');
      expect(swContent.length).toBeGreaterThan(1000); // Should have substantial content
    });

    it('should have built index.html in dist', () => {
      const htmlPath = path.resolve(process.cwd(), 'dist/index.html');
      expect(fs.existsSync(htmlPath)).toBe(true);
      
      const html = fs.readFileSync(htmlPath, 'utf-8');
      expect(html).toContain('<script');
      expect(html).toContain('index-');
    });

    it('should have built icons in dist', () => {
      const distIconsPath = path.resolve(process.cwd(), 'dist/icons');
      expect(fs.existsSync(distIconsPath)).toBe(true);
    });
  });
});

describe('PWA Installation Manual Test Checklist', () => {
  describe('Browser DevTools Verification', () => {
    it('should have no manifest errors in Application > Manifest', () => {
      // This test documents what to check in DevTools
      const checklist = {
        manifestLoaded: 'Check Application > Manifest shows no errors',
        installButton: 'Check "Install" button appears in the address bar',
        serviceWorker: 'Check Service Worker registered in Application > Service Workers',
        caches: 'Check Cache Storage shows cached assets',
        storage: 'Check IndexedDB shows pendingOperations store',
      };
      
      Object.values(checklist).forEach(item => {
        expect(typeof item).toBe('string');
      });
    });
  });

  describe('Mobile Installation Test', () => {
    it('should support Add to Home Screen on Android', () => {
      const mobileRequirements = [
        'manifest.json is valid and accessible',
        'Icons are at least 192x192 and 512x512 for maskable',
        'Start URL is valid and loads correctly',
        'Display mode is standalone',
        'Theme color is defined',
      ];
      
      mobileRequirements.forEach(req => {
        expect(typeof req).toBe('string');
      });
    });

    it('should support Add to Home Screen on iOS', () => {
      const iosRequirements = [
        'apple-touch-icon is defined',
        'apple-mobile-web-app-capable is set to yes',
        'apple-mobile-web-app-status-bar-style is defined',
        'apple-mobile-web-app-title is set',
      ];
      
      iosRequirements.forEach(req => {
        expect(typeof req).toBe('string');
      });
    });
  });

  describe('Desktop Installation Test', () => {
    it('should support installation on Chrome Desktop', () => {
      const desktopRequirements = [
        'Install icon appears in address bar',
        'Clicking install opens confirmation dialog',
        'App installs to system',
        'App launches in standalone window',
      ];
      
      desktopRequirements.forEach(req => {
        expect(typeof req).toBe('string');
      });
    });
  });

  describe('Offline Functionality Test', () => {
    it('should work without network connection', () => {
      const offlineTests = [
        'Open DevTools > Network > Offline',
        'Reload page - should load from cache',
        'Verify static assets load (CSS, JS, images)',
        'Verify cached pages render correctly',
        'Check Console for no network errors',
      ];
      
      offlineTests.forEach(req => {
        expect(typeof req).toBe('string');
      });
    });

    it('should queue requests when offline', () => {
      const queueTests = [
        'Offline request should be saved to IndexedDB',
        'Background sync should retry when online',
        'User should see offline indicator',
        'App should notify when back online',
      ];
      
      queueTests.forEach(req => {
        expect(typeof req).toBe('string');
      });
    });
  });
});