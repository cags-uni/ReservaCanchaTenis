import { describe, it, expect, vi } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { applyClubNames, clubBranding, resolveClubNames } from '../../../vite.club-branding';
import { buildManifest } from '@/lib/manifest';
import { DEFAULT_CLUB_NAME } from '@/lib/clubDefaults';
import { CLUB_NAME } from '@/lib/club';

const ROOT = process.cwd();

describe('resolveClubNames', () => {
  it('uses VITE_CLUB_NAME, and the same text for the icon label', () => {
    expect(resolveClubNames({ VITE_CLUB_NAME: 'Club Prueba' })).toEqual({
      name: 'Club Prueba',
      shortName: 'Club Prueba',
    });
  });

  it('uses VITE_CLUB_SHORT_NAME for the icon label when it is set', () => {
    expect(resolveClubNames({ VITE_CLUB_NAME: 'Club Prueba', VITE_CLUB_SHORT_NAME: 'Prueba' })).toEqual({
      name: 'Club Prueba',
      shortName: 'Prueba',
    });
  });

  it('falls back to the default name when the variable is missing or blank', () => {
    expect(resolveClubNames({}).name).toBe(DEFAULT_CLUB_NAME);
    expect(resolveClubNames({ VITE_CLUB_NAME: '   ' }).name).toBe(DEFAULT_CLUB_NAME);
    expect(resolveClubNames({ VITE_CLUB_NAME: '', VITE_CLUB_SHORT_NAME: '' })).toEqual({
      name: DEFAULT_CLUB_NAME,
      shortName: DEFAULT_CLUB_NAME,
    });
  });

  it('is the same name the app shows (club.ts reads the same variable and default)', () => {
    expect(CLUB_NAME).toBe(import.meta.env.VITE_CLUB_NAME || DEFAULT_CLUB_NAME);
  });
});

describe('applyClubNames', () => {
  const names = { name: 'Club "A" & <B>', shortName: 'Club A' };

  it('replaces every token of the page', () => {
    const html = '<title>%CLUB_NAME% - Reservas</title><meta content="%CLUB_NAME%" /><meta content="%CLUB_SHORT_NAME%" />';
    const out = applyClubNames(html, { name: 'Club Prueba', shortName: 'Prueba' });
    expect(out).toBe('<title>Club Prueba - Reservas</title><meta content="Club Prueba" /><meta content="Prueba" />');
  });

  it('escapes the name so it cannot break the page', () => {
    const out = applyClubNames('<title>%CLUB_NAME%</title><meta content="%CLUB_NAME%">', names);
    expect(out).toBe('<title>Club &quot;A&quot; &amp; &lt;B&gt;</title><meta content="Club &quot;A&quot; &amp; &lt;B&gt;">');
  });
});

describe('index.html', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

  it('takes the name of the club from the tokens, not from fixed text', () => {
    expect(html).toContain('<title>%CLUB_NAME% - Reservas</title>');
    expect(html).toMatch(/name="description" content="[^"]*%CLUB_NAME%/);
    expect(html).toContain('name="apple-mobile-web-app-title" content="%CLUB_SHORT_NAME%"');
    expect(html).not.toMatch(/Cancha Tenis/);
    expect(html).not.toContain(DEFAULT_CLUB_NAME);
  });

  it('links one manifest, the generated one', () => {
    const links = html.match(/<link rel="manifest"[^>]*>/g) ?? [];
    expect(links).toEqual(['<link rel="manifest" href="/manifest.webmanifest" />']);
  });

  it('does not leave static manifests with another name next to the generated one', () => {
    expect(existsSync(join(ROOT, 'public', 'manifest.json'))).toBe(false);
    expect(existsSync(join(ROOT, 'public', 'manifest.webmanifest'))).toBe(false);
  });
});

describe('buildManifest', () => {
  const manifest = buildManifest({ name: 'Club Prueba', shortName: 'Prueba' });

  it('names the installed app after the club', () => {
    expect(manifest.name).toBe('Club Prueba');
    expect(manifest.short_name).toBe('Prueba');
    expect(manifest.description).toContain('Club Prueba');
  });

  it('keeps what makes the app installable', () => {
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const size of [72, 96, 128, 144, 152, 192, 384, 512]) {
      expect(manifest.icons.map((i) => i.sizes)).toContain(`${size}x${size}`);
    }
  });

  it('only points to icons that exist', () => {
    for (const icon of manifest.icons) {
      expect(existsSync(join(ROOT, 'public', icon.src)), icon.src).toBe(true);
    }
  });
});

describe('clubBranding plugin', () => {
  const plugin = clubBranding({ VITE_CLUB_NAME: 'Club Prueba', VITE_CLUB_SHORT_NAME: 'Prueba' });

  it('replaces the tokens of the page', () => {
    const transform = plugin.transformIndexHtml as (html: string) => string;
    expect(transform('<title>%CLUB_NAME%</title>')).toBe('<title>Club Prueba</title>');
  });

  it('writes the manifest to the build', () => {
    const emitFile = vi.fn();
    (plugin.generateBundle as (this: { emitFile: typeof emitFile }) => void).call({ emitFile });

    expect(emitFile).toHaveBeenCalledTimes(1);
    const file = emitFile.mock.calls[0][0];
    expect(file).toMatchObject({ type: 'asset', fileName: 'manifest.webmanifest' });
    const manifest = JSON.parse(file.source);
    expect(manifest.name).toBe('Club Prueba');
    expect(manifest.short_name).toBe('Prueba');
  });

  it('serves the manifest while developing', () => {
    const use = vi.fn();
    (plugin.configureServer as (server: unknown) => void)({ middlewares: { use } });

    expect(use).toHaveBeenCalledWith('/manifest.webmanifest', expect.any(Function));
    const setHeader = vi.fn();
    const end = vi.fn();
    use.mock.calls[0][1]({}, { setHeader, end });
    expect(setHeader).toHaveBeenCalledWith('Content-Type', 'application/manifest+json');
    expect(JSON.parse(end.mock.calls[0][0]).name).toBe('Club Prueba');
  });
});

describe('the name of the club in the code', () => {
  // The name must come from CLUB_NAME (VITE_CLUB_NAME). Only its default may be written down.
  const ALLOWED = ['src/lib/clubDefaults.ts'];
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((entry) => {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) return walk(full);
      return /\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry) ? [full] : [];
    });

  it('is not written in any source file but its default', () => {
    const offenders = walk(join(ROOT, 'src'))
      .map((file) => relative(ROOT, file).replace(/\\/g, '/'))
      .filter((file) => !ALLOWED.includes(file))
      .filter((file) => /Leoncio/i.test(readFileSync(join(ROOT, file), 'utf8')));
    expect(offenders).toEqual([]);
  });
});