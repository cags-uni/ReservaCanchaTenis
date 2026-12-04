export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const MB = 1024 * 1024;

/** Returns an error message in Spanish, or null when the file can be uploaded. */
export function validateImageFile(file: File, maxBytes: number): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Usa una imagen JPG, PNG o WebP.';
  }
  if (file.size > maxBytes) {
    return `La imagen pesa m\u00e1s de ${Math.round(maxBytes / MB)} MB.`;
  }
  return null;
}

interface ResizeOptions {
  /** Crop to a centered square of `maxSize` x `maxSize` (profile photos) */
  square?: boolean;
  /** JPEG quality, 0 to 1 */
  quality?: number;
}

/**
 * Re-encodes an image as JPEG, no larger than `maxSize` px on its longest side
 * (or exactly `maxSize` x `maxSize` when `square` is set). Photos taken with a
 * phone are several MB; this keeps uploads small.
 */
export async function resizeImage(
  file: File,
  maxSize: number,
  { square = false, quality = 0.85 }: ResizeOptions = {}
): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('No se pudo leer la imagen. Prueba con otra.');
  }

  let sx = 0;
  let sy = 0;
  let sw = bitmap.width;
  let sh = bitmap.height;
  let dw: number;
  let dh: number;

  if (square) {
    const side = Math.min(sw, sh);
    sx = Math.floor((sw - side) / 2);
    sy = Math.floor((sh - side) / 2);
    sw = side;
    sh = side;
    dw = dh = Math.min(maxSize, side);
  } else {
    const scale = Math.min(1, maxSize / Math.max(sw, sh));
    dw = Math.round(sw * scale);
    dh = Math.round(sh * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo procesar la imagen.');

  // JPEG has no transparency: paint white behind PNG/WebP images
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, dw, dh);
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, dw, dh);
  bitmap.close?.();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality)
  );
  if (!blob) throw new Error('No se pudo procesar la imagen.');
  return blob;
}