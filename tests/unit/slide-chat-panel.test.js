// Editar por conversa, Task 4: painel da conversa (renderização estática).
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import SlideChatPanel from '../../src/components/panels/SlideChatPanel.jsx';

const render = props => renderToStaticMarkup(React.createElement(SlideChatPanel, { slideNumber: 3, slideCount: 8, ...props }));
const buttons = html => [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(match => match[1]).filter(Boolean);

describe('painel da conversa', () => {
  it('lista com role log, campo com rótulo visível e mensagem de vazio', () => {
    const html = render();
    expect(html).toContain('>Conversa<');
    expect(html).toMatch(/<ol role="log" aria-live="polite"/);
    expect(html).toMatch(/<label for="[^"]+"[^>]*>Peça uma mudança<\/label>/);
    expect(html).toContain('placeholder="Ex.: deixe este slide mais curto"');
    expect(html).toContain('Peça em uma frase. O Moont altera o texto ou o quadro, e você pode desfazer.');
    expect(html).toContain('aria-label="Enviar pedido"');
  });

  it('atalhos na ordem; sem gráfico quando a frente de gráficos não está disponível', () => {
    expect(buttons(render({ chartsAvailable: true })).slice(0, 6)).toEqual(['Mais curto', 'Mais direto', 'Em tabela', 'Em passos', 'Em gráfico', 'Voltar para texto']);
    expect(buttons(render({ chartsAvailable: false })).slice(0, 5)).toEqual(['Mais curto', 'Mais direto', 'Em tabela', 'Em passos', 'Voltar para texto']);
  });

  it('desfazer ativo, desfazer inativo, pendente e confirmação', () => {
    const html = render({ messages: [
      { id: 'a', role: 'moont', text: 'Encurtei.', lines: ['Slide 3: apoio 212 → 118 caracteres.'], undoable: true },
      { id: 'b', role: 'moont', text: 'Encurtei.', lines: ['Slide 3: apoio 118 → 90 caracteres.'], undoable: false },
      { id: 'c', role: 'moont', text: 'Revise antes de aplicar.', pending: { lines: ['Slide 1: apoio 10 → 8 caracteres.', 'Slides 7 a 8: não alterados (resposta inválida).'] } },
      { id: 'd', role: 'moont', text: '', confirm: { text: 'Este slide foi organizado à mão. Transformar em quadro reorganiza a página.' } },
    ] });
    expect(html).toContain('>Desfazer<');
    expect(html).toMatch(/Para desfazer, use (Ctrl\+Z|⌘Z)/);
    expect(html).toContain('Slides 7 a 8: não alterados (resposta inválida).');
    expect(html).toContain('>Aplicar tudo<');
    expect(html).toContain('Este slide foi organizado à mão. Transformar em quadro reorganiza a página.');
    expect(html).toContain('>Reorganizar<');
    expect(html).toContain('>Manter como está<');
  });

  it('ocupado: campo e atalhos desligados, e o envio vira Cancelar', () => {
    const html = render({ busy: true });
    expect(html).toMatch(/<textarea[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Mais curto<\/button>/);
    expect(html).toContain('aria-label="Cancelar"');
    expect(html).not.toContain('aria-label="Enviar pedido"');
  });

  it('plano grátis: convite sem campo; sem IA: aviso', () => {
    const free = render({ freePlan: true, onUpgrade() {} });
    expect(free).toContain('A conversa usa IA, que faz parte dos planos pagos.');
    expect(free).toContain('>Ver planos com IA<');
    expect(free).not.toContain('<textarea');
    expect(render({ hasTextAI: false })).toContain('Configure o acesso à IA para usar a conversa.');
  });

  it('seletor com as duas opções e o escopo marcado', () => {
    const html = render({ scope: 'deck' });
    expect(html).toContain('>Este slide (3 de 8)</option>');
    expect(html).toMatch(/<option value="deck" selected="">Deck inteiro \(8 slides\)<\/option>/);
  });
});

// Reteste 37ef9da (N4): no deck inteiro a mensagem gasta até 2 pedidos por
// grupo de 6 slides; o painel avisa antes de enviar.
describe('custo da conversa no deck inteiro', () => {
  it('avisa no deck inteiro com mais de 6 slides; não avisa no slide nem em deck curto', async () => {
    const { slideChatDeckCost } = await import('../../src/utils/slide-chat.js');
    expect(slideChatDeckCost(15)).toEqual({ batches: 3 });
    // Verificação de 7c6c04a: sem teto prometido (cascata de modelos e nova tentativa somam pedidos).
    expect(render({ scope: 'deck', slideCount: 15 })).toContain('cada mensagem faz pelo menos 3 pedidos de texto, um por grupo de até 6 slides, e mais quando uma resposta precisa ser refeita ou o serviço está ocupado. Com a IA incluída no plano, todos contam no limite diário de texto.');
    expect(render({ scope: 'deck', slideCount: 15, ownTextKey: true })).toContain('Os pedidos usam a sua chave.');
    expect(render({ scope: 'deck', slideCount: 15, ownTextKey: true })).not.toContain('limite diário');
    expect(render({ scope: 'slide', slideCount: 15 })).not.toContain('data-vc-chat-cost');
    expect(render({ scope: 'deck', slideCount: 6 })).not.toContain('data-vc-chat-cost');
  });
});
