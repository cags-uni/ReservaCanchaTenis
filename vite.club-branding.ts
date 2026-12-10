import type { Plugin } from 'vite';
import { DEFAULT_CLUB_NAME } from './src/lib/clubDefaults';
import { buildManifest } from './src/lib/manifest';

/** Names of the club for this build: VITE_CLUB_NAME, and VITE_CLUB_SHORT_NAME for the icon label. */
export function resolveClubNames(env: Record<string, string | undefined>) {
  const name = env.VITE_CLUB_NAME?.trim() || DEFAULT_CLUB_NAME;
  const shortName = env.VITE_CLUB_SHORT_NAME?.trim() || name;
  return { name, shortName };
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Replaces the club tokens of a page. */
export function applyClubNames(html: string, names: { name: string; shortName: string }): string {
  return html
    .split('%CLUB_NAME%')
    .join(escapeHtml(names.name))
    .split('%CLUB_SHORT_NAME%')
    .join(escapeHtml(names.shortName));
}

/**
 * Puts the name of the club, taken from the environment, where it cannot come from React:
 * the page (title, description, iOS home-screen label) and the web app manifest that names
 * the installed app. The manifest is served in development and written to the build.
 */
export function clubBranding(env: Record<string, string | undefined>): Plugin {
  const names = resolveClubNames(env);
  const manifest = JSON.stringify(buildManifest(names), null, 2);

  return {
    name: 'club-branding',
    transformIndexHtml(html) {
      return applyClubNames(html, names);
    },
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(manifest);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest });
    },
  };
}