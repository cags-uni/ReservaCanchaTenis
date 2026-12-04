// Serwist configuration for PWA offline caching strategy
// See: https://serwist.pages.dev/

const serwistConfig = {
  globPatterns: ['**/*.{js,jsx,ts,tsx,css,html,ico,png,svg,woff2}'],
  manifest: {
    name: 'Club de Tenis Leoncio Prado',
    short_name: 'Tenis Leoncio',
    description: 'Sistema de Reservas de Canchas de Tenis',
    theme_color: '#2D5A27',
    background_color: '#f5f5f5',
    display: 'standalone',
    orientation: 'portrait',
    scope: '/',
    start_url: '/',
    icons: [
      {
        src: '/icons/icon-192x192.svg',
        sizes: '192x192',
        type: 'image/svg+xml',
        purpose: 'any maskable',
      },
      {
        src: '/icons/icon-512x512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'any maskable',
      },
    ],
    categories: ['sports', 'entertainment'],
    lang: 'es-PE',
  },
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  disableDevLogs: process.env.NODE_ENV === 'development',
};

export default serwistConfig;