import { normalizePresentationImageDensity } from './presentation-image-density.js';
import { sanitizeCustomVisualPresetBrand } from './custom-visual-presets.js';
import { normalizeBrandTone } from './brand-tone.js';
import { normalizeStyleKit } from './style-kit.js';
import { PRESENTATION_INSTRUCTIONS_MAX_CHARS } from './presentation-material.js';
import { normalizePresentationPath } from './presentation.js';
import { libraryFontName } from './free-design.js';

export const CREATION_STEPS = ['Projeto', 'Marca', 'Conteúdo', 'Narrativa', 'Quantidade', 'Visual', 'Revisão'];
export const NARRATIVE_CHOICES = [
  { id: 'none', label: 'Seguir meu pedido', desc: 'Organiza o conteúdo conforme seu briefing.', example: 'Apresente meus serviços, benefícios e como contratar.' },
  { id: 'editorial', label: 'Explicar com autoridade', desc: 'Defende uma ideia com contexto, argumentos e consequências.', example: 'Por que uma proposta clara ajuda o cliente a decidir.' },
  { id: 'how_to', label: 'Ensinar passo a passo', desc: 'Mostra uma sequência prática que a pessoa pode seguir.', example: 'Como preparar uma proposta comercial em cinco etapas.' },
  { id: 'storytelling', label: 'Contar uma história', desc: 'Narra uma situação ou um processo a partir de acontecimentos documentados.', example: 'O que mudou quando uma pequena loja ganhou um site.' },
  { id: 'viral', label: 'Prender atenção', desc: 'Começa com um gancho e entrega a resposta ao longo dos cards.', example: 'Seu cliente procura no Google. Quem ele encontra?' },
  { id: 'pain', label: 'Falar da dor', desc: 'Reconhece um problema e apresenta uma saída possível.', example: 'Você responde orçamentos o dia inteiro, mas vende pouco.' },
  { id: 'deep', label: 'Ir a fundo', desc: 'Explora causas, exemplos e implicações de um assunto.', example: 'O que existe por trás de um cliente que pede desconto.' },
  { id: 'jornalistico', label: 'Informar com clareza', desc: 'Apresenta o fato, o contexto e por que ele importa.', example: 'O que mudou nesta regra e quem será afetado.' },
  { id: 'sensacionalista', label: 'Criar alto impacto', desc: 'Usa ritmo e contraste fortes, mantendo os fatos fiéis.', example: 'O custo de deixar uma decisão importante para depois.' },
];
export const CREATION_DENSITIES = [
  { id: '1_5', label: 'Essencial', desc: 'Poucas frases, com bastante espaço para imagens.' },
  { id: '1_4', label: 'Curto', desc: 'Ideias diretas e leitura rápida.' },
  { id: '1_3', label: 'Moderado', desc: 'Uma explicação breve em cada página.' },
  { id: '1_2', label: 'Balanceado', desc: 'Explicação e exemplos com espaço para o visual.' },
  { id: '1_1', label: 'Detalhado', desc: 'Mais desenvolvimento, mantendo o texto organizado.' },
];

/**
 * Linha "Antes de gerar" da revisão. Com chave própria a geração não desconta
 * o plano (MT-08), então a frase não fala em crédito nem em saldo.
 */
export function creationImageConsumptionLabel({ wantImages = false, hasImageAI = false, count = 0, imageQuota = null, useOwnImageKey = false } = {}) {
  if (!wantImages || !hasImageAI) return 'nenhum crédito de imagem';
  if (useOwnImageKey) return 'imagens pela sua chave, sem usar o saldo do plano';
  return `até ${count} crédito${Number(count) === 1 ? '' : 's'} de imagem${imageQuota?.unlimited ? ' · conta sem limite' : Number.isFinite(imageQuota?.remaining) ? ` · saldo atual: ${imageQuota.remaining}` : ''}`;
}

/**
 * Aviso antes de gerar quando a criação pode pedir mais imagens que o saldo
 * (reteste 37ef9da, M1). A geração para no primeiro pedido recusado por falta
 * de crédito: as primeiras saem com imagem e as outras ficam sem.
 */
export function creationImageShortfall({ wantImages = false, hasImageAI = false, count = 0, imageQuota = null, useOwnImageKey = false } = {}) {
  if (!wantImages || !hasImageAI || useOwnImageKey || imageQuota?.unlimited) return '';
  // remaining null: o servidor não conseguiu ler o saldo (banco da cota fora). Sem aviso.
  if (imageQuota?.remaining == null || imageQuota.remaining === '') return '';
  const remaining = Number(imageQuota.remaining);
  const total = Number(count);
  if (!Number.isFinite(remaining) || !Number.isFinite(total) || total <= remaining) return '';
  if (remaining <= 0) return `Seu saldo de imagens acabou. Esta criação pode pedir até ${total} imagens: o texto sai completo e as páginas ficam sem imagem até o saldo renovar.`;
  return `Seu saldo é de ${remaining} ${remaining === 1 ? 'imagem' : 'imagens'} e esta criação pode pedir até ${total}. ${remaining === 1 ? 'A primeira sai' : `As ${remaining} primeiras saem`} com imagem; as outras ficam sem, para gerar depois no editor quando houver saldo.`;
}

export const CREATION_MATERIAL_LIMITS = Object.freeze({
  carrossel:Object.freeze({ content:8000, sources:2000, context:1500 }),
  apresentacao:Object.freeze({ content:200000, sources:50000, context:PRESENTATION_INSTRUCTIONS_MAX_CHARS }),
});

export function creationMaterialLimits(productKind = 'carrossel') {
  return productKind === 'apresentacao'
    ? CREATION_MATERIAL_LIMITS.apresentacao
    : CREATION_MATERIAL_LIMITS.carrossel;
}

/** Mantém no estado somente o material que realmente entra no prompt. */
export function clampCreationMaterial(material = {}, productKind = 'carrossel') {
  const limits = creationMaterialLimits(productKind);
  return {
    ...material,
    content:String(material?.content || '').slice(0, limits.content),
    sources:String(material?.sources || '').slice(0, limits.sources),
    context:String(material?.context || '').slice(0, limits.context),
  };
}

/** Campos que ultrapassam o contrato real do prompt; nunca corta texto em silêncio. */
export function creationMaterialOverages(material = {}, productKind = 'carrossel') {
  const limits = creationMaterialLimits(productKind);
  return Object.fromEntries(
    Object.entries(limits)
      .map(([field, limit]) => {
        const length = String(material?.[field] || '').length;
        return [field, { length, limit, excess: Math.max(0, length - limit) }];
      })
      .filter(([, detail]) => detail.excess > 0),
  );
}

const CREATION_MATERIAL_FIELD_LABELS = Object.freeze({
  content:'Texto de apoio',
  sources:'Links e fontes',
  context:'Instruções adicionais',
});

/** Mensagem única para impedir que uma troca de produto corte material já digitado. */
export function creationMaterialOverageMessage(material = {}, productKind = 'carrossel') {
  const overages = creationMaterialOverages(material, productKind);
  const details = Object.entries(overages).map(([field, value]) => (
    `${CREATION_MATERIAL_FIELD_LABELS[field] || field}: reduza ${value.excess.toLocaleString('pt-BR')} caracteres`
  ));
  if (!details.length) return '';
  return `O material ultrapassa o limite deste formato (${details.join('; ')}). O texto completo foi preservado; reduza-o na etapa Conteúdo antes de criar.`;
}

/**
 * Prepara o material para persistência sem truncar. A UI limita novas entradas,
 * mas um texto maior pode existir depois de trocar Apresentação por Carrossel.
 */
export function creationMaterialForSubmission(material = {}, productKind = 'carrossel') {
  const message = creationMaterialOverageMessage(material, productKind);
  if (message) {
    throw Object.assign(new Error(message), { code:'creation_material_over_limit' });
  }
  return {
    ...material,
    content:String(material?.content || ''),
    sources:String(material?.sources || ''),
    context:String(material?.context || ''),
  };
}
export function cloneCreationBrand(profile = {}) {
  // Never retain shared object references to an existing saved brand.
  const copy = JSON.parse(JSON.stringify(profile || {}));
  return { brand: copy, styleKit: normalizeStyleKit(copy.styleKit) };
}
/**
 * Mínimo de páginas no assistente. Apresentação pede 5, menos no "Já tenho o
 * roteiro", em que a quantidade é a de blocos da pessoa (a partir de 2).
 */
export function creationMinCount(productKind, { ownScript = false } = {}) {
  if (productKind !== 'apresentacao') return 1;
  return ownScript ? 2 : 5;
}
export function validCreationCount(value, productKind, { ownScript = false } = {}) {
  const n = Number(value);
  return Number.isInteger(n) && n >= creationMinCount(productKind, { ownScript }) && n <= 24;
}
/**
 * Escolhas da geração no "Já tenho o roteiro": a quantidade dos blocos. Na
 * apresentação, sem caminho; no carrossel (03/12), sem modo narrativo nem
 * pacote de estrutura (a sequência é a dos blocos).
 */
export function ownScriptGeneration(generation, script, productKind = 'apresentacao') {
  if (productKind !== 'apresentacao') return { ...generation, scriptMode: 'own', mode: 'none', creativePreset: 'livre', count: script.count };
  return { ...generation, scriptMode: 'own', presentationPath: 'auto', count: script.count };
}
export function creationMaterialHasContent(material) {
  return ['content', 'sources', 'context'].some(key => String(material?.[key] || '').trim());
}
export async function readCreationTextFile(file) {
  if (!file || !/\.(txt|md|markdown)$/i.test(file.name || '')) throw new Error('Escolha um arquivo de texto .txt ou .md. Para outros formatos, cole o texto no campo de apoio.');
  if (file.size > 2 * 1024 * 1024) throw new Error('Este arquivo é muito grande. Use um arquivo de texto de até 2 MB.');
  const text = await file.text();
  if (!text.trim()) throw new Error('O arquivo está vazio. Escolha outro texto.');
  if (/\u0000/.test(text)) throw new Error('Não foi possível ler este arquivo como texto. Cole o conteúdo no campo de apoio.');
  if (text.length > 200000) throw new Error('O texto ultrapassa 200 mil caracteres. Divida o material; nenhum trecho foi importado.');
  return text;
}

/** A neutral start never borrows identity or source material from another project. */
export function neutralCreationIdentity(defaultBrand = {}) {
  const { brand } = cloneCreationBrand(defaultBrand);
  return {
    brandId: '__local__',
    brand: {
      ...brand, name:'', handle:'', showHandle:false, handleAvatar:null,
      logo:null, logoImageId:null, logoAssetId:null,
      bio:'', positioning:'', signature:'', links:'', niche:'',
      defaultAudience:'', defaultTone:'', brandTone:null,
      styleKit:normalizeStyleKit({}),
    },
    styleKit:normalizeStyleKit({}),
  };
}

export function creationIdentitySummary(brand = {}, styleKit = {}) {
  const kit = normalizeStyleKit(styleKit);
  const hasLogo = !!(kit.logo?.imageId || kit.logo?.assetId || kit.logo?.dataUrl || brand.logoImageId || brand.logoAssetId || brand.logo);
  return {
    logo:hasLogo && kit.logoOnGenerate !== false ? 'Logo incluída' : hasLogo ? 'Logo desativada' : 'Sem logo',
    references:kit.refImages.length,
    tone:String(brand.defaultTone || (brand.useBrandVoice !== false && (normalizeBrandTone(brand.brandTone)?.summary || (normalizeBrandTone(brand.brandTone)?.method ? 'Tom salvo na marca' : ''))) || '').trim(),
    hasBrief:!!kit.contextMd.trim(),
  };
}

/** Capture only visual identity so returning from a preset never reverts copy or media edits. */
export function captureCreationVisualIdentity(brand = {}) {
  return {
    ...sanitizeCustomVisualPresetBrand(brand),
    customTitleFont:brand.customTitleFont ? JSON.parse(JSON.stringify(brand.customTitleFont)) : null,
    customBodyFont:brand.customBodyFont ? JSON.parse(JSON.stringify(brand.customBodyFont)) : null,
  };
}

/**
 * Teste real 03/12: no estilo Livre, a cor de fundo escolhida no passo Marca
 * vira a base, mas o Livre alterna fundos entre as páginas; e as fontes do
 * Livre são só as da biblioteca dele (métricas medidas para o encaixe do
 * texto), então uma fonte fora dela (ex.: Source Sans) é trocada pela que o
 * Livre escolher. Isso é de propósito; o aviso diz isso no passo, em vez de a
 * pessoa descobrir no projeto. Devolve '' quando não há o que avisar.
 */
const fontLabel = value => String(value || '').split(',')[0].replace(/["']/g, '').replace(/\s+3$/, '').trim();
export function freeStyleIdentityNotice(overrides = {}, { isPresentation = false } = {}) {
  const chosen = overrides && typeof overrides === 'object' ? overrides : {};
  const page = isPresentation ? 'slides' : 'cards';
  const parts = [];
  if (chosen.bg) {
    parts.push(`A cor de fundo escolhida vira a base ${isPresentation ? 'da apresentação' : 'do carrossel'}; o Livre alterna com variações dela, fundo invertido e fotos em alguns ${page}.`);
  }
  const outside = [...new Set([chosen.titleFont, chosen.bodyFont, chosen.subtitleFont]
    .filter(font => font && !libraryFontName(font)).map(fontLabel).filter(Boolean))];
  if (outside.length) {
    parts.push(`O Livre usa só as fontes da biblioteca dele: ${outside.join(' e ')} ${outside.length > 1 ? 'serão trocadas' : 'será trocada'} pela fonte que o Livre escolher.`);
  }
  if (!parts.length) return '';
  return `${parts.join(' ')} Para manter exatamente suas cores e fontes, escolha “Usar somente minha identidade” na etapa Visual.`;
}

/** Every preset is applied over the same identity, not over the previous preview. */
export function applyCreationVisualChoice(currentBrand, identityVisuals, preset = null) {
  const next = { ...currentBrand };
  for (const key of Object.keys(sanitizeCustomVisualPresetBrand(currentBrand))) delete next[key];
  delete next.customTitleFont;
  delete next.customBodyFont;
  Object.assign(next, JSON.parse(JSON.stringify(identityVisuals || {})));
  if (preset) {
    const tokens = sanitizeCustomVisualPresetBrand(preset.brand);
    Object.assign(next, tokens);
    if (tokens.titleFont) next.customTitleFont = null;
    if (tokens.bodyFont) next.customBodyFont = null;
  }
  return next;
}

/** Tema usado quando a pessoa deixa o campo vazio e cria só com o material. */
export const CREATION_FALLBACK_TOPIC = 'Organize o material fornecido conforme o objetivo deste projeto.';

/**
 * Projeto reaberto com o roteiro esperando revisão: devolve as escolhas do
 * assistente a partir do que ficou gravado (o projeto e as escolhas da geração
 * guardadas com o roteiro). O assistente abre no passo 7 e "Voltar às escolhas"
 * mostra o que a pessoa decidiu, não os valores iniciais.
 */
export function creationStateFromPlanReview({ name = '', doc = {}, generation = {}, brandRoster = [] } = {}) {
  const project = doc && typeof doc === 'object' ? doc : {};
  const choices = generation && typeof generation === 'object' ? generation : {};
  const { brand } = cloneCreationBrand(project.brand);
  const styleKit = normalizeStyleKit(JSON.parse(JSON.stringify(project.styleKit || {})));
  const saved = !!brand.id && (Array.isArray(brandRoster) ? brandRoster : []).some(item => item?.id === brand.id);
  const material = project.material || {};
  const count = Number(choices.count ?? project.quickCardCount);
  const topic = String(choices.topic ?? project.quickPromptDraft ?? '');
  // Roteiro do carrossel (03/12): volta como carrossel, com a narrativa, o
  // formato e a quantidade de imagens com que o roteiro foi feito.
  const carousel = project.presentationPlanReview?.originalPlan?.kind === 'carousel_plan';
  if (carousel) {
    const creativePreset = String(choices.creativePreset || 'livre');
    return {
      name: String(name || ''),
      productKind: 'carrossel',
      formatId: ['carrossel', 'quadrado', 'stories'].includes(project.fmt) ? project.fmt : 'carrossel',
      identityPath: saved ? 'saved' : 'custom',
      brandId: saved ? brand.id : '__local__',
      brand,
      styleKit,
      topic: topic === CREATION_FALLBACK_TOPIC ? '' : topic,
      material: {
        content: String(material.content || ''), sources: String(material.sources || ''),
        context: String(material.context || ''), refProfileId: material.refProfileId ?? null,
      },
      // Pacote especial (tendência, modelos rápidos) volta como narrativa; o Livre volta pelo modo.
      narrative: creativePreset !== 'livre' ? creativePreset : String(choices.mode || 'editorial'),
      objective: String(choices.contentObjective || 'auto'),
      count: String(validCreationCount(count, 'carrossel') ? count : 6),
      density: String(choices.slideTextDensity || project.slideTextDensity || '1_2'),
      cardStyle: String(choices.cardVisualStyle || 'full'),
      visualPreset: choices.visualPreset ?? null,
      wantImages: choices.fetchImagesNow === true,
      ...(choices.carouselImageDensity ? { carouselImageDensity: String(choices.carouselImageDensity) } : {}),
      params: { fidelity: 50, creativity: 50, irreverence: 50, objectivity: 50, ...(choices.imgParams || {}) },
      identityVisualEdited: choices.preserveBrandIdentity === true,
      brandVisualOverrides: { ...(choices.brandVisualOverrides || {}) },
      ...(choices.brandColorSource ? { brandColorSource: choices.brandColorSource } : {}),
    };
  }
  return {
    name: String(name || ''),
    productKind: 'apresentacao',
    formatId: 'apresentacao',
    identityPath: saved ? 'saved' : 'custom',
    brandId: saved ? brand.id : '__local__',
    brand,
    styleKit,
    topic: topic === CREATION_FALLBACK_TOPIC ? '' : topic,
    material: {
      content: String(material.content || ''), sources: String(material.sources || ''),
      context: String(material.context || ''), refProfileId: material.refProfileId ?? null,
    },
    path: normalizePresentationPath(choices.presentationPath ?? project.presentationPath),
    count: String(validCreationCount(count, 'apresentacao') ? count : 10),
    density: String(choices.slideTextDensity || project.slideTextDensity || '1_2'),
    // A escolha gravada já é o estilo resolvido: volta como escolha explícita.
    visualPreset: choices.visualPreset ?? null,
    wantImages: choices.fetchImagesNow === true,
    imageDensity: normalizePresentationImageDensity(choices.imageDensity),
    params: { fidelity: 50, creativity: 50, irreverence: 50, objectivity: 50, ...(choices.imgParams || {}) },
    identityVisualEdited: choices.preserveBrandIdentity === true,
    brandVisualOverrides: { ...(choices.brandVisualOverrides || {}) },
    ...(choices.brandColorSource ? { brandColorSource: choices.brandColorSource } : {}),
  };
}

/**
 * Projeto criado pelo MCP (create_project, 03/12): vazio, com as escolhas do
 * assistente em `doc.pendingCreation` (shared/agent-create-project.js). Ao
 * abrir, o assistente começa na Revisão com essas escolhas; "Gerar" roda a
 * geração de sempre. Os padrões do app que dependem da conta (imagens com a
 * IA de imagem e o estilo Livre) continuam valendo: `freshDefaults`.
 */
export function creationStateFromPendingCreation({ name = '', doc = {}, record, brandRoster = [], defaultBrand = {} } = {}) {
  const project = doc && typeof doc === 'object' ? doc : {};
  const isPresentation = record.productKind === 'apresentacao';
  const ownScript = record.narrative === 'own_script';
  const roster = Array.isArray(brandRoster) ? brandRoster : [];
  const projectBrand = record.brandId && project.brand?.id === record.brandId ? project.brand : null;
  let identity;
  if (projectBrand) {
    const { brand } = cloneCreationBrand(projectBrand);
    const saved = roster.some(item => item?.id === brand.id);
    identity = {
      identityPath: saved ? 'saved' : 'custom', brandId: saved ? brand.id : '__local__', brand,
      styleKit: normalizeStyleKit(JSON.parse(JSON.stringify(project.styleKit || projectBrand.styleKit || {}))),
    };
  } else {
    identity = { identityPath: 'moont', ...neutralCreationIdentity(defaultBrand) };
  }
  const material = project.material || {};
  return {
    name: String(name || ''),
    productKind: record.productKind,
    formatId: record.formatId,
    ...identity,
    topic: String(record.topic || ''),
    material: {
      content: String(material.content || ''), sources: String(material.sources || ''),
      context: String(material.context || ''), refProfileId: null,
    },
    narrative: !isPresentation && !ownScript ? record.narrative : 'editorial',
    path: isPresentation && !ownScript ? normalizePresentationPath(record.narrative) : 'auto',
    objective: 'auto',
    count: String(record.count),
    density: record.density,
    cardStyle: 'full',
    visualPreset: 'auto',
    wantImages: record.withImages !== false,
    params: { fidelity: 50, creativity: 50, irreverence: 50, objectivity: 50 },
    identityVisualEdited: false,
    brandVisualOverrides: {},
    ownScriptMode: ownScript,
    freshDefaults: true,
  };
}
