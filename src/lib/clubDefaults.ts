/**
 * Name of the club when VITE_CLUB_NAME is not set.
 * Kept in its own file with no imports so the build configuration (vite.config.ts) can read it
 * too: the page title and the installed app's name are written at build time.
 */
export const DEFAULT_CLUB_NAME = 'Club de Tenis Leoncio Prado';