import { applyFullPhotoPages, applyPresentationImageDensity } from './presentation-image-density.js';
import { normalizePresentationEyebrow } from './presentation-eyebrow.js';
import { isGenerationCancelled, throwIfGenerationCancelled } from './generation-control.js';
import { PROVIDER_OUTAGE_CODES } from '../../shared/ai-provider-errors.js';
import { isPersoHybridDensity, isTendenciaCulturaPreset } from './generation-prompts.js';
import { normalizeInstagramCaption } from './editorial-strategy.js';
import { isPitchPath, cleanPitchSlide, cleanPitchText } from './pitch-content.js';
import { presentationAIOptions, buildPresentationReviewRules, getPresentationPath } from './presentation.js';
import { buildPresentationPlanBlock, attachPresentationPlan, presentationPlanSchema } from './presentation-plan.js';
import { applyCreativeDirectionToDraft, creativeDirectorSlides, runCarouselCreativeDirector, runCreativeDirector } from './creative-director.js';
import { normalizeVisualBible, visualBibleHasPerson } from './visual-bible.js';
import { withoutNamedPersonAppearance } from './named-person-appearance.js';
import { AI_INVALID_FORMAT } from './parsers.js';
import { planReviewSource } from './plan-review.js';
import { generatePresentationPlan, parsePresentationPlanResponse, presentationResponseMetadata } from './presentation-planning.js';
import { PRESENTATION_BLOCK_CAPACITY, buildPresentationBlocksPrompt, keepChart, describePresentationBlockProblem, fitComparisonRows, iconsToSteps, mapPresentationBlockStrings, normalizePresentationBlocks, presentationBlockTextForNotes } from './presentation-quality.js';
import { finishFreeDraft, purposeLabel } from './free-draft.js';
import { textUnits } from './text-units.js';
import { generatedTableChart, withGeneratedTableCharts } from './chart-data.js';
import { applyCarouselImageDensity, carouselImageDensityPrompt, normalizeCarouselImageDensity } from './carousel-image-density.js';
import { auditOwnScriptFidelity, buildOwnScriptWritingRule, composeOwnScriptSlide, evenOwnScriptSteps, fitOwnScriptSlide, ownScriptBlockMissesItems, ownScriptHasMarkdownTable, ownScriptKeepsLevels, ownScriptKeepsUnits, ownScriptOnlyInNotes, withOwnScriptNotes } from './own-script.js';
import { buildOwnScriptCarouselRule, composeOwnScriptCard, fitOwnScriptCard, ownScriptPostCaption } from './own-script-carousel.js';
import { requiresSocialTitles, recoverSocialTitle, recoverSocialTitleForEditing, missingSocialTitleIndexes, auditSocialTextDensity, buildSocialTextLimitsPrompt } from './social-generation.js';
import { auditDraftFactuality, auditUnsupportedCommercialClaims, buildFactualGroundingPrompt, cleanSpeakerNotes, buildReviewFactCheckPrompt, goalTitleAsFactSlides, groundPresentationBlocks, replaceEmDashes, splitBriefingNotes } from './factual-grounding.js';
import { auditNarrativeRoles, buildDisassembledMaterial, buildRoleContract, dedupeStepNumbers, disassembleMaterial, guardReviewedSlides, hasNarrativeRoles, materialCta, narrativeMaterialBarrier, NarrativePipelineStop, replaceMaterialSkeleton, stripCtaOutsideClosing, stripUnmarkedEmphasis } from './narrative-pipeline.js';
import { buildSocialFreePrompt, buildSocialFreeReviewRules } from './social-free-prompt.js';
import { normalizeSocialFreePlan, socialPlanAfterReview } from './social-free-plan.js';
export { auditUnsupportedCommercialClaims } from './factual-grounding.js';

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasOwn = (o, key) => Object.prototype.hasOwnProperty.call(o, key);
const PRESENTATION_TEXT_FIELDS = ['title', 'subtitle', 'bodyAfterImage'];
export const PRESENTATION_REVIEW_SYSTEM_PROMPT = `Você é o revisor factual e editorial de uma apresentação existente. Sua única entrega é um objeto JSON de correções {"edits":[{"slideIndex":0,"reason":"problema concreto","title":"texto corrigido"}]}, com caption geral opcional. Nunca devolva slides, um novo deck, plano, evidências, raciocínio ou markdown. Use apenas os campos de correção permitidos no pedido.
Respeite integralmente as instruções atuais do usuário, inclusive limites para exemplos, exercícios, idioma, ficção e uso exclusivo dos dados fornecidos. As fontes originais são a base factual; rascunho, roteiro gerado e exemplos de estilo não comprovam nada. O roteiro orienta a estrutura e também pode conter erros.
Confira títulos, textos, blocos nativos, notas e resumo. Remova nomes, datas, fornecedores, cenários, compromissos e números que o rascunho acrescentou sem apoio ou sem autorização explícita. Chamar algo de fictício ou didático não autoriza inventar um exemplo quando o usuário pediu somente os dados fornecidos. Não resolva uma lacuna criando outro detalhe. Preserve condições, exclusões, modalidade, unidades, base, período e limitações; decisão pendente continua pendente. Aceite não implica encerramento contratual. Corrija apenas os campos necessários; preserve quantidade, ordem e conteúdo sustentado. Se não houver correção necessária, devolva {"edits":[]}.`;

function plannedReviewStructure(plan) {
  return `ROTEIRO — SOMENTE ESTRUTURA, NÃO É FONTE FACTUAL:
${JSON.stringify({ slides: (plan.slides || []).map(({ index, purpose, visualRole, question }) => ({ index, purpose, visualRole, question })) })}`;
}

export function presentationReviewBlockContract(nativeBlocks, free = false) {
  if (nativeBlocks === false) return 'Neste padrão personalizado presentationBlocks permanece [].';
  const range = type => `${PRESENTATION_BLOCK_CAPACITY[type].min}–${PRESENTATION_BLOCK_CAPACITY[type].max}`;
  const freeTypes = free ? `
- comparison com variant: "pairs": headers com 2 colunas e rows com até 7 pares de personalidade sustentados pelo material. Preserve todos os pares existentes; o limite comum de 5 linhas não se aplica a essa variante.
- quote: type, text (até 240, frase literal do material, sem aspas) e author ("" ou autoria como está no material).
- bignumber: type, value (até 16, com o número do material), label até 90 e detail opcional até 160.
- icons: type, items (${range('icons')} objetos com icon da lista fechada, title até 60 e body opcional até 140).` : '';
  return `CONTRATO DE PATCH PARA BLOCOS: só inclua presentationBlocks na edição se esse campo precisar mudar. O valor substitui o array existente: [] ou exatamente um bloco de um destes tipos:
- comparison: type, headers (2–4 strings até 80 caracteres), rows (${range('comparison')} linhas com o mesmo número de células dos cabeçalhos; cada célula até 240); preserve "chart" quando existir.
- metrics: type, items (${range('metrics')} objetos com label até 100, value até 48 e detail opcional até 180 caracteres).
- steps: type, items (${range('steps')} objetos com title até 100 e body opcional até 260 caracteres).${freeTypes}
Preserve o tipo e a ordem do bloco. Os valores devem vir das fontes originais; não preencha ausências com zero, nomes, datas, exemplos ou comparações inventadas. Não gere um objeto de slide ou configurações visuais dentro do patch.`;
}

function plannedReviewBriefing(config, planning, sources) {
  // Do not reuse the writing prompt: it includes layout recipes and example
  // decks that the reviewer must never mistake for this project's evidence.
  return `PEDIDO ATUAL E FONTES ORIGINAIS — DADOS PARA CONFERÊNCIA:
${JSON.stringify({
    brief: planning.brief || '',
    userInstructions: config.userInstructions || '',
    factualContext: config.factualSource ?? config.commercialClaimSource ?? '',
    sources: sources.filter(isObject).map(source => ({
      id: source.id, title: source.title || '',
      excerpts: (Array.isArray(source.chunks) && source.chunks.length ? source.chunks.map(chunk => chunk?.text) : [source.text])
        .filter(text => typeof text === 'string'),
    })),
  })}`;
}

function positiveInteger(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
}

/**
 * Sanitizes the per-slide editorial limits supplied by a presentation preset.
 * Missing fields remain unrestricted so older presentation configs keep working.
 */
export function normalizePresentationTextLimits(limits, slideCount = Array.isArray(limits) ? limits.length : 0) {
  const source = Array.isArray(limits) ? limits : [];
  return Array.from({ length: Math.max(0, slideCount) }, (_, slideIndex) => {
    const slideLimit = isObject(source[slideIndex]) ? source[slideIndex] : {};
    return Object.fromEntries(PRESENTATION_TEXT_FIELDS.map((field) => {
      const fieldLimit = isObject(slideLimit[field]) ? slideLimit[field] : {};
      return [field, {
        maxChars: positiveInteger(fieldLimit.maxChars),
        maxLines: positiveInteger(fieldLimit.maxLines),
      }];
    }));
  });
}

/**
 * Converts the runtime metadata stored by each presentation composition into
 * the editorial-review shape. The design system calls the evidence field
 * `body`; the document model calls it `bodyAfterImage`.
 */
export function presentationTextLimitsFromSlides(slides) {
  return (Array.isArray(slides) ? slides : []).map((slide) => {
    const limits = isObject(slide?.presentationTextLimits)
      ? slide.presentationTextLimits
      : {};
    return {
      title: limits.title,
      subtitle: limits.subtitle,
      bodyAfterImage: limits.bodyAfterImage ?? limits.body,
    };
  });
}

function explicitLineCount(value) {
  const text = String(value ?? '').trim();
  return text ? text.split(/\r\n|\r|\n/).length : 0;
}

/**
 * Audits deterministic constraints only. maxLines counts explicit line breaks;
 * visual wrapping remains an editorial instruction because it depends on layout.
 */
export function auditPresentationTextLimits(slides, limits) {
  const safeSlides = Array.isArray(slides) ? slides : [];
  const normalized = normalizePresentationTextLimits(limits, safeSlides.length);
  const violations = [];
  safeSlides.forEach((slide, slideIndex) => {
    for (const field of PRESENTATION_TEXT_FIELDS) {
      const text = String(slide?.[field] ?? '').trim();
      const fieldLimit = normalized[slideIndex][field];
      if (fieldLimit.maxChars && text.length > fieldLimit.maxChars) {
        violations.push({
          slideIndex, field, rule: 'maxChars', actual: text.length, max: fieldLimit.maxChars,
        });
      }
      const lines = explicitLineCount(text);
      if (fieldLimit.maxLines && lines > fieldLimit.maxLines) {
        violations.push({
          slideIndex, field, rule: 'maxLines', actual: lines, max: fieldLimit.maxLines,
        });
      }
    }
  });
  return violations;
}

const FIELD_LABEL = { title: 'título', subtitle: 'subtítulo', bodyAfterImage: 'texto' };

function violationSentence(violation) {
  const name = FIELD_LABEL[violation.field] || 'texto';
  const unit = violation.rule === 'maxLines' ? 'linhas' : 'caracteres';
  return `O ${name} do slide ${violation.slideIndex + 1} passou do limite editorial (${violation.max} ${unit})`;
}

/** Corta no limite, de preferência no fim de uma palavra, sem inventar texto. */
export function fitTextToEditorialLimit(text, limit = {}) {
  let next = String(text ?? '').trim();
  if (limit.maxLines) {
    const lines = next.split(/\r\n|\r|\n/);
    if (lines.length > limit.maxLines) next = lines.slice(0, limit.maxLines).join('\n').trim();
  }
  if (limit.maxChars && next.length > limit.maxChars) {
    const slice = next.slice(0, limit.maxChars);
    const cut = slice.lastIndexOf(' ');
    next = (cut > limit.maxChars * 0.6 ? slice.slice(0, cut) : slice).trim();
  }
  return next;
}

/** Encaixa cada campo no limite do slide. O que já cabe permanece igual. */
export function fitPresentationSlidesToLimits(slides, limits) {
  const safeSlides = Array.isArray(slides) ? slides : [];
  const normalized = normalizePresentationTextLimits(limits, safeSlides.length);
  const fits = [];
  const next = safeSlides.map((slide, slideIndex) => {
    const copy = { ...slide };
    for (const field of PRESENTATION_TEXT_FIELDS) {
      const limit = normalized[slideIndex][field];
      const before = String(copy[field] ?? '');
      const after = fitTextToEditorialLimit(before, limit);
      if (after !== before.trim()) {
        copy[field] = after;
        fits.push({ slideIndex, field, max: limit.maxChars || limit.maxLines });
      }
    }
    return copy;
  });
  return { slides: next, fits };
}

export function assertPresentationTextLimits(slides, limits, context = 'Texto') {
  const violations = auditPresentationTextLimits(slides, limits);
  if (!violations.length) return slides;
  const error = new Error(`${context}: ${violationSentence(violations[0])}.`);
  error.code = 'presentation_text_limit_exceeded';
  error.violations = violations;
  throw error;
}

export function buildPresentationLimitsBlock(config, slideCount, slideIndexes = null) {
  const limits = normalizePresentationTextLimits(config?.presentationTextLimits, slideCount);
  const includedIndexes = Array.isArray(slideIndexes)
    ? new Set(slideIndexes.filter(index => Number.isInteger(index) && index >= 0 && index < limits.length))
    : null;
  const rows = limits.flatMap((slide, slideIndex) => {
    if (includedIndexes && !includedIndexes.has(slideIndex)) return [];
    const fields = PRESENTATION_TEXT_FIELDS.flatMap((field) => {
      const { maxChars, maxLines } = slide[field];
      if (!maxChars && !maxLines) return [];
      const parts = [
        maxChars ? `até ${maxChars} caracteres` : null,
        maxLines ? `até ${maxLines} linhas` : null,
      ].filter(Boolean).join(' e ');
      return `${field}: ${parts}`;
    });
    return fields.length ? [`- Slide ${slideIndex + 1} (slideIndex ${slideIndex}): ${fields.join('; ')}.`] : [];
  });
  if (!rows.length) return '';
  return `\nLIMITES EDITORIAIS OBRIGATÓRIOS POR SLIDE:\n${rows.join('\n')}\nmaxLines descreve o limite visual desejado. Respeite-o editorialmente; a validação automática conta apenas quebras de linha explícitas.`;
}

export function bodyAllowed(index, count, presetId, densityId, socialFree = false) {
  if (presetId === 'apresentacao' || socialFree === true) return true;
  return isTendenciaCulturaPreset(presetId)
    ? index > 0 && index < count - 1
    : isPersoHybridDensity(presetId, densityId) && index >= 2;
}

export function normalizeCarouselDraftInput(rawDraft, { count, presetId, densityId, socialFree = false } = {}) {
  let draft = rawDraft;
  if (isObject(draft) && !Array.isArray(draft.slides)) {
    const wrapper = ['carrossel', 'carousel', 'result', 'data']
      .map(key => draft[key])
      .find(value => isObject(value) && Array.isArray(value.slides));
    if (wrapper) draft = wrapper;
  }
  if (!isObject(draft) || !Array.isArray(draft.slides)) return { draft, issues: ['invalid_shape'] };
  const expected = Number.isInteger(count) && count > 0 ? count : draft.slides.length;
  const wantsBody = socialFree === true || presetId === 'apresentacao'
    || isTendenciaCulturaPreset(presetId)
    || isPersoHybridDensity(presetId, densityId);
  const issues = [];
  if (draft.slides.length !== expected) issues.push(draft.slides.length > expected ? 'extra_slides_trimmed' : 'missing_slides_padded');
  const meaningfulCount = draft.slides.filter((slide) => {
    if (!isObject(slide)) return false;
    const visibleText = ['title', 'subtitle', 'bodyAfterImage', 'speakerNotes']
      .some(field => typeof slide[field] === 'string' && slide[field].trim());
    return visibleText || (Array.isArray(slide.presentationBlocks) && slide.presentationBlocks.length > 0);
  }).length;
  const minimumMeaningful = expected <= 2 ? 1 : Math.max(2, Math.ceil(expected * 0.4));
  if (meaningfulCount < minimumMeaningful) issues.push('insufficient_draft_content');
  const slides = draft.slides.slice(0, expected).map((slide) => {
    const source = isObject(slide) ? slide : {};
    if (!isObject(slide)) issues.push('invalid_slide_normalized');
    const normalizeField = (field) => {
      if (source[field] == null) return '';
      return typeof source[field] === 'string' ? source[field] : String(source[field]);
    };
    return {
      ...source,
      title: normalizeField('title'),
      subtitle: normalizeField('subtitle'),
      imageQuery: normalizeField('imageQuery'),
      ...(wantsBody ? { bodyAfterImage:normalizeField('bodyAfterImage') } : {}),
    };
  });
  while (slides.length < expected) {
    slides.push({ title:'', subtitle:'', imageQuery:'', ...(wantsBody ? { bodyAfterImage:'' } : {}) });
  }
  return {
    draft:{ ...draft, slides, caption:typeof draft.caption === 'string' ? draft.caption : '' },
    issues:[...new Set(issues)],
  };
}

function mapBlockText(blocks, fn) {
  return blocks.map(block => mapPresentationBlockStrings(block, fn));
}

/**
 * QA 24/11 (texto 1): a lacuna do briefing virou slide ("No prior results
 * documented", célula "Unspecified"). A frase sai do texto visível, inclusive
 * dos blocos, e é devolvida para o aviso de material. Linha de tabela, métrica
 * ou etapa cujo valor é só a lacuna sai inteira; o bloco que não se sustenta
 * sem ela sai também.
 */
function blocksWithoutGapNotes(blocks, gaps) {
  const clean = value => {
    if (typeof value !== 'string') return value;
    const { text, notes } = splitBriefingNotes(value);
    return { text, notes, emptied: !String(text).trim() && !!value.trim() };
  };
  return blocks.flatMap((block) => {
    if (block?.type === 'comparison' && Array.isArray(block.rows) && Array.isArray(block.headers)) {
      if (block.headers.some(header => clean(header).emptied)) { gaps.push(block.headers.join(' / ')); return []; }
      const rows = block.rows.flatMap((row) => {
        const cells = row.map(clean);
        if (cells.some(cell => cell.emptied)) { gaps.push(`${row[0]}: ${row.slice(1).join(' / ')}`); return []; }
        cells.forEach(cell => gaps.push(...cell.notes));
        return [cells.map(cell => cell.text)];
      });
      return rows.length ? [{ ...block, rows }] : [];
    }
    if (block?.type === 'quote' || block?.type === 'bignumber') {
      const keys = block.type === 'quote' ? ['text', 'author'] : ['value', 'label', 'detail'];
      const essential = block.type === 'quote' ? ['text'] : ['value', 'label'];
      const cells = Object.fromEntries(keys.map(key => [key, clean(block[key])]));
      if (essential.some(key => cells[key]?.emptied)) { gaps.push(essential.map(key => block[key]).filter(Boolean).join(': ')); return []; }
      keys.forEach(key => Array.isArray(cells[key]?.notes) && gaps.push(...cells[key].notes));
      return [{ ...block, ...Object.fromEntries(keys.map(key => [key, typeof block[key] === 'string' ? cells[key].text : block[key]])) }];
    }
    if (!Array.isArray(block?.items)) return [block];
    const main = block.type === 'metrics' ? ['label', 'value'] : ['title'];
    const items = block.items.flatMap((item) => {
      const cells = Object.fromEntries(Object.entries(item).map(([key, value]) => [key, clean(value)]));
      if (main.some(key => cells[key]?.emptied)) { gaps.push(main.map(key => item[key]).filter(Boolean).join(': ')); return []; }
      Object.values(cells).forEach(cell => Array.isArray(cell?.notes) && gaps.push(...cell.notes));
      return [Object.fromEntries(Object.entries(cells).map(([key, cell]) => [key, typeof item[key] === 'string' ? cell.text : item[key]]))];
    });
    return items.length >= (['steps', 'icons'].includes(block.type) ? 2 : 1) ? [{ ...block, items }] : [];
  });
}

export function moveGapNotesOutOfSlides(draft) {
  const gaps = [];
  const emptiedTitles = [];
  let changed = false;
  const slides = (Array.isArray(draft?.slides) ? draft.slides : []).map((slide, slideIndex) => {
    const next = { ...slide };
    // O rótulo acima do título (eyebrow, parte 5) passa pela mesma limpeza de
    // metacomentário; vazio, ele só some (não é título). As notas do
    // apresentador também (reteste real 03/12: "O número de WhatsApp não foi
    // informado no material." saiu nas notas lidas em voz alta).
    for (const field of [...PRESENTATION_TEXT_FIELDS, 'eyebrow', 'speakerNotes']) {
      if (typeof slide?.[field] !== 'string') continue;
      const { text, notes } = splitBriefingNotes(slide[field]);
      if (text === slide[field]) continue;
      changed = true;
      next[field] = text;
      gaps.push(...notes);
      if (field === 'title' && !text.trim()) emptiedTitles.push(slideIndex);
    }
    if (Array.isArray(slide?.presentationBlocks) && slide.presentationBlocks.length) {
      const blocks = blocksWithoutGapNotes(slide.presentationBlocks, gaps);
      if (JSON.stringify(blocks) !== JSON.stringify(slide.presentationBlocks)) { changed = true; next.presentationBlocks = blocks; }
    }
    return next;
  });
  return { draft: changed ? { ...draft, slides } : draft, gaps, emptiedTitles };
}

export function validateCarouselDraft(rawDraft, { count, presetId, densityId, presentationPath, nativeBlocks = true, freeDesign = false, socialFree = false, narrativeMode, allowMissingSocialTitles = false, allowLongSocialSupport = false, allowIncompleteDraft = false }) {
  const normalized = normalizeCarouselDraftInput(rawDraft, { count, presetId, densityId, socialFree });
  const draft = normalized.draft;
  if (!isObject(draft) || !Array.isArray(draft.slides)
    || normalized.issues.includes('insufficient_draft_content')
    || (!allowIncompleteDraft && normalized.issues.includes('missing_slides_padded'))) {
    throw new Error('A IA não retornou conteúdo suficiente para montar os slides. Tente gerar novamente.');
  }
  const wantsBody = socialFree === true || presetId === 'apresentacao'
    || isTendenciaCulturaPreset(presetId)
    || isPersoHybridDensity(presetId, densityId);
  const pitch = presetId === 'apresentacao' && isPitchPath(presentationPath);
  const slides = draft.slides.map((s, index) => {
    if (!isObject(s) || !['title', 'subtitle', 'imageQuery'].every(k => typeof s[k] === 'string') ||
        (wantsBody && typeof s.bodyAfterImage !== 'string')) {
      throw new Error('A IA retornou um campo de texto inválido. Tente gerar novamente.');
    }
    const titleConfig = { presetId, narrativeMode, densityId };
    const slide = pitch ? cleanPitchSlide(s)
      : requiresSocialTitles(titleConfig) ? recoverSocialTitle({ ...s }) : { ...s };
    // "funcao" orienta a escrita card a card (roteiro do modo, MF-06); não é
    // conteúdo do card e não vai para o projeto.
    delete slide.funcao;
    // Rótulo acima do título (direção de arte, parte 5): só na apresentação,
    // 1–3 palavras em caixa alta; fora do contrato, sai inteiro.
    if ((presetId === 'apresentacao' || socialFree === true) && hasOwn(s, 'eyebrow')) slide.eyebrow = normalizePresentationEyebrow(s.eyebrow);
    else delete slide.eyebrow;
    if (presetId === 'apresentacao' && draft.presentationPlan && !String(slide.title || '').trim()) {
      throw Object.assign(new Error(`O slide ${index + 1} precisa de um título específico.`), { code: 'presentation_title_missing', field: 'title', slideIndex: index });
    }
    if (presetId === 'apresentacao' && draft.presentationPlan) {
      // Lote B (21/11): o travessão voltava dentro dos blocos ("brioche — três
      // opções"); a limpeza do texto gerado só passava por título e apoio.
      // Teste 7: o acabamento Livre já montou os sete pares antes da revisão.
      // Tirar a variante aqui invalidava qualquer patch do deck. Só o Livre
      // aceita essa forma; o normalizador confere duas colunas e "sem …".
      // Nos presets comuns, a variante continua fora do contrato de escrita.
      slide.presentationBlocks = mapBlockText(normalizePresentationBlocks(Array.isArray(s.presentationBlocks)
        ? s.presentationBlocks.map(block => (!freeDesign && block && typeof block === 'object' && 'variant' in block ? (({ variant, ...rest }) => rest)(block) : block))
        : s.presentationBlocks), replaceEmDashes);
      if (!nativeBlocks && slide.presentationBlocks.length) throw Object.assign(new Error('Este padrão personalizado não permite quadros automáticos.'), { code: 'presentation_blocks_not_allowed', field: 'presentationBlocks', slideIndex: index });
      if (s.presentationBlocks != null && (!Array.isArray(s.presentationBlocks) || (s.presentationBlocks.length && !slide.presentationBlocks.length))) {
        throw Object.assign(new Error('A IA retornou uma tabela ou sequência inválida. Seu projeto foi preservado.'), { code: 'presentation_blocks_invalid', field: 'presentationBlocks', slideIndex: index });
      }
      if (s.speakerNotes != null && typeof s.speakerNotes !== 'string') {
        throw Object.assign(new Error('A IA retornou notas de apresentação inválidas.'), { code: 'presentation_notes_invalid', field: 'speakerNotes', slideIndex: index });
      }
      slide.speakerNotes = String(s.speakerNotes || '').trim();
      if (slide.presentationBlocks.length) {
        // The native block carries the evidence. Keep extra explanation in the
        // editable notes, including any original source/condition lines.
        if (String(s.bodyAfterImage || '').trim()) slide.speakerNotes = [slide.speakerNotes, String(s.bodyAfterImage).trim()].filter(Boolean).join('\n\n');
        slide.bodyAfterImage = '';
        // No Livre, um bloco pode compartilhar a página com a foto decidida
        // pelo roteiro. A query já veio da cena em attachPresentationPlan;
        // apagá-la aqui fazia o diretor seguinte suprimir essa foto. Sem essa
        // intenção explícita, vale a supressão dos estilos fixos.
        const plannedPhoto = freeDesign === true
          && ['small', 'half', 'full'].includes(slide.presentationPlan?.design?.photo)
          && typeof slide.presentationPlan?.scene?.subject === 'string'
          && slide.presentationPlan.scene.subject.trim();
        if (!plannedPhoto) slide.imageQuery = '';
      }
      if (slide.speakerNotes.length > 6000) throw Object.assign(new Error('As notas ultrapassaram o limite desta apresentação.'), { code: 'presentation_notes_too_long', field: 'speakerNotes', slideIndex: index });
    }
    if (wantsBody && !bodyAllowed(index, count, presetId, densityId, socialFree)) slide.bodyAfterImage = '';
    if (!allowIncompleteDraft && ![slide.title, slide.subtitle, wantsBody ? slide.bodyAfterImage : ''].some(v => typeof v === 'string' && v.trim())) {
      throw new Error('A IA retornou um slide sem texto. Tente gerar novamente.');
    }
    if (!allowIncompleteDraft && !allowMissingSocialTitles && missingSocialTitleIndexes([slide], titleConfig).length) {
      throw Object.assign(new Error(`O card ${index + 1} ficou sem título. Seu projeto foi preservado.`), { code: 'social_title_missing' });
    }
    if (!allowLongSocialSupport && auditSocialTextDensity([slide], titleConfig).length) {
      throw Object.assign(new Error(`O texto do card ${index + 1} ficou longo demais. Seu projeto foi preservado.`), { code: 'social_support_too_long' });
    }
    return slide;
  });
  const isPresentation = presetId === 'apresentacao';
  const normalizationIssues = [...new Set([...(Array.isArray(draft.normalizationIssues) ? draft.normalizationIssues : []), ...normalized.issues])];
  return {
    ...draft,
    slides,
    ...(normalizationIssues.length ? { normalizationIssues } : {}),
    caption: isPresentation
      ? (pitch ? cleanPitchText(draft.caption) : String(draft.caption || '').trim()).slice(0, 2400)
      : normalizeInstagramCaption(draft.caption),
  };
}

/**
 * Teste 6 da Apoteose (26/11), item 5: no modo livre a IA deixou o eyebrow
 * vazio em todos os slides. O pedido de redação do modo livre passa a exigir
 * o rótulo (menos na capa), com exemplo; vazio, o código deriva um rótulo
 * (free-draft.js), sem fato novo.
 */
export const FREE_EYEBROW_RULE = 'MODO LIVRE — eyebrow é obrigatório em todas as páginas, menos na capa (na capa use ""): 1 a 3 palavras em CAIXA ALTA no idioma do deck que nomeiam o tema da página, como "A FESTA", "O PÚBLICO", "A MÚSICA", "O POSICIONAMENTO", "A PERSONALIDADE"; no fecho, o nome do projeto. Sem número, promessa ou fato novo; não repete o título nem outro eyebrow do deck.';

/**
 * Teste 6 da Apoteose (26/11), item 2: o slide 10 tinha o título "Como se o
 * Carnaval não fosse suficiente" e a mesma frase na citação do bloco. Título
 * igual (ou quase: 75% das palavras de conteúdo nos dois sentidos) a uma
 * frase do apoio, do corpo ou de um bloco do próprio slide vai ao reparo de
 * repetição; o que se reescreve é o título (a assinatura no bloco fica).
 */
export function titleEchoesSlideTextIndexes(slides) {
  const words = text => (String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[*_]/g, '').match(/[\p{L}\d]+(?:[.,]\d+)*/gu) || []).filter(word => word.length > 2);
  const covers = (a, b) => a.filter(word => b.has(word)).length / a.length >= 0.75;
  const blockTexts = block => (!block || typeof block !== 'object' ? []
    : block.type === 'quote' ? [block.text]
      : block.type === 'bignumber' ? [block.label]
        : block.type === 'comparison' ? (block.rows || []).map(row => (Array.isArray(row) ? row.join(' ') : ''))
          : Array.isArray(block.items) ? block.items.map(item => [item?.title, item?.label, item?.body].filter(Boolean).join(' ')) : []);
  const sentences = text => String(text || '').split(/[.!?]+(?=\s|$)|\n/).map(sentence => sentence.trim()).filter(Boolean);
  return (Array.isArray(slides) ? slides : []).flatMap((slide, index) => {
    const title = words(slide?.title);
    if (title.length < 2) return [];
    const units = [
      ...sentences(slide?.subtitle), ...sentences(slide?.bodyAfterImage),
      ...(Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : []).flatMap(blockTexts).flatMap(sentences),
    ].map(words).filter(unit => unit.length >= 2);
    const titleSet = new Set(title);
    return units.some(unit => covers(title, new Set(unit)) && covers(unit, titleSet)) ? [index] : [];
  });
}

/**
 * Apoio que só repete o título (lote B 21/11, Editorial Magazine: "Marta pede
 * um dia de antecedência" + "MARTA PEDE UM DIA DE ANTECEDÊNCIA PELO
 * WHATSAPP"). Três quartos das palavras de conteúdo do título reaparecem no
 * apoio, e o apoio acrescenta no máximo quatro palavras.
 */
export function supportEchoesTitleIndexes(slides, { lastLine = false } = {}) {
  const words = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[*_]/g, '').match(/[\p{L}\d]+(?:[.,]\d+)*/gu) || [];
  const covers = (a, b) => a.filter(word => b.has(word)).length / a.length >= 0.75;
  // Spec 1.1, entrega 3 (Apoteose, slide 10): o apoio era longo e só a última
  // linha ("Apoteose, o esquenta de Carnaval de São Paulo.", no corpo) repetia
  // o título. Na apresentação, a última frase de apoio e corpo também conta
  // quando ela e o título são quase iguais nos dois sentidos (75%). Ponto
  // dentro de endereço ("blkfrog.com/brief") não fecha a frase.
  const lastSentence = slide => [slide?.subtitle, slide?.bodyAfterImage].map(value => String(value || '')).join('\n')
    .split(/[.!?]+(?=\s|$)|\n/).map(sentence => sentence.trim()).filter(Boolean).at(-1);
  return (Array.isArray(slides) ? slides : []).flatMap((slide, index) => {
    const title = words(slide?.title).filter(word => word.length > 2);
    if (title.length < 2) return [];
    const support = words(slide?.subtitle);
    if (support.length && covers(title, new Set(support)) && support.length <= words(slide?.title).length + 4) return [index];
    const last = lastLine ? words(lastSentence(slide)).filter(word => word.length > 2) : [];
    if (last.length >= 2 && covers(title, new Set(last)) && covers(last, new Set(title))) return [index];
    // Teste 4 da Apoteose (25/11), slide 6: título "Irreverente e
    // bem-humorada, sem anunciar exclusividade" e linha de apoio "Inteligente,
    // provocativa, irreverente e bem-humorada". A linha é curta (até 8
    // palavras de conteúdo) e mais da metade dela, com ao menos duas palavras,
    // é o próprio título: repete mais do que acrescenta.
    if (!lastLine) return [];
    const line = words(slide?.bodyAfterImage).filter(word => word.length > 2 && !PHRASE_STOP.has(word));
    const titleWords = new Set(title);
    const shared = line.filter(word => titleWords.has(word)).length;
    return line.length >= 2 && line.length <= 8 && shared >= 2 && shared / line.length > 0.5 ? [index] : [];
  });
}

/**
 * Teste 4 da Apoteose (25/11), slide 7: a linha de apoio "Atual sem depender
 * de tendências" é um pedaço do parágrafo do mesmo slide ("... se mantendo
 * atual sem depender de tendências"). Quando 80% ou mais das palavras de
 * conteúdo do bodyAfterImage estão no subtitle do mesmo slide, o campo fica
 * vazio, sem pedir reescrita à IA: a informação continua no parágrafo.
 */
export const SUPPORT_IN_PARAGRAPH_THRESHOLD = 0.8;
export function withoutEchoedSupportLines(slides) {
  return (Array.isArray(slides) ? slides : []).map((slide) => {
    const line = contentStems(slide?.bodyAfterImage);
    if (!line.size || !String(slide?.subtitle || '').trim()) return slide;
    const paragraph = contentStems(slide.subtitle);
    const inside = [...line].filter(stem => paragraph.has(stem)).length / line.size;
    return inside >= SUPPORT_IN_PARAGRAPH_THRESHOLD ? { ...slide, bodyAfterImage: '' } : slide;
  });
}

/**
 * Títulos iguais ou quase iguais em slides diferentes (reteste 21/11: T05 com
 * "Tempo é ingrediente, não detalhe" duas vezes; A02 "41.200 pães vendidos em
 * 2025" nos slides 6 e 11; A04 e A05 com pares quase idênticos). Devolve o
 * índice da repetição (o segundo do par). Mesma regra para carrossel e deck.
 */
export function repeatedTitleIndexes(slides) {
  const words = text => new Set((String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[*_]/g, '').match(/[\p{L}\d]+(?:[.,]\d+)*/gu) || []).filter(word => word.length > 2 || /\d/.test(word)));
  const list = (Array.isArray(slides) ? slides : []).map(slide => words(slide?.title));
  const repeated = [];
  list.forEach((current, index) => {
    if (current.size < 2) return;
    const hit = list.slice(0, index).some(previous => {
      if (previous.size < 2) return false;
      const shared = [...current].filter(word => previous.has(word)).length;
      // Reteste real 24/11 (RT24 2): a divisão era pelo título MENOR, e "Send
      // us your link" virou repetição de "Step 1 · Send your link or fill the
      // brief" (3 palavras em comum de 3). Vale a média dos dois tamanhos: os
      // dois títulos precisam ser quase o mesmo, não um caber dentro do outro.
      return shared >= 3 ? (2 * shared) / (current.size + previous.size) >= 0.6 : shared === current.size && shared === previous.size;
    });
    if (hit) repeated.push(index);
  });
  return repeated;
}

/**
 * Reteste 21/11 (A01–A06): o mesmo fato ("36 horas", "1 dia de
 * antecedência") aparecia em 5 a 9 slides. Número com unidade presente no
 * texto visível de 3 ou mais slides.
 */
// O pedido de gráfico ("bar", "line") não é texto do slide.
const blockText = value => typeof value === 'string' ? value : Array.isArray(value)
  ? value.map(blockText).join(' ') : isObject(value) ? Object.entries(value).filter(([key]) => key !== 'chart').map(([, item]) => blockText(item)).join(' ') : '';
const NUMBER_WORDS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, 'três': 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };

export function repeatedFactSlides(slides) {
  const seen = new Map();
  (Array.isArray(slides) ? slides : []).forEach((slide, index) => {
    // Reteste 0b1cb62 (D02): o fato repetia também nos blocos e como "um dia".
    const text = [...['title', 'subtitle', 'bodyAfterImage'].map(field => String(slide?.[field] || '')), blockText(slide?.presentationBlocks)].join(' ')
      .replace(/[*_]/g, '').toLowerCase()
      .replace(/\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\s+(dias?|horas?|semanas?|m[eê]s|meses|anos?)\b/gu,
        (_, word, unit) => `${NUMBER_WORDS[word] ?? NUMBER_WORDS[word.normalize('NFD').replace(/\p{M}/gu, '')]} ${unit}`);
    const facts = new Set((text.match(/r\$\s?\d[\d.,]*|\d[\d.,]*\s*(?:%|\p{L}{2,})/gu) || [])
      .map(fact => fact.replace(/\s+/g, ' ').replace(/[.,]$/, '').trim()));
    facts.forEach(fact => seen.set(fact, [...(seen.get(fact) || []), index]));
  });
  return [...seen].filter(([, indexes]) => indexes.length >= 3).map(([fact, slideIndexes]) => ({ fact, slideIndexes }));
}

// Reteste 22/11 (WebExpresso): "segunda língua grátis" em 3 cards; sem
// número, a contagem de fatos não via. Trinca de palavras de conteúdo
// repetida em 3 ou mais cards (dentro da mesma frase).
const PHRASE_STOP = new Set('a o as os de da do das dos e em um uma uns umas para por com no na nos nas que como ao aos seu sua seus suas se sem mais muito esta estao este essa esse isso sao foi ser tem ter vai pode podem cada pelo pela quando onde voce the and of to in for with your you on at by is are this that it from have will can'.split(' '));
const plainWords = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[*_]/g, '');

// Número fica na frase: "Passo 1" e "Passo 2" não são repetição.
const isContentWord = word => (word.length > 3 || /\d/.test(word)) && !PHRASE_STOP.has(word);
const tokensOf = text => plainWords(text).match(/[a-z0-9]+/g) || [];
const containsRun = (tokens, run) => run.length > 0 && tokens.some((_, start) => run.every((word, k) => tokens[start + k] === word));

/**
 * Teste 4 da Apoteose (25/11): "Como se o Carnaval não fosse suficiente" é o
 * conceito de campanha do material e aparecia na capa, no slide 2 e na
 * citação do slide 9; a contagem de repetição a tratava como frase repetida e
 * o reparo pedia para tirá-la. A assinatura do deck não é repetição. Conta
 * como assinatura:
 * 1. a frase que o roteiro marca em signature (só entra no plano se estiver
 *    literal no material; ver validatePresentationPlan);
 * 2. a frase (2+ palavras de conteúdo) que está na capa e no fecho;
 * 3. a evidência curta do roteiro (até 12 palavras, 3+ de conteúdo) que a capa
 *    cita literalmente: frase curta do material que abre o deck é a linha da
 *    campanha. É o caso do Teste 4, cujo roteiro não tinha signature.
 * Devolve as frases como estão (capa, fecho ou citação).
 */
export function deckSignatures(slides, plan) {
  const found = [];
  const add = (text) => {
    const clean = String(text || '').replace(/[*_]/g, '').replace(/\s+/g, ' ').trim();
    if (clean && !found.some(item => plainWords(item) === plainWords(clean))) found.push(clean);
  };
  (Array.isArray(plan?.signature) ? plan.signature : [plan?.signature]).forEach(item => typeof item === 'string' && add(item));
  const list = Array.isArray(slides) ? slides : [];
  if (list.length < 2) return found;
  // Título igual na capa e no fecho é título repetido (repeatedTitleIndexes), não assinatura.
  const sentencesOf = slide => [['title', String(slide?.title || '')], ...['subtitle', 'bodyAfterImage'].map(field => [field, String(slide?.[field] || '')]), ['block', blockText(slide?.presentationBlocks)]]
    .flatMap(([field, text]) => text.split(/[.!?;:\n]+/).map(sentence => ({ title: field === 'title', text: sentence.replace(/[*_]/g, '').replace(/\s+/g, ' ').trim() })))
    .filter(sentence => tokensOf(sentence.text).filter(isContentWord).length >= 2);
  const cover = sentencesOf(list[0]);
  const closing = sentencesOf(list.at(-1));
  for (const a of cover) {
    for (const b of closing) {
      if (a.title && b.title) continue;
      const [short, long] = tokensOf(a.text).length <= tokensOf(b.text).length ? [a.text, b.text] : [b.text, a.text];
      if (containsRun(tokensOf(long), tokensOf(short))) add(short);
    }
  }
  const coverTokens = tokensOf([...['title', 'subtitle', 'bodyAfterImage'].map(field => String(list[0]?.[field] || '')), blockText(list[0]?.presentationBlocks)].join(' '));
  for (const item of Array.isArray(plan?.evidence) ? plan.evidence : []) {
    const quote = tokensOf(item?.quote);
    if (quote.length <= 12 && quote.filter(isContentWord).length >= 3 && containsRun(coverTokens, quote)) add(item.quote);
  }
  return found;
}

/** Palavras de uma frase em trechos, sem as sequências que são assinatura. */
function segmentsWithoutSignatures(sentence, signatures) {
  const tokens = sentence.match(/[a-z0-9]+/g) || [];
  const runs = signatures.map(tokensOf).filter(run => run.length);
  const segments = [[]];
  for (let i = 0; i < tokens.length;) {
    const run = runs.find(candidate => candidate.every((word, k) => tokens[i + k] === word));
    if (run) { segments.push([]); i += run.length; continue; }
    segments.at(-1).push(tokens[i]);
    i += 1;
  }
  return segments.map(segment => segment.filter(isContentWord));
}

export function repeatedPhraseSlides(slides, { signatures = deckSignatures(slides) } = {}) {
  const seen = new Map();
  (Array.isArray(slides) ? slides : []).forEach((slide, index) => {
    const text = [...['title', 'subtitle', 'bodyAfterImage'].map(field => String(slide?.[field] || '')), blockText(slide?.presentationBlocks)].join('. ');
    const phrases = new Set();
    for (const sentence of plainWords(text).split(/[.!?;:\n]+/)) {
      for (const words of segmentsWithoutSignatures(sentence, signatures)) {
        for (let i = 0; i + 2 < words.length; i += 1) phrases.add(words.slice(i, i + 3).join(' '));
      }
    }
    phrases.forEach(phrase => seen.set(phrase, [...(seen.get(phrase) || []), index]));
  });
  const found = [...seen].filter(([, indexes]) => indexes.length >= 3);
  // Trincas sobrepostas da mesma frase longa: fica a primeira por conjunto de cards.
  const bySet = new Map();
  for (const [phrase, slideIndexes] of found) {
    const key = slideIndexes.join(',');
    if (!bySet.has(key)) bySet.set(key, { phrase, slideIndexes });
  }
  return [...bySet.values()];
}

/**
 * Spec 1.1, entrega 3 (Apoteose, 24/11): a trinca acima só conta a partir de
 * 3 slides, e a comparação de corpo divide pelo slide inteiro. A mesma frase
 * copiada em 2 slides passava: "O Carnaval aparece como estado de espírito,
 * não como representação literal" (3 e 4) e "entre a promessa de se comportar
 * e a absoluta falta de intenção de cumpri-la" (3 e 10). Na apresentação,
 * seis palavras de conteúdo seguidas, iguais e na mesma frase, em 2 slides ou
 * mais, contam. Frase curta de ligação tem menos de seis e não entra.
 * Devolve { phrase, slideIndexes }, com a frase como está no primeiro slide.
 */
export const REPEATED_SENTENCE_WORDS = 6;

export function repeatedSentenceSlides(slides, { signatures = deckSignatures(slides) } = {}) {
  const seen = new Map();
  const quoteOf = new Map();
  (Array.isArray(slides) ? slides : []).forEach((slide, index) => {
    // Bloco fica de fora: o texto dele não tem frases, e bloco repetido tem
    // regra própria (passos e métricas).
    const text = ['title', 'subtitle', 'bodyAfterImage'].map(field => String(slide?.[field] || '')).join('. ');
    // A divisão é a mesma nas duas versões: tirar acento não mexe na pontuação.
    const original = text.split(/[.!?;:\n]+/);
    plainWords(text).split(/[.!?;:\n]+/).forEach((sentence, position) => {
      // Teste 4: a assinatura do deck sai da conta (deckSignatures).
      for (const words of segmentsWithoutSignatures(sentence, signatures)) {
        for (let i = 0; i + REPEATED_SENTENCE_WORDS <= words.length; i += 1) {
          const run = words.slice(i, i + REPEATED_SENTENCE_WORDS).join(' ');
          const slidesWithRun = seen.get(run) || new Set();
          if (!slidesWithRun.size) quoteOf.set(run, original[position].replace(/[*_]/g, '').replace(/\s+/g, ' ').trim());
          seen.set(run, slidesWithRun.add(index));
        }
      }
    });
  });
  // Trechos sobrepostos da mesma frase: fica um por frase e conjunto de slides.
  const found = new Map();
  for (const [run, indexes] of seen) {
    if (indexes.size < 2) continue;
    const slideIndexes = [...indexes].sort((a, b) => a - b);
    const key = `${slideIndexes.join(',')}|${quoteOf.get(run)}`;
    if (!found.has(key)) found.set(key, { phrase: quoteOf.get(run), slideIndexes });
  }
  return [...found.values()];
}

/**
 * QA 24/11 (texto 3): repetição não é só título igual. Dois cards dizem o
 * mesmo quando o menor conjunto de radicais de conteúdo cobre 80% do maior
 * (mesma conta de radicais de inclusionCovered, em factual-grounding). No
 * catálogo real de 22/11, de 0,80 para cima todo par era o mesmo conteúdo
 * reescrito; em 0,70 já entrava o CTA que só retoma o assunto.
 */
export const REPEATED_CONTENT_THRESHOLD = 0.8;
const MIN_CONTENT_STEMS = 4;
// Reteste real 24/11 (RT24 1): as repetições que a pessoa viu não eram pegas.
// A conta acima soma título, apoio, corpo e blocos e divide pelo slide maior:
// um título diferente ou um bloco a mais derrubava o resultado (Pitch 10~11 =
// 0,56; Alto impacto 2~5 = 0,67 com o corpo idêntico). O corpo (apoio e
// texto, sem título nem bloco) passa a ser comparado à parte. Nos textos
// reais, os pares apontados dão 0,76, 0,80 e 1,00 e o par mais próximo que
// não é repetição dá 0,65: o limiar do corpo é 0,70. Corpo com menos de seis
// radicais não entra: uma linha curta de apoio se repete sem ser a mesma ideia.
export const REPEATED_BODY_THRESHOLD = 0.7;
const MIN_BODY_STEMS = 6;
// "builds" e "build", "negócios" e "negócio" são a mesma palavra.
const stemOf = word => (word.length > 4 && /[^s]s$/.test(word) ? word.slice(0, -1) : word).slice(0, 6);
const contentStems = text => new Set((plainWords(text).match(/[a-z0-9]+/g) || [])
  .filter(word => (word.length > 2 || /\d/.test(word)) && !PHRASE_STOP.has(word)).map(stemOf));
const bodyText = slide => ['subtitle', 'bodyAfterImage'].map(field => String(slide?.[field] || '')).join(' ');
const visibleText = slide => [...['title', 'subtitle', 'bodyAfterImage'].map(field => String(slide?.[field] || '')), blockText(slide?.presentationBlocks)].join(' ');
// Integração de 24/11: a regra tirava do projeto cards que só mudavam o
// número. Ela não distingue contador de dado ("Plano de 3 meses" e "Plano de
// 12 meses" são ofertas diferentes), e paráfrase repete os mesmos fatos.
// Número só de um lado e número só do outro: não é repetição. "1 dia" de um
// lado e "um dia" do outro continua sendo (só um lado tem número a mais).
const numbersConflict = (a, b) => [...a].some(stem => /\d/.test(stem) && !b.has(stem)) && [...b].some(stem => /\d/.test(stem) && !a.has(stem));
const stemOverlap = (a, b, minimum = MIN_CONTENT_STEMS) => (Math.min(a.size, b.size) < minimum || numbersConflict(a, b) ? 0
  : [...a].filter(stem => b.has(stem)).length / Math.max(a.size, b.size));

export function slideSimilarity(a, b) {
  return stemOverlap(contentStems(visibleText(a)), contentStems(visibleText(b)));
}

export function bodySimilarity(a, b) {
  return stemOverlap(contentStems(bodyText(a)), contentStems(bodyText(b)), MIN_BODY_STEMS);
}

/**
 * Card ou slide que repete um anterior com outras palavras: { slideIndex,
 * duplicateOf, score }. Vale o texto inteiro (0,80) ou só o corpo (0,70).
 */
export function repeatedContentSlides(slides) {
  const safe = Array.isArray(slides) ? slides : [];
  const list = safe.map(slide => contentStems(visibleText(slide)));
  const bodies = safe.map(slide => contentStems(bodyText(slide)));
  return list.flatMap((current, slideIndex) => {
    let best = null;
    for (let duplicateOf = 0; duplicateOf < slideIndex; duplicateOf += 1) {
      const whole = stemOverlap(list[duplicateOf], current);
      const body = stemOverlap(bodies[duplicateOf], bodies[slideIndex], MIN_BODY_STEMS);
      const score = whole >= REPEATED_CONTENT_THRESHOLD ? whole : body >= REPEATED_BODY_THRESHOLD ? body : 0;
      if (score && (!best || score > best.score)) best = { slideIndex, duplicateOf, score: Math.round(score * 100) / 100 };
    }
    return best ? [best] : [];
  });
}

/** O mesmo bloco de passos em mais de um slide (compara os títulos das etapas; rótulo "Passo 1" não conta). */
export function repeatedStepBlockSlides(slides) {
  const list = (Array.isArray(slides) ? slides : []).map((slide) => {
    const block = (Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : []).find(item => item?.type === 'steps' && Array.isArray(item.items));
    if (!block) return null;
    const titles = contentStems(block.items.map(item => String(item?.title || '').replace(/\b(?:passo|etapa|step|fase|phase)\b/giu, ' ')).join(' '));
    for (const stem of [...titles]) if (/^\d+$/.test(stem)) titles.delete(stem);
    return titles.size >= 2 ? titles : contentStems(blockText(block));
  });
  return list.flatMap((current, slideIndex) => {
    if (!current) return [];
    // RT24 1: Relatório real, slides 5 e 7, dois de três passos com o mesmo
    // título e o terceiro reescrito: 0,80 com "builds" = "build", 0,70 sem.
    const duplicateOf = list.findIndex((previous, index) => index < slideIndex && previous && stemOverlap(previous, current, 2) >= REPEATED_BODY_THRESHOLD);
    return duplicateOf >= 0 ? [{ slideIndex, duplicateOf }] : [];
  });
}

/**
 * RT24 1: o mesmo bloco de métricas em mais de um slide (Relatório real, 3 e
 * 6: "Site price", "Logo included", "Payment timing"). Vale quando os rótulos
 * do bloco menor estão no outro (70%), cada bloco tem ao menos duas métricas
 * e os valores não trazem números diferentes: "Pães vendidos 35.000" em 2024
 * e "41.200" em 2025 são dados novos.
 */
export function repeatedMetricBlockSlides(slides) {
  const list = (Array.isArray(slides) ? slides : []).map((slide) => {
    const block = (Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : []).find(item => item?.type === 'metrics' && Array.isArray(item.items));
    if (!block || block.items.length < 2) return null;
    return { labels: contentStems(block.items.map(item => item?.label).join(' ')), values: contentStems(block.items.map(item => item?.value).join(' ')) };
  });
  const sameLabels = (a, b) => {
    const [small, large] = a.size <= b.size ? [a, b] : [b, a];
    return small.size >= 2 && [...small].filter(stem => large.has(stem)).length / small.size >= REPEATED_BODY_THRESHOLD;
  };
  return list.flatMap((current, slideIndex) => {
    if (!current) return [];
    const duplicateOf = list.findIndex((previous, index) => index < slideIndex && previous
      && sameLabels(previous.labels, current.labels) && !numbersConflict(previous.values, current.values));
    return duplicateOf >= 0 ? [{ slideIndex, duplicateOf }] : [];
  });
}

/** Aviso fora do slide: repetição que o reparo não resolveu numa apresentação. */
export function repeatedSlidesNotice(repeated) {
  const list = (Array.isArray(repeated) ? repeated : []).map(item => `${item.duplicateOf + 1} e ${item.slideIndex + 1}`);
  if (!list.length) return '';
  const advice = `O material rende menos slides do que o pedido: ${list.length > 1 ? 'junte cada par' : 'junte os dois'}, reescreva um deles ou gere de novo com menos slides.`;
  return list.length > 1
    ? `Estes slides dizem o mesmo com outras palavras: ${list.join('; ')}. ${advice}`
    : `Os slides ${list[0]} dizem o mesmo com outras palavras. ${advice}`;
}

/**
 * Reteste real 24/11 (RT24 3): Caso, slide 10, tinha como título "What happens
 * if you don't like the site?", a mesma lacuna que o plano listou ("Sem
 * detalhes sobre o que acontece se o cliente não gostar do site"). O slide é
 * em inglês e a lacuna em português: a comparação usa a pergunta que o plano
 * deu à posição, escrita no idioma das lacunas. Vale só para título que é
 * pergunta, com três quartos dos radicais da pergunta dentro de uma lacuna.
 */
/**
 * Título que a limpeza de lacunas esvaziou e o reparo por IA não refez
 * (pedido do João, 02/12: slide 6 do relatório saiu sem título). Em vez de
 * deixar o slide em branco, usa um título curto do próprio deck, sem fato
 * novo: o trecho antes de ":" na mensagem do roteiro, o rótulo do slide ou a
 * função dele no roteiro. Roteiro próprio (texto literal) não ganha título.
 */
export function emptyTitleFallback(slide, planSlide, lang = 'pt-BR') {
  const sentence = text => (text === text.toUpperCase() ? text.charAt(0) + text.slice(1).toLowerCase() : text);
  const clean = text => {
    const value = String(text || '').replace(/\s+/g, ' ').trim();
    if (!value || value.length > 60 || value.split(' ').length > 8 || /\?$/.test(value)) return '';
    return splitBriefingNotes(value).text.trim() === value ? value : '';
  };
  const key = String(planSlide?.keyMessage || '');
  const candidates = [
    key.includes(':') ? key.slice(0, key.indexOf(':')) : '',
    sentence(String(slide?.eyebrow || '').trim()),
    sentence(purposeLabel(planSlide?.purpose, lang)),
  ];
  return candidates.map(clean).find(Boolean) || '';
}

export function gapQuestionSlides(slides, plan) {
  const gaps = (Array.isArray(plan?.gaps) ? plan.gaps : []).map(gap => contentStems(gap)).filter(gap => gap.size);
  if (!gaps.length) return [];
  const covered = (text) => {
    const stems = [...contentStems(text)];
    return stems.length >= 2 && gaps.some(gap => stems.filter(stem => gap.has(stem)).length / stems.length >= 0.75);
  };
  return (Array.isArray(slides) ? slides : []).flatMap((slide, index) => (/\?\s*$/.test(String(slide?.title || '').trim())
    && (covered(slide.title) || covered(plan.slides?.[index]?.question)) ? [index] : []));
}

function repeatedContentRule(slides, unit = 'CARD') {
  const repeated = repeatedContentSlides(slides);
  return repeated.length
    ? `\n${unit} REPETIDO — ${repeated.map(item => `slideIndex ${item.slideIndex} repete o slideIndex ${item.duplicateOf}`).join('; ')} com outras palavras. Correção obrigatória: reescreva o que repete com outra informação do material; não copie nem parafraseie o CTA ou outro ${unit.toLowerCase()}. Não mude a quantidade.`
    : '';
}

const slideHasText = slide => ['title', 'subtitle', 'bodyAfterImage'].some(field => String(slide?.[field] || '').trim());

/**
 * Assinaturas do deck para o pedido à IA: as medidas nos slides atuais mais as
 * que o chamador mediu no rascunho (config.deckSignatures). Teste 4 (25/11): a
 * régua da contagem é a do rascunho; se o texto mudou depois (a capa deixou de
 * citar a frase), o pedido não pode voltar a tratá-la como fato repetido.
 */
function promptSignatures(slides, plan, measured) {
  const found = deckSignatures(slides, plan);
  for (const item of Array.isArray(measured) ? measured : []) {
    if (typeof item === 'string' && tokensOf(item).length && !found.some(known => tokensOf(known).join(' ') === tokensOf(item).join(' '))) found.push(item);
  }
  return found;
}

/** Fato com número que está dentro de uma assinatura não é repetição (Teste 4). */
/**
 * Desfechos do reparo de repetição em reviewDiagnostics (entrada com stage
 * 'repetition', sizeBefore e sizeAfter = tamanho da repetição antes e no deck
 * que segue; targets = slides pedidos):
 * - repetition_none: não havia repetição; o reparo não foi chamado. Deck sem
 *   nenhuma entrada 'repetition' foi gerado antes deste registro (25/11).
 * - repetition_repaired: reparo aceito (menos repetição, sem fato novo nem
 *   limite pior).
 * - repetition_request_failed: a chamada falhou (status e message).
 * - repetition_invalid_response: resposta sem edits ou com edição que não
 *   passa no contrato (message).
 * - repetition_out_of_scope: editou slide fora da lista (outOfScope).
 * - repetition_not_improved: não reduziu a repetição; unchanged quando o
 *   texto voltou igual; sizeProposed.
 * - repetition_rejected_facts_or_limits: reduziu, mas criou fato sem fonte
 *   ou passou do limite (rejectedBy) e nenhuma edição isolada se aproveitou.
 * - repetition_partially_salvaged: mesmo caso, com parte das edições mantida
 *   slide a slide (kept, dropped). Desfecho próprio porque o deck mudou; é a
 *   convenção da revisão ('salvaged').
 * Reteste real 03/12: attempts (1 ou 2) diz se houve a nova tentativa com a
 * regra do formato; invalidDropped e outOfScope listam as edições descartadas
 * sem derrubar as outras; repetition_invalid_response e
 * repetition_out_of_scope só ficam quando nenhuma edição se aproveitou nas
 * duas tentativas. deterministic e sizeAfterDeterministic registram as frases
 * tiradas sem IA depois do reparo (withoutRepeatedFactSentences).
 */
export const REPETITION_REPAIR_OUTCOMES = Object.freeze([
  'repetition_none', 'repetition_repaired', 'repetition_request_failed', 'repetition_invalid_response', 'repetition_out_of_scope',
  'repetition_not_improved', 'repetition_rejected_facts_or_limits', 'repetition_partially_salvaged',
]);

export function factsOutsideSignatures(facts, signatures) {
  const runs = (Array.isArray(signatures) ? signatures : []).map(tokensOf).filter(run => run.length);
  return runs.length ? facts.filter(item => !runs.some(run => containsRun(run, tokensOf(item.fact)))) : facts;
}

const REPETITION_EDIT_FIELDS = Object.freeze(['title', 'subtitle', 'bodyAfterImage', 'speakerNotes', 'eyebrow', 'presentationBlocks']);

/**
 * Reteste real 03/12 (GLM-4.7, "Vender uma solução — Proposta"): o reparo de
 * repetição devolveu resposta fora do contrato (repetition_invalid_response,
 * tamanho 24 antes e depois) e a repetição inteira ficou. Uma edição ruim
 * (slide fora da lista, índice repetido, campo fora do contrato, sem reason,
 * bloco inválido) não derruba mais as boas: cada edição é conferida sozinha,
 * como no salvage da revisão. Devolve null quando nada se aproveita (a
 * resposta conta como inválida e ganha uma nova tentativa com a regra do
 * formato). `{ edits: [] }` é resposta válida (texto igual).
 */
export function usableRepetitionEdits(result, response, targets, config) {
  const value = unwrapEditorialReview(response);
  if (!isObject(value) || !Array.isArray(value.edits)) return null;
  const allowed = new Set(Array.isArray(targets) ? targets : []);
  const outOfScope = [];
  const invalid = [];
  const seen = new Set();
  const edits = [];
  const applies = edit => leniently(() => { applyEditorialReview(result, { edits: [edit] }, config, { deferQualityChecks: true }); return true; }, false);
  for (const raw of value.edits) {
    const slideIndex = isObject(raw) && Number.isInteger(raw.slideIndex) ? raw.slideIndex : null;
    if (slideIndex === null) { invalid.push(null); continue; }
    if (!allowed.has(slideIndex)) { outOfScope.push(slideIndex); continue; }
    if (seen.has(slideIndex)) { invalid.push(slideIndex); continue; }
    const fields = Object.fromEntries(REPETITION_EDIT_FIELDS.filter(field => hasOwn(raw, field)).map(field => [field, raw[field]]));
    if (!Object.keys(fields).length) { invalid.push(slideIndex); continue; }
    // reason é registro, não texto do slide: falta dele não descarta a edição.
    const edit = { slideIndex, reason: typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason : 'Repetição.', ...fields };
    if (applies(edit)) { seen.add(slideIndex); edits.push(edit); continue; }
    // Bloco fora do contrato: a edição perde só o bloco e mantém o texto.
    const { presentationBlocks: _invalidBlocks, ...textOnly } = edit;
    if (hasOwn(edit, 'presentationBlocks') && Object.keys(textOnly).length > 2 && applies(textOnly)) { seen.add(slideIndex); edits.push(textOnly); continue; }
    invalid.push(slideIndex);
  }
  if (value.edits.length && !edits.length) return { review: null, outOfScope: [...new Set(outOfScope)], invalid };
  return { review: { edits }, outOfScope: [...new Set(outOfScope)], invalid };
}

/**
 * Reteste real 03/12: "WhatsApp com 1 dia de antecedência" em 5 slides depois
 * do reparo. Último recurso sem IA, conservador: a frase do apoio (subtitle ou
 * bodyAfterImage) que repete um fato já dito sai quando
 * - o fato não é o assunto do slide (o título não o traz);
 * - o slide não é o que guarda o fato: fica o primeiro slide em que ele é o
 *   assunto (título), ou o primeiro em que aparece, e o fecho;
 * - tudo o que a frase diz já está no slide que guarda o fato (80% dos
 *   radicais e todos os números), ou seja, nada se perde;
 * - a frase não desenvolve o título do próprio slide (2+ radicais dele);
 * - o slide não repete outro inteiro (esse vai para o reparo e o aviso);
 * - o campo não fica vazio (o bodyAfterImage pode esvaziar quando o slide
 *   mantém subtitle ou bloco).
 * Título, blocos e notas não mudam. Devolve { slides, removed }.
 */
export function withoutRepeatedFactSentences(slides, { signatures = deckSignatures(slides) } = {}) {
  const list = Array.isArray(slides) ? slides : [];
  const closing = list.length - 1;
  const items = [...factsOutsideSignatures(repeatedFactSlides(list), signatures).map(item => ({ ...item, kind: 'fact' })),
    ...repeatedPhraseSlides(list, { signatures }).map(item => ({ fact: item.phrase, slideIndexes: item.slideIndexes, kind: 'phrase' }))];
  if (!items.length) return { slides: list, removed: [] };
  const factText = text => String(text || '').replace(/[*_]/g, '').toLowerCase()
    .replace(/\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\s+(dias?|horas?|semanas?|m[eê]s|meses|anos?)\b/gu,
      (_, word, unit) => `${NUMBER_WORDS[word] ?? NUMBER_WORDS[word.normalize('NFD').replace(/\p{M}/gu, '')]} ${unit}`).replace(/\s+/g, ' ');
  const has = (text, item) => (item.kind === 'fact' ? factText(text).includes(item.fact)
    : containsRun(tokensOf(text).filter(isContentWord), item.fact.split(' ')));
  const next = list.map(slide => ({ ...slide }));
  const removed = [];
  // Slide que repete outro inteiro (repeatedContentSlides, como ou outro lado
  // do par) pede reescrita e aviso, não corte de frase: aparar escondia a
  // repetição do aviso (RT24, Relatório 5 e 7).
  const duplicates = new Set(repeatedContentSlides(list).flatMap(entry => [entry.slideIndex, entry.duplicateOf]));
  for (const item of items) {
    const subject = item.slideIndexes.find(index => has(list[index]?.title, item));
    const keepers = new Set([subject ?? item.slideIndexes[0], ...(item.slideIndexes.includes(closing) ? [closing] : [])]);
    const keeperStems = new Set([...keepers].flatMap(index => [...contentStems(visibleText(list[index]))]));
    for (const index of item.slideIndexes) {
      if (keepers.has(index) || duplicates.has(index) || has(next[index]?.title, item)) continue;
      const titleStems = contentStems(next[index]?.title);
      for (const field of ['bodyAfterImage', 'subtitle']) {
        const text = String(next[index]?.[field] || '');
        // Separador original guardado: remover uma frase não achata as linhas.
        const parts = text.split(/(?<=[.!?…])(\s+)/u);
        const sepOf = new Map();
        const sentences = [];
        for (let i = 0; i < parts.length; i += 2) {
          if (!parts[i]) continue;
          sentences.push(parts[i]);
          sepOf.set(parts[i], i ? parts[i - 1] : '');
        }
        const kept = sentences.filter((sentence) => {
          if (!has(sentence, item)) return true;
          // Frase que desenvolve o título do slide (2+ radicais do título) é o assunto dele e fica.
          if ([...contentStems(sentence)].filter(stem => titleStems.has(stem)).length >= 2) return true;
          const stems = [...contentStems(sentence)];
          const covered = stems.filter(stem => keeperStems.has(stem)).length;
          const numbersCovered = stems.filter(stem => /\d/.test(stem)).every(stem => keeperStems.has(stem));
          return !(stems.length && numbersCovered && covered / stems.length >= 0.8);
        });
        if (kept.length === sentences.length) continue;
        const otherText = field === 'bodyAfterImage'
          ? String(next[index]?.subtitle || '').trim() || blockText(next[index]?.presentationBlocks).trim() : '';
        if (!kept.length && !otherText) continue;
        next[index][field] = kept.map((sentence, i) => `${i ? (/\n/.test(sepOf.get(sentence) || '') ? sepOf.get(sentence) : ' ') : ''}${sentence}`).join('');
        removed.push({ slideIndex: index, field, fact: item.fact, sentences: sentences.filter(sentence => !kept.includes(sentence)) });
      }
    }
  }
  return removed.length ? { slides: next, removed } : { slides: list, removed };
}

function repeatedFactRule(slides, plan, measured) {
  const signatures = promptSignatures(slides, plan, measured);
  const repeated = [...factsOutsideSignatures(repeatedFactSlides(slides), signatures), ...repeatedPhraseSlides(slides, { signatures }).map(item => ({ fact: item.phrase, slideIndexes: item.slideIndexes }))];
  return repeated.length
    ? `\nFATO REPETIDO — ${repeated.map(item => `"${item.fact}" aparece nos slideIndex ${item.slideIndexes.join(', ')}`).join('; ')}. Mantenha cada fato no slide em que ele é o assunto (no máximo 2 slides); nos outros, troque por outra informação do material ou condense, sem inventar e sem mudar a quantidade de slides.`
    : '';
}

function repeatedTitleRule(slides) {
  const repeated = repeatedTitleIndexes(slides);
  return repeated.length
    ? `\nTÍTULO REPETIDO — correção obrigatória nos slideIndex ${repeated.join(', ')}: o title repete (ou quase) o de um slide anterior. Reescreva com a ideia própria deste slide, sem repetir o mesmo fato; se o slide não tem ideia nova, condense o conteúdo com o anterior sem mudar a quantidade.`
    : '';
}

// Reteste 22/11 (W02): título "segunda língua grátis" com apoio sobre os
// modelos de taqueria. Não há regra segura por palavras; a revisão confere.
// Teste 4 (25/11): a revisão não pode tirar a linha da campanha da capa.
function signatureRule(slides, plan, measured) {
  const signatures = promptSignatures(slides, plan, measured);
  return signatures.length
    ? `\nASSINATURA DO DECK — ${signatures.map(item => `"${item}"`).join('; ')}: é a linha da campanha, não repetição. Mantenha-a na capa e no fecho onde já estiver; não a remova nem a reescreva por causa de repetição.`
    : '';
}

const TITLE_SUPPORT_RULE = '\nTÍTULO × APOIO — em cada card, título e apoio tratam do mesmo assunto. Se o apoio desenvolve outro fato, reescreva o título para o assunto do apoio (ou o apoio para o assunto do título), usando só o material.';

export function buildEditorialReviewPrompt(prompt, draft, config = {}) {
  if (config.presetId === 'apresentacao') {
    const limitsBlock = buildPresentationLimitsBlock(config, draft?.slides?.length || config.count || 0);
    const lessonRepair = getPresentationPath(config.presentationPath).id === 'aula_workshop'
      ? ' Em Aula, o arco a preservar é o aprendizado: corrija uma etapa de prática/correção omitida e não mantenha um desvio comercial só porque ele foi planejado, sem alterar quantidade ou ordem física.'
      : '';
    const plannedRules = config.presentationPlan
      ? `\nCompare também o roteiro validado com a redação: cada pergunta precisa ser respondida, mas fatos e estágio (fato, proposta ou desconhecido) devem ser conferidos nas fontes originais. Validar a estrutura do roteiro não comprova suas afirmações. Não use o roteiro nem o rascunho como fonte de si mesmos. Não acrescente tração, preço, equipe ou promessa ausentes. Notas complementam a página, sem esconder ali a conclusão essencial.\n${plannedReviewStructure(config.presentationPlan)}\nPreserve o tipo do bloco e a integridade dos valores/unidades/condições; não duplique tabela em parágrafos. ${presentationReviewBlockContract(config.nativeBlocks, config.freeDesign === true)}`
      : '';
    const reviewDraft = config.presentationPlan ? {
      // Auditoria 23/11 (B7): o índice explícito evita a edição contada a partir
      // de 1 (Relatório 5 e 6, Caso 6 e 8: texto do slide vizinho no slide errado).
      slides: draft.slides.map((slide, slideIndex) => ({ slideIndex, ...Object.fromEntries(['title', 'eyebrow', 'subtitle', 'bodyAfterImage', 'speakerNotes', 'presentationBlocks']
        .filter(field => hasOwn(slide, field)).map(field => [field, slide[field]])) })),
      caption: draft.caption,
    } : draft;
    const editableFields = config.presentationPlan
      ? 'title, eyebrow, subtitle, bodyAfterImage, speakerNotes ou presentationBlocks'
      : 'title, subtitle ou bodyAfterImage';
    return `REVISÃO DE APRESENTAÇÃO — UMA RODADA, SOMENTE TEXTO.
O briefing abaixo é referência, não um pedido para gerar o deck novamente.
<briefing>\n${prompt}\n</briefing>
<rascunho>\n${JSON.stringify(reviewDraft)}\n</rascunho>
${buildReviewFactCheckPrompt()}
Verifique também: promessa da capa entregue; caminho escolhido respeitado; uma ideia por slide; progressão sem repetição; títulos legíveis a distância; argumentos e exemplos sustentados pelo material; síntese e próximo passo coerentes.${limitsBlock}
Leia todos os campos do rascunho, inclusive blocos nativos, speakerNotes e caption. Verifique fatos, estágio e condições em cada campo, não apenas no texto principal. Decisão pendente permanece pendente; aceite não autoriza deduzir encerramento contratual. Base, período e condições essenciais de indicadores e escopo devem estar visíveis no slide correspondente, não somente nas notas.
Corrija apenas problemas identificados. Preserve ordem, quantidade, assunto, arco, números e fatos sustentados.${lessonRepair} Remova ou qualifique alegações sem apoio; não acrescente fontes ou fatos. Não altere imageQuery nem configuração visual.
Use slideIndex começando em zero. Não envie edições para slides que já estejam bons. Cada índice aparece no máximo uma vez. ${buildPresentationReviewRules(config.presentationPath)}${repeatedTitleRule(draft?.slides)}${repeatedContentRule(draft?.slides, 'SLIDE')}${repeatedFactRule(draft?.slides, config.presentationPlan, config.deckSignatures)}${signatureRule(draft?.slides, config.presentationPlan, config.deckSignatures)}${TITLE_SUPPORT_RULE}
Resposta: um único objeto JSON {"edits":[{"slideIndex":0,"reason":"problema concreto","title":"texto corrigido"}],"caption":"resumo geral corrigido apenas se necessário"}.
Cada edição exige slideIndex e reason; inclua somente os campos que mudam: ${editableFields}. caption é opcional. Se estiver adequado, retorne {"edits":[]}. Sem texto fora do JSON ou campos adicionais.${plannedRules}`;
  }
  // QA 24/11 (texto 3): o card que a IA não devolveu chega aqui vazio. Mandar
  // "preencher o título com o que já está escrito" fazia a revisão copiar o CTA.
  const emptyCards = (Array.isArray(draft?.slides) ? draft.slides : []).flatMap((slide, index) => slideHasText(slide) ? [] : [index]);
  const missingTitles = missingSocialTitleIndexes(draft?.slides, config).filter(index => !emptyCards.includes(index));
  const longSupport = [...new Set(auditSocialTextDensity(draft?.slides, config).map(item => item.slideIndex))];
  const echoes = supportEchoesTitleIndexes(draft?.slides);
  const unsupportedClaims = auditDraftFactuality(draft, config);
  const titleRule = requiresSocialTitles(config)
    ? `\nTODOS os cards, em qualquer modo narrativo, exigem title curto e específico, nunca vazio nem "Seu título aqui". Separe a ideia principal de subtitle sem apagar o desenvolvimento. ${buildSocialTextLimitsPrompt(config)}${missingTitles.length ? ` Correção obrigatória: preencha title nos slideIndex ${missingTitles.join(', ')} usando apenas o argumento já escrito.` : ''}${longSupport.length ? ` Correção obrigatória: condense o texto nos slideIndex ${longSupport.join(', ')} sem perder fatos ou condições. Não transfira excesso de subtitle para bodyAfterImage: a soma também tem limite.` : ''}`
    : '';
  const claimsRule = unsupportedClaims.length
    ? `\nALEGAÇÕES COMERCIAIS SUGERIDAS SEM APOIO E OUTROS DADOS NÃO SUSTENTADOS — correção obrigatória: ${unsupportedClaims.map(item => `${item.slideIndex == null ? 'caption' : `slideIndex ${item.slideIndex}, ${item.field}`}: ${item.claim}`).join('; ')}. Remova o detalhe sem apoio; não substitua por outra promessa. Qualificar um número inventado como possibilidade não o transforma em fato.`
    : '';
  const echoRule = echoes.length
    ? `\nAPOIO QUE REPETE O TÍTULO — correção obrigatória nos slideIndex ${echoes.join(', ')}: o subtitle diz de novo o que o title já diz. Reescreva o subtitle com uma informação nova do material ou deixe-o vazio.`
    : '';
  const emptyRule = emptyCards.length
    ? `\nCARD SEM TEXTO — ${emptyCards.length > 1 ? `os slideIndex ${emptyCards.join(', ')} vieram vazios` : `o slideIndex ${emptyCards[0]} veio vazio`}. Só preencha com uma informação do material que ainda não está em outro card; não copie nem parafraseie o CTA ou outro card. Sem informação nova, deixe title e subtitle vazios.`
    : '';
  const socialSignatures = config.socialFree === true ? deckSignatures(draft?.slides, config.socialPlan) : [];
  const repetitionSlides = config.socialFree === true ? socialFreeWithoutEdgeSignatures(draft?.slides, socialSignatures) : draft?.slides;
  const repeatRule = repeatedTitleRule(repetitionSlides) + repeatedContentRule(repetitionSlides) + repeatedFactRule(repetitionSlides) + TITLE_SUPPORT_RULE + emptyRule;
  const explicitScriptRule = config?.explicitCardScript?.count
    ? `\nROTEIRO EXPLÍCITO DO USUÁRIO — preserve a correspondência entre cada bloco e o slideIndex equivalente. Não funda, reordene, mova para outro card nem omita um bloco. A revisão pode melhorar clareza e encaixe dentro do próprio card, sem trocar sua função, fatos ou intenção.`
    : '';
  const socialFreeRule = config.socialFree === true
    ? buildSocialFreeReviewRules({ signatures: socialSignatures, violations: auditSocialFreeTextContract(draft?.slides, { source: config?.factualSource }) }) : '';
  return `REVISÃO EDITORIAL — UMA RODADA, SOMENTE TEXTO.
O briefing abaixo é referência, não um pedido para gerar o carrossel novamente.
<briefing>\n${prompt}\n</briefing>
<rascunho>\n${JSON.stringify(draft)}\n</rascunho>
${buildFactualGroundingPrompt(config)}
${buildReviewFactCheckPrompt()}
Verifique também: promessa da capa entregue pelo miolo; slide 2 útil; progressão sem repetição; exemplos concretos; afirmações sustentadas pelo material; voz e densidade; legenda complementar; um CTA coerente com o objetivo; linguagem idiomática e natural. Corrija traduções literais, provérbios inventados, ditados combinados e metáforas ambíguas ou sem sentido.${titleRule}${claimsRule}${echoRule}${repeatRule}${explicitScriptRule}${socialFreeRule}
Corrija apenas problemas identificados. Preserve ordem, quantidade, assunto, arco, números e fatos sustentados. Remova ou qualifique alegações sem apoio; não acrescente fontes ou fatos. Não altere imageQuery, cultureTone, layout nem qualquer configuração visual.
Use slideIndex começando em zero. Não envie edições para slides que já estejam bons. Cada índice aparece no máximo uma vez. Nunca preencha bodyAfterImage onde o layout exige vazio.
Resposta: um único objeto JSON {"edits":[{"slideIndex":0,"reason":"problema concreto","title":"texto corrigido"}],"caption":"legenda corrigida apenas se necessário"}.
Cada edição exige slideIndex e reason; inclua somente os campos que mudam: title, subtitle, bodyAfterImage. caption é opcional. Se estiver adequado, retorne {"edits":[]}. Sem notas, notas numéricas, previsão de viralização ou campos extras.${config.socialFree === true ? ' No Livre social, eyebrow e presentationBlocks também são campos editoriais permitidos; preserve-os quando já estiverem corretos.' : ''}`;
}

function unwrapEditorialReview(review) {
  if (isObject(review) && !Array.isArray(review.edits)) {
    const wrapper = ['review', 'editorialReview', 'result', 'data']
      .map(key => review[key])
      .find(value => isObject(value) && Array.isArray(value.edits));
    if (wrapper) return wrapper;
  }
  return review;
}

export function applyEditorialReview(draft, review, config, { deferQualityChecks = false } = {}) {
  review = unwrapEditorialReview(review);
  if (!isObject(review) || !Array.isArray(review.edits)) {
    throw new Error('Revisão inválida');
  }
  const isPresentation = config?.presetId === 'apresentacao';
  const planned = isPresentation && !!config.presentationPlan;
  const socialFree = !isPresentation && config?.socialFree === true;
  const editableTextFields = ['title', 'subtitle', 'bodyAfterImage', ...(planned ? ['speakerNotes', 'eyebrow'] : socialFree ? ['eyebrow'] : [])];
  if ((planned || socialFree) && Object.keys(review).some(key => !['edits', 'caption'].includes(key))) throw new Error('A revisão deve retornar somente correções, não outro deck.');
  const seen = new Set();
  const slides = draft.slides.map(s => ({ ...s }));
  for (const edit of review.edits) {
    if (!isObject(edit) || !Number.isInteger(edit.slideIndex) || edit.slideIndex < 0 || edit.slideIndex >= slides.length ||
        seen.has(edit.slideIndex) || typeof edit.reason !== 'string' || !edit.reason.trim()) {
      throw new Error('Edição inválida');
    }
    if ((planned || socialFree) && Object.keys(edit).some(key => !['slideIndex', 'reason', ...editableTextFields, 'presentationBlocks'].includes(key))) throw new Error('Campo não permitido na revisão.');
    seen.add(edit.slideIndex);
    for (const field of editableTextFields) {
      if (!hasOwn(edit, field)) continue;
      if (typeof edit[field] !== 'string' || (field === 'bodyAfterImage' && !bodyAllowed(edit.slideIndex, slides.length, config.presetId, config.densityId, socialFree))) {
        throw new Error('Campo de revisão inválido');
      }
      slides[edit.slideIndex][field] = edit[field];
    }
    if ((planned || socialFree) && hasOwn(edit, 'presentationBlocks')) {
      const normalized = normalizePresentationBlocks(edit.presentationBlocks);
      if (!Array.isArray(edit.presentationBlocks) || (edit.presentationBlocks.length && !normalized.length)) throw new Error('Bloco de revisão inválido');
      const previousBlocks = Array.isArray(slides[edit.slideIndex].presentationBlocks) ? slides[edit.slideIndex].presentationBlocks : [];
      slides[edit.slideIndex].presentationBlocks = normalized.map((block, index) => keepChart(previousBlocks[index], block));
    }
  }
  if (hasOwn(review, 'caption') && typeof review.caption !== 'string') throw new Error('Legenda de revisão inválida');
  const result = validateCarouselDraft({ ...draft, slides, caption: review.caption ?? draft.caption }, deferQualityChecks
    ? { ...config, allowMissingSocialTitles: true, allowLongSocialSupport: true, allowIncompleteDraft: true }
    : config);
  const unsupportedClaims = isPresentation
    ? auditUnsupportedCommercialClaims(result.slides, planned ? [config.factualSource, config.userInstructions].filter(Boolean).join('\n') : config?.commercialClaimSource)
    : auditDraftFactuality(result, config);
  if (!deferQualityChecks && unsupportedClaims.length) {
    const error = new Error(`A revisão manteve uma promessa comercial sem apoio no briefing: ${unsupportedClaims[0].claim}.`);
    error.code = 'unsupported_commercial_claim';
    error.violations = unsupportedClaims;
    throw error;
  }
  if (isPresentation && !deferQualityChecks) {
    const limits = planned && typeof config.presentationLimitsForPlan === 'function'
      ? config.presentationLimitsForPlan(config.presentationPlan, result.slides)
      : config?.presentationTextLimits;
    assertPresentationTextLimits(result.slides, limits, 'Revisão');
  }
  return result;
}

export function auditSocialDraft(draft, config) {
  return [
    ...missingSocialTitleIndexes(draft.slides, config).map(slideIndex => ({ kind: 'missing_title', slideIndex, field: 'title' })),
    ...auditSocialTextDensity(draft.slides, config).map(item => ({ kind: 'density', ...item })),
    ...repeatedTitleIndexes(draft.slides).map(slideIndex => ({ kind: 'repeated_title', slideIndex, field: 'title', code: 'social_title_repeated' })),
    // QA 24/11 (texto 3): corpo e paráfrase também contam, não só o título.
    ...repeatedContentSlides(draft.slides).filter(item => !repeatedTitleIndexes(draft.slides).includes(item.slideIndex))
      .map(item => ({ kind: 'repeated_content', slideIndex: item.slideIndex, field: 'subtitle', code: 'social_content_repeated', duplicateOf: item.duplicateOf })),
    ...auditDraftFactuality(draft, config).map(item => ({ kind: 'factual', ...item })),
  ];
}

/**
 * QA 24/11 (texto 3): card que veio vazio e a revisão preencheu com a cópia de
 * outro (o CTA) volta a ficar vazio. O aviso de "menos cards do que o pedido"
 * já acompanha esse espaço.
 */
function withoutCopiedFills(candidate, draft) {
  const plain = slide => plainWords(visibleText(slide)).replace(/[^a-z0-9]+/g, ' ').trim();
  let changed = false;
  const slides = candidate.slides.map((slide, index) => {
    if (slideHasText(draft.slides[index]) || !slideHasText(slide)) return slide;
    const copied = candidate.slides.some((other, otherIndex) => otherIndex !== index && slideHasText(other)
      && (plain(other) === plain(slide) || plain(other).includes(plain(slide)) || slideSimilarity(other, slide) >= REPEATED_CONTENT_THRESHOLD));
    if (!copied && !repeatedTitleIndexes(candidate.slides).includes(index)) return slide;
    changed = true;
    return draft.slides[index];
  });
  return changed ? { ...candidate, slides } : candidate;
}

/**
 * Último recurso sem IA: o card que ainda repete outro sai. Só quando a
 * quantidade pode mudar (não é "refazer" nem roteiro card a card do usuário).
 */
function withoutRepeatedCards(candidate, config) {
  if (config?.keepCardCount || config?.explicitCardScript?.count) return null;
  // RT24 1: quando o repetido é o último card (o fecho), sai o anterior.
  const last = candidate.slides.length - 1;
  const drop = new Set(repeatedContentSlides(candidate.slides).map(item => (item.slideIndex === last && item.duplicateOf > 0 ? item.duplicateOf : item.slideIndex)));
  if (!drop.size) return null;
  const kept = candidate.slides.filter((_, index) => !drop.has(index));
  return { ...candidate, slides: kept.map((slide, index) => (typeof slide.bodyAfterImage === 'string' && slide.bodyAfterImage
    && !bodyAllowed(index, kept.length, config.presetId, config.densityId) ? { ...slide, bodyAfterImage: '' } : slide)) };
}

/** Refinements are a single paid call. Reject a bad replacement and keep the
 * user's current cards; existing claims are not new evidence for new claims. */
export function assertSocialRefinement(previous, candidate, config) {
  if (candidate.slides.length !== previous.slides.length) throw new Error('O refinamento mudou a quantidade de cards. Mantive o conteúdo anterior.');
  const key = issue => JSON.stringify([issue.slideIndex, issue.field, issue.category, issue.claim]);
  const priorFacts = new Set(auditDraftFactuality(previous, config).map(key));
  // Paráfrase entre cards é assunto da geração (reparo e aviso próprios). No
  // refinamento ela não recusa o texto: a mensagem abaixo fala de título e
  // tamanho, e recusar por outro motivo deixaria a pessoa sem saber o que mudar.
  const issues = auditSocialDraft(candidate, config).filter(issue => (issue.kind !== 'factual' || !priorFacts.has(key(issue)))
    && issue.kind !== 'repeated_content');
  if (issues.length) {
    throw Object.assign(new Error(issues.some(issue => issue.kind === 'factual')
      ? 'O refinamento acrescentou informações sem apoio no briefing. Mantive o texto anterior; inclua os dados corretos no material e tente novamente.'
      : 'O refinamento não respeitou os títulos ou o limite de texto escolhido. Mantive o texto anterior; peça uma versão mais concisa.'), { code: 'social_refinement_needs_attention', violations: issues });
  }
}

/** Two normal calls: draft + review. At most one targeted repair when the
 * response still violates a measurable contract. Never silently truncate copy. */
export async function generateReviewedCarousel({ prompt, config, aiOptions, onReview, onStage, onDraft, onPlan, socialFree = false }, callAI) {
  if (config?.presetId === 'apresentacao' && config.presentationPlanning) {
    return generatePlannedPresentation({ prompt, config, aiOptions, onStage, onReview, onDraft, onPlan }, callAI);
  }
  const isPresentation = config?.presetId === 'apresentacao';
  const freeOptions = !isPresentation && (socialFree === true || isObject(socialFree)) ? (isObject(socialFree) ? socialFree : {}) : null;
  if (freeOptions) config = { ...config, socialFree: true, keepCardCount: true };
  const textOptions = {
    ...aiOptions,
    ...presentationAIOptions(config?.presetId, config?.presentationPath),
    json: true,
    // GLM-4.7 thinks by default. Hidden reasoning shares the bounded output
    // budget and was exhausting it before the social JSON could finish.
    // The transport scopes this option to models that support the switch.
    thinking: 'disabled',
    ...(freeOptions ? { maxTokens: Math.max(8192, Number(aiOptions?.maxTokens) || 0) } : {}),
  };
  // Quantidade de imagens do carrossel (03/12): vazio em "todos os cards".
  const carouselDensity = isPresentation ? 'all' : normalizeCarouselImageDensity(config?.carouselImageDensity);
  const carouselDensityLine = carouselImageDensityPrompt(carouselDensity, config?.count || 0);
  // Entregue os limites ao primeiro rascunho, quando ainda há liberdade para
  // estruturar cada slide. A revisão continua sendo a segunda barreira, mas
  // não deve ser a primeira vez que a IA descobre quanto texto realmente cabe.
  // Pipeline do modo narrativo (MODOS 1312, 15/12): só no Livre social com
  // modo de roteiro próprio, sem roteiro do usuário nem roteiro aprovado.
  // Chave: o app liga (config.narrativePipeline) na geração nova do carrossel;
  // sem ela, o fluxo anterior segue igual.
  const narrativePipeline = config?.narrativePipeline === true && !!freeOptions && hasNarrativeRoles(config?.narrativeMode)
    && !config?.explicitCardScript?.count && !config?.carouselPlan && !(isObject(config?.ownScript) && config.ownScript.blocks?.length);
  let materialView = '';
  if (narrativePipeline) {
    // Etapa 1: material desmontado. Sem fato utilizável, não há roteiro.
    const pieces = disassembleMaterial(config.factualSource);
    if (!pieces.facts.length) {
      throw new NarrativePipelineStop('O material não traz fatos que o texto possa usar. Acrescente o conteúdo do carrossel e gere de novo.', { code: 'narrative_material_empty', stage: 1 });
    }
    // Etapa 2 (barreira): material que não sustenta o modo para aqui, antes do texto.
    const barrier = narrativeMaterialBarrier(config.narrativeMode, config.factualSource);
    if (barrier) throw new NarrativePipelineStop(barrier, { code: 'narrative_mode_unsupported', stage: 2, details: { mode: config.narrativeMode } });
    materialView = pieces.hadSequence ? buildDisassembledMaterial(pieces) : '';
  }
  const basePrompt = materialView ? replaceMaterialSkeleton(prompt, config.factualSource, materialView) : prompt;
  const groundingPrompt = materialView ? replaceMaterialSkeleton(buildFactualGroundingPrompt(config), config.factualSource, materialView) : buildFactualGroundingPrompt(config);
  const roleContract = narrativePipeline ? `\n${buildRoleContract(config.narrativeMode, config.count)}` : '';
  const generationPrompt = isPresentation
    ? `${prompt}${buildPresentationLimitsBlock(config, config?.count || 0)}`
    : `${basePrompt}\n${buildSocialTextLimitsPrompt(config)}\n${groundingPrompt}${freeOptions ? `\n${buildSocialFreePrompt(freeOptions)}` : ''}${carouselDensityLine ? `\n${carouselDensityLine}` : ''}${roleContract}`;
  // Diretor criativo no carrossel (03/12): depois da redação e da revisão,
  // antes das imagens, sobre o texto final dos cards que vão receber imagem.
  const directed = output => directCarouselScenes(output, { config, aiOptions, socialFree: !!freeOptions, freeOptions }, onStage, callAI);
  // Já tenho o roteiro (carrossel, 03/12): texto literal da pessoa, sem revisão.
  if (!isPresentation && isObject(config?.ownScript) && Array.isArray(config.ownScript.blocks) && config.ownScript.blocks.length) {
    return directed(await generateOwnScriptCarousel({ generationPrompt, config, textOptions, aiOptions, freeOptions, carouselDensity, onDraft, onReview }, callAI));
  }
  // Recover complete opening sentences without losing copy, then send missing
  // titles and excessive text through the same editorial review.
  throwIfGenerationCancelled(aiOptions?.signal);
  let rawDraft = await callDraftWithFormatRetry(callAI, generationPrompt, textOptions, aiOptions?.signal);
  throwIfGenerationCancelled(aiOptions?.signal);
  let narrativeRoles = null;
  if (narrativePipeline) {
    // Etapa 2 (conferência): "funcao" é lido aqui, antes de validateCarouselDraft apagá-lo.
    narrativeRoles = auditNarrativeRoles(rawDraft?.slides, config.narrativeMode, config.count);
    if (!narrativeRoles.ok) {
      const retryPrompt = `${generationPrompt}\nCORREÇÃO DO ROTEIRO: a versão anterior devolveu funcao = ${JSON.stringify(narrativeRoles.got)}; o modo exige ${JSON.stringify(narrativeRoles.expected)}. Refaça os cards seguindo exatamente esses papéis, com "funcao" em cada slide.`;
      rawDraft = await callDraftWithFormatRetry(callAI, retryPrompt, textOptions, aiOptions?.signal);
      throwIfGenerationCancelled(aiOptions?.signal);
      narrativeRoles = { ...auditNarrativeRoles(rawDraft?.slides, config.narrativeMode, config.count), retried: true };
      if (!narrativeRoles.ok) {
        throw new NarrativePipelineStop('O texto não seguiu o roteiro do modo escolhido. Gere de novo ou escolha “Seguir meu pedido”.', { code: 'narrative_roles_mismatch', stage: 2, details: narrativeRoles });
      }
    }
    // Etapa 3: CTA só no fecho; destaque só com marcação do roteiro.
    const cta = materialCta(config.factualSource);
    const slides = stripUnmarkedEmphasis(cta ? stripCtaOutsideClosing(rawDraft.slides, cta) : rawDraft.slides);
    rawDraft = { ...rawDraft, slides };
  }
  let draft = validateCarouselDraft(rawDraft, { ...config, allowMissingSocialTitles: true, allowLongSocialSupport: true, allowIncompleteDraft: true });
  let socialPlan = null;
  let chartConversions = [];
  // Quem fica com imagem é decidido aqui, antes da composição: card sem foto
  // nasce com o desenho sem foto, nunca com um espaço vazio esperando imagem.
  // Posições cujo desenho do estilo não existe sem foto ficam com imagem.
  const requiredImages = carouselRequiredImages(config, draft.slides?.length || 0, !!freeOptions);
  const density = applyCarouselImageDensity(draft, carouselDensity, { socialFree: !!freeOptions, required: requiredImages });
  draft = density.draft;
  const withDensity = output => {
    const withSummary = density.summary ? { ...output, imageDensity: density.summary } : output;
    return narrativeRoles ? { ...withSummary, narrativeRoles } : withSummary;
  };
  if (freeOptions) {
    const normalized = normalizeSocialFreePlan(draft, { ...freeOptions, source: [prompt, config.factualSource, config.userInstructions].filter(Boolean).join('\n'), labelSource: [config.factualSource, config.userInstructions].filter(Boolean).join('\n'),
      ...(config?.explicitCardScript?.count && Array.isArray(config.explicitCardScript.blocks) ? { scriptBlocks: config.explicitCardScript.blocks.map(item => String(item?.text || '')) } : {}) });
    draft = normalized.result;
    socialPlan = normalized.socialPlan;
    config = { ...config, socialPlan };
    // Gráfico sozinho no carrossel (03/12): tabela só de números, com os
    // números escritos no material, ganha barras ou linha, como na apresentação.
    const charted = withGeneratedTableCharts(draft.slides, { lang: textOptions.contentLanguage || 'pt-BR', source: String(config.factualSource || '') });
    if (charted.conversions.length) {
      draft = { ...draft, slides: charted.slides };
      chartConversions = charted.conversions;
    }
  }
  const draftLimitViolations = isPresentation
    ? auditPresentationTextLimits(draft.slides, config?.presentationTextLimits)
    : [];
  throwIfGenerationCancelled(aiOptions?.signal);
  onDraft?.(draft, { phase: 'reviewing' });
  throwIfGenerationCancelled(aiOptions?.signal);
  onReview?.();
  if (!isPresentation) {
    if (freeOptions) {
      let reviewed = await reviewSocialFreeDraft({ prompt, draft, config, socialPlan, textOptions, onStage }, callAI);
      // Aceite 15/12: a revisão não desfaz o roteiro (MO-02) e nenhum modo
      // repete o número do passo no rótulo e no título (MO-11).
      if (Array.isArray(reviewed?.result?.slides)) {
        const guarded = narrativePipeline
          ? guardReviewedSlides(reviewed.result.slides, draft.slides, { modeId: config.narrativeMode, cta: materialCta(config.factualSource) })
          : reviewed.result.slides;
        reviewed = { ...reviewed, result: { ...reviewed.result, slides: dedupeStepNumbers(guarded) } };
      }
      return directed(withDensity(chartConversions.length ? { ...reviewed, blockConversions: chartConversions } : reviewed));
    }
    return directed(withDensity(await reviewSocialDraft({ prompt, draft, config, textOptions, onStage }, callAI)));
  }
  try {
    const review = await callAI(buildEditorialReviewPrompt(prompt, draft, config), textOptions);
    throwIfGenerationCancelled(aiOptions?.signal);
    const result = applyEditorialReview(draft, review, config);
    const normalizationIssues = Array.isArray(draft.normalizationIssues) ? draft.normalizationIssues : [];
    if (normalizationIssues.length) {
      return {
        result,
        reviewStatus:'needs_attention',
        issues:normalizationIssues.map(code => ({ slideIndex:null, code })),
        violations:normalizationIssues.map(code => ({ kind:'normalization', slideIndex:null, code })),
      };
    }
    return { result, reviewStatus: JSON.stringify(result) === JSON.stringify(draft) ? 'unchanged' : 'revised' };
  } catch (error) {
    if (isGenerationCancelled(error) || aiOptions?.signal?.aborted) throw error;
    if (auditUnsupportedCommercialClaims(draft.slides, config?.commercialClaimSource).length) {
      throw Object.assign(new Error('A revisão não conseguiu remover promessas comerciais sem apoio no briefing. Seu projeto foi preservado.'), {
        code: 'unsupported_commercial_claim', generatedDraft: draft,
      });
    }
    const normalizationIssues = Array.isArray(draft.normalizationIssues) ? draft.normalizationIssues : [];
    if (normalizationIssues.length) {
      return {
        result:draft,
        reviewStatus:'needs_attention',
        issues:normalizationIssues.map(code => ({ slideIndex:null, code })),
        violations:normalizationIssues.map(code => ({ kind:'normalization', slideIndex:null, code })),
      };
    }
    // A revisão é a única oportunidade automática de corrigir um primeiro
    // rascunho acima dos limites. Se ela falhar ou continuar inválida, não
    // publique silenciosamente o texto que sabemos que não cabe.
    if (draftLimitViolations.length) {
      const fitted = fitPresentationSlidesToLimits(draft.slides, config?.presentationTextLimits);
      const result = validateCarouselDraft({ ...draft, slides: fitted.slides }, config);
      return { result, reviewStatus: 'fitted', fits: fitted.fits };
    }
    return { result: draft, reviewStatus: 'unavailable' };
  }
}

/**
 * Diretor criativo no carrossel (03/12; spec do diretor). Só numa geração nova
 * com imagens (`config.carouselCreativeDirector`, decidido no app). Dirige só
 * os cards que vão receber imagem; muda só o pedido de imagem (cena e
 * imageQuery), nunca o texto. Falha não para a geração: os pedidos de antes
 * ficam e o motivo vai em `creativeDirection`. Cancelamento propaga.
 */
async function directCarouselScenes(output, { config, aiOptions, socialFree, freeOptions }, onStage, callAI) {
  if (config?.carouselCreativeDirector !== true || !Array.isArray(output?.result?.slides)) return output;
  const plan = isObject(config.carouselPlan) && Array.isArray(config.carouselPlan.slides) ? config.carouselPlan : null;
  const cards = Array.isArray(output.socialPlan?.cards) ? output.socialPlan.cards : [];
  const roles = output.result.slides.map((_, index) => plan?.slides[index]?.role || cards[index]?.role || '');
  const ideas = output.result.slides.map((_, index) => plan?.slides[index]?.keyMessage || '');
  // Ficha visual (estilos fixos): sujeitos do material entram pelo id.
  const bible = normalizeVisualBible(output.result.visualBible);
  const subjects = (bible?.entities || []).map(entity => ({ id: entity.id, en: entity.en, person: visualBibleHasPerson({ entities: [entity] }) }));
  const planning = config.planningContext || {};
  const directed = await runCarouselCreativeDirector({
    slides: output.result.slides, roles, ideas, thesis: plan?.thesis || '', socialFree, ownScript: isObject(config.ownScript),
    brief: planning.brief || '', userInstructions: config.userInstructions || '', language: aiOptions?.contentLanguage || '',
    referenceVisualAnalysis: freeOptions?.referenceVisualAnalysis ?? output.socialPlan?.referenceVisualAnalysis ?? null,
    subjects, aiOptions: { ...aiOptions }, onStage,
  }, callAI);
  if (!directed.diagnostics) return output;
  const creativeDirection = { ...directed.diagnostics, ...(directed.cast.length ? { cast: directed.cast } : {}) };
  const result = { ...output.result, slides: directed.slides };
  // Livre social: o plano do projeto leva a mesma cena de cada card.
  const socialPlan = socialFree && isObject(output.socialPlan) && directed.scenes.size ? {
    ...output.socialPlan,
    cards: output.socialPlan.cards.map((card, index) => (directed.scenes.has(index) ? { ...card, scene: { ...directed.scenes.get(index), cast: [...directed.scenes.get(index).cast] } } : card)),
  } : output.socialPlan;
  return { ...output, result, ...(socialPlan ? { socialPlan } : {}), creativeDirection };
}

/** Posições cujo desenho do estilo não existe sem foto ficam com imagem. */
function carouselRequiredImages(config, count, socialFree) {
  if (socialFree) return [];
  if (isTendenciaCulturaPreset(config?.presetId)) return [0, count - 1];
  return isPersoHybridDensity(config?.presetId, config?.densityId) ? [0, 1] : [];
}

/**
 * Já tenho o roteiro no carrossel (03/12; spec do roteiro próprio): a IA só
 * distribui o texto de cada bloco entre os campos e escolhe imagem, cena e
 * composição. Conferência literal card a card; uma nova tentativa quando algum
 * card muda o texto; o card que ainda falha é montado em código. Sem revisão
 * social nem reparos (eles reescrevem). Densidade de imagens e gráfico
 * automático continuam. O que não cabe no card vai para a legenda da publicação.
 */
// Reteste 21d1877 (M13): "Formato de resposta inválido" na etapa 1 de 3, uma
// vez em três criações iguais. Resposta sem JSON aproveitável ganha uma nova
// tentativa com a regra do formato; a segunda falha mostra o erro.
const FORMAT_RETRY_RULE = '\n\nFORMATO DA RESPOSTA — NOVA TENTATIVA: a resposta anterior não veio no formato pedido. Responda SOMENTE com o objeto JSON pedido acima, completo, começando em { e terminando em }, sem texto, comentário ou markdown antes ou depois.';
const isInvalidFormat = error => error?.code === AI_INVALID_FORMAT;

async function callDraftWithFormatRetry(callAI, prompt, options, signal) {
  try {
    return await callAI(prompt, options);
  } catch (error) {
    if (!isInvalidFormat(error) || isGenerationCancelled(error) || signal?.aborted) throw error;
    throwIfGenerationCancelled(signal);
    return callAI(`${prompt}${FORMAT_RETRY_RULE}`, options);
  }
}

async function generateOwnScriptCarousel({ generationPrompt, config, textOptions, aiOptions, freeOptions, carouselDensity, onDraft, onReview }, callAI) {
  const own = config.ownScript;
  const texts = own.blocks.map(item => String(item?.text || ''));
  const count = texts.length;
  const socialFree = !!freeOptions;
  const { presetId, densityId } = config;
  const allowBody = index => bodyAllowed(index, count, presetId, densityId, socialFree);
  const bodyCards = Array.from({ length: count }, (_, index) => index).filter(allowBody);
  const ownConfig = { ...config, count, keepCardCount: true };
  const prompt = `${generationPrompt}\n${buildOwnScriptCarouselRule(own, { socialFree, bodyCards })}`;
  const diagnostics = [];
  // O que o layout não mostra não é texto visível: quadro fora do Livre social
  // sai (a conferência acusa a falta) e o corpo onde o estilo não tem corpo
  // vai para o fim do apoio.
  const visibleShape = (slide, index) => {
    const next = { ...slide };
    if (!socialFree) next.presentationBlocks = [];
    const body = typeof next.bodyAfterImage === 'string' ? next.bodyAfterImage.trim() : '';
    if (!allowBody(index) && body) {
      next.subtitle = [typeof next.subtitle === 'string' ? next.subtitle.trim() : '', body].filter(Boolean).join('\n');
      next.bodyAfterImage = '';
    }
    return next;
  };
  const attempt = async (text, number, { tolerateRequestFailure = false } = {}) => {
    let raw;
    try {
      throwIfGenerationCancelled(aiOptions?.signal);
      raw = await callAI(text, textOptions);
      throwIfGenerationCancelled(aiOptions?.signal);
    } catch (error) {
      if (isGenerationCancelled(error) || aiOptions?.signal?.aborted) throw error;
      // Reteste 21d1877 (M13): resposta fora do formato na 1ª vez é resposta
      // inválida (a 2ª tentativa vem com a regra do JSON), não falha de rede.
      if (isInvalidFormat(error) && number === 1) {
        diagnostics.push({ stage: 'writing', attempt: number, outcome: 'invalid_response', message: String(error?.message || '').slice(0, 160) });
        return null;
      }
      if (!tolerateRequestFailure) throw error;
      diagnostics.push({ stage: 'writing', attempt: number, outcome: 'request_failed', message: String(error?.message || '').slice(0, 160) });
      return null;
    }
    try {
      const shaped = normalizeCarouselDraftInput(raw, { count, presetId, densityId, socialFree }).draft;
      if (!isObject(shaped) || !Array.isArray(shaped.slides)) throw new Error('Resposta fora do formato');
      const draft = validateCarouselDraft({ ...shaped, slides: shaped.slides.map(visibleShape) }, { ...ownConfig, allowMissingSocialTitles: true, allowLongSocialSupport: true, allowIncompleteDraft: true });
      const audits = draft.slides.map((slide, index) => auditOwnScriptFidelity(slide, texts[index]));
      const changed = audits.flatMap((audit, index) => (audit.ok ? [] : [index]));
      diagnostics.push({ stage: 'writing', attempt: number, outcome: changed.length ? 'own_script_changed' : 'validated', ...(changed.length ? { slideIndexes: changed } : {}) });
      return { draft, audits };
    } catch (error) {
      if (isGenerationCancelled(error) || aiOptions?.signal?.aborted) throw error;
      diagnostics.push({ stage: 'writing', attempt: number, outcome: 'invalid_response', message: String(error?.message || '').slice(0, 160) });
      return null;
    }
  };
  const first = await attempt(prompt, 1);
  const failures = first ? first.audits.flatMap((audit, index) => (audit.ok ? [] : [{ card: index + 1, missing: audit.missing.slice(0, 20), added: audit.added.slice(0, 20) }])) : [];
  let second = null;
  if (!first || failures.length) {
    const issue = first
      ? `A resposta anterior mudou o texto da pessoa (missing = palavras do bloco que faltaram; added = palavras que não estão no bloco): ${JSON.stringify(failures.slice(0, 8))}.`
      : 'A resposta anterior não pôde ser utilizada (JSON fora do formato).';
    // Sem nenhuma resposta aproveitável, a falha da chamada para a geração, como sempre.
    second = await attempt(`${prompt}\nNOVA TENTATIVA — ${issue} Refaça o carrossel inteiro, com JSON completo, usando o texto de cada bloco sem trocar, cortar nem acrescentar palavras.`, 2, { tolerateRequestFailure: !!first });
  }
  const composed = new Set();
  const base = first?.draft || second?.draft || { slides: [], caption: '' };
  const slides = texts.map((text, index) => {
    const one = first?.draft.slides[index];
    const two = second?.draft.slides[index];
    if (one && first.audits[index].ok) return one;
    if (two && second.audits[index].ok) return two;
    composed.add(index);
    return composeOwnScriptCard(one || two || { title: '', subtitle: '', imageQuery: '' }, text, { densityId });
  });
  if (composed.size) diagnostics.push({ stage: 'writing', outcome: 'own_script_composed', slideIndexes: [...composed] });
  let draft = { ...base, slides, caption: typeof base.caption === 'string' ? base.caption : '' };
  throwIfGenerationCancelled(aiOptions?.signal);
  onDraft?.(draft, { phase: 'reviewing' });
  onReview?.();
  const density = applyCarouselImageDensity(draft, carouselDensity, { socialFree, required: carouselRequiredImages(config, count, socialFree) });
  draft = density.draft;
  let socialPlan = null;
  let chartConversions = [];
  if (socialFree) {
    const normalized = normalizeSocialFreePlan(draft, { ...freeOptions, literal: true, scriptBlocks: texts,
      source: [config.factualSource, config.userInstructions].filter(Boolean).join('\n'), labelSource: [config.factualSource, config.userInstructions].filter(Boolean).join('\n') });
    draft = normalized.result;
    socialPlan = normalized.socialPlan;
    // Gráfico automático: as células não mudam, a conferência continua valendo.
    const charted = withGeneratedTableCharts(draft.slides, { lang: textOptions.contentLanguage || 'pt-BR', source: String(config.factualSource || '') });
    if (charted.conversions.length) {
      draft = { ...draft, slides: charted.slides };
      chartConversions = charted.conversions;
    }
  }
  // Conferência final, depois de todo acabamento: card dentro dos limites,
  // excesso nas notas do card e, se ainda faltar ou sobrar palavra, card em código.
  const movedToCaption = [];
  const overflow = [];
  const finished = draft.slides.map((slide, index) => {
    let card = fitOwnScriptCard(slide, { densityId, bodyAllowed: allowBody(index) });
    // Reteste 04/12 (M5): a redação partia a citação entre título e apoio
    // ("… Saí com" / "seis canecas."). Campo que começa ou termina no meio de
    // uma frase ou de um item é remontado em código, como na apresentação.
    // M11: itens paralelos ("Encontro 1…4") não se dividem entre título e apoio.
    if (!auditOwnScriptFidelity(card, texts[index]).ok || !ownScriptKeepsUnits(card, texts[index]) || !ownScriptKeepsLevels(card, texts[index])) {
      composed.add(index);
      card = composeOwnScriptCard(slide, texts[index], { densityId });
    }
    const { speakerNotes, ...rest } = card;
    // Notas que só repetem o que já está no card não vão para a legenda.
    if (String(speakerNotes || '').trim() && ownScriptOnlyInNotes(card, texts[index])) {
      movedToCaption.push(index);
      overflow.push(String(speakerNotes).trim());
    }
    return rest;
  });
  const post = ownScriptPostCaption(draft.caption, overflow);
  const ownScriptReport = {
    movedToCaption,
    composedInCode: [...composed].sort((a, b) => a - b),
    captionOverLimit: post.overLimit,
    droppedAiCaption: post.droppedAiCaption,
  };
  const { normalizationIssues: _ignored, ...clean } = draft;
  const result = { ...clean, slides: finished, caption: post.caption };
  const output = {
    result, reviewStatus: 'literal', ownScriptReport, writingDiagnostics: diagnostics, reviewDiagnostics: [],
    ...(chartConversions.length ? { blockConversions: chartConversions } : {}),
    ...(socialPlan ? socialPlanAfterReview(result, socialPlan) : {}),
  };
  return density.summary ? { ...output, imageDensity: density.summary } : output;
}

/**
 * MF-04: uma única edição com campo fora do layout (ex.: corpo num card que
 * não tem corpo) descartava a revisão inteira, e as correções de fatos da
 * mesma resposta se perdiam ("Rascunho preservado"). Aqui o campo inválido sai
 * e as demais edições seguem. Resposta sem nada aproveitável, índice repetido
 * ou fora do formato continua inválida.
 */
function salvageSocialReview(draft, review, config) {
  const value = unwrapEditorialReview(review);
  if (!isObject(value) || !Array.isArray(value.edits)) return value;
  const count = draft.slides.length;
  const indexes = value.edits.map(edit => edit?.slideIndex);
  if (new Set(indexes).size !== indexes.length) return value;
  let dropped = 0;
  const edits = [];
  for (const edit of value.edits) {
    if (!isObject(edit) || !Number.isInteger(edit.slideIndex) || edit.slideIndex < 0 || edit.slideIndex >= count
        || typeof edit.reason !== 'string' || !edit.reason.trim()) { dropped += 1; continue; }
    const clean = { slideIndex: edit.slideIndex, reason: edit.reason };
    for (const field of ['title', 'subtitle', 'bodyAfterImage']) {
      if (!hasOwn(edit, field)) continue;
      if (typeof edit[field] !== 'string'
          || (field === 'bodyAfterImage' && !bodyAllowed(edit.slideIndex, count, config.presetId, config.densityId))) { dropped += 1; continue; }
      clean[field] = edit[field];
    }
    if (Object.keys(clean).length > 2) edits.push(clean);
  }
  const salvaged = { edits };
  if (hasOwn(value, 'caption')) {
    if (typeof value.caption === 'string') salvaged.caption = value.caption;
    else dropped += 1;
  }
  // Nada aproveitável numa resposta com partes inválidas: revisão inválida.
  if (dropped && !edits.length && !hasOwn(salvaged, 'caption')) return value;
  return salvaged;
}

/* Livre social: revisão separada, para não alterar os pedidos do catálogo. */
function socialFreeWithoutEdgeSignatures(slides, signatures) {
  const list = Array.isArray(slides) ? slides : [];
  const escaped = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return list.map((slide, index) => index !== 0 && index !== list.length - 1 ? slide : {
    ...slide,
    ...Object.fromEntries(['title', 'subtitle', 'bodyAfterImage'].map(field => [field,
      signatures.reduce((value, signature) => value.replace(new RegExp(escaped(signature), 'giu'), ''), String(slide?.[field] || '').replace(/[*_]/g, '')),
    ])),
  });
}

function keepSocialFreeSignatures(before, after, signatures) {
  const runs = signatures.map(tokensOf).filter(run => run.length);
  if (!runs.length) return after;
  const has = value => runs.some(run => containsRun(tokensOf(value), run));
  const slides = after.slides.map((slide, index) => {
    if (index !== 0 && index !== after.slides.length - 1) return slide;
    const preserved = Object.fromEntries(['title', 'subtitle', 'bodyAfterImage']
      .filter(field => has(before.slides[index]?.[field]) && !has(slide?.[field])).map(field => [field, before.slides[index][field]]));
    return Object.keys(preserved).length ? { ...slide, ...preserved } : slide;
  });
  return { ...after, slides };
}

const SOCIAL_FREE_CLOSING_CTA = 'social_free_closing_cta';
// MODOS 1312 (15/12): o aviso dizia "o material não traz uma" mesmo quando o
// material tinha "CTA: ...". Agora diz o que falta, sem afirmar sobre o material.
const SOCIAL_FREE_CLOSING_CTA_NOTICE = 'O último card ficou sem chamada para ação. Se quiser, acrescente uma no editor.';
export function socialFreeClosingCtaNotice(source) {
  const cta = materialCallToAction(source);
  return cta
    ? `O último card ficou sem a chamada para ação do material ("${cta}"). Se quiser, acrescente no editor.`
    : SOCIAL_FREE_CLOSING_CTA_NOTICE;
}

/** Chamada declarada no material ("CTA: Escolher plano e começar."). */
export function materialCallToAction(source) {
  const match = String(source || '').match(/(?:^|\n|\s)(?:CTA|Chamada(?: para a[cç][aã]o)?)\s*:\s*([^\n]+)/iu);
  return match ? match[1].trim().replace(/[.!\s]+$/u, '') : '';
}

// Infinitivo e imperativo: "Escolher plano e começar" e "Escolha um plano e
// comece" são as duas formas de chamada (MO-04, MODOS 1312).
const CLOSING_ACTION_VERBS = /\b(?:participe|participar|comente|comentar|compartilhe|compartilhar|salve|salvar|saiba|saber|descubra|descobrir|conheca|conhecer|veja|ver|leia|ler|acompanhe|acompanhar|acesse|acessar|escolha|escolher|comece|comecar|fale|falar|envie|enviar|inscreva|inscrever|siga|seguir|reserve|reservar|garanta|garantir|experimente|experimentar|teste|testar|assine|assinar|baixe|baixar|clique|clicar|cadastre|cadastrar|crie|criar|agende|agendar|compre|comprar|peca|pedir|entre|entrar|venha|vem|vamos|join|save|follow|learn|share|comment|visit|read|discover|start|try|sign|get|book|buy|conoce|comparte|guarda|visita|unete|sigue|empieza|prueba)\b/u;

export function auditSocialFreeTextContract(slides, { source = '' } = {}) {
  const list = Array.isArray(slides) ? slides : [];
  if (!list.length) return [];
  const issues = [];
  const title = String(list[0]?.title || '').replace(/[*_]/g, '').trim();
  const words = title ? title.split(/\s+/u).length : 0;
  if (words > 8) issues.push({ kind: 'social_free', code: 'social_free_cover_title', slideIndex: 0, field: 'title', words, maxWords: 8 });
  const closing = plainWords(['title', 'subtitle', 'bodyAfterImage'].map(key => list.at(-1)?.[key] || '').join(' '));
  const cta = tokensOf(materialCallToAction(source));
  // Mesma chamada em outra conjugação ("Escolha um plano e comece") conta:
  // compara pela raiz de cada palavra de conteúdo da chamada do material.
  const root = word => word.slice(0, 5);
  const closingRoots = new Set(tokensOf(closing).map(root));
  const ctaRoots = cta.filter(word => word.length > 3).map(root);
  const hasMaterialCta = cta.length > 0 && (containsRun(tokensOf(closing), cta)
    || (ctaRoots.length > 0 && ctaRoots.every(r => closingRoots.has(r))));
  // Aceite 18/12 (modo 6): com "CTA:" no material, um verbo solto no apoio
  // ("Escolha o formato") não é a chamada; o aviso compara com a do material.
  const genericCta = !cta.length && (CLOSING_ACTION_VERBS.test(closing) || /\?\s*$/.test(closing));
  if (list.length > 1 && !hasMaterialCta && !genericCta) {
    issues.push({ kind: 'social_free', code: SOCIAL_FREE_CLOSING_CTA, slideIndex: list.length - 1, field: 'subtitle' });
  }
  return issues;
}

function socialFreeRepetition(slides, signatures) {
  const cleaned = socialFreeWithoutEdgeSignatures(slides, signatures);
  const sentences = repeatedSentenceSlides(cleaned, { signatures: [] });
  const titles = repeatedTitleIndexes(cleaned);
  const contents = repeatedContentSlides(cleaned).filter(item => !titles.includes(item.slideIndex));
  const facts = repeatedFactSlides(cleaned);
  const groups = [...sentences.map(item => ({ ...item, kind: 'sentence' })), ...facts.map(item => ({ ...item, phrase: item.fact, kind: 'fact' }))];
  const indexes = [...new Set([...groups.flatMap(item => item.slideIndexes), ...titles, ...contents.flatMap(item => [item.duplicateOf, item.slideIndex])])].sort((a, b) => a - b);
  return { groups, titles, contents, indexes, size: groups.reduce((sum, item) => sum + item.slideIndexes.length - 1, 0) + titles.length + contents.length };
}

function socialFreeFacts(draft, config) {
  const core = auditDraftFactuality(draft, config);
  const blocks = auditDraftFactuality({ slides: draft.slides.map(slide => ({ title: '', subtitle: blockText(slide.presentationBlocks), bodyAfterImage: '' })), caption: '' }, config)
    .map(issue => ({ ...issue, field: 'presentationBlocks' }));
  const grounded = groundPresentationBlocks(draft.slides, config).dropped.map(issue => ({
    slideIndex: issue.slideIndex, field: 'presentationBlocks', category: 'bloco sem fonte', claim: issue.reason,
  }));
  return [...core, ...blocks, ...grounded];
}

function socialFreeViolations(draft, config, signatures) {
  const repetition = socialFreeRepetition(draft.slides, signatures);
  return [
    ...auditSocialDraft(draft, config).filter(issue => !['repeated_title', 'repeated_content', 'factual'].includes(issue.kind)),
    ...socialFreeFacts(draft, config).map(issue => ({ kind: 'factual', ...issue })),
    ...goalTitleAsFactSlides(draft.slides).map(slideIndex => ({ kind: 'factual', category: 'intenção como fato', claim: draft.slides[slideIndex].title, slideIndex, field: 'title', code: 'social_free_goal_as_fact' })),
    ...auditSocialFreeTextContract(draft.slides, { source: config?.factualSource }),
    ...repetition.indexes.map(slideIndex => ({ kind: 'repetition', slideIndex, field: null, code: 'repetition_remaining' })),
  ];
}

function retainSocialFreeGroundedFields(proposed, previous, config) {
  const key = issue => JSON.stringify([issue.slideIndex, issue.field, issue.category, issue.claim]);
  const before = new Set(socialFreeFacts(previous, config).map(key));
  const added = socialFreeFacts(proposed, config).filter(issue => !before.has(key(issue)));
  if (!added.length) return { result: proposed, rejected: false };
  const result = { ...proposed, slides: proposed.slides.map(slide => ({ ...slide })) };
  for (const issue of added) {
    if (issue.field === 'caption') result.caption = previous.caption;
    else result.slides[issue.slideIndex][issue.field] = previous.slides[issue.slideIndex][issue.field];
  }
  return { result, rejected: true };
}

async function reviewSocialFreeDraft({ prompt, draft, config, socialPlan, textOptions, onStage }, callAI) {
  const signatures = deckSignatures(draft.slides, socialPlan);
  const reviewDiagnostics = [];
  let candidate = draft;
  let reviewResponded = false;
  let applied = false;
  for (let attempt = 0; attempt < 2 && !applied; attempt += 1) {
    let responded = false;
    try {
      const response = await callAI(buildEditorialReviewPrompt(prompt, draft, config), textOptions);
      throwIfGenerationCancelled(textOptions.signal);
      responded = reviewResponded = true;
      const proposed = keepSocialFreeSignatures(draft, applyEditorialReview(draft, response, config, { deferQualityChecks: true }), signatures);
      const grounded = retainSocialFreeGroundedFields(proposed, draft, config);
      candidate = grounded.result;
      applied = true;
      reviewDiagnostics.push({ stage: 'review', attempt, outcome: grounded.rejected ? 'salvaged' : 'applied' });
    } catch (error) {
      if (isGenerationCancelled(error) || textOptions.signal?.aborted) throw error;
      reviewDiagnostics.push({ stage: 'review', attempt, outcome: responded ? 'invalid_response' : 'request_failed', message: String(error?.message || '').slice(0, 160) });
      if (!responded) break;
    }
  }
  candidate = withoutEchoedSocialSupport(candidate);
  let violations = socialFreeViolations(candidate, config, signatures);
  const before = socialFreeRepetition(candidate.slides, signatures);
  let status = applied ? JSON.stringify(candidate) === JSON.stringify(draft) ? 'unchanged' : 'revised' : 'unavailable';
  let diagnostic = before.size ? { stage: 'repetition', outcome: '', sizeBefore: before.size, sizeAfter: before.size }
    : { stage: 'repetition', outcome: 'repetition_none', sizeBefore: 0, sizeAfter: 0 };
  if (violations.length && reviewResponded) {
    const last = candidate.slides.length - 1;
    const repetitionTargets = before.indexes.length > 1 && before.indexes.includes(last) ? before.indexes.filter(index => index !== last) : before.indexes;
    const targets = [...new Set([...violations.filter(issue => issue.kind !== 'repetition' && issue.slideIndex != null).map(issue => issue.slideIndex), ...repetitionTargets])].sort((a, b) => a - b);
    const repairCaption = violations.some(issue => issue.field === 'caption');
    const repairDiagnostic = before.size ? diagnostic : { stage: 'social_free', outcome: '', targets };
    repairDiagnostic.targets = targets;
    onStage?.('repairing');
    let repairResponded = false;
    try {
      const response = unwrapEditorialReview(await callAI(`${buildEditorialReviewPrompt(prompt, candidate, config)}
${before.size ? 'REPARO DE REPETIÇÃO' : 'REPARO DIRECIONADO'} — última passagem do Livre social, sem gerar outro carrossel.
Edite somente slideIndex ${targets.join(', ') || '(nenhum)'}. ${repairCaption ? 'Corrija também caption.' : 'Preserve caption.'}
Problemas medidos: ${JSON.stringify(violations)}.
Frases repetidas em dois ou mais cards: ${before.groups.map(item => `"${item.phrase}" nos slideIndex ${item.slideIndexes.join(', ')}`).join('; ') || 'nenhuma'}.
Mantenha a frase no card em que ela é assunto; quando inclui o fecho, preserve-a no fecho e repare os outros cards. Preserve a assinatura na capa e no fecho. Corrija apenas os campos indicados, sem trocar a quantidade, a ordem, scene, avoid, design ou imageQuery. Não corte frases no meio nem acrescente fatos. Capa com até 8 palavras; fecho com uma ação coerente com o objetivo.`, textOptions));
      repairResponded = true;
      throwIfGenerationCancelled(textOptions.signal);
      if (!Array.isArray(response?.edits)) {
        repairDiagnostic.outcome = before.size ? 'repetition_invalid_response' : 'invalid_response';
      } else if (response.edits.some(edit => !targets.includes(edit?.slideIndex)) || (!repairCaption && hasOwn(response, 'caption'))) {
        repairDiagnostic.outcome = before.size ? 'repetition_out_of_scope' : 'out_of_scope';
        repairDiagnostic.outOfScope = [...new Set(response.edits.map(edit => edit?.slideIndex).filter(index => !targets.includes(index)))];
      } else {
        const proposed = keepSocialFreeSignatures(candidate, applyEditorialReview(candidate, response, config, { deferQualityChecks: true }), signatures);
        const grounded = retainSocialFreeGroundedFields(proposed, candidate, config);
        const repaired = withoutEchoedSocialSupport(grounded.result);
        const remaining = socialFreeViolations(repaired, config, signatures);
        const after = socialFreeRepetition(repaired.slides, signatures);
        const priorOther = violations.filter(issue => issue.kind !== 'repetition');
        const afterOther = remaining.filter(issue => issue.kind !== 'repetition');
        const repetitionImproves = after.size < before.size;
        const improves = repetitionImproves || afterOther.length < priorOther.length;
        const worsens = after.size > before.size || afterOther.length > priorOther.length;
        if (improves && !worsens) {
          candidate = repaired;
          violations = remaining;
          status = 'repaired';
        }
        repairDiagnostic.outcome = before.size
          ? repetitionImproves && !worsens ? grounded.rejected ? 'repetition_partially_salvaged' : 'repetition_repaired'
            : grounded.rejected || worsens ? 'repetition_rejected_facts_or_limits' : 'repetition_not_improved'
          : improves && !worsens ? 'repaired' : grounded.rejected ? 'rejected_facts' : 'not_improved';
        if (before.size) repairDiagnostic.sizeAfter = socialFreeRepetition(candidate.slides, signatures).size;
      }
    } catch (error) {
      if (isGenerationCancelled(error) || textOptions.signal?.aborted) throw error;
      repairDiagnostic.outcome = before.size
        ? repairResponded ? 'repetition_invalid_response' : 'repetition_request_failed'
        : repairResponded ? 'invalid_response' : 'request_failed';
      if (Number.isInteger(error?.status)) repairDiagnostic.status = error.status;
      repairDiagnostic.message = String(error?.message || '').slice(0, 160);
    }
    if (!before.size) reviewDiagnostics.push(repairDiagnostic);
  } else if (before.size) {
    diagnostic = { ...diagnostic, outcome: 'repetition_not_attempted', reason: 'review_unavailable' };
  }
  reviewDiagnostics.push(diagnostic);
  throwIfGenerationCancelled(textOptions.signal);
  // Caso Apoteose (27/11): fecho sem chamada para ação é estilo, não fato nem
  // tamanho. O reparo acima já tentou; o que sobrar vira aviso no editor e não
  // segura as imagens (needs_attention fica para fato, limite e repetição).
  const closingCta = violations.some(issue => issue.code === SOCIAL_FREE_CLOSING_CTA);
  const blocking = violations.filter(issue => issue.code !== SOCIAL_FREE_CLOSING_CTA);
  const finished = finishSocialReview(candidate, status, blocking);
  return {
    ...finished, ...socialPlanAfterReview(finished.result, socialPlan), reviewDiagnostics,
    ...(closingCta ? { closingCtaNotice: socialFreeClosingCtaNotice(config?.factualSource) } : {}),
  };
}

async function reviewSocialDraft({ prompt, draft, config, textOptions, onStage }, callAI) {
  let candidate = draft;
  let reviewResponded = false;
  let reviewApplied = false;
  // Reteste 21/11 (T09): resposta fora do formato não é queda do serviço.
  // Ela ganha uma segunda tentativa antes de o rascunho seguir sem revisão;
  // erro da chamada (serviço fora) continua sem nova chamada.
  for (let attempt = 0; attempt < 2 && !reviewApplied; attempt += 1) {
    let responded = false;
    try {
      const review = await callAI(buildEditorialReviewPrompt(prompt, draft, config), textOptions);
      throwIfGenerationCancelled(textOptions.signal);
      reviewResponded = responded = true;
      const proposed = applyEditorialReview(draft, salvageSocialReview(draft, review, config), config, { deferQualityChecks: true });
      const accepted = retainGroundedFields(proposed, draft, config);
      candidate = withoutCopiedFills(accepted.result, draft);
      // MF-04: uma revisão válida cujas edições foram todas recusadas por
      // acrescentar fato sem fonte ainda conferiu o rascunho. Não é "revisão não
      // concluída"; o rascunho segue para as auditorias como conferido.
      reviewApplied = true;
    } catch (error) {
      if (isGenerationCancelled(error) || textOptions.signal?.aborted) throw error;
      if (!responded) break;
    }
  }
  // Etapa 2 do plano do carrossel (26/11): linha de apoio que é pedaço do
  // parágrafo do mesmo card fica vazia, sem IA (mesma regra do caminho
  // planejado da apresentação, withoutEchoedSupportLines).
  candidate = withoutEchoedSocialSupport(candidate);
  let violations = auditSocialDraft(candidate, config);
  if (!violations.length) {
    let status = reviewApplied
      ? JSON.stringify(candidate) === JSON.stringify(draft) ? 'unchanged' : 'revised'
      : 'unavailable';
    // Título que dá como fato o que o apoio do mesmo card chama de intenção:
    // um reparo dirigido, como no caminho planejado. Falha deixa o card como
    // estava, sem marcar o carrossel.
    if (reviewResponded && goalTitleAsFactSlides(candidate.slides).length) {
      const repaired = await repairSocialGoalTitles({ prompt, candidate, config, textOptions, onStage }, callAI);
      if (repaired) { candidate = repaired; status = 'repaired'; }
    }
    // Reteste 22/11 (WebExpresso): a mesma frase ou fato em 3+ cards depois
    // da revisão ganha um reparo dirigido; falha não vira rascunho.
    const repeated = [...repeatedFactSlides(candidate.slides), ...repeatedPhraseSlides(candidate.slides).map(item => ({ fact: item.phrase, slideIndexes: item.slideIndexes }))];
    if (reviewResponded && repeated.length) {
      const sizeOf = slides => [...repeatedFactSlides(slides), ...repeatedPhraseSlides(slides)].reduce((sum, item) => sum + item.slideIndexes.length - 2, 0);
      const targets = [...new Set(repeated.flatMap(item => item.slideIndexes))].sort((a, b) => a - b);
      onStage?.('repairing');
      try {
        const repair = unwrapEditorialReview(await callAI(`${buildEditorialReviewPrompt(prompt, candidate, config)}
REPARO DE REPETIÇÃO — última passagem, sem gerar outro carrossel.
Edite somente slideIndex ${targets.join(', ')}. Repetições: ${repeated.map(item => `"${item.fact}" nos slideIndex ${item.slideIndexes.join(', ')}`).join('; ')}. Mantenha cada uma só no card em que ela é o assunto; nos outros, use outra informação do material ou condense. Não acrescente fatos nem mude a quantidade de cards. Preserve caption.`, textOptions));
        throwIfGenerationCancelled(textOptions.signal);
        if (Array.isArray(repair?.edits) && repair.edits.every(edit => targets.includes(edit?.slideIndex)) && !hasOwn(repair, 'caption')) {
          const repaired = retainGroundedFields(applyEditorialReview(candidate, repair, config, { deferQualityChecks: true }), candidate, config).result;
          if (!auditSocialDraft(repaired, config).length && sizeOf(repaired.slides) < sizeOf(candidate.slides)) {
            return finishSocialReview(repaired, 'repaired');
          }
        }
      } catch (error) {
        if (isGenerationCancelled(error) || textOptions.signal?.aborted) throw error;
      }
    }
    return finishSocialReview(candidate, status);
  }
  // A service outage is not a reason to make another equally expensive call.
  // If a response arrived, give the specific remaining problems one repair.
  const repairable = violations.filter(item => item.kind !== 'missing_title' ||
    ['title', 'subtitle', 'bodyAfterImage'].some(field => String(candidate.slides[item.slideIndex]?.[field] || '').trim()));
  if (reviewResponded && repairable.length) {
    const indexes = [...new Set(repairable.filter(item => item.slideIndex != null).map(item => item.slideIndex))];
    const repairCaption = repairable.some(item => item.field === 'caption');
    onStage?.('repairing');
    throwIfGenerationCancelled(textOptions.signal);
    try {
      const repair = unwrapEditorialReview(await callAI(`${buildEditorialReviewPrompt(prompt, candidate, config)}
REPARO DIRECIONADO — última passagem, sem gerar outro carrossel.
Edite somente slideIndex ${indexes.join(', ') || '(nenhum)'}.${repairCaption ? ' Corrija também caption.' : ' Preserve caption.'}
Problemas restantes: ${JSON.stringify(repairable)}.
Reescreva frases completas para respeitar o limite. Preserve números, condições e fatos com fonte. Remova dados sem apoio. Card que repete outro, no título ou no texto, ganha outra informação do material; não copie o CTA. Não corte finais de frase, não troque por promessas novas, não acrescente novos cards.`, textOptions));
      throwIfGenerationCancelled(textOptions.signal);
      if (!Array.isArray(repair?.edits) || repair.edits.some(edit => !indexes.includes(edit?.slideIndex)) || (!repairCaption && hasOwn(repair, 'caption'))) {
        throw new Error('Reparo fora do escopo');
      }
      const proposed = applyEditorialReview(candidate, repair, config, { deferQualityChecks: true });
      const repaired = retainGroundedFields(proposed, candidate, config).result;
      const remaining = auditSocialDraft(repaired, config);
      // Keep corrections only when they reduce the known problems, never
      // replace a useful draft with a worse final repair.
      if (remaining.length < violations.length) {
        candidate = repaired;
        violations = remaining;
      }
      if (!violations.length) return finishSocialReview(candidate, 'repaired');
    } catch (error) {
      if (isGenerationCancelled(error) || textOptions.signal?.aborted) throw error;
    }
  }
  throwIfGenerationCancelled(textOptions.signal);
  // QA 24/11 (texto 3): a repetição era só marcada. Sem reparo da IA, o card
  // repetido sai e o projeto avisa que ficou com menos cards.
  const deduped = withoutRepeatedCards(candidate, config);
  const removed = deduped ? [{ kind: 'normalization', slideIndex: null, code: 'repeated_cards_removed' }] : [];
  if (deduped) {
    candidate = deduped;
    violations = auditSocialDraft(candidate, config);
  }
  const missingTitles = missingSocialTitleIndexes(candidate.slides, config);
  if (missingTitles.length) {
    const recovered = candidate.slides.map(recoverSocialTitleForEditing);
    const recoveredIndexes = missingTitles.filter(index => String(recovered[index].title || '').trim());
    candidate = { ...candidate, slides:recovered };
    violations = [
      ...auditSocialDraft(candidate, config),
      ...recoveredIndexes.map(slideIndex => ({ kind:'recovered_title', slideIndex, field:'title', code:'social_title_recovered' })),
    ];
  }
  return finishSocialReview(candidate, 'needs_attention', [...violations, ...removed]);
}

/** Card a card, a linha de apoio-eco sai (withoutEchoedSupportLines); mesmo objeto quando nada muda. */
function withoutEchoedSocialSupport(result) {
  const slides = withoutEchoedSupportLines(result.slides);
  return slides.some((slide, index) => slide !== result.slides[index]) ? { ...result, slides } : result;
}

/**
 * Reparo de "intenção como fato" no carrossel (Teste 4, item 4, no caminho
 * social): edita só os cards marcados e só é aceito se reduz os títulos
 * marcados sem criar outro problema da auditoria do carrossel.
 */
async function repairSocialGoalTitles({ prompt, candidate, config, textOptions, onStage }, callAI) {
  const indexes = goalTitleAsFactSlides(candidate.slides);
  const claims = indexes.map(slideIndex => `slideIndex ${slideIndex}, "${String(candidate.slides[slideIndex].title).replace(/[*_]/g, '').trim()}"`);
  onStage?.('repairing');
  try {
    const repair = unwrapEditorialReview(await callAI(`${buildEditorialReviewPrompt(prompt, candidate, config)}
REPARO DE FATOS — última passagem, sem gerar outro carrossel. Edite somente slideIndex ${indexes.join(', ')}. Título que afirma como fato o que o apoio do mesmo card trata como intenção (pretende, quer, busca, meta): ${claims.join('; ')}. Reescreva esse title no estágio do apoio (intenção ou meta), sem dar o resultado como alcançado. Não acrescente fatos nem mude a quantidade de cards. Preserve caption.`, textOptions));
    throwIfGenerationCancelled(textOptions.signal);
    if (!Array.isArray(repair?.edits) || repair.edits.some(edit => !indexes.includes(edit?.slideIndex)) || hasOwn(repair, 'caption')) return null;
    const repaired = withoutEchoedSocialSupport(retainGroundedFields(applyEditorialReview(candidate, repair, config, { deferQualityChecks: true }), candidate, config).result);
    return goalTitleAsFactSlides(repaired.slides).length < indexes.length && !auditSocialDraft(repaired, config).length ? repaired : null;
  } catch (error) {
    if (isGenerationCancelled(error) || textOptions.signal?.aborted) throw error;
    return null;
  }
}

// Normalization is reversible editorial recovery, never silent proof that the
// provider followed the requested shape. Retain the legacy issue codes while
// exposing the same notices to the progressive-review UI.
function finishSocialReview(rawResult, reviewStatus, violations = []) {
  // O reparo pode devolver a linha de apoio-eco: ela sai de novo, sem IA.
  const result = withoutEchoedSocialSupport(rawResult);
  const normalization = (Array.isArray(result.normalizationIssues) ? result.normalizationIssues : []).map(code => ({ kind:'normalization', slideIndex:null, code }));
  const all = [...violations, ...normalization];
  // QA 24/11 (texto 1): a lacuna que sobrou no card vai para o aviso de
  // material; o editor já tira a frase do card ao montar o projeto.
  const materialGaps = moveGapNotesOutOfSlides(result).gaps;
  return {
    result,
    reviewStatus:all.length ? 'needs_attention' : reviewStatus,
    ...(all.length ? { violations:all, issues:all.filter(item => item.code).map(({slideIndex, code}) => ({slideIndex, code})) } : {}),
    ...(materialGaps.length ? { materialGaps } : {}),
  };
}

// A review is not entitled to introduce a new unsupported fact. Keep useful
// changes in other fields and restore the previous wording in that field.
function retainGroundedFields(proposed, previous, config) {
  const key = issue => JSON.stringify([issue.slideIndex, issue.field, issue.category, issue.claim]);
  const before = new Set(auditDraftFactuality(previous, config).map(key));
  const added = auditDraftFactuality(proposed, config).filter(issue => !before.has(key(issue)));
  if (!added.length) return { result: proposed, rejected: false };
  const result = { ...proposed, slides: proposed.slides.map(slide => ({ ...slide })) };
  for (const issue of added) {
    if (issue.field === 'caption') result.caption = previous.caption;
    else result.slides[issue.slideIndex][issue.field] = previous.slides[issue.slideIndex][issue.field];
  }
  return { result, rejected: true };
}

/** Write a few slides at a time. Each batch is validated before it can enter
 * the preview; incomplete JSON never becomes a slide. One retry per batch is
 * bounded, and an outage cannot discard already completed work. */
async function writePresentationBatches({ prompt, plan, config, textOptions, onStage, onDraft }, callAI) {
  // Já tenho o roteiro: cada posição tem o bloco de texto da pessoa (texto literal).
  const own = isObject(config.ownScript) && Array.isArray(config.ownScript.blocks) ? config.ownScript : null;
  const ownText = slideIndex => own?.blocks[slideIndex]?.text || '';
  const ownLimits = slideIndex => normalizePresentationTextLimits(config.presentationTextLimits, plan.slides.length)[slideIndex] || {};
  // Slide reprovado na conferência vira o texto inteiro do bloco, montado em
  // código; presentationPlan e imageQuery vindos do roteiro ficam.
  const composeOwn = (slide, slideIndex) => ownScriptComposed(slide, ownText(slideIndex), ownLimits(slideIndex), config);
  const slides = [];
  const diagnostics = [];
  const batchSize = 3;
  let caption = '';
  // N1 (reteste 20/11): um lote de três que falha duas vezes não encerra mais
  // a geração. Ele volta à fila como posições individuais, com resposta menor
  // e as mesmas duas tentativas; só uma posição isolada que falha interrompe.
  const queue = [];
  for (let offset = 0; offset < plan.slides.length; offset += batchSize) queue.push([offset, Math.min(batchSize, plan.slides.length - offset)]);
  while (queue.length) {
    const [offset, size] = queue.shift();
    const entries = plan.slides.slice(offset, offset + size);
    const batchPlan = { ...plan, slides: entries };
    let batch;
    let previousIssue;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      let response;
      throwIfGenerationCancelled(textOptions.signal);
      onStage?.(attempt === 1 ? 'writing' : 'writing_repair', { completedCount: slides.length, totalCount: plan.slides.length, from: offset + 1, to: offset + entries.length });
      // Later batches must see the actual exercise, not only its title or the plan.
      // Generated text provides continuity only; source restrictions still prevail.
      const lessonContinuity = getPresentationPath(config.presentationPath).id === 'aula_workshop'
        ? slides.flatMap((slide, index) => plan.slides[index]?.purpose === 'practice' ? [{
          index: index + 1,
          ...Object.fromEntries(['title', 'subtitle', 'bodyAfterImage', 'presentationBlocks', 'speakerNotes']
            .filter(field => hasOwn(slide, field)).map(field => [field, slide[field]])),
        }] : []).slice(-4)
        : [];
      const task = `\nETAPA DE REDAÇÃO EM LOTES — CONTRATO DESTA RESPOSTA:
O projeto completo tem ${plan.slides.length} slides. Nesta chamada, devolva EXATAMENTE ${entries.length} objetos em slides, apenas as posições ${entries.map(entry => entry.index).join(', ')} do plano, na ordem. Não devolva posições anteriores nem posteriores, não reinicie a narrativa ou crie outra capa/fecho. O plano completo é contexto; as posições abaixo são a tarefa atual.
POSIÇÕES DESTA CHAMADA: ${JSON.stringify(entries)}
TÍTULOS JÁ ESCRITOS (continuidade, nunca novas evidências): ${JSON.stringify(slides.map(slide => slide.title))}
${lessonContinuity.length ? `ATIVIDADES JÁ REDIGIDAS — CONTINUIDADE, NÃO FONTE FACTUAL:\n${JSON.stringify(lessonContinuity)}\nSe esta chamada inclui a correção, responda à mesma tarefa e ao critério anunciados acima. Confira o conteúdo nas fontes originais; não legitime um cenário que o lote anterior inventou. Não troque a entrega do caso por uma pergunta pessoal ou por outro conceito.\n` : ''}Todo slide exige título específico, curto e não vazio. Respeite os limites de cada posição. ${own ? 'speakerNotes guarda o texto do bloco que não couber, até 6000 caracteres.' : 'speakerNotes é opcional, até 600 caracteres; não copie o briefing nem repita o slide nas notas.'} Limites são tetos, não metas de preenchimento. Não gere configuração visual, plano ou evidências no JSON de redação. Escreva apenas title, eyebrow (rótulo acima do título, 1 a 3 palavras em caixa alta, ou ""), subtitle, bodyAfterImage, imageQuery, presentationBlocks e speakerNotes em cada slide, mais caption (resumo breve ou vazio).
${attempt > 1 ? `A resposta anterior deste lote não pôde ser utilizada. Refaça somente estas posições com JSON completo e conciso; preserve fatos e condições essenciais, sem adicionar detalhes para preencher espaço. Diagnóstico estrutural (sem conteúdo): ${JSON.stringify(previousIssue)}. O caminho refere-se ao array deste lote; slideIndex identifica a posição no deck completo, começando em zero. Corrija o campo indicado conforme o contrato; todos os valores textuais de blocos devem ser strings e o array aceita no máximo um bloco.` : ''}${own ? `\n${buildOwnScriptWritingRule(own, entries.map(entry => entry.index))}` : ''}`;
      let raw;
      const acceptRaw = value => {
        if (!Array.isArray(value?.slides) || value.slides.length !== entries.length) {
          throw Object.assign(new Error('A redação não completou as posições deste lote.'), { code: 'presentation_batch_invalid' });
        }
        const missingTitle = value.slides.findIndex(slide => !isObject(slide) || typeof slide.title !== 'string' || !slide.title.trim());
        if (missingTitle >= 0) throw Object.assign(new Error('A redação não completou o título de uma posição deste lote.'), { code: 'presentation_title_missing', field: 'title', slideIndex: missingTitle });
        const attached = attachPresentationPlan({ ...value, presentationPlan: batchPlan }, batchPlan);
        return validateCarouselDraft(attached, { ...config, count: entries.length });
      };
      try {
        raw = await callAI(prompt + task, { ...textOptions, maxTokens: 8192, jsonParser: parsePresentationPlanResponse,
          onResponseMetadata: metadata => {
            response = presentationResponseMetadata(metadata);
            textOptions.onResponseMetadata?.(metadata);
          },
        });
        throwIfGenerationCancelled(textOptions.signal);
        // Quadro pela quantidade de itens (01/12): no Livre, ícones com 5 itens
        // viram passos antes da validação, sem nova chamada e sem perder texto.
        // Tabela com 6 ou 7 linhas (teste real 02/12): 5 no quadro, o resto nas notas.
        const blockConversions = [];
        if (Array.isArray(raw?.slides)) {
          const converted = raw.slides.map((slide, position) => {
            if (!isObject(slide)) return slide;
            const steps = config.freeDesign === true ? iconsToSteps(slide.presentationBlocks) : null;
            if (steps) {
              blockConversions.push({ slideIndex: offset + position, from: 'icons', to: 'steps', items: steps[0].items.length });
              return { ...slide, presentationBlocks: steps };
            }
            const table = fitComparisonRows(slide.presentationBlocks);
            let next = slide;
            if (table) {
              blockConversions.push({ slideIndex: offset + position, from: 'comparison', to: 'comparison', items: slide.presentationBlocks[0].rows.length, kept: table.blocks[0].rows.length });
              const notes = typeof slide.speakerNotes === 'string' ? slide.speakerNotes.trim() : '';
              next = { ...slide, presentationBlocks: table.blocks, speakerNotes: [notes, table.moved.join('\n')].filter(Boolean).join('\n\n') };
            }
            // Gráfico sozinho (02/12): tabela só de números sem "chart" ganha barras ou linha.
            const blocks = Array.isArray(next.presentationBlocks) ? next.presentationBlocks : [];
            const chart = blocks.length === 1 ? generatedTableChart(blocks[0], { lang: textOptions.contentLanguage || 'pt-BR', source: String(config.factualSource || '') }) : null;
            if (!chart) return next;
            blockConversions.push({ slideIndex: offset + position, from: 'comparison', to: 'chart', chart, items: blocks[0].rows.length });
            return { ...next, presentationBlocks: [{ ...blocks[0], chart }] };
          });
          if (blockConversions.length) raw = { ...raw, slides: converted };
        }
        batch = acceptRaw(raw);
        if (own) {
          // Conferência literal: nada trocado, cortado nem acrescentado.
          const failures = batch.slides.map((slide, position) => ({ slideIndex: offset + position, ...auditOwnScriptFidelity(slide, ownText(offset + position)) }))
            .filter(item => !item.ok);
          if (failures.length && attempt === 1) {
            const first = failures[0];
            previousIssue = { code: 'own_script_changed', slideIndex: first.slideIndex, missing: first.missing.slice(0, 20), added: first.added.slice(0, 20) };
            diagnostics.push({ stage: 'writing', from: offset + 1, to: offset + entries.length, attempt, outcome: 'own_script_changed', issue: previousIssue, ...(response ? { response } : {}) });
            batch = null;
            continue;
          }
          if (failures.length) {
            const composed = new Set(failures.map(item => item.slideIndex));
            batch = { ...batch, slides: batch.slides.map((slide, position) => (composed.has(offset + position) ? composeOwn(slide, offset + position) : slide)) };
            diagnostics.push({ stage: 'writing', from: offset + 1, to: offset + entries.length, attempt, outcome: 'own_script_composed', slideIndexes: [...composed] });
          }
        }
        diagnostics.push({ stage: 'writing', from: offset + 1, to: offset + entries.length, attempt, outcome: 'validated', ...(blockConversions.length ? { blockConversions } : {}), ...(response ? { response } : {}) });
        break;
      } catch (error) {
        if (isGenerationCancelled(error) || textOptions.signal?.aborted) throw error;
        // ZEUS 1.0 (01/12): o quadro opcional de UM slide (ícones com mais
        // itens que o contrato) reprovou quatro vezes e encerrou o deck com 3
        // de 15. Na última tentativa de uma posição isolada, o slide segue sem
        // o quadro: o texto do bloco vai para as notas e o diagnóstico registra.
        if (error?.code === 'presentation_blocks_invalid' && attempt === 2 && entries.length === 1 && Array.isArray(raw?.slides)) {
          const rule = describePresentationBlockProblem(raw.slides[0]?.presentationBlocks);
          const blockNotes = presentationBlockTextForNotes(raw.slides[0]?.presentationBlocks);
          const withoutBlock = { ...raw, slides: raw.slides.map(slide => ({
            ...slide, presentationBlocks: [],
            speakerNotes: [typeof slide.speakerNotes === 'string' ? slide.speakerNotes.trim() : '', blockNotes].filter(Boolean).join('\n\n'),
          })) };
          try {
            batch = acceptRaw(withoutBlock);
            diagnostics.push({ stage: 'writing', from: offset + 1, to: offset + entries.length, attempt, outcome: 'block_dropped',
              issue: { code: 'presentation_blocks_invalid', path: 'slides[0].presentationBlocks', slideIndex: offset, ...(rule ? { rule } : {}) },
              ...(response ? { response } : {}) });
            break;
          } catch (fallbackError) {
            if (isGenerationCancelled(fallbackError) || textOptions.signal?.aborted) throw fallbackError;
          }
        }
        // Session/subscription errors must not trigger another paid request.
        // Teste real 03/12: provedor sem saldo também não pede outra chamada.
        const accessError = error?.isSessionGate || PROVIDER_OUTAGE_CODES.includes(error?.code) || ['session_required', 'subscription_required', 'subscription_inactive', 'session_expired', 'unauthorized', 'payment_required', 'access_denied', 'rate_limited', 'text_quota_exhausted', 'provider_key_rejected'].includes(error?.code) || [401, 402, 403, 429].includes(error?.status);
        const interruptionReason = error?.code === 'provider_key_rejected' ? 'provider_key_rejected'
          : PROVIDER_OUTAGE_CODES.includes(error?.code) ? error.code
          : ['subscription_required', 'subscription_inactive', 'payment_required'].includes(error?.code) || error?.status === 402 ? 'subscription_required'
          : ['session_required', 'session_expired', 'unauthorized'].includes(error?.code) || error?.status === 401 ? 'session_required'
            : error?.code === 'text_quota_exhausted' ? 'text_quota_exhausted'
            : error?.status === 429 || error?.code === 'rate_limited' ? 'rate_limited'
              : accessError ? 'access_denied' : 'writing_failed';
        const safeCodes = ['ai_output_truncated', 'ai_invalid_json', 'presentation_batch_invalid', 'presentation_title_missing', 'presentation_blocks_invalid', 'presentation_blocks_not_allowed', 'presentation_notes_invalid', 'presentation_notes_too_long'];
        const safeField = ['title', 'speakerNotes', 'presentationBlocks'].includes(error?.field) ? error.field : null;
        const localIndex = Number.isInteger(error?.slideIndex) && error.slideIndex >= 0 && error.slideIndex < entries.length ? error.slideIndex : null;
        previousIssue = { code: safeCodes.includes(error?.code) ? error.code : error?.name === 'SyntaxError' ? 'ai_invalid_json' : interruptionReason,
          path: localIndex != null && safeField ? `slides[${localIndex}].${safeField}` : '$',
          ...(localIndex != null ? { slideIndex: offset + localIndex } : {}) };
        // A nova tentativa precisa saber qual regra do quadro caiu; só o
        // código fazia a IA repetir o mesmo bloco.
        if (error?.code === 'presentation_blocks_invalid' && localIndex != null) {
          const rule = describePresentationBlockProblem(raw?.slides?.[localIndex]?.presentationBlocks);
          if (rule) previousIssue.rule = rule;
        }
        response = response || presentationResponseMetadata(error?.aiDiagnostics);
        const httpStatus = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : undefined;
        diagnostics.push({ stage: 'writing', from: offset + 1, to: offset + entries.length, attempt,
          outcome: accessError ? 'access_interrupted' : 'failed', issue: previousIssue,
          ...(httpStatus ? { httpStatus } : {}), ...(response ? { response } : {}) });
        if (accessError && !slides.length) { error.writingDiagnostics = diagnostics; throw error; }
        if (attempt === 2 && !accessError && entries.length > 1) {
          diagnostics.push({ stage: 'writing', from: offset + 1, to: offset + entries.length, outcome: 'split_into_single_slides' });
          queue.unshift(...entries.map((_, index) => [offset + index, 1]));
          batch = null;
          break;
        }
        // Já tenho o roteiro: posição isolada que falhou duas vezes por resposta
        // (não por acesso) é montada em código com o texto do bloco; o deck segue.
        if (own && attempt === 2 && !accessError && entries.length === 1) {
          batch = attachPresentationPlan({ slides: [composeOwn({}, offset)], presentationPlan: batchPlan }, batchPlan);
          diagnostics.push({ stage: 'writing', from: offset + 1, to: offset + entries.length, attempt, outcome: 'own_script_composed', slideIndexes: [offset] });
          break;
        }
        if (attempt === 2 || accessError) {
          if (!slides.length) throw Object.assign(new Error('O roteiro está pronto, mas não foi possível escrever os primeiros slides. Tente novamente com as mesmas escolhas.'), { code: 'presentation_writing_failed', stage: 'writing', writingDiagnostics: diagnostics });
          onStage?.('writing_interrupted', { completedCount: slides.length, totalCount: plan.slides.length, interruptionReason, diagnostics });
          return { draft: { slides, caption, presentationPlan: plan }, incomplete: true, completedCount: slides.length, totalCount: plan.slides.length, interruptionReason, diagnostics };
        }
      }
    }
    if (!batch) continue;
    slides.push(...batch.slides);
    if (batch.caption && !caption) caption = batch.caption;
    throwIfGenerationCancelled(textOptions.signal);
    onDraft?.({ slides: slides.map(slide => ({ ...slide })), caption, presentationPlan: plan }, { phase: 'writing', plan, completedCount: slides.length, totalCount: plan.slides.length, partial: slides.length < plan.slides.length });
    throwIfGenerationCancelled(textOptions.signal);
  }
  return { draft: { slides, caption, presentationPlan: plan }, incomplete: false, completedCount: slides.length, totalCount: plan.slides.length, diagnostics };
}

/**
 * Slide do roteiro próprio montado em código (teste real 03/12): lista
 * numerada vira etapas, "Rótulo: valor" vira números e citação com autoria
 * vira citação quando o padrão aceita quadros. Plano, cena e rótulo acima do
 * título ficam. Nos estilos fixos, página com quadro não pede foto (como na
 * redação); no Livre, só a foto que o roteiro pediu fica.
 */
function ownScriptComposed(slide, blockText, limits, config) {
  const composed = composeOwnScriptSlide(blockText, limits || {}, { blocks: config.nativeBlocks !== false });
  const next = { ...slide, ...composed, eyebrow: typeof slide?.eyebrow === 'string' ? slide.eyebrow : '' };
  if (composed.presentationBlocks.length) {
    const plannedPhoto = config.freeDesign === true
      && ['small', 'half', 'full'].includes(next.presentationPlan?.design?.photo)
      && typeof next.presentationPlan?.scene?.subject === 'string' && next.presentationPlan.scene.subject.trim();
    if (!plannedPhoto) next.imageQuery = '';
  }
  return next;
}

/**
 * Aviso do projeto sobre os slides do roteiro próprio montados em código
 * (reteste 21d1877, M14). Antes: "a redação mudou o seu texto, e o Moont
 * montou o slide com as suas palavras, sem reescrever", que dizia mudou e não
 * reescreveu ao mesmo tempo. O que aconteceu: a versão da redação não manteve
 * o texto do bloco (mudou palavras ou não veio aproveitável) e ficou de fora;
 * o slide saiu com as palavras exatas da pessoa.
 */
export function ownScriptPresentationNotice(report) {
  const indexes = Array.isArray(report?.composedInCode) ? report.composedInCode : [];
  if (!indexes.length) return '';
  const numbers = indexes.map(index => String(index + 1));
  const list = numbers.length > 1 ? `${numbers.slice(0, -1).join(', ')} e ${numbers.at(-1)}` : numbers[0];
  return numbers.length === 1
    ? `Slide ${list}: a redação não manteve o seu texto, então o Moont montou este slide com as suas palavras exatas.`
    : `Slides ${list}: a redação não manteve o seu texto, então o Moont montou esses slides com as suas palavras exatas.`;
}

/**
 * Já tenho o roteiro, depois da redação: nada reescreve o texto da pessoa.
 * Sem revisão, sem reparos de repetição, sem limpezas de lacuna ou eco e sem
 * queda de citação ou número (o texto é a fonte). Teste real 03/12:
 * - lista numerada, "Rótulo: valor" e citação com autoria que a redação
 *   deixou como texto corrido viram quadro, montado em código;
 * - título ou apoio que quebra uma frase ou um item no meio é remontado em
 *   código, com corte só em linha, item ou frase inteira;
 * - os limites (pedidos pelo assistente) já contam com a letra no piso de
 *   leitura e com a página que cabe o texto; só o que ainda não cabe vai
 *   para as notas, em unidades inteiras.
 * Uma conferência final monta em código o slide que ainda não traz o bloco
 * inteiro. As notas ficam sendo exatamente o texto do bloco fora do slide,
 * com o registro para o botão "Trazer de volta para o slide".
 */
function finishOwnScriptPresentation({ written, plan, config, plannedConfig, planningDiagnostics, writingDiagnostics, reviewDiagnostics, aiOptions, onDraft }) {
  const own = config.ownScript;
  const textAt = index => own.blocks[index]?.text || '';
  // Notas escritas no roteiro ("Notas:", defeitos 09/12, item 9): só nas notas do slide.
  const notesAt = index => own.blocks[index]?.notes || '';
  const limitsFor = slides => (typeof config.presentationLimitsForPlan === 'function'
    ? config.presentationLimitsForPlan(plan, slides) : plannedConfig.presentationTextLimits);
  const composedInCode = writingDiagnostics.filter(item => item?.outcome === 'own_script_composed').flatMap(item => item.slideIndexes || []);
  const arrangedInCode = [];
  // O assistente usa a marca para escolher, no Livre, a página em que o texto cabe.
  const marked = written.draft.slides.map(slide => ({ ...slide, ownScriptLayout: true }));
  const draftLimits = normalizePresentationTextLimits(limitsFor(marked), marked.length);
  const arranged = marked.map((slide, index) => {
    if (composedInCode.includes(index)) return slide;
    const text = textAt(index);
    // Sem quadro, ou com quadro do mesmo tipo e menos itens que o bloco (M8:
    // 4 números no quadro e o 5º solto), o slide é montado em código.
    const structured = config.nativeBlocks !== false && ownScriptBlockMissesItems(slide, text);
    // Tabela em markdown deixada como texto (item 5): nenhum "|" fica na página.
    const piped = ownScriptHasMarkdownTable(text) && [slide.title, slide.subtitle, slide.bodyAfterImage].some(value => String(value || '').includes('|'));
    // Etapas do mesmo formato com o mesmo peso (item 8): frase a frase.
    if (!structured && !piped && ownScriptKeepsUnits(slide, text)) return evenOwnScriptSteps(slide);
    arrangedInCode.push(index);
    return ownScriptComposed(slide, text, draftLimits[index], config);
  });
  const draft = { ...written.draft, slides: arranged };
  const finished = config.freeDesign === true ? finishFreeDraft(draft, { literal: true }) : draft;
  const limits = normalizePresentationTextLimits(limitsFor(finished.slides), finished.slides.length);
  const slides = finished.slides.map((slide, index) => {
    const text = textAt(index);
    let next = fitOwnScriptSlide(slide, limits[index] || {});
    if (!auditOwnScriptFidelity(next, text).ok || !ownScriptKeepsUnits(next, text) || !ownScriptKeepsLevels(next, text)) {
      composedInCode.push(index);
      next = ownScriptComposed(slide, text, limits[index] || {}, config);
    }
    const noted = withOwnScriptNotes(next, text, notesAt(index));
    if (!noted.notesFromSlide.length || composedInCode.includes(index)) return noted;
    // Só o que não cabe vai para as notas (teste real 03/12: 2 de 7 slides de
    // um roteiro comum foram para as notas): se a montagem em código deixa
    // mais texto no slide do que a redação deixou, ela vale.
    const composed = withOwnScriptNotes(ownScriptComposed(slide, text, limits[index] || {}, config), text, notesAt(index));
    if (composed.speakerNotes.length >= noted.speakerNotes.length) return noted;
    if (!arrangedInCode.includes(index)) arrangedInCode.push(index);
    return composed;
  });
  const result = { ...finished, slides };
  const ownScriptReport = {
    // Só o texto do bloco que não coube; as notas escritas pela pessoa não contam.
    movedToNotes: slides.flatMap((slide, index) => (slide.notesFromSlide?.length ? [index] : [])),
    composedInCode: [...new Set(composedInCode)].sort((a, b) => a - b),
    arrangedInCode: [...new Set(arrangedInCode)].filter(index => !composedInCode.includes(index)).sort((a, b) => a - b),
  };
  throwIfGenerationCancelled(aiOptions?.signal);
  onDraft?.(result, { phase: 'reviewing', plan, completedCount: slides.length, totalCount: plan.slides.length });
  // Sem aviso de lacuna: o texto é o da pessoa, nada do material ficou de fora.
  const incomplete = written.incomplete ? {
    incomplete: true, interruptionReason: written.interruptionReason, completedCount: written.completedCount, totalCount: written.totalCount,
    issues: [{ code: 'presentation_incomplete', slideIndex: null, interruptionReason: written.interruptionReason }],
    violations: [{ code: 'presentation_incomplete', slideIndex: null, kind: 'incomplete', completedCount: written.completedCount, totalCount: written.totalCount, interruptionReason: written.interruptionReason }],
  } : {};
  return { result, plan, planningDiagnostics, writingDiagnostics, reviewDiagnostics,
    reviewStatus: written.incomplete ? 'needs_attention' : 'literal', ownScriptReport, ...incomplete };
}

/** Planning → validated batches → review. Repair is bounded at each stage,
 * and complete, useful slides remain available if a later response fails. */
/** Aplica só as edições que passam sozinhas; devolve null se nenhuma passar. */
function salvagePresentationReview(draft, review, config) {
  const value = unwrapEditorialReview(review);
  if (!isObject(value) || !Array.isArray(value.edits) || !value.edits.length) return null;
  const indexes = value.edits.map(edit => edit?.slideIndex);
  if (new Set(indexes).size !== indexes.length) return null;
  // ZEUS 6 (02/12): cada edição era conferida contra o deck inteiro, com os
  // limites de tamanho valendo. Com um subtítulo longo em qualquer slide,
  // nenhuma edição passava e a revisão inteira caía. Agora a edição só precisa
  // ter a forma certa; o excesso segue para o reparo de tamanho.
  const claimSource = [config?.factualSource, config?.userInstructions].filter(Boolean).join('\n');
  const claimsBefore = new Set(auditUnsupportedCommercialClaims(draft.slides, claimSource).map(item => item.claim));
  const usable = edit => leniently(() => {
    const applied = applyEditorialReview(draft, { edits: [edit] }, config, { deferQualityChecks: true });
    return !auditUnsupportedCommercialClaims(applied.slides, claimSource).some(item => !claimsBefore.has(item.claim));
  }, false);
  const kept = [];
  let dropped = 0;
  for (const edit of value.edits) {
    if (usable(edit)) { kept.push(edit); continue; }
    dropped += 1;
    // Bloco fora do contrato: a edição perde só o bloco e mantém o texto.
    if (!isObject(edit) || !hasOwn(edit, 'presentationBlocks')) continue;
    const { presentationBlocks: _invalidBlocks, ...textOnly } = edit;
    if (Object.keys(textOnly).some(key => !['slideIndex', 'reason'].includes(key)) && usable(textOnly)) kept.push(textOnly);
  }
  if (!kept.length || !dropped) return null;
  const sanitized = { ...value, edits: kept };
  return { review: sanitized, result: leniently(() => applyEditorialReview(draft, sanitized, config), null), dropped };
}

function approvedPlanResult(plan, onPlan, signal) {
  const metadata = { attempts: 0, diagnostics: [] };
  onPlan?.(plan, metadata);
  // Mesma conferência do roteiro planejado: cancelar em onPlan para antes da redação.
  throwIfGenerationCancelled(signal);
  return { plan, ...metadata };
}

// Fonte extra no pedido da redação: o texto que a pessoa escreveu no roteiro.
const planReviewSourceBlock = source => `FONTE ADICIONAL — ${source.title} (id ${source.id}): as frases abaixo foram escritas pela pessoa ao revisar o roteiro e valem como fonte para fatos e números.\n${source.text}`;

/**
 * Diretor criativo (decisão do João em 02/12): depois da redação e da revisão,
 * sobre o texto final das páginas, antes das imagens. Só no Livre de
 * apresentação. Falha não para a geração: o plano leva o motivo em
 * creativeDirection e as cenas do roteiro ficam. Cancelamento propaga.
 */
async function directPresentationScenes(output, { config, aiOptions }, onStage, callAI) {
  const { plan, result } = output;
  if (config.freeDesign !== true || presentationPlanSchema(plan) < 2 || !Array.isArray(result?.slides)) return output;
  if (!creativeDirectorSlides(plan, result.slides).length) return output;
  const record = diagnostics => [...(Array.isArray(output.planningDiagnostics) ? output.planningDiagnostics : []), {
    stage: 'directing', outcome: diagnostics.status, attempts: diagnostics.attempts || 0,
    ...(Number.isInteger(diagnostics.issuesBefore) ? { issuesBefore: diagnostics.issuesBefore } : {}),
    ...(Number.isInteger(diagnostics.issuesAfter) ? { issuesAfter: diagnostics.issuesAfter } : {}),
    ...(diagnostics.reason ? { reason: diagnostics.reason } : {}),
  }];
  // Redação interrompida por acesso (sessão, assinatura, cota, limite): outra
  // chamada paga falharia igual. Fica registrado e as cenas do roteiro seguem.
  if (output.incomplete && output.interruptionReason && output.interruptionReason !== 'writing_failed') {
    const diagnostics = { status: 'failed', attempts: 0, reason: 'writing_interrupted' };
    return { ...output, plan: { ...plan, creativeDirection: diagnostics }, planningDiagnostics: record(diagnostics) };
  }
  const planning = config.planningContext || {};
  const { plan: directed, diagnostics } = await runCreativeDirector({
    plan, slides: result.slides, brief: planning.brief || '', userInstructions: config.userInstructions || '',
    language: aiOptions?.contentLanguage || '',
    referenceVisualAnalysis: plan.referenceVisualAnalysis ?? planning.referenceVisualAnalysis ?? null,
    aiOptions: { ...aiOptions, ...presentationAIOptions('apresentacao', config.presentationPath) }, onStage,
  }, callAI);
  if (!diagnostics) return output;
  // Reteste real 03/12: o elenco do diretor também não inventa aparência para
  // pessoa nomeada no material sem descrição física.
  const material = namedPersonMaterial(config, { factualSource: [config.factualSource ?? config.commercialClaimSource,
    ...(Array.isArray(planning.sources) ? planning.sources : []).flatMap(source => (!isObject(source) ? []
      : Array.isArray(source.chunks) && source.chunks.length ? source.chunks.map(chunk => chunk?.text) : [source.text]))]
    .filter(text => typeof text === 'string').join('\n') });
  // Reteste 21d1877 (M4): o texto escrito dos slides também nomeia a pessoa
  // ("Marina Souza, fundadora" no fecho), e o slide que a nomeia é dela.
  const writtenText = (result.slides || []).filter(isObject)
    .map(slide => [slide.eyebrow, slide.title, slide.subtitle, slide.bodyAfterImage].filter(text => typeof text === 'string').join('\n')).join('\n');
  const scrubbed = withoutNamedPersonAppearance(directed, [material, writtenText].filter(Boolean).join('\n'), { slides: result.slides });
  return { ...output, plan: scrubbed, result: applyCreativeDirectionToDraft(result, scrubbed), planningDiagnostics: record(diagnostics) };
}

export async function generatePlannedPresentation(input, callAI) {
  const output = await writePlannedPresentation(input, callAI);
  if (output.planOnly) return output;
  return directPresentationScenes(output, input, input.onStage, callAI);
}

async function writePlannedPresentation({ prompt, config, aiOptions, onStage, onReview, onDraft, onPlan }, callAI) {
  const textOptions = { ...aiOptions, ...presentationAIOptions('apresentacao', config.presentationPath), json: true, jsonParser: parsePresentationPlanResponse, temperature: 0.2, thinking: 'disabled', maxTokens: 8192 };
  const planning = config.planningContext || {};
  // Roteiro editável: frases escritas pela pessoa na revisão do roteiro
  // valem como fonte (fatos e números) na redação, na conferência e na revisão.
  const reviewSource = typeof config.planReviewText === 'string' ? planReviewSource(config.planReviewText) : null;
  const sources = [...(Array.isArray(planning.sources) ? planning.sources : []), ...(reviewSource ? [reviewSource] : [])];
  // The planning sources are the original supplied material. The caller's
  // factualSource may contain only the short topic when uploads were extracted
  // separately. Never use the generated plan/claims as evidence for themselves.
  const factualConfig = {
    ...config,
    factualSource: [
      config.factualSource ?? config.commercialClaimSource,
      ...sources.flatMap(source => {
        if (!isObject(source)) return [];
        const excerpts = Array.isArray(source.chunks) && source.chunks.length
          ? source.chunks.map(chunk => chunk?.text)
          : [source.text];
        return excerpts.filter(text => typeof text === 'string');
      }),
    ].filter(text => typeof text === 'string').join('\n'),
  };
  // Roteiro aprovado pela pessoa já foi validado: não planeja de novo.
  const { plan: plannedPlan, diagnostics: planningDiagnostics } = isObject(config.approvedPlan) ? approvedPlanResult(config.approvedPlan, onPlan, aiOptions?.signal) : await generatePresentationPlan({
    brief: planning.brief || '', userInstructions: config.userInstructions || '', sources, count: config.count, presentationPath: config.presentationPath,
    freeDesign: config.freeDesign === true,
    // Direção visual do deck: cores escritas no kit e referência que a IA não vê.
    kitColors: Array.isArray(planning.kitColors) ? planning.kitColors : [], kitReferenceWithoutText: planning.kitReferenceWithoutText === true,
    // Teste 6, item 1: cores extraídas da imagem de referência do kit.
    referenceColors: Array.isArray(planning.referenceColors) ? planning.referenceColors : [],
    ...(config.freeDesign === true ? { referenceVisualAnalysis: planning.referenceVisualAnalysis } : {}),
    // Já tenho o roteiro: as posições são os blocos da pessoa.
    ...(isObject(config.ownScript) ? { ownScript: config.ownScript } : {}),
    imageDensity: config.imageDensity,
    fullPhotoPages: config.freeDesign === true && config.withImages === true && !isObject(config.ownScript),
    aiOptions: textOptions, onStage, onPlan,
  }, callAI);
  // Quantidade de imagens (02/12, depois do ZEUS 7): com "na maioria dos
  // slides", o código garante o piso no Livre, também no roteiro aprovado.
  const densityPlan = config.freeDesign === true ? applyPresentationImageDensity(plannedPlan, config.imageDensity) : plannedPlan;
  // Capa, página do meio e última em foto de tela cheia com o texto por cima (02/12), no Livre com imagens.
  // Roteiro próprio fica fora (reteste 37ef9da, M2): o pedido já não manda a
  // regra (buildPresentationPlanPrompt) e o texto literal não é encurtado
  // para caber na foto.
  const photoPlan = config.freeDesign === true && config.withImages === true && !isObject(config.ownScript)
    ? applyFullPhotoPages(densityPlan) : densityPlan;
  // Reteste real 03/12: a cena deu idade e tom de pele à fundadora citada no
  // material, que não a descreve. Pessoa nomeada sem descrição física fica só
  // com papel, ação e roupa (withoutNamedPersonAppearance).
  const plan = withoutNamedPersonAppearance(photoPlan, namedPersonMaterial(config, factualConfig));
  // Roteiro editável, 1ª etapa: só o roteiro validado, sem redação nem revisão.
  if (config.planOnly === true) return { planOnly: true, plan, planningDiagnostics };
  let writingDiagnostics = [];
  // Reteste 0b1cb62 (D06): a revisão não rodou e não ficou registrado por quê.
  // Vai para presentationQuality.reviewDiagnostics no projeto. Entradas com
  // attempt são da revisão; entradas com stage 'repetition' são do reparo de
  // repetição (REPETITION_REPAIR_OUTCOMES).
  const reviewDiagnostics = [];
  // Visible native blocks and speaker notes carry factual claims as well.
  // This conservative check flags calculations/paraphrases for review; it
  // never deletes them or presents a literal matcher as a truth verifier.
  const collectText = value => typeof value === 'string' ? value : Array.isArray(value)
    ? value.map(collectText).join('\n') : isObject(value) ? Object.values(value).map(collectText).join('\n') : '';
  const factsOf = result => auditDraftFactuality({ ...result, slides: result.slides.map(slide => ({ ...slide,
    bodyAfterImage: [slide.bodyAfterImage, slide.speakerNotes, collectText(slide.presentationBlocks)].filter(Boolean).join('\n'),
  })) }, factualConfig).map(issue => ({ ...issue, kind: 'factual' }));
  // QA 24/11 (texto 1): slide cujo título é só a lacuna ("No prior results
  // documented") entra no reparo de fatos que já existe; o resto sai sem IA.
  // RT24 3: a pergunta-título cujo assunto é uma lacuna do plano segue o mesmo caminho.
  const gapTitlesOf = result => [...new Set([...moveGapNotesOutOfSlides(result).emptiedTitles, ...gapQuestionSlides(result.slides, plan)])].sort((a, b) => a - b)
    .map(slideIndex => ({ slideIndex, field: 'title', category: 'lacuna do material', claim: String(result.slides[slideIndex].title).trim(), kind: 'factual' }));
  // Teste 4 (25/11): linha de apoio que é pedaço do parágrafo do slide fica
  // vazia, sem IA (withoutEchoedSupportLines).
  const withCleanSupport = (value) => {
    const slides = withoutEchoedSupportLines(value.slides);
    return slides.some((slide, index) => slide !== value.slides[index]) ? { ...value, slides } : value;
  };
  const finish = (rawReviewed, reviewStatus, extra = {}) => {
    // Modo livre, fase 3: citação e número grande sem fonte literal no
    // material caem antes das conferências (a página fica sem o bloco).
    const grounded = config.freeDesign === true ? groundPresentationBlocks(rawReviewed.slides, factualConfig) : null;
    const reviewed = withCleanSupport(grounded && grounded.slides !== rawReviewed.slides ? { ...rawReviewed, slides: grounded.slides } : rawReviewed);
    // A lacuna sai do texto visível e vai, com as do plano, para o aviso de
    // material. Título que ficou vazio é marcado para revisão.
    const moved = moveGapNotesOutOfSlides(reviewed);
    const questions = gapQuestionSlides(moved.draft.slides, plan);
    const emptied = [...new Set([...moved.emptiedTitles, ...questions])].sort((a, b) => a - b);
    // Título esvaziado ganha um título curto do próprio deck (emptyTitleFallback);
    // só fica vazio quando não há nenhum ou no roteiro próprio. Nos dois casos
    // o slide fica marcado (reteste 37ef9da, N1): o título de reserva é
    // genérico e a pessoa precisa saber que o original saiu.
    const fallbackTitles = new Map(isObject(config.ownScript) ? [] : emptied.map(index => [index,
      emptyTitleFallback(moved.draft.slides[index], plan.slides?.[index], aiOptions?.contentLanguage || 'pt-BR')]).filter(([, title]) => title));
    const titled = emptied.length ? { ...moved.draft, slides: moved.draft.slides.map((slide, index) => (emptied.includes(index)
      ? { ...slide, title: fallbackTitles.get(index) || '' } : slide)) } : moved.draft;
    // Reteste real 03/12: nota do apresentador é fala para o público; o
    // bastidor da geração sai (cleanSpeakerNotes), o resto da nota fica.
    const result = withCleanSpeakerNotes(titled);
    const facts = [...emptied.map(slideIndex => ({ kind: 'missing_title', slideIndex, field: 'title',
      ...(fallbackTitles.has(slideIndex) ? { fallbackTitle: fallbackTitles.get(slideIndex) } : {}) })), ...factsOf(result)];
    const materialGaps = [...(Array.isArray(plan.gaps) ? plan.gaps : []), ...moved.gaps];
    // RT24 1: slide que ainda diz o mesmo que outro não vira rascunho; é
    // avisado fora do slide, junto do aviso sobre o material.
    const repetitionNotice = repeatedSlidesNotice(repeatedContentSlides(result.slides));
    return { result, plan, planningDiagnostics, writingDiagnostics, reviewDiagnostics, reviewStatus: facts.length ? 'needs_attention' : reviewStatus, ...extra,
      ...((facts.length || extra.violations?.length) ? { violations: [...(extra.violations || []), ...facts] } : {}),
      ...(materialGaps.length ? { materialGaps } : {}), ...(repetitionNotice ? { repetitionNotice } : {}) };
  };
  const plannedConfig = {
    ...factualConfig, presentationPlan: plan, freeDesign: config.freeDesign === true,
    presentationTextLimits: typeof config.presentationLimitsForPlan === 'function'
      ? config.presentationLimitsForPlan(plan)
      : config.presentationTextLimits,
  };
  const blockRules = config.nativeBlocks === false ? 'Neste padrão personalizado presentationBlocks deve ser []. Preserve a composição livre do usuário.' : buildPresentationBlocksPrompt({ free: config.freeDesign === true });
  const writingPrompt = reviewSource ? `${prompt}\n${planReviewSourceBlock(reviewSource)}` : prompt;
  const generationPrompt = `${writingPrompt}\nINSTRUÇÕES ATUAIS DO USUÁRIO — restrições também válidas para cada lote de redação:\n${config.userInstructions || ''}\n${buildPresentationPlanBlock(plan)}\n${blockRules}\nCONTRATO COMPLEMENTAR: em cada slide inclua presentationBlocks (ou [] quando não houver bloco), speakerNotes (complemento opcional no idioma definido, até 600 caracteres, ou "") e eyebrow (rótulo acima do título, 1 a 3 palavras em caixa alta no idioma definido, ou "").${config.freeDesign === true && !isObject(config.ownScript) ? ` ${FREE_EYEBROW_RULE}` : ''} O texto visível deve ser autossuficiente. Não coloque nomes de arquivos, rótulos de extração nem instruções ao designer no texto final. Dados, exemplos e condições permanecem fiéis às evidências. Em slides com bloco, subtitle contextualiza sem repetir suas células; bodyAfterImage fica vazio e apenas aprofundamento vai para speakerNotes.${buildPresentationLimitsBlock(plannedConfig, config.count)}`;
  const written = await writePresentationBatches({ prompt: generationPrompt, plan, config: plannedConfig, textOptions, onStage, onDraft }, callAI);
  writingDiagnostics = written.diagnostics;
  if (isObject(config.ownScript)) {
    return finishOwnScriptPresentation({ written, plan, config, plannedConfig, planningDiagnostics, writingDiagnostics, reviewDiagnostics, aiOptions, onDraft });
  }
  // Teste 7: a personalidade em pares vira tabela antes de medir os campos
  // e pedir revisão. Auditar primeiro o parágrafo de origem deixava um erro
  // de subtitle obsoleto bloquear as fotos mesmo com a tabela final válida.
  const draft = config.freeDesign === true ? finishFreeDraft(written.draft) : written.draft;
  // Teste 4 (25/11): a assinatura do deck (roteiro, capa e fecho, ou a frase
  // curta do material citada na capa) sai da conta de repetição. Medida uma
  // vez, no rascunho, para que antes e depois do reparo usem a mesma régua.
  const signatures = deckSignatures(draft.slides, plan);
  // O pedido da revisão e dos reparos usa a mesma régua (promptSignatures).
  plannedConfig.deckSignatures = signatures;
  if (written.incomplete) {
    return finish(draft, 'needs_attention', { incomplete: true, interruptionReason: written.interruptionReason,
      completedCount: written.completedCount, totalCount: written.totalCount,
      issues: [{ code: 'presentation_incomplete', slideIndex: null, interruptionReason: written.interruptionReason }],
      violations: [{ code: 'presentation_incomplete', slideIndex: null, kind: 'incomplete', completedCount: written.completedCount, totalCount: written.totalCount, interruptionReason: written.interruptionReason }] });
  }
  if (typeof config.presentationLimitsForPlan === 'function') {
    plannedConfig.presentationTextLimits = config.presentationLimitsForPlan(plan, draft.slides);
  }
  const violations = auditPresentationTextLimits(draft.slides, plannedConfig.presentationTextLimits);
  throwIfGenerationCancelled(aiOptions?.signal);
  onDraft?.(draft, { phase: 'reviewing', plan, completedCount: draft.slides.length, totalCount: plan.slides.length });
  throwIfGenerationCancelled(aiOptions?.signal);
  onStage?.('reviewing');
  onReview?.();
  const reviewOptions = { ...textOptions, systemPrompt: PRESENTATION_REVIEW_SYSTEM_PROMPT };
  const briefing = plannedReviewBriefing(config, planning, sources);
  const reviewPrompt = buildEditorialReviewPrompt(briefing, draft, plannedConfig);
  const limitsFor = slides => (typeof config.presentationLimitsForPlan === 'function'
    ? config.presentationLimitsForPlan(plan, slides) : plannedConfig.presentationTextLimits);
  // Excesso de até 10% cabe pelo autoajuste do layout; a exportação ainda mede
  // a página real (presentation-quality). Só o excesso maior pede reparo.
  const overLimits = slides => auditPresentationTextLimits(slides, limitsFor(slides))
    .filter(item => item.rule !== 'maxChars' || !(item.max > 0) || item.actual > item.max * 1.1);
  // Lote B (21/11): 5 de 7 apresentações nasciam como "Rascunho preservado",
  // quase todas por "garante"/"garantido" que a revisão não tirou. Antes de
  // entregar com aviso, uma chamada corrige só os slides com detalhe sem fonte.
  // Reteste 0b1cb62 (D02): a regra de repetição ia no prompt da revisão e o
  // modelo a ignorava. Sobrando título repetido ou fato em 3+ slides, um reparo
  // dirigido; se falhar ou não melhorar, o deck segue como estava (repetição
  // é qualidade, não fato sem fonte).
  const repetitionOf = slides => {
    const facts = [...factsOutsideSignatures(repeatedFactSlides(slides), signatures), ...repeatedPhraseSlides(slides, { signatures }).map(item => ({ fact: item.phrase, slideIndexes: item.slideIndexes }))];
    const titles = repeatedTitleIndexes(slides);
    // QA 24/11 (texto 3): corpo, paráfrase e bloco de passos também contam.
    const contents = repeatedContentSlides(slides);
    const steps = repeatedStepBlockSlides(slides);
    const metrics = repeatedMetricBlockSlides(slides);
    // Spec 1.1, entrega 3: frase inteira em 2 slides (de 3 em diante a trinca
    // acima já conta) e última linha do apoio igual ao título do slide.
    const sentences = repeatedSentenceSlides(slides, { signatures }).filter(item => item.slideIndexes.length === 2);
    const echoes = supportEchoesTitleIndexes(slides, { lastLine: true });
    // Teste 6 (26/11), item 2: título igual ao bloco ou ao apoio do mesmo slide.
    const titleEchoes = titleEchoesSlideTextIndexes(slides).filter(index => !echoes.includes(index) && !titles.includes(index));
    // Teste 4 (25/11): a conta é de ocorrências além da primeira. Com "- 2",
    // a frase copiada em 3 slides valia 1 e, tirada de um, virava frase em 2
    // slides (também 1): o reparo parcial era recusado como se não melhorasse.
    return { facts, titles, contents, steps, metrics, sentences, echoes, titleEchoes, size: facts.reduce((sum, item) => sum + item.slideIndexes.length - 1, 0) + titles.length
      + contents.filter(item => !titles.includes(item.slideIndex)).length + steps.length + metrics.length + sentences.length + echoes.length + titleEchoes.length };
  };
  // Slides que a repetição envolve, para o aviso no bloco de revisão.
  const repeatedSlidesOf = repetition => [...new Set([...repetition.facts.flatMap(item => item.slideIndexes), ...repetition.titles,
    ...repetition.contents.flatMap(item => [item.duplicateOf, item.slideIndex]), ...repetition.steps.flatMap(item => [item.duplicateOf, item.slideIndex]),
    ...repetition.metrics.flatMap(item => [item.duplicateOf, item.slideIndex]), ...repetition.sentences.flatMap(item => item.slideIndexes), ...repetition.echoes, ...repetition.titleEchoes])].sort((a, b) => a - b);
  // Teste 4: frase repetida que está no fecho fica no fecho; o reparo pede os outros slides.
  const closingIndex = draft.slides.length - 1;
  const withoutClosing = indexes => (indexes.length > 1 && indexes.includes(closingIndex) ? indexes.filter(index => index !== closingIndex) : indexes);
  // A assinatura que estava na capa ou no fecho volta ao campo de onde o reparo a tirou.
  const keepSignatureFields = (before, after) => {
    if (!signatures.length) return after;
    const runs = signatures.map(tokensOf).filter(run => run.length);
    const has = text => runs.some(run => containsRun(tokensOf(text), run));
    let changed = false;
    // Teste 6, item 2: a assinatura que continua no slide (na citação do
    // bloco, por exemplo) não volta ao título reescrito.
    const blockText = slide => JSON.stringify(Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : []);
    const slides = after.slides.map((slide, index) => {
      if (index !== 0 && index !== closingIndex) return slide;
      if (has(blockText(slide)) && has(blockText(before.slides[index]))) return slide;
      const restored = Object.fromEntries(['title', 'subtitle', 'bodyAfterImage']
        .filter(field => has(before.slides[index]?.[field]) && !has(slide?.[field])).map(field => [field, before.slides[index][field]]));
      if (!Object.keys(restored).length) return slide;
      changed = true;
      return { ...slide, ...restored };
    });
    return changed ? { ...after, slides } : after;
  };
  // Último recurso sem IA: o segundo bloco igual (passos ou métricas) sai do
  // slide. O texto do slide não é trocado. Até o reteste de 24/11 o slide
  // repetido recebia a pergunta e a mensagem do plano; os planos reais mostram
  // que esse texto é anotação de planejamento ("Resultado observado: N/A",
  // "sem resultados de projeto documentados"), em português mesmo com o deck em
  // inglês. O slide que continua repetido é avisado fora do slide (finish).
  const dedupeWithoutAI = (result) => {
    const sameBlock = new Set([...repeatedStepBlockSlides(result.slides), ...repeatedMetricBlockSlides(result.slides)].map(item => item.slideIndex));
    return sameBlock.size ? { ...result, slides: result.slides.map((slide, index) => (sameBlock.has(index) ? { ...slide, presentationBlocks: [] } : slide)) } : result;
  };
  const settleRepetition = async (result, reviewStatus, extra) => {
    const repetition = repetitionOf(result.slides);
    if (!repetition.size) {
      reviewDiagnostics.push({ stage: 'repetition', outcome: 'repetition_none', sizeBefore: 0, sizeAfter: 0 });
      return finish(result, reviewStatus, extra);
    }
    const targets = [...new Set([...repetition.facts.flatMap(item => withoutClosing(item.slideIndexes)), ...repetition.titles,
      ...repetition.contents.map(item => item.slideIndex), ...repetition.steps.map(item => item.slideIndex), ...repetition.metrics.map(item => item.slideIndex),
      ...repetition.sentences.flatMap(item => withoutClosing(item.slideIndexes)), ...repetition.echoes, ...repetition.titleEchoes])].sort((a, b) => a - b);
    const closingNote = [...repetition.facts.map(item => item.slideIndexes), ...repetition.sentences.map(item => item.slideIndexes)]
      .some(indexes => indexes.length > 1 && indexes.includes(closingIndex))
      ? ` Quando a repetição inclui o fecho (slideIndex ${closingIndex}), a frase fica no fecho e sai dos outros slides.` : '';
    const signatureNote = signatures.length ? ` Assinatura do deck, que não é repetição e fica onde está: ${signatures.map(item => `"${item}"`).join('; ')}.` : '';
    let current = result;
    let status = reviewStatus;
    // Teste 4 (revisão de 25/11): o desfecho do reparo fica registrado; antes,
    // falha, edição fora da lista, texto igual e descarte por fato ou limite
    // sumiam no mesmo catch.
    const diagnostic = { stage: 'repetition', outcome: '', sizeBefore: repetition.size, sizeAfter: repetition.size, targets };
    const failure = (outcome, error) => Object.assign(diagnostic, { outcome,
      ...(Number.isInteger(error?.status) ? { status: error.status } : {}), message: String(error?.message || '').slice(0, 160) });
    let repair;
    onStage?.('repairing');
    const repairPrompt = `${buildEditorialReviewPrompt(briefing, result, plannedConfig)}
REPARO DE REPETIÇÃO: edite somente os slides com slideIndex ${targets.join(', ')}.${repetition.facts.length ? ` Fatos que se repetem: ${repetition.facts.map(item => `"${item.fact}" nos slideIndex ${item.slideIndexes.join(', ')}`).join('; ')}. Mantenha cada fato só nos slides em que ele é o assunto; nos outros, troque por outra informação do material ou condense.` : ''}${repetition.titles.length ? ` Títulos que repetem um anterior: slideIndex ${repetition.titles.join(', ')}; reescreva com a ideia própria do slide.` : ''}${repetition.contents.length ? ` Slides que repetem outro com outras palavras: ${repetition.contents.map(item => `slideIndex ${item.slideIndex} (repete o ${item.duplicateOf})`).join('; ')}; reescreva com a contribuição própria da posição no roteiro.` : ''}${repetition.steps.map(item => ` Mesmo bloco de passos nos slideIndex ${item.duplicateOf} e ${item.slideIndex}: mantenha o bloco só no primeiro; no slideIndex ${item.slideIndex}, devolva presentationBlocks [] ou um bloco com outra informação do material.`).join('')}${repetition.metrics.map(item => ` Mesmo bloco de métricas nos slideIndex ${item.duplicateOf} e ${item.slideIndex}: mantenha o bloco só no primeiro; no slideIndex ${item.slideIndex}, devolva presentationBlocks [] ou um bloco com outra informação do material.`).join('')}${repetition.sentences.length ? ` Frase repetida em dois slides: ${repetition.sentences.map(item => `"${item.phrase}" nos slideIndex ${item.slideIndexes.join(' e ')}`).join('; ')}; mantenha a frase só no slide em que ela é o assunto e, no outro, escreva outra informação do material.` : ''}${repetition.echoes.length ? ` Apoio que termina repetindo o título do próprio slide: slideIndex ${repetition.echoes.join(', ')}; tire essa linha ou troque por uma informação nova do material.` : ''}${repetition.titleEchoes.length ? ` Título igual ao bloco ou ao apoio do próprio slide: slideIndex ${repetition.titleEchoes.join(', ')}; reescreva só o title (curto, de autor, com a ideia própria da posição) e mantenha o bloco e o apoio como estão.` : ''} ${closingNote}${signatureNote} Inclua presentationBlocks quando a repetição estiver no bloco. Não acrescente fatos, não mude quantidade nem ordem.`;
    // Reteste real 03/12: resposta fora do formato derrubava o reparo inteiro.
    // As edições válidas entram e as inválidas saem (usableRepetitionEdits);
    // sem nenhuma aproveitável, uma nova tentativa com a regra do formato.
    const formatRetry = `\nFORMATO — a resposta anterior veio fora do contrato e foi descartada. Devolva somente {"edits":[{"slideIndex":${targets[0]},"reason":"o que repetia","subtitle":"texto corrigido"}]}: cada slideIndex uma vez e só entre ${targets.join(', ')}; reason obrigatório; campos permitidos: title, subtitle, bodyAfterImage, speakerNotes, eyebrow e presentationBlocks. Nada de slides, deck, plano ou texto fora do JSON.`;
    let usable = null;
    let outOfScope = [];
    for (let attempt = 1; attempt <= 2 && !usable && !diagnostic.outcome; attempt += 1) {
      diagnostic.attempts = attempt;
      let response;
      try {
        response = await callAI(attempt === 1 ? repairPrompt : `${repairPrompt}${formatRetry}`, reviewOptions);
        throwIfGenerationCancelled(aiOptions?.signal);
      } catch (error) {
        if (isGenerationCancelled(error) || aiOptions?.signal?.aborted) throw error;
        failure('repetition_request_failed', error);
        break;
      }
      const checked = usableRepetitionEdits(result, response, targets, plannedConfig);
      if (checked?.outOfScope.length) outOfScope = [...new Set([...outOfScope, ...checked.outOfScope])];
      if (checked?.review) {
        usable = checked;
        repair = checked.review;
      }
    }
    if (usable?.invalid.length) diagnostic.invalidDropped = usable.invalid;
    if (outOfScope.length) diagnostic.outOfScope = outOfScope;
    if (diagnostic.outcome) {
      // A chamada falhou: o deck segue como estava.
    } else if (!usable) {
      if (outOfScope.length) diagnostic.outcome = 'repetition_out_of_scope';
      else failure('repetition_invalid_response', new Error('Resposta sem edição aproveitável'));
    } else {
      let applyError = null;
      let repaired = null;
      try { repaired = keepSignatureFields(result, applyEditorialReview(result, repair, plannedConfig, { deferQualityChecks: true })); } catch (error) { applyError = error; }
      if (!repaired) {
        failure('repetition_invalid_response', applyError);
      } else {
        const proposed = repetitionOf(repaired.slides).size;
        const rejectedBy = [...(factsOf(repaired).length > factsOf(result).length ? ['facts'] : []),
          ...(overLimits(repaired.slides).length > overLimits(result.slides).length ? ['limits'] : [])];
        // Item 2 do Teste 4: melhora parcial (menos ocorrências) é aceita. A
        // regra de aceite não mudou: menos repetição, sem fato novo, sem limite pior.
        if (proposed < repetition.size && !rejectedBy.length) {
          current = repaired;
          status = 'repaired';
          diagnostic.outcome = 'repetition_repaired';
        } else if (proposed >= repetition.size) {
          Object.assign(diagnostic, { outcome: 'repetition_not_improved', sizeProposed: proposed,
            unchanged: JSON.stringify(repaired.slides) === JSON.stringify(result.slides) });
        } else {
          // Reduziu a repetição, mas criou fato sem fonte ou passou do limite.
          // Cada edição entra sozinha sobre as já mantidas e fica só se reduz
          // a repetição sem piorar fatos nem limites (mesmos validadores).
          let kept = result;
          const keptSlides = [];
          const droppedSlides = [];
          for (const edit of repair.edits) {
            const candidate = leniently(() => keepSignatureFields(result, applyEditorialReview(kept, { edits: [edit] }, plannedConfig, { deferQualityChecks: true })), null);
            const helps = candidate && repetitionOf(candidate.slides).size < repetitionOf(kept.slides).size
              && factsOf(candidate).length <= factsOf(kept).length && overLimits(candidate.slides).length <= overLimits(kept.slides).length;
            if (helps) { kept = candidate; keptSlides.push(edit.slideIndex); } else droppedSlides.push(edit?.slideIndex ?? null);
          }
          if (keptSlides.length) { current = kept; status = 'repaired'; }
          Object.assign(diagnostic, { outcome: keptSlides.length ? 'repetition_partially_salvaged' : 'repetition_rejected_facts_or_limits',
            rejectedBy, sizeProposed: proposed, kept: keptSlides, dropped: droppedSlides });
        }
      }
    }
    diagnostic.sizeAfter = current === result ? repetition.size : repetitionOf(current.slides).size;
    reviewDiagnostics.push(diagnostic);
    // Reteste real 03/12: a frase que repete um fato já dito, fora do slide em
    // que ele é o assunto, sai sem IA quando nada se perde (withoutRepeatedFactSentences).
    const sentenceDedupe = withoutRepeatedFactSentences(current.slides, { signatures });
    const withoutRepeatedSentences = sentenceDedupe.removed.length ? { ...current, slides: sentenceDedupe.slides } : current;
    if (sentenceDedupe.removed.length) {
      Object.assign(diagnostic, { deterministic: sentenceDedupe.removed.map(({ slideIndex, field, fact }) => ({ slideIndex, field, fact })),
        sizeAfterDeterministic: repetitionOf(withoutRepeatedSentences.slides).size });
    }
    const deduped = dedupeWithoutAI(withoutRepeatedSentences);
    // Teste 4, item 2: o que sobrou depois do reparo vai para o bloco de
    // revisão com os números dos slides, como o card removido.
    // Repetição é qualidade, não fato sem fonte: o status não muda e o deck
    // não vira "Rascunho preservado" (reteste 0b1cb62); o aviso vai à parte.
    const left = repeatedSlidesOf(repetitionOf(deduped.slides));
    return finish(deduped, deduped === current ? status : 'repaired', left.length ? { ...extra,
      repetitionRemaining: left.map(slideIndex => ({ kind: 'repetition_remaining', code: 'repetition_remaining', slideIndex, field: null })) } : extra);
  };
  // Teste 4, item 4: título que dá como fato o que o apoio do mesmo slide
  // chama de intenção vai ao reparo de fatos.
  const goalTitlesOf = result => goalTitleAsFactSlides(result.slides)
    .map(slideIndex => ({ slideIndex, field: 'title', category: 'intenção como fato', claim: String(result.slides[slideIndex].title).replace(/[*_]/g, '').trim(), kind: 'factual' }));
  const settle = async (input, inputStatus, extra = {}) => {
    const result = withCleanSupport(input);
    const reviewStatus = result !== input && inputStatus === 'unchanged' ? 'revised' : inputStatus;
    const problemsOf = value => [...factsOf(value), ...gapTitlesOf(value), ...goalTitlesOf(value)];
    const facts = problemsOf(result);
    const indexes = [...new Set(facts.map(item => item.slideIndex).filter(Number.isInteger))];
    if (!indexes.length) return settleRepetition(result, reviewStatus, extra);
    const missing = facts.filter(item => Number.isInteger(item.slideIndex) && item.category !== 'intenção como fato');
    const goals = facts.filter(item => item.category === 'intenção como fato');
    onStage?.('repairing');
    try {
      const repair = await callAI(`${buildEditorialReviewPrompt(briefing, result, plannedConfig)}
REPARO DE FATOS: edite somente os slides com slideIndex ${indexes.join(', ')}.${missing.length ? ` Estes trechos não estão no material: ${missing.map(item => `slideIndex ${item.slideIndex}, ${item.field === 'bodyAfterImage' ? 'apoio, notas ou bloco' : item.field}: "${item.claim}"`).join('; ')}.` : ''}${goals.length ? ` Título que afirma como fato o que o apoio do mesmo slide trata como intenção (pretende, quer, busca, meta): ${goals.map(item => `slideIndex ${item.slideIndex}, "${item.claim}"`).join('; ')}. Reescreva esse title no estágio do apoio (intenção ou meta), sem dar o resultado como alcançado.` : ''} Reescreva cada frase sem o detalhe, com o que o material sustenta (uma encomenda reserva, não garante). Título que só comenta um dado ausente sai: reescreva o slide com o que o material traz sobre o assunto. Não acrescente fatos; preserve números, unidades e condições do material.`, reviewOptions);
      throwIfGenerationCancelled(aiOptions?.signal);
      if (!Array.isArray(repair?.edits) || repair.edits.some(edit => !indexes.includes(edit?.slideIndex))) throw new Error('Reparo fora do escopo');
      const repaired = applyEditorialReview(result, repair, plannedConfig, { deferQualityChecks: true });
      if (problemsOf(repaired).length < facts.length && overLimits(repaired.slides).length <= overLimits(result.slides).length) {
        // Auditoria 23/11 (B1): o reparo de fatos encerrava aqui e o de repetição
        // nunca rodava (Pitch BLK FROGDAY: slides 8 e 9 idênticos).
        return settleRepetition(repaired, 'repaired', extra);
      }
    } catch (error) {
      if (isGenerationCancelled(error) || aiOptions?.signal?.aborted) throw error;
    }
    return settleRepetition(result, reviewStatus, extra);
  };
  let review;
  // Resposta fora do formato ganha uma segunda tentativa; erro da chamada
  // (serviço fora) não repete. Cada tentativa fica registrada.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    let responded = false;
    try {
      const response = await callAI(reviewPrompt, reviewOptions);
      throwIfGenerationCancelled(aiOptions?.signal);
      responded = true;
      review = response;
      const result = applyEditorialReview(draft, response, plannedConfig);
      reviewDiagnostics.push({ attempt, outcome: 'applied' });
      return settle(result, JSON.stringify(result) === JSON.stringify(draft) ? 'unchanged' : 'revised');
    } catch (error) {
      if (isGenerationCancelled(error) || aiOptions?.signal?.aborted) throw error;
      // Revisão válida que só passou do limite segue para o reparo de excesso
      // abaixo (MF-04), sem nova tentativa.
      const validButLong = responded && leniently(() => { applyEditorialReview(draft, review, plannedConfig, { deferQualityChecks: true }); return true; }, false);
      if (validButLong) { reviewDiagnostics.push({ attempt, outcome: 'over_limits' }); break; }
      // Reteste 22/11 (WebExpresso): uma edição inválida (bloco fora do
      // contrato) descartava a revisão inteira. Aproveita as válidas.
      const salvaged = responded ? salvagePresentationReview(draft, review, plannedConfig) : null;
      if (salvaged?.result) {
        reviewDiagnostics.push({ attempt, outcome: 'salvaged', dropped: salvaged.dropped, message: String(error?.message || '').slice(0, 160) });
        return settle(salvaged.result, JSON.stringify(salvaged.result) === JSON.stringify(draft) ? 'unchanged' : 'revised');
      }
      // Edições aproveitáveis que não fecham a conferência completa (limite de
      // tamanho ou trecho sem fonte que já vinha do rascunho): seguem para os
      // reparos abaixo, como a revisão válida longa.
      if (salvaged) {
        review = salvaged.review;
        reviewDiagnostics.push({ attempt, outcome: 'salvaged_with_issues', dropped: salvaged.dropped, message: String(error?.message || '').slice(0, 160) });
        break;
      }
      reviewDiagnostics.push({
        attempt, outcome: responded ? 'invalid_response' : 'request_failed',
        ...(Number.isInteger(error?.status) ? { status: error.status } : {}),
        message: String(error?.message || '').slice(0, 160),
      });
      if (!responded) break;
    }
  }
  // MF-04: a revisão era tudo-ou-nada. Se o texto revisado ainda passava do
  // limite, as correções de fato da mesma resposta iam embora, o reparo
  // partia do rascunho original e o deck saía como "Rascunho preservado".
  // Agora a revisão válida é mantida e só o excesso é reparado.
  const base = review === undefined ? draft : leniently(() => {
    const reviewed = applyEditorialReview(draft, review, plannedConfig, { deferQualityChecks: true });
    const claimSource = [plannedConfig.factualSource, plannedConfig.userInstructions].filter(Boolean).join('\n');
    const before = new Set(auditUnsupportedCommercialClaims(draft.slides, claimSource).map(item => item.claim));
    // Revisão que acrescenta promessa comercial não entra.
    if (auditUnsupportedCommercialClaims(reviewed.slides, claimSource).some(item => !before.has(item.claim))) return draft;
    return reviewed;
  }, draft);
  let current = base;
  let remaining = overLimits(current.slides);
  if (!remaining.length) {
    const same = JSON.stringify(current) === JSON.stringify(draft);
    return settle(current, current === draft ? 'unavailable' : same ? 'unchanged' : 'revised');
  }
  // Never cut the end of a sentence to fit: it may contain a condition or risk.
  // One semantic repair is limited to fields/slides known to exceed the layout.
  const indexes = [...new Set(remaining.map(item => item.slideIndex))];
  onStage?.('repairing');
  try {
    const repair = await callAI(`${buildEditorialReviewPrompt(briefing, current, plannedConfig)}\nREPARO DIRECIONADO: edite somente os slides com slideIndex ${indexes.join(', ')}. Reescreva sem perder números, unidades, hipóteses ou condições. Transfira explicações complementares para speakerNotes, mantendo a conclusão compreensível na página. Não corte frases por caracteres.`, reviewOptions);
    throwIfGenerationCancelled(aiOptions?.signal);
    if (!Array.isArray(repair?.edits) || repair.edits.some(edit => !indexes.includes(edit?.slideIndex))) throw new Error('Reparo fora do escopo');
    const repaired = applyEditorialReview(current, repair, plannedConfig, { deferQualityChecks: true });
    const left = overLimits(repaired.slides);
    if (left.length < remaining.length) { current = repaired; remaining = left; }
    if (!remaining.length) return settle(current, 'repaired');
  } catch (repairError) {
    if (isGenerationCancelled(repairError) || aiOptions?.signal?.aborted) throw repairError;
  }
  // Último recurso sem perder conteúdo: frases inteiras que excedem o apoio
  // vão para as notas do apresentador. Título e frase única não são cortados.
  const moved = moveOverflowToSpeakerNotes(current.slides, limitsFor(current.slides));
  const afterMove = overLimits(moved.slides);
  if (!afterMove.length) return settle({ ...current, slides: moved.slides }, 'fitted', { fits: moved.fits });
  return settle(current, 'needs_attention', { violations: remaining });
}

/** Texto do material onde se procuram pessoas nomeadas (fontes, briefing e instruções). */
function namedPersonMaterial(config, factualConfig) {
  return [factualConfig?.factualSource, config?.planningContext?.brief, config?.userInstructions].filter(text => typeof text === 'string' && text).join('\n');
}

/** Notas do apresentador sem frase de bastidor da geração (cleanSpeakerNotes). */
export function withCleanSpeakerNotes(draft) {
  if (!Array.isArray(draft?.slides)) return draft;
  let changed = false;
  const slides = draft.slides.map((slide) => {
    const { text, removed } = cleanSpeakerNotes(slide?.speakerNotes);
    if (!removed.length) return slide;
    changed = true;
    return { ...slide, speakerNotes: text };
  });
  return changed ? { ...draft, slides } : draft;
}

function leniently(task, fallback) {
  try { return task(); } catch { return fallback; }
}

/**
 * Move frases inteiras do fim do apoio (subtitle/bodyAfterImage) para as
 * notas do apresentador até caber. Nunca corta uma frase nem mexe no título.
 */
export function moveOverflowToSpeakerNotes(slides, limits) {
  const normalized = normalizePresentationTextLimits(limits, slides.length);
  const fits = [];
  const next = slides.map((slide, slideIndex) => {
    const copy = { ...slide };
    for (const field of ['bodyAfterImage', 'subtitle']) {
      const max = normalized[slideIndex]?.[field]?.maxChars;
      const text = String(copy[field] || '').trim();
      if (!max || text.length <= max) continue;
      // Teste real 03/12: o "." de um item ("4.") não termina frase; item vai inteiro.
      // Revisão independente (03/12): cada unidade guarda o separador original
      // ("\n" entre itens de lista); juntar com espaço achatava listas.
      let units = textUnits(text).map(unit => ({ text: unit.text, sep: unit.sep }));
      // Frase única longa: a oração depois de travessão ou ponto e vírgula
      // também pode ir para as notas (lote B 21/11, Aula).
      if (units[0].text.length > max) {
        const [first, ...rest] = units;
        const clauses = first.text.split(/\s+[—–]\s+|;\s+/u);
        if (clauses.length > 1) units = [{ text: `${clauses[0].trim().replace(/[,;:]$/, '')}.`, sep: '' }, { text: `${clauses.slice(1).join('; ').replace(/^./, c => c.toUpperCase())}`, sep: ' ' }, ...rest];
      }
      const joinUnits = list => list.map((unit, index) => `${index ? unit.sep || ' ' : ''}${unit.text}`).join('');
      const keep = [];
      for (const unit of units) {
        if (joinUnits([...keep, unit]).length > max) break;
        keep.push(unit);
      }
      if (!keep.length) continue;
      const rest = joinUnits(units.slice(keep.length));
      copy[field] = joinUnits(keep);
      copy.speakerNotes = [rest, String(copy.speakerNotes || '').trim()].filter(Boolean).join('\n\n');
      fits.push({ slideIndex, field, max, movedToNotes: true });
    }
    return copy;
  });
  return { slides: next, fits };
}
