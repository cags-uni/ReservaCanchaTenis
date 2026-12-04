/** Nombre oficial del club. Se puede sobreescribir con VITE_CLUB_NAME. */
export const DEFAULT_CLUB_NAME = 'Club de Tenis Leoncio Prado';

export const CLUB_NAME: string =
  (import.meta.env.VITE_CLUB_NAME as string | undefined) || DEFAULT_CLUB_NAME;