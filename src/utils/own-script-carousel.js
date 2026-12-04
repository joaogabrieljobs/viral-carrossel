/**
 * "Já tenho o roteiro" no carrossel (03/12): a pessoa entrega o texto de cada
 * card e o Moont só diagrama. Reaproveita o reconhecimento, a conferência
 * literal e a montagem em código da apresentação (own-script.js); aqui ficam o
 * pedido próprio do carrossel, o encaixe nos limites do card social e a
 * legenda da publicação, que recebe o texto que não coube no card. Funções
 * puras: nada aqui chama IA nem lê estado.
 */
import { INSTAGRAM_CAPTION_LIMIT } from './editorial-strategy.js';
import { socialTextLimits } from './social-generation.js';
import { auditOwnScriptFidelity, composeOwnScriptSlide, ownScriptParallelRuns } from './own-script.js';
import { cutPoints, splitSentences } from './text-units.js';

const join = (parts, separator = '\n') => parts.map(part => String(part || '').trim()).filter(Boolean).join(separator);
const chars = text => Array.from(String(text || '')).length;
const pairs = text => (String(text || '').match(/\*\*/g) || []).length;

/** Fecha o negrito aberto no corte: "**a b" + "c**" viram "**a b**" + "**c**". */
function balance(kept, rest) {
  if (!rest || pairs(kept) % 2 === 0) return [kept, rest];
  return [`${kept}**`, `**${rest}`];
}

/**
 * Corta `text` para caber em `maxChars` e `maxLines`, no fim de frase ou de
 * linha; senão, no último espaço. Nenhuma palavra muda: o que sobra é devolvido
 * inteiro. Mede o texto como está (com os marcadores de negrito), o que nunca
 * passa do limite visível.
 */
export function cutToFit(text, { maxChars = Infinity, maxLines = Infinity } = {}) {
  const source = String(text || '').trim();
  if (!source) return ['', ''];
  const allLines = source.split('\n');
  let kept = allLines.slice(0, maxLines).join('\n');
  let rest = allLines.slice(maxLines).join('\n');
  if (chars(kept) > maxChars) {
    const window = Array.from(kept).slice(0, maxChars + 1).join('');
    // Fim de frase ou de linha; o "." de um item ("4.") não é fim de frase (teste real 03/12).
    let cut = -1;
    for (const point of cutPoints(window)) if (point <= maxChars) cut = point;
    if (cut <= 0) cut = window.lastIndexOf(' ');
    if (cut <= 0) return ['', source];
    rest = join([kept.slice(cut), rest]);
    kept = kept.slice(0, cut).trim();
  }
  return balance(kept.trim(), rest.trim());
}

// Citação entre aspas, do sinal que abre ao que fecha.
const QUOTED_TITLE_RE = /^["“«][^"“”«»]+["”»]$/u;
const wordsOf = text => (text ? text.split(/\s+/u) : []);

/**
 * Título dentro do limite de caracteres e de palavras; o resto volta para o
 * apoio. Reteste 04/12 (M5): o corte era na última palavra que cabia, e a
 * citação "Eu achava que não tinha jeito pra isso. Saí com seis canecas."
 * saía com o título em "Saí com". Agora o corte é sempre em frase inteira:
 * - citação entre aspas que cabe nos caracteres fica inteira no título, até
 *   1,5× o limite de palavras (a letra do título reduz);
 * - senão, as frases inteiras do começo que cabem; o resto abre o apoio;
 * - só um título de uma frase só, mais longo que o limite, é cortado em
 *   palavra (não há fim de frase onde cortar).
 */
// Citação seguida da autoria na mesma linha, com ou sem travessão:
// '"…" Ana, aluna de março' ou '"…" — Ana' (reteste real 04/12).
const QUOTE_AUTHOR_RE = /^(["“«][^"“”«»]+["”»])\s*(?:[—–-]\s*)?([^"“”«»\s][^"“”«»]*)$/u;
const AUTHOR_MAX_CHARS = 80;
// Aspas abertas no fim do trecho: o corte cairia dentro da citação.
const openQuote = value => {
  const straight = (value.match(/"/g) || []).length % 2 === 1;
  const curly = (value.match(/“/g) || []).length > (value.match(/”/g) || []).length;
  const guillemet = (value.match(/«/g) || []).length > (value.match(/»/g) || []).length;
  return straight || curly || guillemet;
};

function fitTitle(title, limits) {
  const text = String(title || '').trim();
  const fits = value => chars(value) <= limits.title && wordsOf(value).length <= limits.titleWords;
  if (fits(text)) return [text, ''];
  const quoteFits = value => QUOTED_TITLE_RE.test(value) && chars(value) <= limits.title && wordsOf(value).length <= Math.ceil(limits.titleWords * 1.5);
  if (quoteFits(text)) return [text, ''];
  // Reteste real 04/12 (M5): autoria na mesma linha da citação. A citação
  // inteira fica no título e a autoria abre o apoio.
  const attributed = text.match(QUOTE_AUTHOR_RE);
  if (attributed && quoteFits(attributed[1].trim()) && chars(attributed[2]) <= AUTHOR_MAX_CHARS
    && wordsOf(attributed[2].trim()).length <= 10 && !/[.!?…]$/u.test(attributed[2].trim())) {
    return [attributed[1].trim(), attributed[2].trim()];
  }
  const sentences = splitSentences(text);
  let count = 0;
  while (count < sentences.length && fits(sentences.slice(0, count + 1).join(' '))) count += 1;
  // Nunca cortar com aspas abertas: o título termina fora da citação.
  while (count > 0 && openQuote(sentences.slice(0, count).join(' '))) count -= 1;
  if (count) return balance(sentences.slice(0, count).join(' '), sentences.slice(count).join(' '));
  const words = wordsOf(text);
  count = Math.min(words.length, limits.titleWords);
  while (count > 1 && chars(words.slice(0, count).join(' ')) > limits.title) count -= 1;
  // Também em palavra: o corte fica antes das aspas que abrem.
  let outside = count;
  while (outside > 1 && openQuote(words.slice(0, outside).join(' '))) outside -= 1;
  if (!openQuote(words.slice(0, outside).join(' '))) count = outside;
  return balance(words.slice(0, count).join(' '), words.slice(count).join(' '));
}

/**
 * Card dentro do contrato de texto do carrossel (`socialTextLimits`): título,
 * apoio (subtitle) e, quando o layout tem, o corpo depois da imagem. O que não
 * cabe vai para `speakerNotes` do card, na ordem, antes das notas que a IA já
 * deixou. `bodyAllowed: false` leva o corpo para o fim do apoio (o layout não
 * o mostra). Nada é cortado sem ir para as notas.
 */
export function fitOwnScriptCard(slide, { densityId, bodyAllowed = true } = {}) {
  const limits = socialTextLimits({ densityId });
  const [title, titleRest] = fitTitle(slide?.title, limits);
  const rawBody = String(slide?.bodyAfterImage || '').trim();
  const support = join([titleRest, slide?.subtitle, bodyAllowed ? '' : rawBody]);
  // Lista de itens paralelos no apoio (M11): um item por linha, todos no mesmo
  // nível; a lista conta como uma linha do contrato, e o limite de caracteres
  // continua valendo.
  const listExtra = Math.max(0, ...ownScriptParallelRuns(support).map(run => run.length - 1));
  const [subtitle, subtitleRest] = cutToFit(support, { maxChars: Math.min(limits.subtitle, limits.support), maxLines: limits.maxLines + listExtra });
  let body = '';
  let bodyRest = '';
  if (bodyAllowed && rawBody) {
    const budget = Math.min(limits.bodyAfterImage, limits.support - chars(subtitle) - (subtitle ? 1 : 0));
    [body, bodyRest] = budget > 0 ? cutToFit(rawBody, { maxChars: budget, maxLines: limits.maxLines }) : ['', rawBody];
  }
  const notes = join([subtitleRest, bodyRest, slide?.speakerNotes]);
  return { ...slide, title, subtitle, bodyAfterImage: body, speakerNotes: notes };
}

/** Card montado em código com o texto inteiro do bloco, já dentro dos limites do carrossel. */
export function composeOwnScriptCard(slide, blockText, { densityId } = {}) {
  // Montado em código, o texto vai em título e apoio; o corpo fica vazio.
  const composed = composeOwnScriptSlide(blockText);
  return fitOwnScriptCard({ ...slide, ...composed, presentationBlocks: [], eyebrow: '' }, { densityId, bodyAllowed: false });
}

/** Conferência do card contra o bloco da pessoa (mesma regra da apresentação). */
export function auditOwnScriptCard(slide, blockText) {
  return auditOwnScriptFidelity(slide, blockText);
}

/**
 * Legenda da publicação: a legenda escrita pela IA e, depois dela, o texto que
 * não coube nos cards, na ordem dos cards. Se a soma passar do limite do
 * Instagram, a legenda da IA sai primeiro; o texto da pessoa nunca é cortado
 * (acima do limite, a legenda fica inteira e `overLimit` avisa).
 */
export function ownScriptPostCaption(aiCaption, overflow = [], limit = INSTAGRAM_CAPTION_LIMIT) {
  const caption = String(aiCaption || '').trim();
  const extra = join(overflow, '\n\n');
  if (!extra) return { caption, droppedAiCaption: false, overLimit: false };
  const full = join([caption, extra], '\n\n');
  if (chars(full) <= limit) return { caption: full, droppedAiCaption: false, overLimit: false };
  return { caption: extra, droppedAiCaption: !!caption, overLimit: chars(extra) > limit };
}

/** Lista "1, 2 e 3" para os avisos. */
export function ownScriptList(numbers) {
  const list = numbers.map(String);
  return list.length > 1 ? `${list.slice(0, -1).join(', ')} e ${list.at(-1)}` : list[0] || '';
}

/** Aviso do projeto (materialNotice) sobre o roteiro próprio do carrossel. */
export function ownScriptCarouselNotice(report) {
  if (!report) return '';
  const cards = indexes => `${indexes.length === 1 ? 'No card' : 'Nos cards'} ${ownScriptList(indexes.map(index => index + 1))}`;
  return [
    report.movedToCaption?.length ? `${cards(report.movedToCaption)}, parte do seu texto não cabia e foi para a Legenda da publicação.` : '',
    report.composedInCode?.length ? `${cards(report.composedInCode)}, o Moont manteve o seu texto em título e apoio.` : '',
    report.captionOverLimit ? `A Legenda da publicação passou de ${INSTAGRAM_CAPTION_LIMIT.toLocaleString('pt-BR')} caracteres; encurte antes de publicar.` : '',
  ].filter(Boolean).join(' ');
}

const blockList = script => (script?.blocks || []).map(item => `BLOCO ${item.number}\n${item.text}`).join('\n\n');

/**
 * Regra do pedido do carrossel no roteiro próprio. Vai no fim do pedido, acima
 * de qualquer outra instrução (modo narrativo, objetivo, capa de 8 palavras,
 * CTA do fecho e limites não autorizam reescrever).
 */
export function buildOwnScriptCarouselRule(script, { socialFree = false, bodyCards = [] } = {}) {
  const fields = ['title', 'subtitle'];
  if (socialFree) fields.push('bodyAfterImage', 'um bloco de presentationBlocks quando o trecho for lista, etapas, números ou comparação');
  else if (bodyCards.length) fields.push(`bodyAfterImage (só ${bodyCards.length === 1 ? 'no card' : 'nos cards'} ${ownScriptList(bodyCards.map(index => index + 1))})`);
  const preamble = String(script?.preamble || '').trim();
  return `TEXTO LITERAL DA PESSOA — REGRA DESTE CARROSSEL, ACIMA DE QUALQUER OUTRA INSTRUÇÃO DESTE PEDIDO:
A pessoa já escreveu o texto de cada card. Gere exatamente ${script.count} cards: o card N usa somente o BLOCO N abaixo, com as mesmas palavras e na mesma ordem. Não funda, reordene, divida, omita nem crie cards.
- Você decide apenas onde cada trecho fica (${fields.join(', ')}) e escolhe imagem, cena e composição de cada card.
- Não reescreva, não resuma, não traduza, não corrija e não acrescente palavras, nem em cabeçalhos de tabela. Modo narrativo, objetivo, limites de caracteres, regra de capa ou de fecho e estilo deste pedido não autorizam reescrever.
- Rótulos como "Título:" ou "Subtítulo:" indicam o campo e não aparecem no card.
- O que não couber nos limites do card vai inteiro, com as mesmas palavras, para speakerNotes do card; o Moont leva esse texto para a legenda da publicação. speakerNotes só repete trechos do próprio bloco.${socialFree ? '\n- eyebrow: de 1 a 3 palavras tiradas do próprio bloco, em caixa alta, ou "".' : ''}
- caption segue o contrato de legenda deste pedido e não substitui texto dos cards.
${preamble ? `CONTEXTO ANTES DO ROTEIRO (não é texto de card):\n${preamble}\n` : ''}<roteiro_por_card>
${blockList(script)}
</roteiro_por_card>`;
}
