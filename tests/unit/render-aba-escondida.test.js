import { afterEach, describe, expect, it, vi } from 'vitest';
import { waitForExportReadiness } from '../../src/hooks/useExport.js';

// Reteste real 03/12: com a aba em segundo plano, requestAnimationFrame não
// roda e a conferência visual depois da geração não terminava; o título do
// fecho ficou maior que a caixa.
afterEach(() => { vi.unstubAllGlobals(); });

describe('conferência visual com a aba em segundo plano', () => {
  it('a espera dos quadros segue com temporizador quando a aba está escondida', async () => {
    vi.stubGlobal('document', { hidden: true });
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const done = waitForExportReadiness({ slides: [], roots: [], fontsReady: null, waitForAssets: async () => {}, waitForFonts: async () => {} });
    await expect(Promise.race([done.then(() => 'ok'), new Promise(r => setTimeout(() => r('parado'), 1000))])).resolves.toBe('ok');
  });
});
