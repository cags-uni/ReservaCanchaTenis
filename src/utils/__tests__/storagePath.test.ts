import { describe, it, expect } from 'vitest';
import { publicObjectPath } from '@/lib/storage';

const BASE = 'https://abc.supabase.co/storage/v1/object/public';

describe('publicObjectPath', () => {
  it('returns the path of a file of the bucket', () => {
    expect(publicObjectPath(`${BASE}/public/payment-qrcodes/yape_1.png`, 'public')).toBe(
      'payment-qrcodes/yape_1.png'
    );
  });

  it('ignores a query string and decodes the name', () => {
    expect(publicObjectPath(`${BASE}/public/payment-qrcodes/mi%20qr.png?t=1`, 'public')).toBe(
      'payment-qrcodes/mi qr.png'
    );
  });

  it('is null for a file of another bucket', () => {
    expect(publicObjectPath(`${BASE}/avatars/u1/avatar.jpg`, 'public')).toBeNull();
  });

  it('is null for an address typed by hand, an empty one or nothing', () => {
    expect(publicObjectPath('https://example.com/qr.png', 'public')).toBeNull();
    expect(publicObjectPath('', 'public')).toBeNull();
    expect(publicObjectPath(null, 'public')).toBeNull();
    expect(publicObjectPath(undefined, 'public')).toBeNull();
  });

  it('is null when the address ends at the bucket', () => {
    expect(publicObjectPath(`${BASE}/public/`, 'public')).toBeNull();
  });
});