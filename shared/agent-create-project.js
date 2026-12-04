/**
 * create_project do MCP (relato de teste real, 03/12): cria um projeto com as
 * mesmas escolhas do assistente de criação do app (tipo, nome, tema,
 * material, narrativa ou "Já tenho o roteiro", quantidade, formato, densidade
 * e identidade), sem gerar nada.
 *
 * A geração completa (roteiro, textos, composição e imagens) roda só no
 * navegador: chama a IA pelo app, compõe os slides com os estilos em JSX e
 * guarda as imagens no aparelho. O servidor não tem essa geração e não a
 * inventa. O projeto nasce vazio, com as escolhas em `doc.pendingCreation`;
 * ao abrir o projeto, o app leva a pessoa ao assistente já na Revisão, com
 * tudo preenchido, e a geração começa quando ela clica em Gerar. Nenhum
 * crédito é usado aqui.
 *
 * Contrato único: o servidor monta o registro com `buildAgentProject` e o app
 * lê com `normalizePendingCreation`. Funções puras.
 */
import {
  CREATION_DENSITIES, NARRATIVE_CHOICES, creationMaterialOverageMessage, validCreationCount, creationMinCount,
} from '../src/utils/create-project-flow.js';
import { ownScriptFromText } from '../src/utils/own-script.js';
import { PRESENTATION_PATHS, getPresentationPath } from '../src/utils/presentation.js';
import { GENERATION_TOPIC_MAX_CHARS } from '../src/utils/generation-prompts.js';

export const OWN_SCRIPT_NARRATIVE = 'own_script';
export const PENDING_CREATION_VERSION = 1;
const KINDS = ['carrossel', 'apresentacao'];
const CAROUSEL_FORMATS = ['carrossel', 'quadrado', 'stories'];
const CAROUSEL_NARRATIVES = NARRATIVE_CHOICES.map(choice => choice.id);
const PRESENTATION_NARRATIVES = PRESENTATION_PATHS.map(route => route.id);
const DENSITIES = CREATION_DENSITIES.map(choice => choice.id);
const INPUT_FIELDS = ['kind', 'name', 'topic', 'material', 'narrative', 'count', 'format', 'density', 'brandId', 'withImages'];
const MATERIAL_FIELDS = ['content', 'sources', 'context'];

const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);

function bad(code, message, extra = {}) {
  throw Object.assign(new Error(message), { code, status: 400, ...extra });
}

function text(value, field, max, { required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) bad('create_field_invalid', `Informe ${field}.`, { path: field });
    return '';
  }
  if (typeof value !== 'string' || /\u0000/.test(value)) bad('create_field_invalid', `${field} deve ser texto.`, { path: field });
  if (required && !value.trim()) bad('create_field_invalid', `Informe ${field}.`, { path: field });
  if (value.length > max) bad('create_field_invalid', `${field} passa de ${max} caracteres.`, { path: field, max });
  return value;
}


/** Propriedades da tool (JSON Schema), iguais no MCP hospedado e no plugin. */
export const CREATE_PROJECT_INPUT_PROPERTIES = Object.freeze({
  kind: { type: 'string', enum: KINDS, description: 'carrossel ou apresentacao.' },
  name: { type: 'string', minLength: 1, maxLength: 160 },
  topic: { type: 'string', description: `Tema ou pedido, até ${GENERATION_TOPIC_MAX_CHARS} caracteres. Pode ficar vazio quando o material basta.` },
  material: {
    type: 'object', additionalProperties: false,
    description: 'Material de apoio. Carrossel: content até 8000, sources até 2000, context até 1500. Apresentação: content até 200000, sources até 50000.',
    properties: { content: { type: 'string' }, sources: { type: 'string' }, context: { type: 'string' } },
  },
  narrative: {
    type: 'string', enum: [...new Set([...CAROUSEL_NARRATIVES, ...PRESENTATION_NARRATIVES, OWN_SCRIPT_NARRATIVE])],
    description: `Carrossel: ${CAROUSEL_NARRATIVES.join(', ')} (padrão editorial). Apresentação: ${PRESENTATION_NARRATIVES.join(', ')} (padrão auto). own_script = "Já tenho o roteiro": um bloco por slide/card em material.content ("Slide 1", "Card 1"… ou separados por "---"); a quantidade é a de blocos.`,
  },
  count: { type: 'integer', minimum: 1, maximum: 24, description: 'Carrossel 1 a 24 (padrão 6); apresentação 5 a 24 (padrão do caminho). Ignorado no own_script.' },
  format: { type: 'string', enum: [...CAROUSEL_FORMATS, 'apresentacao'], description: 'Carrossel: carrossel, quadrado ou stories. Apresentação: apresentacao.' },
  density: { type: 'string', enum: DENSITIES, description: CREATION_DENSITIES.map(choice => `${choice.id} ${choice.label}`).join(' · ') + ' (padrão 1_2).' },
  brandId: { type: 'string', description: 'ID de uma marca salva na conta. Sem ele, identidade Moont neutra. ID desconhecido devolve a lista de marcas.' },
  withImages: { type: 'boolean', description: 'Deixa marcado "Gerar texto e imagens" no assistente (padrão true, como no app). Nada é cobrado antes de a pessoa clicar em Gerar.' },
});

/**
 * Valida o pedido e monta a entrada da biblioteca. `brands` são as marcas
 * salvas da conta (metadados da biblioteca). Erros explicam como corrigir.
 */
export function buildAgentProject(input, { brands = [], id, now = Date.now() } = {}) {
  if (!isRecord(input)) bad('create_field_invalid', 'Pedido inválido.');
  const unknown = Object.keys(input).filter(key => !INPUT_FIELDS.includes(key));
  if (unknown.length) bad('create_field_invalid', `Campos não aceitos: ${unknown.join(', ')}.`, { path: unknown[0] });
  const kind = input.kind;
  if (!KINDS.includes(kind)) bad('create_field_invalid', 'kind deve ser "carrossel" ou "apresentacao".', { path: 'kind' });
  const isPresentation = kind === 'apresentacao';
  const name = text(input.name, 'name', 160, { required: true }).trim();
  const topic = text(input.topic, 'topic', 200000);

  const rawMaterial = input.material ?? {};
  if (!isRecord(rawMaterial) || Object.keys(rawMaterial).some(key => !MATERIAL_FIELDS.includes(key))) {
    bad('create_field_invalid', 'material aceita content, sources e context.', { path: 'material' });
  }
  const material = Object.fromEntries(MATERIAL_FIELDS.map(field => [field, text(rawMaterial[field], `material.${field}`, 200000)]));
  const overage = creationMaterialOverageMessage(material, kind);
  if (overage) bad('creation_material_over_limit', overage.replace(' na etapa Conteúdo antes de criar', ''), { path: 'material' });

  const narrative = input.narrative ?? (isPresentation ? 'auto' : 'editorial');
  const allowed = isPresentation ? PRESENTATION_NARRATIVES : CAROUSEL_NARRATIVES;
  if (narrative !== OWN_SCRIPT_NARRATIVE && !allowed.includes(narrative)) {
    bad('create_field_invalid', `narrative para ${kind}: ${[...allowed, OWN_SCRIPT_NARRATIVE].join(', ')}.`, { path: 'narrative' });
  }
  const ownScript = narrative === OWN_SCRIPT_NARRATIVE;
  if (!ownScript && topic.length > GENERATION_TOPIC_MAX_CHARS) {
    bad('create_field_invalid', `topic tem ${topic.length} caracteres e a geração usa até ${GENERATION_TOPIC_MAX_CHARS}. Mova o excesso para material.content.`, { path: 'topic' });
  }
  if (!ownScript && !topic.trim() && !MATERIAL_FIELDS.some(field => material[field].trim())) {
    bad('create_source_missing', 'Informe topic ou material: o assistente precisa de um tema ou de um texto de apoio.', { path: 'topic' });
  }

  let count;
  let script = null;
  if (ownScript) {
    script = ownScriptFromText(material, topic);
    if (!script) {
      bad('create_own_script_missing', `Não reconheci o roteiro. Em material.content, escreva um bloco por ${isPresentation ? 'slide' : 'card'} (de 2 a 24), começando cada um por "${isPresentation ? 'Slide' : 'Card'} 1", "${isPresentation ? 'Slide' : 'Card'} 2"… ou separados por uma linha "---". Dentro do bloco, "Título:", "Subtítulo:" e "Corpo:" são opcionais.`, { path: 'material.content' });
    }
    if (script.requiresConfirmation) {
      bad('create_own_script_ambiguous', `Encontrei ${script.count} blocos, mas a divisão é ambígua (${script.ambiguity?.reason === 'inline-marker' ? 'um marcador aparece colado ao texto anterior' : 'rótulos como Página, Post ou Ideia podem ser parte do texto'}). Comece cada bloco em linha própria por "${isPresentation ? 'Slide' : 'Card'} N".`, { path: 'material.content', count: script.count });
    }
    count = script.count;
  } else {
    const fallback = isPresentation ? getPresentationPath(narrative).defaultSlideCount : 6;
    count = input.count ?? fallback;
    if (!validCreationCount(count, kind)) {
      bad('create_field_invalid', `count deve ser um inteiro de ${creationMinCount(kind)} a 24.`, { path: 'count' });
    }
  }

  const format = input.format ?? (isPresentation ? 'apresentacao' : 'carrossel');
  if (isPresentation ? format !== 'apresentacao' : !CAROUSEL_FORMATS.includes(format)) {
    bad('create_field_invalid', `format para ${kind}: ${isPresentation ? 'apresentacao' : CAROUSEL_FORMATS.join(', ')}.`, { path: 'format' });
  }
  const density = input.density ?? '1_2';
  if (!DENSITIES.includes(density)) bad('create_field_invalid', `density: ${DENSITIES.join(', ')}.`, { path: 'density' });
  if (input.withImages !== undefined && typeof input.withImages !== 'boolean') bad('create_field_invalid', 'withImages deve ser true ou false.', { path: 'withImages' });

  let brand = null;
  if (input.brandId !== undefined && input.brandId !== null) {
    const brandId = text(input.brandId, 'brandId', 200, { required: true });
    brand = (Array.isArray(brands) ? brands : []).find(item => isRecord(item) && item.id === brandId) || null;
    if (!brand) {
      bad('create_brand_missing', 'Marca não encontrada nesta conta.', {
        path: 'brandId',
        brands: (Array.isArray(brands) ? brands : []).filter(item => isRecord(item) && typeof item.id === 'string')
          .slice(0, 50).map(item => ({ id: item.id, name: String(item.name || '').slice(0, 80) })),
      });
    }
  }

  const pendingCreation = {
    version: PENDING_CREATION_VERSION,
    source: 'mcp',
    createdAt: new Date(now).toISOString(),
    productKind: kind,
    formatId: format,
    topic,
    narrative,
    count,
    density,
    brandId: brand?.id || null,
    withImages: input.withImages !== false,
  };
  const copy = value => JSON.parse(JSON.stringify(value));
  const brandCopy = brand ? copy(brand) : null;
  const doc = {
    productKind: kind,
    fmt: format,
    ...(brandCopy ? { brand: brandCopy, styleKit: copy(brandCopy.styleKit || {}) } : {}),
    material: { ...material, refProfileId: null },
    creativePreset: isPresentation ? 'apresentacao' : 'livre',
    presentationPath: isPresentation && !ownScript ? narrative : 'auto',
    mode: isPresentation || ownScript ? 'editorial' : narrative,
    contentObjective: 'auto',
    slideTextDensity: density,
    cardVisualStyle: 'full',
    quickCardCount: count,
    quickPromptDraft: topic,
    slides: [],
    caption: '',
    pendingCreation,
  };
  const timestamp = Number(now);
  return {
    entry: { id, name, status: 'draft', folderId: '', publicationDate: '', createdAt: timestamp, updatedAt: timestamp, doc },
    script: script ? { count: script.count, format: script.format } : null,
    pendingCreation,
  };
}

/**
 * Leitura do registro pelo app. Devolve null quando a forma não serve, para
 * um registro estranho nunca abrir o assistente com escolhas inválidas.
 */
export function normalizePendingCreation(raw) {
  if (!isRecord(raw) || raw.version !== PENDING_CREATION_VERSION || !KINDS.includes(raw.productKind)) return null;
  const isPresentation = raw.productKind === 'apresentacao';
  const narratives = [...(isPresentation ? PRESENTATION_NARRATIVES : CAROUSEL_NARRATIVES), OWN_SCRIPT_NARRATIVE];
  const ownScript = raw.narrative === OWN_SCRIPT_NARRATIVE;
  const count = Number(raw.count);
  if (!narratives.includes(raw.narrative) || !Number.isInteger(count) || count < (ownScript ? 1 : creationMinCount(raw.productKind)) || count > 24) return null;
  return {
    version: PENDING_CREATION_VERSION,
    source: typeof raw.source === 'string' ? raw.source.slice(0, 40) : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    productKind: raw.productKind,
    formatId: isPresentation ? 'apresentacao' : CAROUSEL_FORMATS.includes(raw.formatId) ? raw.formatId : 'carrossel',
    topic: typeof raw.topic === 'string' ? raw.topic : '',
    narrative: raw.narrative,
    count,
    density: DENSITIES.includes(raw.density) ? raw.density : '1_2',
    brandId: typeof raw.brandId === 'string' && raw.brandId ? raw.brandId : null,
    withImages: raw.withImages !== false,
  };
}

/** O assistente reabre só em projeto ainda sem conteúdo, como a retomada do roteiro. */
export function pendingCreationToResume(doc, { hasContent = false } = {}) {
  if (hasContent || !isRecord(doc)) return null;
  return normalizePendingCreation(doc.pendingCreation);
}
