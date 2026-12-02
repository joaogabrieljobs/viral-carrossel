// "Já tenho o roteiro", Task 4: assistente de apresentação. Interações no e2e
// (tests/e2e/ja-tenho-o-roteiro.spec.js); aqui, regras e textos.
import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { creationMinCount, ownScriptGeneration, validCreationCount } from '../../src/utils/create-project-flow.js';
import { OWN_SCRIPT_OPTION, OWN_SCRIPT_REVIEW_LABEL, OwnScriptCountNote, OwnScriptGuide, OwnScriptNotice } from '../../src/components/OwnScriptParts.jsx';

const h = React.createElement;
const html = element => renderToStaticMarkup(element).replace(/&quot;/g, '"');

describe('roteiro próprio no assistente', () => {
  it('mínimo de slides: 2 com o modo, 5 em apresentação sem ele, 1 em carrossel', () => {
    expect(creationMinCount('apresentacao')).toBe(5);
    expect(creationMinCount('apresentacao', { ownScript: true })).toBe(2);
    expect(creationMinCount('carrossel')).toBe(1);
    expect(creationMinCount('carrossel', { ownScript: true })).toBe(1);
    expect(validCreationCount(3, 'apresentacao')).toBe(false);
    expect(validCreationCount(3, 'apresentacao', { ownScript: true })).toBe(true);
    expect(validCreationCount(1, 'apresentacao', { ownScript: true })).toBe(false);
    expect(validCreationCount(25, 'apresentacao')).toBe(false);
    expect(validCreationCount(25, 'apresentacao', { ownScript: true })).toBe(false);
  });

  it('a geração grava o modo, o caminho automático e a quantidade dos blocos', () => {
    expect(ownScriptGeneration({ presentationPath: 'pitch', count: 10, tone: 'x' }, { count: 6 }))
      .toEqual({ presentationPath: 'auto', count: 6, scriptMode: 'own', tone: 'x' });
  });

  it('textos da opção, do resumo e do aviso', () => {
    expect(OWN_SCRIPT_OPTION).toEqual({ label: 'Já tenho o roteiro', desc: 'Você traz o texto de cada slide. O Moont diagrama, sem reescrever.', example: 'Slide 1, Slide 2, Slide 3… cada um com o seu texto.' });
    expect(OWN_SCRIPT_REVIEW_LABEL).toBe('Já tenho o roteiro · texto mantido');
    const off = html(h(OwnScriptNotice, { count: 6, active: false, onUse() {}, onDrop() {} }));
    expect(off).toContain('Roteiro reconhecido: 6 slides.');
    expect(off).toContain('>Usar como roteiro</button>');
    expect(off).not.toContain('será mantido');
    const on = html(h(OwnScriptNotice, { count: 6, active: true, onUse() {}, onDrop() {} }));
    expect(on).toContain('Roteiro reconhecido: 6 slides.</strong> O texto de cada bloco será mantido, na ordem informada.');
    expect(on).toContain('>Não usar como roteiro</button>');
    expect(html(h(OwnScriptCountNote, { count: 6 }))).toContain('Roteiro reconhecido: 6 slides.</strong> Para mudar a quantidade, adicione ou remova blocos "Slide" no conteúdo.');
  });

  it('orientação com e sem blocos', () => {
    const found = html(h(OwnScriptGuide, { found: true, onGoToContent() {} }));
    expect(found).toContain('Cole o texto no campo Texto de apoio, no passo Conteúdo, com um bloco por slide. Comece cada bloco com "Slide 1", "Slide 2" e assim por diante. Se quiser indicar o título, escreva "Título:" na primeira linha do bloco.');
    expect(found).not.toContain('Ainda não encontrei');
    const missing = html(h(OwnScriptGuide, { found: false, onGoToContent() {} }));
    expect(missing).toContain('Ainda não encontrei os blocos "Slide 1", "Slide 2"… no Texto de apoio.');
    expect(missing).toContain('>Ir para o Conteúdo</button>');
  });

  it('a opção vem antes dos caminhos e só em apresentação', () => {
    const source = readFileSync(new URL('../../src/components/CreateProjectFlow.jsx', import.meta.url), 'utf8');
    const own = source.indexOf('<Option {...OWN_SCRIPT_OPTION}');
    expect(own).toBeGreaterThan(0);
    expect(own).toBeLessThan(source.indexOf('PRESENTATION_PATHS.map'));
    expect(source.slice(source.lastIndexOf('{step === 3 && <>{isPresentation ?', own), own)).toContain('isPresentation ?');
  });
});
