import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { freeStyleIdentityNotice } from '../../src/utils/create-project-flow.js';
import { AI_BUSY_MESSAGE, aiBusyResult } from '../../src/utils/generation-control.js';

// Teste real 03/12 (Chrome Mac, conta Max).

describe('Livre: aviso sobre cor de fundo e fontes escolhidas no passo Marca', () => {
  it('fonte fora da biblioteca do Livre (Source Sans) avisa que será trocada', () => {
    const notice = freeStyleIdentityNotice({ bodyFont: '"Source Sans 3", sans-serif' });
    expect(notice).toContain('Source Sans será trocada');
    expect(notice).toContain('Usar somente minha identidade');
  });

  it('cor de fundo escolhida: diz que vira a base e que o Livre alterna fundos', () => {
    expect(freeStyleIdentityNotice({ bg: '#0B1F3A' })).toMatch(/cor de fundo escolhida vira a base do carrossel/);
    expect(freeStyleIdentityNotice({ bg: '#0B1F3A' }, { isPresentation: true })).toMatch(/base da apresentação/);
  });

  it('fonte que o Livre usa (Inter Tight, IBM Plex Sans) não gera aviso; sem escolha, nada', () => {
    expect(freeStyleIdentityNotice({ bodyFont: '"IBM Plex Sans", sans-serif', titleFont: '"Inter Tight", sans-serif' })).toBe('');
    expect(freeStyleIdentityNotice({})).toBe('');
    expect(freeStyleIdentityNotice(null)).toBe('');
  });

  it('duas fontes fora da biblioteca: plural', () => {
    expect(freeStyleIdentityNotice({ titleFont: '"Playfair Display", serif', bodyFont: '"Source Sans 3", sans-serif' }))
      .toContain('Playfair Display e Source Sans serão trocadas');
  });
});

describe('gerar durante outra geração: sempre avisa, nunca some em silêncio', () => {
  it('resultado próprio, com a mesma frase dos outros pontos de IA', () => {
    expect(aiBusyResult()).toEqual({ cancelled: true, busy: true, message: AI_BUSY_MESSAGE });
    expect(AI_BUSY_MESSAGE).toMatch(/Conclua ou cancele/);
  });

  it('todas as entradas de geração do app usam o resultado de ocupado', () => {
    const app = fs.readFileSync(new URL('../../ViralCarrossel.jsx', import.meta.url), 'utf8');
    // A geração do projeto em curso deixava de avisar: o retorno silencioso saiu.
    expect(app).not.toMatch(/generationRef\.current && !generationRef\.current\.signal\.aborted\) return \{ cancelled: true \}/);
    expect(app.match(/return aiBusyResult\(\)/g)?.length).toBeGreaterThanOrEqual(3);
    const flow = fs.readFileSync(new URL('../../src/components/CreateProjectFlow.jsx', import.meta.url), 'utf8');
    expect(flow.match(/result\?\.busy && alive\.current\) setNotice\(result\.message\)/g)).toHaveLength(2);
  });
});
