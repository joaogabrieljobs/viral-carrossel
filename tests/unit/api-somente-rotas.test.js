// Auditoria 09/12 (B07): os 46 módulos de apoio ficavam em api/lib e a Vercel
// publicava cada um como função (GET /api/lib/stripe respondia 500). Apoio vive
// em api/_lib (prefixo _ fica fora das funções). Todo outro .js em api/ é rota.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const API = new URL('../../api/', import.meta.url).pathname;

function routable(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('_') || name.startsWith('.')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) routable(path, out);
    else if (/\.(m?js|ts)$/.test(name)) out.push(path);
  }
  return out;
}

describe('B07 — só rotas viram função em api/', () => {
  it('api/lib não existe mais; o apoio vive em api/_lib', () => {
    expect(existsSync(join(API, 'lib'))).toBe(false);
    expect(existsSync(join(API, '_lib', 'stripe.js'))).toBe(true);
  });

  it('todo arquivo publicável em api/ exporta um handler', () => {
    const files = routable(API);
    expect(files.length).toBeGreaterThan(30);
    const semHandler = files.filter((file) => !/export\s+default\b/.test(readFileSync(file, 'utf8')));
    expect(semHandler).toEqual([]);
  });
});
