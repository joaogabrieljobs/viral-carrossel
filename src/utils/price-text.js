/**
 * Preço não quebra entre a moeda e o número ("R$" numa linha e "18" na outra;
 * revisão de tela de 21/12/2026). Só para DESENHAR o card: o texto salvo e o
 * campo de edição continuam com o espaço comum.
 */
export function keepPriceTogether(text) {
  return typeof text === 'string' ? text.replace(/(R\$|US\$|€|£) (?=\d)/g, '$1\u00a0') : text;
}
