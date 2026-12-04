import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Portão local (04/12/2026): o mesmo trio que o agente e a pessoa rodam antes
// de entregar. O projeto é JavaScript (sem TypeScript nem ESLint): `check`
// junta as verificações estáticas que fazem o papel de tipos (identificador
// indefinido e props de componente) e `lint` roda a acessibilidade estática em
// modo estrito, que hoje tem zero pendências.
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

describe('portão local no package.json', () => {
  it('tem check, lint e test', () => {
    expect(pkg.scripts.check).toBe('npm run check:undef && npm run check:props');
    expect(pkg.scripts.lint).toBe('node scripts/check-a11y.mjs --strict');
    expect(pkg.scripts.test).toMatch(/vitest run/);
  });

  it('cada script aponta para um arquivo que existe', () => {
    for (const file of ['scripts/check-undefined.mjs', 'scripts/check-props.mjs', 'scripts/check-a11y.mjs']) {
      expect(existsSync(new URL(`../../${file}`, import.meta.url)), file).toBe(true);
    }
  });
});
