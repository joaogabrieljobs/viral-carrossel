// O pedido do Livre social exige o campo "funcao" por card, na ordem do modo
// (MO-02, 15/12), e o app para a geração quando a IA não o devolve. A IA
// simulada lê os papéis do próprio pedido, como a real.
export function withNarrativeRoles(prompt, draft) {
  const order = String(prompt || '').match(/traz o campo "funcao", nesta ordem exata: ([^\n]+)/);
  if (!order || !Array.isArray(draft?.slides)) return draft;
  const roles = order[1].replace(/\.$/, '').split(' | ').map(item => item.replace(/^\d+ /, ''));
  return { ...draft, slides: draft.slides.map((slide, index) => ({ ...slide, funcao: roles[index] })) };
}
