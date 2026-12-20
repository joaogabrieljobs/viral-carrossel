import { describe, expect, it, vi } from 'vitest';
import { auditNarrativeRoles, buildRoleContract, ctaOutsideClosing, disassembleMaterial, narrativeMaterialBarrier, stripCtaOutsideClosing, stripUnmarkedEmphasis } from '../../src/utils/narrative-pipeline.js';
import { narrativeFunctionIds } from '../../src/utils/narrative-sequence.js';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';

// Material real dos MODOS 1312 (13/12).
const MATERIAL = 'Uma plataforma para criar, organizar e aprimorar seus conteúdos. Reúna briefing, links e referências na Moont. A plataforma organiza a narrativa, propõe uma direção visual e prepara a primeira versão do carrossel ou da apresentação para você revisar. Estruturas próprias para cada formato. Sua marca salva em cada projeto. Texto, imagem e layout editáveis. Passos: 01 Junte o material (cole a pauta, o link, o briefing ou a referência). 02 Escolha o formato (carrossel ou apresentação; a Moont cria a estrutura e o visual para esse uso). 03 Revise com liberdade (ajuste texto, imagem, ordem, layout e marca até a peça ficar pronta para sair). A mesma ideia pode virar carrossel hoje e apresentação amanhã. No feed, cada card precisa dar vontade de ver o próximo; na apresentação, cada slide precisa sustentar a conversa. Uma ideia passa por muita gente antes de ficar pronta. Revise a sequência inteira e ajuste um detalhe por vez. Cada nova peça começa com o que você já definiu. CTA: Escolher plano e começar.';
const SOURCE = `Apresentar o Moont para quem cria conteúdo todos os dias\n${MATERIAL}`;

describe('Etapa 1: material desmontado', () => {
  it('tira passos, numeração e CTA; fatos fora da ordem original', () => {
    const { facts, cta, hadSequence } = disassembleMaterial(SOURCE);
    expect(hadSequence).toBe(true);
    expect(cta).toBe('Escolher plano e começar');
    const joined = facts.join('\n');
    expect(joined).not.toMatch(/Passos:|\b0[123]\b|CTA/);
    expect(facts).toContain('Junte o material');
    expect(facts).toContain('Revise com liberdade');
    const sorted = [...facts].sort((a, b) => a.localeCompare(b, 'pt'));
    expect(facts.map(f => f.toLowerCase())).toEqual(sorted.map(f => f.toLowerCase()));
    expect(facts.indexOf('Junte o material')).toBeGreaterThan(facts.indexOf('Escolha o formato'));
  });
});

describe('Etapa 2: roteiro do modo', () => {
  it('storytelling sem dois momentos para antes do texto (MO-03)', () => {
    expect(narrativeMaterialBarrier('storytelling', SOURCE)).toMatch(/dois momentos/);
    expect(narrativeMaterialBarrier('editorial', SOURCE)).toBe('');
    expect(narrativeMaterialBarrier('none', SOURCE)).toBe('');
  });
  it('contrato pede funcao no JSON final', () => {
    const contract = buildRoleContract('editorial', 6);
    expect(contract).toContain('"funcao"');
    expect(contract).toContain(narrativeFunctionIds('editorial', 6).join(' | ').split(' | ')[0]);
  });
  it('confere papéis devolvidos', () => {
    const roles = narrativeFunctionIds('viral', 6);
    expect(auditNarrativeRoles(roles.map(funcao => ({ funcao })), 'viral', 6).ok).toBe(true);
    expect(auditNarrativeRoles(roles.map(() => ({})), 'viral', 6).ok).toBe(false);
    // Nenhum par de modos com roteiro repete a sequência de papéis em 6 cards.
    const modes = ['editorial', 'how_to', 'storytelling', 'viral', 'pain', 'deep', 'jornalistico', 'sensacionalista'];
    const seqs = modes.map(mode => narrativeFunctionIds(mode, 6).join('|'));
    expect(new Set(seqs).size).toBe(modes.length);
  });
});

describe('Etapa 3: CTA e destaque', () => {
  it('CTA colada no corpo do miolo sai; no fecho fica (MO-05)', () => {
    const slides = [
      { title: 'Capa', subtitle: 'A Moont organiza a narrativa. Escolher plano e começar.' },
      { title: 'Escolher plano e começar', subtitle: '' },
    ];
    expect(ctaOutsideClosing(slides, 'Escolher plano e começar')).toEqual([{ slideIndex: 0, field: 'subtitle' }]);
    const out = stripCtaOutsideClosing(slides, 'Escolher plano e começar');
    expect(out[0].subtitle).toBe('A Moont organiza a narrativa.');
    expect(out[1].title).toBe('Escolher plano e começar');
  });
  it('destaque sem marcação sai (MO-06)', () => {
    const [slide] = stripUnmarkedEmphasis([{ title: 'A **mesma ideia**', subtitle: 'x', design: { emphasis: ['mesma'] } }]);
    expect(slide.title).toBe('A mesma ideia');
    expect(slide.design.emphasis).toEqual([]);
  });
});

const card = (funcao, title, i) => ({
  funcao, title, subtitle: `Apoio ${i}.`, bodyAfterImage: '', imageQuery: `q ${i}`, eyebrow: '',
  scene: { subject: 's', wardrobe: '', action: 'a', expression: '', setting: 'x', light: 'l', graphics: 'none', shot: 'wide' },
  avoid: '', design: { family: 'editorial', ground: 'bg', photo: 'full', block: 'none', emphasis: [], icons: [] },
});
const config = mode => ({ count: 6, presetId: 'livre', densityId: '1_2', narrativeMode: mode, factualSource: SOURCE, narrativePipeline: true });

describe('generateReviewedCarousel com pipeline', () => {
  it('storytelling para no roteiro sem chamar a IA', async () => {
    const ai = vi.fn();
    await expect(generateReviewedCarousel({ prompt: `pedido\n${MATERIAL}`, config: config('storytelling'), socialFree: { formato: 'carrossel' } }, ai))
      .rejects.toMatchObject({ code: 'narrative_mode_unsupported', stage: 2 });
    expect(ai).not.toHaveBeenCalled();
  });
  it('pedido sem esqueleto do material e com roteiro no fim; papéis errados pedem nova versão', async () => {
    const roles = narrativeFunctionIds('editorial', 6);
    const titles = ['Conteúdo bom depende de sequência', 'A ideia passa por muita gente', 'A plataforma organiza a narrativa', 'Estruturas próprias para cada formato', 'A mesma ideia em dois formatos', 'Escolher plano e começar'];
    const wrong = { caption: 'c', slides: titles.map((t, i) => card('', t, i)) };
    const right = { caption: 'c', slides: titles.map((t, i) => card(roles[i], t, i)) };
    const ai = vi.fn().mockResolvedValueOnce(wrong).mockResolvedValueOnce(right).mockResolvedValue({ edits: [] });
    const out = await generateReviewedCarousel({ prompt: `pedido\n${MATERIAL}`, config: config('editorial'), socialFree: { formato: 'carrossel' } }, ai);
    const first = ai.mock.calls[0][0];
    expect(first).not.toContain('Passos: 01');
    expect(first).toContain('FATOS DO MATERIAL');
    expect(first.lastIndexOf('ROTEIRO OBRIGATÓRIO')).toBeGreaterThan(first.lastIndexOf('MODO LIVRE SOCIAL'));
    expect(ai.mock.calls[1][0]).toContain('CORREÇÃO DO ROTEIRO');
    expect(out.narrativeRoles).toMatchObject({ ok: true, retried: true });
  });
  it('papéis errados duas vezes barram a etapa seguinte', async () => {
    const bad = { caption: 'c', slides: Array.from({ length: 6 }, (_, i) => card('', `Título ${i} aqui`, i)) };
    const ai = vi.fn().mockResolvedValue(bad);
    await expect(generateReviewedCarousel({ prompt: MATERIAL, config: config('viral'), socialFree: { formato: 'carrossel' } }, ai))
      .rejects.toMatchObject({ code: 'narrative_roles_mismatch' });
  });
  it('sem a chave do app, o fluxo anterior segue igual', async () => {
    const ok = { caption: 'c', slides: Array.from({ length: 6 }, (_, i) => card(undefined, `Título ${i} aqui`, i)) };
    const ai = vi.fn().mockResolvedValue(ok);
    await generateReviewedCarousel({ prompt: MATERIAL, config: { ...config('storytelling'), narrativePipeline: false }, socialFree: { formato: 'carrossel' } }, ai).catch(() => {});
    expect(ai).toHaveBeenCalled();
    expect(ai.mock.calls[0][0]).not.toContain('ROTEIRO OBRIGATÓRIO');
  });
  it('modo none segue o pedido, sem pipeline', async () => {
    const ok = { caption: 'c', slides: Array.from({ length: 6 }, (_, i) => card(undefined, `Título ${i} aqui`, i)) };
    const ai = vi.fn().mockResolvedValue(ok);
    await generateReviewedCarousel({ prompt: MATERIAL, config: config('none'), socialFree: { formato: 'carrossel' } }, ai).catch(() => {});
    expect(ai.mock.calls[0][0]).not.toContain('ROTEIRO OBRIGATÓRIO');
  });
});

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import EditorialReviewNotice from '../../src/components/EditorialReviewNotice.jsx';

describe('MO-07: lista aberta com o rascunho preservado', () => {
  it('"O que conferir" nasce aberto quando a revisão pede atenção', () => {
    const html = renderToStaticMarkup(React.createElement(EditorialReviewNotice, {
      status: 'needs_attention', issues: [{ slideIndex: 1, kind: 'density' }], slides: [],
    }));
    expect(html).toContain('Rascunho preservado');
    expect(html).toMatch(/<details open="">\s*<summary>O que conferir<\/summary>/);
  });
});

import { readFileSync } from 'node:fs';

describe('MO-03 nos dois caminhos', () => {
  const app = readFileSync(new URL('../../ViralCarrossel.jsx', import.meta.url), 'utf8');
  it('o roteiro revisado para na barreira antes de chamar a IA', () => {
    const start = app.indexOf('if (carouselPlanOnlyStep) {');
    const barrier = app.indexOf('narrativeMaterialBarrier(effectiveMode, generationFactualSource)', start);
    const call = app.indexOf('await generateCarouselPlan(', start);
    expect(start).toBeGreaterThan(0);
    expect(barrier).toBeGreaterThan(start);
    expect(barrier).toBeLessThan(call);
  });
  it('o app liga o pipeline só na geração nova do Livre social', () => {
    expect(app).toContain('narrativePipeline: isSocialFreeGeneration && !remix,');
  });
});
