/**
 * Relatório 09/12 (item 23): fundo de um slide só, sem IA. O campo `customBg`
 * já existia, mas só a conversa com IA gravava. O controle "Fundo deste slide"
 * usa a mesma régua da conversa (settleBackgroundChange): a tinta que deixaria
 * de ler sobre a cor nova troca pela primeira legível da paleta.
 *
 * Devolve o patch para `updateSlide`, ou null quando a cor não é um hex
 * completo (o campo de texto ainda está sendo digitado). `color` nulo limpa o
 * fundo do slide e ele volta a seguir o fundo do projeto.
 */
import { settleBackgroundChange } from './chat-background.js';

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function slideBackgroundPatch(slide, color, { brand = {} } = {}) {
  if (color == null || color === '') return { customBg: undefined };
  const value = String(color).trim();
  if (!HEX.test(value)) return null;
  const after = settleBackgroundChange(slide || {}, { ...(slide || {}), customBg: value }, { brand });
  const patch = { customBg: value };
  for (const [key, next] of Object.entries(after)) {
    if (key !== 'customBg' && next !== slide?.[key]) patch[key] = next;
  }
  return patch;
}
