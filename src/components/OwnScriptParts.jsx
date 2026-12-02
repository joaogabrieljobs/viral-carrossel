// "Já tenho o roteiro" (docs/superpowers/specs/2026-12-01-ja-tenho-o-roteiro-design.md):
// textos e botões do modo no assistente de apresentação. Sem estado.
import React from 'react';

export const OWN_SCRIPT_OPTION = Object.freeze({
  label: 'Já tenho o roteiro',
  desc: 'Você traz o texto de cada slide. O Moont diagrama, sem reescrever.',
  example: 'Slide 1, Slide 2, Slide 3… cada um com o seu texto.',
});
export const OWN_SCRIPT_REVIEW_LABEL = 'Já tenho o roteiro · texto mantido';

/** Orientação no passo Narrativa, com a opção marcada. */
export function OwnScriptGuide({ found, onGoToContent }) {
  return <div className="vc-create-note" role="status" data-vc-own-script-guide>
    <p>Cole o texto no campo Texto de apoio, no passo Conteúdo, com um bloco por slide. Comece cada bloco com "Slide 1", "Slide 2" e assim por diante. Se quiser indicar o título, escreva "Título:" na primeira linha do bloco.</p>
    {!found && <p><strong>Ainda não encontrei os blocos "Slide 1", "Slide 2"… no Texto de apoio.</strong> <button type="button" className="vc-btn vc-btn-ghost" onClick={onGoToContent}>Ir para o Conteúdo</button></p>}
  </div>;
}

/** Aviso no passo Conteúdo quando há blocos "Slide N" no texto de apoio. */
export function OwnScriptNotice({ count, active, onUse, onDrop }) {
  return <div className="vc-create-note" role="status" data-vc-own-script-notice>
    <p><strong>Roteiro reconhecido: {count} slides.</strong>{active ? ' O texto de cada bloco será mantido, na ordem informada.' : ''}</p>
    {active
      ? <button type="button" className="vc-btn vc-btn-ghost" onClick={onDrop}>Não usar como roteiro</button>
      : <button type="button" className="vc-btn vc-btn-ghost" onClick={onUse}>Usar como roteiro</button>}
  </div>;
}

/** Nota do passo Quantidade: o número é o de blocos. */
export function OwnScriptCountNote({ count }) {
  return <p role="status" className="vc-create-note"><strong>Roteiro reconhecido: {count} slides.</strong> Para mudar a quantidade, adicione ou remova blocos "Slide" no conteúdo.</p>;
}
