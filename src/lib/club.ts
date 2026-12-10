/** Nombre oficial del club. Se puede sobreescribir con VITE_CLUB_NAME. */
import { DEFAULT_CLUB_NAME } from './clubDefaults';

export { DEFAULT_CLUB_NAME };

export const CLUB_NAME: string =
  (import.meta.env.VITE_CLUB_NAME as string | undefined) || DEFAULT_CLUB_NAME;