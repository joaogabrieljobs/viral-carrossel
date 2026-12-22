/**
 * Pipeline do modo narrativo no carrossel Livre social (MODOS 1312, 15/12).
 *
 * Diagnóstico real (DIAG 1512, editorial, GLM-4.7): o bloco ROTEIRO DO MODO
 * pedia o campo "funcao", mas o contrato final do Livre social substituía o
 * JSON e não o listava; o modelo não devolveu nenhum "funcao" e seguiu o
 * esqueleto do material ("Passos: 01 02 03" + "CTA:"). Os 9 modos saíram com
 * a mesma estrutura.
 *
 * Etapas com trava, cada uma barra a seguinte:
 * 1. Material: fatos em lista solta, sem numeração nem ordem original; CTA à parte.
 * 2. Roteiro: papéis do modo (narrativeFunctionIds) obrigatórios e conferidos;
 *    material que não sustenta o modo para antes do texto.
 * 3. Texto: chamada para ação só no card de fecho.
 */
import { NARRATIVE_SEQUENCES, narrativeFunctionIds } from './narrative-sequence.js';
import { narrativeModeMaterialNotice } from './presentation.js';

const CTA_LINE = /(?:^|\n|\s)(?:CTA|Chamada(?: para a[cç][aã]o)?)\s*:\s*([^\n]+?)\s*(?=\n|$)/iu;
const STEP_LABEL = /\b(?:Passos?|Etapas?|Steps?)\s*:\s*/giu;
const STEP_NUMBER = /(?:^|\s)(?:\d{1,2}[.)º°]?|[•\-–])\s+(?=\p{Lu})/gu;

const plain = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const clean = value => String(value || '').replace(/\s+/g, ' ').replace(/^[\s,;:.]+|[\s,;:]+$/g, '').trim();

/** Modo com roteiro próprio (none segue o pedido). */
export function hasNarrativeRoles(modeId) {
  return modeId !== 'none' && Object.hasOwn(NARRATIVE_SEQUENCES, modeId);
}

/** CTA declarada no material ("CTA: Escolher plano e começar."). */
export function materialCta(source) {
  const match = String(source || '').match(CTA_LINE);
  return match ? clean(match[1]).replace(/[.!]+$/u, '') : '';
}

/**
 * Etapa 1. Desmonta o material em fatos soltos: tira rótulo de passos, a
 * numeração e a CTA, separa os parênteses e embaralha de forma determinística
 * (ordem alfabética), para o roteiro não herdar a sequência do material.
 */
export function disassembleMaterial(source) {
  const raw = String(source || '');
  const cta = materialCta(raw);
  const body = raw.replace(CTA_LINE, ' ').replace(STEP_LABEL, ' ').replace(STEP_NUMBER, ' ');
  const pieces = [];
  for (const sentence of body.split(/(?<=[.!?])\s+|\n+/u)) {
    const outside = sentence.replace(/\([^)]*\)/g, ' ');
    const inside = [...sentence.matchAll(/\(([^)]*)\)/g)].map(match => match[1]);
    for (const part of [...outside.split(/;\s*/u), ...inside.flatMap(item => item.split(/;\s*/u))]) {
      const fact = clean(clean(part).replace(/[.;!?]+$/u, ''));
      if (fact.split(/\s+/u).length >= 2) pieces.push(fact);
    }
  }
  const seen = new Set();
  const facts = pieces.filter(fact => {
    const key = plain(fact);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => plain(a).localeCompare(plain(b)));
  const hadSequence = /\b(?:Passos?|Etapas?|Steps?)\s*:|(?:^|\s)0?[1-9]\s+\p{Lu}/u.test(raw);
  return { facts, cta, hadSequence };
}

/** Linhas do material que trazem esqueleto (passos numerados ou CTA). */
function skeletonLines(source) {
  return String(source || '').split('\n').map(line => line.trim())
    .filter(line => line.length > 40 && (/\b(?:Passos?|Etapas?|Steps?)\s*:/iu.test(line) || CTA_LINE.test(` ${line}`) || /(?:^|\s)0?[1-9]\s+\p{Lu}/u.test(line)));
}

/**
 * Troca o material com esqueleto, onde quer que ele apareça no pedido, pela
 * lista solta. As auditorias de fato continuam usando o material original.
 */
export function replaceMaterialSkeleton(prompt, source, materialView) {
  let out = String(prompt || '');
  for (const line of skeletonLines(source)) out = out.split(line).join(materialView);
  return out;
}

export function buildDisassembledMaterial({ facts, cta }) {
  return `FATOS DO MATERIAL (lista solta, fora de ordem; não é roteiro nem passo a passo):
${facts.map(fact => `- ${fact}`).join('\n')}${cta ? `\nCHAMADA PARA AÇÃO DO MATERIAL (só no último card): ${cta}` : ''}`;
}

// Tom separado da estrutura: muda a voz, nunca os fatos.
const MODE_VOICE = Object.freeze({
  editorial: 'Voz de autoridade: títulos afirmativos e completos, frases médias, nada de pergunta na capa.',
  how_to: 'Voz de instrução: verbo no imperativo no início do título, frases curtas e práticas.',
  storytelling: 'Voz de narrativa: passado e presente marcando momentos, frases que encadeiam (então, depois, agora).',
  viral: 'Voz de gancho: capa em pergunta ou contraste curto, títulos de até 6 palavras, ritmo rápido, uma ideia por frase.',
  pain: 'Voz de empatia: a capa nomeia o incômodo com as palavras do material, segunda pessoa, frases curtas.',
  deep: 'Voz de análise: títulos que dizem por que ou como, frases mais longas que ligam causa e efeito do material.',
  jornalistico: 'Voz de notícia: lide objetivo na capa (quem, o quê), sem adjetivo de opinião, terceira pessoa.',
  sensacionalista: 'Voz de alto impacto: capa curta e forte (até 6 palavras), verbo de ação, contraste e urgência sem exagerar fato; nenhum título calmo ou descritivo.',
});

export function modeVoiceRule(modeId) {
  return MODE_VOICE[modeId] || '';
}

/**
 * Etapa 2 (contrato). Vai no FIM do pedido, depois do contrato do Livre
 * social, e repete "funcao" no JSON final: no diagnóstico, o último JSON do
 * pedido venceu o roteiro.
 */
export function buildRoleContract(modeId, count) {
  const roles = narrativeFunctionIds(modeId, count);
  if (!roles.length) return '';
  const label = NARRATIVE_SEQUENCES[modeId]?.label || modeId;
  return `ROTEIRO OBRIGATÓRIO DO MODO «${label}» — prevalece sobre a ordem do material:
- Cada item de slides traz o campo "funcao", nesta ordem exata: ${roles.map((role, index) => `${index + 1} ${role}`).join(' | ')}.
- Primeiro decida o papel de cada card; depois escolha, da lista de fatos, os que cumprem esse papel. A ordem e a numeração do material não são o roteiro.
- Não use "Passo", "Etapa" ou números de passo no título nem no eyebrow, salvo no modo Ensinar passo a passo.
- A chamada para ação aparece só no último card, no título ou no subtitle; nunca no meio do corpo de outro card.
- Não use **destaque** nem cor em palavra solta.
- ${modeVoiceRule(modeId)}
- No JSON final, cada slide inclui "funcao": {"slides":[{"funcao":"${roles[0]}","title":"",...}]}.`;
}

/** Etapa 2 (conferência): papéis devolvidos × papéis do modo. */
export function auditNarrativeRoles(rawSlides, modeId, count) {
  const expected = narrativeFunctionIds(modeId, count);
  const list = Array.isArray(rawSlides) ? rawSlides : [];
  const got = list.map(slide => clean(slide?.funcao).toUpperCase());
  const mismatched = expected.map((role, index) => (plain(got[index]) === plain(role) ? -1 : index)).filter(index => index >= 0);
  return { expected, got, mismatched, ok: list.length === expected.length && mismatched.length === 0 };
}

/** Etapa 2 (barreira): material que não sustenta o modo para antes do texto. */
export function narrativeMaterialBarrier(modeId, source) {
  if (!hasNarrativeRoles(modeId)) return '';
  return narrativeModeMaterialNotice(modeId, source) || '';
}

export class NarrativePipelineStop extends Error {
  constructor(message, { code, stage, details } = {}) {
    super(message);
    this.name = 'NarrativePipelineStop';
    this.code = code;
    this.stage = stage;
    this.details = details;
  }
}

/** Etapa 3: CTA fora do card de fecho (MO-05). */
export function ctaOutsideClosing(slides, cta) {
  const run = plain(cta).match(/[a-z0-9]+/g) || [];
  if (run.length < 2) return [];
  const list = Array.isArray(slides) ? slides : [];
  return list.slice(0, -1).flatMap((slide, slideIndex) => ['subtitle', 'bodyAfterImage', 'title']
    .filter(field => {
      const tokens = plain(slide?.[field]).match(/[a-z0-9]+/g) || [];
      return tokens.some((_, start) => run.every((word, k) => tokens[start + k] === word));
    }).map(field => ({ slideIndex, field })));
}

/** Remove a CTA colada no corpo de card que não é o fecho (frase inteira). */
export function stripCtaOutsideClosing(slides, cta) {
  const hits = ctaOutsideClosing(slides, cta);
  if (!hits.length) return slides;
  const run = plain(cta);
  return slides.map((slide, index) => {
    const fields = hits.filter(hit => hit.slideIndex === index && hit.field !== 'title').map(hit => hit.field);
    if (!fields.length) return slide;
    const next = { ...slide };
    for (const field of fields) {
      next[field] = String(next[field] || '').split(/(?<=[.!?])\s+/u)
        .filter(sentence => !plain(sentence).includes(run)).join(' ').trim();
    }
    return next;
  });
}

/** MO-06: destaque só quando o roteiro marcar; o roteiro do modo não marca. */
export function stripUnmarkedEmphasis(slides) {
  return (Array.isArray(slides) ? slides : []).map(slide => {
    const next = { ...slide };
    for (const field of ['title', 'subtitle', 'bodyAfterImage']) {
      if (typeof next[field] === 'string') next[field] = next[field].replace(/\*\*(.+?)\*\*/gu, '$1');
    }
    if (next.design && Array.isArray(next.design.emphasis) && next.design.emphasis.length) next.design = { ...next.design, emphasis: [] };
    return next;
  });
}

const STEP_TAG = /^\s*(?:passo|etapa|step)\s*0?(\d{1,2})\s*[:.)\-–·]?\s*/iu;
const plainText = value => String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * MO-11 (aceite 15/12, modo none): "PASSO 01" no rótulo e "Passo 01: junte o
 * material" no título. O número fica só no rótulo; o título perde o prefixo.
 */
export function dedupeStepNumbers(slides) {
  return (Array.isArray(slides) ? slides : []).map(slide => {
    const eyebrow = String(slide?.eyebrow || '').match(STEP_TAG);
    const title = String(slide?.title || '').match(STEP_TAG);
    if (!eyebrow || !title || Number(eyebrow[1]) !== Number(title[1])) return slide;
    const rest = String(slide.title).slice(title[0].length).trim();
    if (!rest) return slide;
    return { ...slide, title: rest.charAt(0).toUpperCase() + rest.slice(1) };
  });
}

/**
 * MO-02 (aceite 15/12): a revisão automática, segunda chamada, devolvia o que o
 * rascunho já tinha corrigido. Modo 8: eyebrow "PASSO 1" no card 3; modo 6:
 * subtítulo do card 1 copiado no card 2. Depois da revisão, fora do Ensinar
 * passo a passo, rótulo ou título de passo volta ao texto do rascunho (ou sai),
 * campo que a revisão deixou igual ao de outro card volta ao rascunho, e a CTA
 * e o destaque passam de novo pelas travas da etapa 3.
 */
export function guardReviewedSlides(reviewed, draft, { modeId, cta = '' } = {}) {
  const before = Array.isArray(draft) ? draft : [];
  let slides = (Array.isArray(reviewed) ? reviewed : []).map((slide, index) => {
    const original = before[index] || {};
    const next = { ...slide };
    if (modeId !== 'how_to') {
      if (STEP_TAG.test(String(next.eyebrow || '')) && !STEP_TAG.test(String(original.eyebrow || ''))) {
        next.eyebrow = typeof original.eyebrow === 'string' ? original.eyebrow : '';
      }
      if (STEP_TAG.test(String(next.title || '')) && !STEP_TAG.test(String(original.title || ''))) {
        next.title = original.title ?? next.title;
      }
    }
    return next;
  });
  slides = slides.map((slide, index) => {
    const original = before[index] || {};
    const next = { ...slide };
    for (const field of ['title', 'subtitle', 'bodyAfterImage']) {
      const value = plainText(next[field]);
      if (!value || value === plainText(original[field])) continue;
      const copied = slides.some((other, otherIndex) => otherIndex !== index
        && ['title', 'subtitle', 'bodyAfterImage'].some(key => plainText(other?.[key]) === value));
      if (copied) next[field] = original[field] ?? next[field];
    }
    return next;
  });
  // Aceite 18/12 (modo 6): a revisão trocou o título do fecho "Escolher plano
  // e começar" alegando que "repetia o CTA". A chamada do material que o
  // rascunho pôs no fecho não sai na revisão: volta o campo original.
  if (cta && slides.length > 1) {
    const last = slides.length - 1;
    const run = plain(cta);
    const fields = ['title', 'subtitle', 'bodyAfterImage'];
    const had = fields.find(field => plain(before[last]?.[field]).includes(run));
    const keeps = fields.some(field => plain(slides[last]?.[field]).includes(run));
    if (had && !keeps) slides[last] = { ...slides[last], [had]: before[last][had] };
  }
  return stripUnmarkedEmphasis(cta ? stripCtaOutsideClosing(slides, cta) : slides);
}
