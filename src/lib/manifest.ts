/**
 * Web app manifest of the installed app. Built from code (not a static file) so the name of the
 * app is the name of the club, which is set per environment with VITE_CLUB_NAME.
 * No imports from the app: the build configuration uses it too.
 */
export interface ManifestNames {
  /** Full name, shown when the app is installed and in the install prompt */
  name: string;
  /** Label under the icon; defaults to the full name */
  shortName: string;
}

const ICON_SIZES = [72, 96, 128, 144, 152, 192, 384, 512];

export function buildManifest({ name, shortName }: ManifestNames) {
  return {
    name,
    short_name: shortName,
    description: `Sistema de reservas de canchas de tenis - ${name}`,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#16a34a',
    orientation: 'portrait-primary',
    lang: 'es-PE',
    categories: ['sports', 'entertainment'],
    icons: [
      ...ICON_SIZES.map((size) => ({
        src: `/icons/icon-${size}x${size}.png`,
        sizes: `${size}x${size}`,
        type: 'image/png',
        purpose: 'any',
      })),
      { src: '/icons/maskable-icon.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Nueva Reserva',
        short_name: 'Reservar',
        description: 'Crear una nueva reserva de cancha',
        url: '/?action=new-reservation',
        icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }],
      },
      {
        name: 'Mis Reservas',
        short_name: 'Reservas',
        description: 'Ver mis reservas',
        url: '/?action=my-reservations',
        icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }],
      },
    ],
  };
}