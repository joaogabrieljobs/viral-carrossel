// "Já tenho o roteiro" no assistente do carrossel (03/12): escolhas gravadas e
// textos. Interações no e2e (tests/e2e/ja-tenho-o-roteiro-carrossel.spec.js).
import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ownScriptGeneration } from '../../src/utils/create-project-flow.js';
import { OWN_SCRIPT_CAROUSEL_OPTION, OwnScriptCountNote, OwnScriptGuide, OwnScriptNotice } from '../../src/components/OwnScriptParts.jsx';

const h = React.createElement;
const html = element => renderToStaticMarkup(element).replace(/&quot;/g, '"');

describe('roteiro próprio no assistente do carrossel', () => {
  it('a geração grava o modo, sem narrativa nem pacote, e a quantidade dos blocos', () => {
    expect(ownScriptGeneration({ mode: 'viral', creativePreset: 'tendencia_cultura', count: 6 }, { count: 4 }, 'carrossel'))
      .toEqual({ mode: 'none', creativePreset: 'livre', count: 4, scriptMode: 'own' });
  });

  it('textos do carrossel', () => {
    expect(OWN_SCRIPT_CAROUSEL_OPTION.desc).toBe('Você traz o texto de cada card. O Moont diagrama, sem reescrever.');
    expect(html(h(OwnScriptNotice, { count: 4, unit: 'cards', active: false, onUse() {}, onDrop() {} }))).toContain('Roteiro reconhecido: 4 cards.');
    const quiet = html(h(OwnScriptNotice, { count: 4, unit: 'cards', heading: false, active: false, onUse() {}, onDrop() {} }));
    expect(quiet).not.toContain('Roteiro reconhecido');
    expect(quiet).toContain('Quer manter o texto de cada card exatamente como está, sem reescrever?');
    expect(html(h(OwnScriptCountNote, { count: 4, carousel: true }))).toContain('Roteiro reconhecido: 4 cards.</strong> Para mudar a quantidade, adicione ou remova blocos no conteúdo.');
    const guide = html(h(OwnScriptGuide, { carousel: true, found: false, onGoToContent() {} }));
    expect(guide).toContain('com um bloco por card. Comece cada bloco com "Card 1", "Card 2" e assim por diante, ou separe os blocos com uma linha "---".');
    expect(guide).toContain('O que não couber no card vai para a Legenda da publicação.');
    expect(guide).toContain('Ainda não encontrei os blocos "Card 1", "Card 2"… no Texto de apoio.');
  });

  it('a opção vem antes das narrativas do carrossel', () => {
    const source = readFileSync(new URL('../../src/components/CreateProjectFlow.jsx', import.meta.url), 'utf8');
    const own = source.indexOf('<Option {...OWN_SCRIPT_CAROUSEL_OPTION}');
    expect(own).toBeGreaterThan(0);
    expect(own).toBeLessThan(source.indexOf('NARRATIVE_CHOICES.map(choice =>'));
  });
});
