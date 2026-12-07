import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

// The production build used to delete every console call, so a failure reported from a phone
// ("Error de base de datos") could not be traced: its technical detail is logged with
// console.error and was gone. These checks keep the errors and still drop the debugging noise.
const config = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');

const pureFuncs = (): string[] => {
  const match = config.match(/pure_funcs:\s*\[([^\]]*)\]/);
  expect(match, 'pure_funcs is defined').not.toBeNull();
  return [...(match as RegExpMatchArray)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
};

describe('production build and the browser console', () => {
  it('does not drop every console call', () => {
    expect(config).not.toMatch(/drop_console:\s*true/);
  });

  it('keeps console.error and console.warn', () => {
    const dropped = pureFuncs();
    expect(dropped).not.toContain('console.error');
    expect(dropped).not.toContain('console.warn');
  });

  it('still removes the debugging output', () => {
    expect(pureFuncs()).toEqual(expect.arrayContaining(['console.log', 'console.info', 'console.debug', 'console.trace']));
  });
});