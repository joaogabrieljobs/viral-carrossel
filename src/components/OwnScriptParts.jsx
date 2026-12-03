// "Já tenho o roteiro" (docs/superpowers/specs/2026-12-01-ja-tenho-o-roteiro-design.md):
// textos e botões do modo no assistente de apresentação. Sem estado.
import React from 'react';

export const OWN_SCRIPT_OPTION = Object.freeze({
  label: 'Já tenho o roteiro',
  desc: 'Você traz o texto de cada slide. O Moont diagrama, sem reescrever.',
  example: 'Slide 1, Slide 2, Slide 3… cada um com o seu texto.',
});
// Carrossel (03/12): a mesma opção, com cards.
export const OWN_SCRIPT_CAROUSEL_OPTION = Object.freeze({
  label: 'Já tenho o roteiro',
  desc: 'Você traz o texto de cada card. O Moont diagrama, sem reescrever.',
  example: 'Card 1, Card 2, Card 3… cada um com o seu texto.',
});
export const OWN_SCRIPT_REVIEW_LABEL = 'Já tenho o roteiro · texto mantido';

/** Orientação no passo Narrativa, com a opção marcada. */
export function OwnScriptGuide({ found, onGoToContent, carousel = false }) {
  const unit = carousel ? 'card' : 'slide';
  const label = carousel ? 'Card' : 'Slide';
  return <div className="vc-create-note" role="status" data-vc-own-script-guide>
    <p>{`Cole o texto no campo Texto de apoio, no passo Conteúdo, com um bloco por ${unit}. Comece cada bloco com "${label} 1", "${label} 2" e assim por diante${carousel ? ', ou separe os blocos com uma linha "---"' : ''}. Se quiser indicar o título, escreva "Título:" na primeira linha do bloco.`}{carousel ? ' O que não couber no card vai para a Legenda da publicação.' : ''}</p>
    {!found && <p><strong>{`Ainda não encontrei os blocos "${label} 1", "${label} 2"… no Texto de apoio.`}</strong> <button type="button" className="vc-btn vc-btn-ghost" onClick={onGoToContent}>Ir para o Conteúdo</button></p>}
  </div>;
}

/** Aviso no passo Conteúdo quando há blocos "Slide N" no texto de apoio. */
// `heading: false` (carrossel com o aviso do roteiro explícito já na tela): sem
// repetir "Roteiro reconhecido", só a oferta do texto literal.
export function OwnScriptNotice({ count, active, onUse, onDrop, unit = 'slides', heading = true }) {
  return <div className="vc-create-note" role="status" data-vc-own-script-notice>
    {heading
      ? <p><strong>{`Roteiro reconhecido: ${count} ${unit}.`}</strong>{active ? ' O texto de cada bloco será mantido, na ordem informada.' : ''}</p>
      : <p>{active ? 'O texto de cada bloco será mantido, na ordem informada, sem reescrever.' : 'Quer manter o texto de cada card exatamente como está, sem reescrever?'}</p>}
    {active
      ? <button type="button" className="vc-btn vc-btn-ghost" onClick={onDrop}>Não usar como roteiro</button>
      : <button type="button" className="vc-btn vc-btn-ghost" onClick={onUse}>Usar como roteiro</button>}
  </div>;
}

/** Nota do passo Quantidade: o número é o de blocos. */
export function OwnScriptCountNote({ count, carousel = false }) {
  return <p role="status" className="vc-create-note"><strong>{`Roteiro reconhecido: ${count} ${carousel ? 'cards' : 'slides'}.`}</strong>{carousel ? ' Para mudar a quantidade, adicione ou remova blocos no conteúdo.' : ' Para mudar a quantidade, adicione ou remova blocos "Slide" no conteúdo.'}</p>;
}
