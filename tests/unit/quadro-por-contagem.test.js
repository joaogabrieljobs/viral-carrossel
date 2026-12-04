import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { PLAN_ITEMS_MAX, PRESENTATION_BLOCK_CAPACITY, blockFitsItems, buildPresentationBlocksPrompt, describePresentationBlockProblem, fitBlockToItems, iconsToSteps, normalizePlanItems, normalizePresentationBlocks } from '../../src/utils/presentation-quality.js';
import { presentationReviewBlockContract } from '../../src/utils/editorial-review.js';

const digest = text => createHash('sha256').update(text).digest('hex').slice(0, 16);
const icons = n => [{ type: 'icons', items: Array.from({ length: n }, (_, i) => ({ icon: 'check', title: `Item ${i + 1}`, body: `Linha ${i + 1}` })) }];
const steps = n => [{ type: 'steps', items: Array.from({ length: n }, (_, i) => ({ title: `Etapa ${i + 1}`, body: '' })) }];
const metrics = n => [{ type: 'metrics', items: Array.from({ length: n }, (_, i) => ({ label: `Indicador ${i + 1}`, value: `${i + 1}0%`, detail: '' })) }];

describe('capacidade dos quadros', () => {
  it('a tabela guarda os limites de hoje e o normalizador obedece a ela', () => {
    // Reteste 04/12 (M8): o quadro de números passou a aceitar 5 itens (antes, max 4).
    expect(PRESENTATION_BLOCK_CAPACITY).toEqual({ metrics: { min: 1, max: 5 }, steps: { min: 2, max: 5 }, icons: { min: 2, max: 4 }, comparison: { min: 1, max: 5 } });
    expect(PLAN_ITEMS_MAX).toBe(7);
    for (const [make, type] of [[icons, 'icons'], [steps, 'steps'], [metrics, 'metrics']]) {
      const { min, max } = PRESENTATION_BLOCK_CAPACITY[type];
      expect(normalizePresentationBlocks(make(min)), `${type} mínimo`).toHaveLength(1);
      expect(normalizePresentationBlocks(make(max)), `${type} máximo`).toHaveLength(1);
      expect(normalizePresentationBlocks(make(max + 1)), `${type} acima`).toEqual([]);
      if (min > 1) expect(normalizePresentationBlocks(make(min - 1)), `${type} abaixo`).toEqual([]);
    }
    expect(describePresentationBlockProblem(icons(5))).toContain('icons: 2 a 4 itens (vieram 5)');
  });

  it('os textos dos pedidos e do contrato de revisão saem idênticos aos de antes da tabela', () => {
    // Resumos medidos em 01/12, antes de os intervalos passarem a vir da tabela.
    // Depois, a frente gráficos nativos acrescentou o campo chart: contrato
    // 7eda420ac136ba21 e 4031ce9860c950a3, pedidos dcbe58805e94baab e e4063e698adcaa31.
    // 02/12, gráfico sozinho: pedidos ec97c32e1d06510f e d6e0eebfb5ba1de3 antes da regra do mesmo indicador.
    // 04/12 (reteste 21d1877, M8): metrics passou de 1–4 para 1–5 itens; mudam de
    // propósito só os textos que citam o intervalo. Antes: contrato 8c3adb10fde33e2b
    // e dfb95155b0f175ea, pedidos c381cd9dc4a45433 e acb6be6f383991ef.
    expect(digest(presentationReviewBlockContract(true, false))).toBe('f3fa4e5b424d59d3');
    expect(digest(presentationReviewBlockContract(true, true))).toBe('a31baeafe22bbd2f');
    expect(digest(presentationReviewBlockContract(false))).toBe('24bf79832d54839b');
    expect(digest(buildPresentationBlocksPrompt())).toBe('2c6046036d560e60');
    // Pedido do Livre: 53960d7af08adea3 antes da frase da contagem (Task 3 do plano).
    expect(digest(buildPresentationBlocksPrompt({ free: true }))).toBe('b322f7023f3b40e2');
  });

  it('contagem declarada: só inteiro de 1 a 7 vale', () => {
    expect([3, 7, 0, -1, 4.5, '5', 99, null, undefined].map(normalizePlanItems)).toEqual([3, 7, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('o quadro que não comporta a contagem troca pelo primeiro da fila que comporta', () => {
    expect(fitBlockToItems('icons', 5)).toEqual({ block: 'steps', changed: true });
    expect(fitBlockToItems('icons', 6)).toEqual({ block: 'none', changed: true });
    expect(fitBlockToItems('icons', 1)).toEqual({ block: 'none', changed: true });
    // 04/12 (M8): 5 números cabem no quadro de números (antes iam para a tabela).
    expect(fitBlockToItems('metrics', 5)).toEqual({ block: 'metrics', changed: false });
    expect(fitBlockToItems('steps', 6)).toEqual({ block: 'none', changed: true });
    expect(fitBlockToItems('metrics', 7)).toEqual({ block: 'none', changed: true });
    expect(fitBlockToItems('steps', 1)).toEqual({ block: 'none', changed: true });
    expect(fitBlockToItems('comparison', 7)).toEqual({ block: 'comparison', changed: false });
    for (const block of ['icons', 'steps', 'metrics', 'comparison', 'quote', 'bignumber', 'none']) expect(fitBlockToItems(block, 0)).toEqual({ block, changed: false });
    expect(blockFitsItems('quote', 5)).toBe(true);
    expect(blockFitsItems('icons', 4)).toBe(true);
  });

  it('ícones com 5 itens viram passos sem perder texto; o resto não converte', () => {
    expect(iconsToSteps(icons(5))).toEqual([{ type: 'steps', items: Array.from({ length: 5 }, (_, i) => ({ title: `Item ${i + 1}`, body: `Linha ${i + 1}` })) }]);
    expect(normalizePresentationBlocks(iconsToSteps(icons(5)))).toHaveLength(1);
    expect(iconsToSteps(icons(4))).toBeNull();
    expect(iconsToSteps(icons(6))).toBeNull();
    expect(iconsToSteps(steps(6))).toBeNull();
    const noBody = icons(5); delete noBody[0].items[1].body;
    expect(iconsToSteps(noBody)[0].items[1]).toEqual({ title: 'Item 2', body: '' });
    const longTitle = icons(5); longTitle[0].items[2].title = 'x'.repeat(61);
    expect(iconsToSteps(longTitle)).toBeNull();
    const badIcon = icons(5); badIcon[0].items[0].icon = 'unicorn';
    expect(iconsToSteps(badIcon)).toBeNull();
  });
});
