import { describe, it, expect } from 'vitest';
import { validateImageFile, MB } from '@/lib/imageUtils';

const file = (type: string, size = 1) => {
  const f = new File(['x'], 'a', { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

describe('validateImageFile', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', (type) => {
    expect(validateImageFile(file(type), 5 * MB)).toBeNull();
  });

  it.each(['application/pdf', 'text/plain', 'image/gif', ''])('rejects "%s"', (type) => {
    expect(validateImageFile(file(type), 5 * MB)).toBe('Usa una imagen JPG, PNG o WebP.');
  });

  it('rejects files over the limit and names it', () => {
    expect(validateImageFile(file('image/png', 6 * MB), 5 * MB)).toBe('La imagen pesa m\u00e1s de 5 MB.');
  });

  it('accepts a file exactly at the limit', () => {
    expect(validateImageFile(file('image/png', 5 * MB), 5 * MB)).toBeNull();
  });
});