import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Auditoria de dependências de 04/12/2026 (npm audit --omit=dev): dompurify
// <=3.4.18 (GHSA-qm7q-q8h9-jg8q, GHSA-hrxw-jjj6-2g2j) via jspdf e cross-spawn
// 7.0.0-7.0.6 (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh) via @vercel/blob.
// O override de dompurify existe desde 246fb92 para fixar uma versão corrigida;
// este teste impede que o lockfile volte a uma versão vulnerável.
const lock = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));
const versionsOf = name => Object.entries(lock.packages || {})
  .filter(([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`))
  .map(([, info]) => info.version);
const atLeast = (version, min) => {
  const a = version.split('.').map(Number); const b = min.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) { if (a[i] !== b[i]) return a[i] > b[i]; }
  return true;
};

describe('dependências sem as vulnerabilidades conhecidas', () => {
  it('dompurify em 3.5.0 ou acima', () => {
    const versions = versionsOf('dompurify');
    expect(versions.length).toBeGreaterThan(0);
    for (const version of versions) expect(atLeast(version, '3.5.0'), version).toBe(true);
  });
  it('cross-spawn em 7.1.0 ou acima', () => {
    const versions = versionsOf('cross-spawn');
    expect(versions.length).toBeGreaterThan(0);
    for (const version of versions) expect(atLeast(version, '7.1.0'), version).toBe(true);
  });
});
