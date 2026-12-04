import { supabase } from '@/lib/supabase';
import { resizeImage, validateImageFile, MB } from '@/lib/imageUtils';

export const AVATAR_MAX_BYTES = 10 * MB; // original photo; it is resized before uploading
const AVATAR_SIZE = 256;

const avatarPath = (userId: string) => `${userId}/avatar.jpg`;

export interface AvatarResult {
  success: boolean;
  url?: string | null;
  error?: string;
}

/** Resizes the photo to 256x256, uploads it and saves its URL in the profile. */
export async function uploadAvatar(userId: string, file: File): Promise<AvatarResult> {
  const invalid = validateImageFile(file, AVATAR_MAX_BYTES);
  if (invalid) return { success: false, error: invalid };

  try {
    const blob = await resizeImage(file, AVATAR_SIZE, { square: true, quality: 0.85 });
    const path = avatarPath(userId);

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
    if (uploadError) throw uploadError;

    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    // The path never changes, so a version in the query string avoids a stale cached photo
    const url = `${data.publicUrl}?v=${Date.now()}`;

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_url: url })
      .eq('id', userId);
    if (updateError) throw updateError;

    return { success: true, url };
  } catch (error) {
    console.error('[Avatar] Upload error:', error);
    return {
      success: false,
      error:
        error instanceof Error && error.message.startsWith('No se pudo')
          ? error.message
          : 'No se pudo guardar la foto. Intenta de nuevo.',
    };
  }
}

/** Deletes the photo; the avatar goes back to the user's initials. */
export async function removeAvatar(userId: string): Promise<AvatarResult> {
  try {
    const { error: removeError } = await supabase.storage.from('avatars').remove([avatarPath(userId)]);
    if (removeError) throw removeError;

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_url: null })
      .eq('id', userId);
    if (updateError) throw updateError;

    return { success: true, url: null };
  } catch (error) {
    console.error('[Avatar] Remove error:', error);
    return { success: false, error: 'No se pudo quitar la foto. Intenta de nuevo.' };
  }
}