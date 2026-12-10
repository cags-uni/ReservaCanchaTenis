/**
 * Path of a file inside a public storage bucket, taken from its public URL.
 * "https://x.supabase.co/storage/v1/object/public/public/payment-qrcodes/qr.png"
 *   with bucket "public" -> "payment-qrcodes/qr.png"
 * Returns null when the URL does not belong to that bucket (for example an address typed by hand).
 */
export function publicObjectPath(url: string | null | undefined, bucket: string): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const index = url.indexOf(marker);
  if (index < 0) return null;
  const path = decodeURIComponent(url.slice(index + marker.length).split('?')[0]);
  return path || null;
}