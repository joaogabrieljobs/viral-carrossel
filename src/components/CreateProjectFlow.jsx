import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ImagePlus, Loader2, Sparkles, Upload, X } from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import GenerationPreview, { PresentationStructureSummary } from './GenerationPreview.jsx';
import VisualStylePicker from './VisualStylePicker.jsx';
import PlanReviewEditor from './PlanReviewEditor.jsx';
import { planReviewIncompleteSlide } from '../utils/plan-review.js';
import { planReviewProductKind } from '../utils/plan-review-state.js';
import { CAROUSEL_PLAN_MIN_CARDS } from '../utils/carousel-plan.js';
import { ImgParamsPanel } from './panels/generate-modal-parts.jsx';
import { CREATIVE_PRESETS, GENERATION_TOPIC_MAX_CHARS, quickTemplateIdFromPreset } from '../utils/generation-prompts.js';
import { TITLE_FONTS } from '../utils/design-data.js';
import { BODY_FONTS } from '../utils/brand-visuals.js';
import { sanitizeCustomVisualPresetBrand } from '../utils/custom-visual-presets.js';
import { CONTENT_OBJECTIVES } from '../utils/editorial-strategy.js';
import { generationToneOrDefault } from '../utils/brand-tone.js';
import { PRESENTATION_PATHS, getPresentationPath } from '../utils/presentation.js';
import { SOCIAL_VISUAL_PRESET_CATALOG, applyVisualPreset, withoutBrandIdentity } from '../styles/visual-presets.jsx';
import { PRESENTATION_VISUAL_PRESETS } from '../styles/presentation-presets.jsx';
import { normalizeStyleKit, MAX_REF_IMAGES, CONTEXT_MD_MAX, STYLE_PROMPT_MAX } from '../utils/style-kit.js';
import { storeProjectReference } from '../utils/style-kit-storage.js';
import { clearLiveImageIds, draftImageIds, setLiveImageIds } from '../utils/image-gc-protection.js';
import { projectLogoFromStored, storeSlideLogo } from '../utils/slide-logo.js';
import { canAutoApplyExplicitCardScript, parseExplicitCardScript } from '../utils/structured-card-script.js';
import { ownScriptFromText, ownScriptLooksUnmarked, ownScriptTopicPaste } from '../utils/own-script.js';
import { OWN_SCRIPT_OPTION, OWN_SCRIPT_CAROUSEL_OPTION, OWN_SCRIPT_REVIEW_LABEL, OwnScriptCountNote, OwnScriptGuide, OwnScriptNotice, OwnScriptUnmarkedNotice } from './OwnScriptParts.jsx';
import { CREATION_STEPS, NARRATIVE_CHOICES, CREATION_DENSITIES, creationImageConsumptionLabel, creationImageShortfall, cloneCreationBrand, validCreationCount, creationMinCount, ownScriptGeneration, creationMaterialHasContent, readCreationTextFile, neutralCreationIdentity, creationIdentitySummary, captureCreationVisualIdentity, applyCreationVisualChoice, freeStyleIdentityNotice, creationMaterialForSubmission, creationMaterialLimits, creationMaterialOverageMessage, CREATION_FALLBACK_TOPIC } from '../utils/create-project-flow.js';
import { resolveCreationVisualSelection } from '../utils/generation-visual-choice.js';
import { DEFAULT_PRESENTATION_IMAGE_DENSITY, normalizePresentationImageDensity } from '../utils/presentation-image-density.js';
import { CAROUSEL_IMAGE_DENSITY_LABELS, DEFAULT_CAROUSEL_IMAGE_DENSITY, carouselImageBudget, normalizeCarouselImageDensity } from '../utils/carousel-image-density.js';
import '../styles/create-project-flow.css';

const PATH_LABELS = { auto:'Deixar o Moont organizar', pitch:'Apresentar um negócio — Pitch', aula_workshop:'Ensinar — Aula ou workshop', proposta_comercial:'Vender uma solução — Proposta', relatorio_executivo:'Mostrar resultados — Relatório', estudo_de_caso:'Analisar um caso', keynote_manifesto:'Defender uma visão — Palestra' };
const PATH_EXAMPLES = { auto:'Transforme meu material em uma apresentação clara.', pitch:'Oportunidade, produto, modelo de negócio e próximo passo.', aula_workshop:'Conceitos, exemplos resolvidos e atividade prática.', proposta_comercial:'Desafio do cliente, escopo, investimento e decisão.', relatorio_executivo:'Indicadores, conclusões e recomendações para a equipe.', estudo_de_caso:'Situação inicial, trabalho realizado e resultados.', keynote_manifesto:'Uma tese, histórias que a sustentam e um chamado à ação.' };
const PACK_LABELS = { tendencia_cultura:'Interpretar uma tendência cultural', quick_erro_comum:'Mostrar um erro comum', quick_tendencia:'Explicar uma tendência de mercado', quick_decodificacao:'Decodificar um assunto', quick_comportamento:'Interpretar um comportamento' };
const PACK_DESCS = { tendencia_cultura:'Parte de um comportamento observado, explica a tensão e o que ele revela.', quick_erro_comum:'Mostra um erro recorrente, por que acontece e uma alternativa.', quick_tendencia:'Apresenta um sinal de mudança e suas consequências no mercado.', quick_decodificacao:'Desmonta um tema complexo em partes compreensíveis.', quick_comportamento:'Conecta uma situação reconhecível à sua causa e consequência.' };
// Preferência do aparelho para apresentações: gerar a apresentação completa ('0' ou nada
// gravado, o padrão) ou revisar o roteiro antes ('1', só quando a pessoa escolheu).
const PLAN_FIRST_KEY = 'vc_plan_first';
function readPlanFirst() {
  try { return window.localStorage.getItem(PLAN_FIRST_KEY) === '1'; } catch { return false; }
}
function writePlanFirst(value) {
  try { window.localStorage.setItem(PLAN_FIRST_KEY, value ? '1' : '0'); } catch { /* armazenamento indisponível: vale só nesta sessão */ }
}
// Carrossel (03/12): chave própria. Gerar o carrossel completo é o padrão; a
// escolha de revisar o roteiro numa apresentação não muda o carrossel.
const CAROUSEL_PLAN_FIRST_KEY = 'vc_carousel_plan_first';
function readCarouselPlanFirst() {
  try { return window.localStorage.getItem(CAROUSEL_PLAN_FIRST_KEY) === '1'; } catch { return false; }
}
function writeCarouselPlanFirst(value) {
  try { window.localStorage.setItem(CAROUSEL_PLAN_FIRST_KEY, value ? '1' : '0'); } catch { /* armazenamento indisponível: vale só nesta sessão */ }
}
// Preferência do aparelho para a quantidade de imagens da apresentação (02/12,
// depois do ZEUS 7): 'auto' (padrão, só onde ajudam) ou 'most' (maioria dos slides).
const IMAGE_DENSITY_KEY = 'vc_image_density';
function readImageDensity() {
  try { return normalizePresentationImageDensity(window.localStorage.getItem(IMAGE_DENSITY_KEY)); } catch { return DEFAULT_PRESENTATION_IMAGE_DENSITY; }
}
function writeImageDensity(value) {
  try { window.localStorage.setItem(IMAGE_DENSITY_KEY, value); } catch { /* armazenamento indisponível: vale só nesta sessão */ }
}
const IMAGE_DENSITY_LABELS = { auto:'só onde ajudam', most:'na maioria dos slides' };
// Preferência do aparelho para a quantidade de imagens do carrossel (03/12):
// 'all' (padrão, todos os cards, como antes), 'most' ou 'auto'. Chave própria:
// a escolha da apresentação não muda o carrossel.
const CAROUSEL_IMAGE_DENSITY_KEY = 'vc_carousel_image_density';
function readCarouselImageDensity() {
  try { return normalizeCarouselImageDensity(window.localStorage.getItem(CAROUSEL_IMAGE_DENSITY_KEY)); } catch { return DEFAULT_CAROUSEL_IMAGE_DENSITY; }
}
function writeCarouselImageDensity(value) {
  try { window.localStorage.setItem(CAROUSEL_IMAGE_DENSITY_KEY, value); } catch { /* armazenamento indisponível: vale só nesta sessão */ }
}
const FORMAT_LABELS = { carrossel:'Feed 4:5', quadrado:'Quadrado', stories:'Stories', apresentacao:'Apresentação 16:9' };
const TITLE = ['O que você quer criar?', 'Quer usar uma identidade para este projeto?', 'Qual é a ideia?', 'Como você quer contar essa ideia?', 'Quantas páginas vamos criar?', 'Que aparência combina com a ideia?', 'Tudo pronto para criar.'];
const INTRO = ['Escolha a entrega e dê um nome ao projeto.', 'Logo, referências, cores e tom de voz são opcionais. Reutilize o que já criou ou siga com o padrão do Moont.', 'Conte o que precisa comunicar. Você também pode trazer textos, links e instruções.', 'Escolha uma forma de conduzir o conteúdo. Cada opção mostra o que muda no resultado.', 'Defina a quantidade, o formato e quanto texto quer em cada página.', 'Escolha o estilo e decida se quer gerar imagens agora.', 'Confira suas escolhas. Depois da geração, as ferramentas de edição ficam disponíveis.'];
function Field({ label, hint, children }) { return <label className="vc-create-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
function navigateChoices(event) {
  if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
  const group = event.currentTarget.closest('[role="radiogroup"]');
  const choices = [...(group?.querySelectorAll('[role="radio"]') || [])].filter(node => !node.matches(':disabled'));
  if (!choices.length) return;
  const current = choices.indexOf(event.currentTarget);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1
    : (current + (['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 1) + choices.length) % choices.length;
  event.preventDefault();
  choices[next].focus();
  choices[next].click();
}
function Option({ selected, label, desc, example, onClick, disabled, featured = false }) { return <button type="button" className={`vc-create-option${featured ? ' vc-create-option--featured' : ''}`} role="radio" aria-checked={selected} disabled={disabled} onKeyDown={navigateChoices} onClick={onClick}><strong>{label}{selected && <Check size={14} aria-hidden style={{ marginLeft:8 }}/>}</strong>{desc && <span>{desc}</span>}{example && <em>Exemplo: {example}</em>}</button>; }

/** Envio de logo ou referências com peso visual de ação (antes era uma linha tímida de input nativo). */
function UploadTile({ title, hint, action, done, ariaLabel, accept, multiple = false, disabled, onChange, icon: Icon = Upload, children }) {
  return <div className={`vc-create-upload-tile${done ? ' is-done' : ''}`}>
    <span className="vc-create-upload-icon" aria-hidden>{done ? <Check size={20}/> : <Icon size={20}/>}</span>
    <span className="vc-create-upload-text"><strong>{title}</strong><span>{hint}</span>{children}</span>
    <label className={`vc-create-upload-action${disabled ? ' is-disabled' : ''}`}>{action}<input className="vc-visually-hidden-input" type="file" accept={accept} multiple={multiple} aria-label={ariaLabel} disabled={disabled} onChange={onChange}/></label>
  </div>;
}

export default function CreateProjectFlow({
  onCreate, onCreateBlank, onCancel, onCancelGeneration, onOpenDraft, hasDraft = false,
  freePlan = false, onUpgrade,
  brandRoster = [], activeBrandId, defaultBrand = {}, initialName = '', initialProductKind = 'carrossel',
  hasOpenAI = false, hasAnthropic = false, onOpenKeys, visualPresets = [], progress, previewSlides = [], previewPhase = 'draft', imageQuota = null, useOwnImageKey = false,
  generationPlan = null, previewCompletedCount, previewTotalCount,
  planReview = null, onPlanReviewChange = null, onWritePlan = null,
  // Projeto reaberto com roteiro esperando revisão: escolhas gravadas (creationStateFromPlanReview).
  // Lido só na montagem; o assistente abre no passo 7, com o editor do roteiro.
  resume = null,
}) {
  const initial = useRef(resume ? { brandId:resume.brandId, brand:resume.brand, styleKit:resume.styleKit } : neutralCreationIdentity(defaultBrand));
  const identityVisualBase = useRef(captureCreationVisualIdentity(initial.current.brand));
  const identityBaseOverrides = useRef({});
  const [identityPath, setIdentityPath] = useState(resume?.identityPath || 'moont');
  const [identityAdjustmentsOpen, setIdentityAdjustmentsOpen] = useState(false);
  const [identityVisualEdited, setIdentityVisualEdited] = useState(resume?.identityVisualEdited === true);
  const [brandVisualOverrides, setBrandVisualOverrides] = useState(resume?.brandVisualOverrides || {});
  const [step, setStep] = useState(resume ? 6 : 0);
  const [furthest, setFurthest] = useState(resume ? 6 : 0);
  // Etapa de onde a pessoa saiu por um atalho (ex.: "Ajustar logo e
  // referências" na etapa Visual). "Continuar" devolve para lá em vez de
  // seguir para a etapa seguinte e obrigar a refazer o caminho.
  const [returnStep, setReturnStep] = useState(null);
  const [productKind, setProductKind] = useState(initialProductKind === 'apresentacao' ? 'apresentacao' : 'carrossel');
  const [name, setName] = useState(initialName);
  const [brandId, setBrandId] = useState(initial.current.brandId || '__local__');
  const [brand, setBrand] = useState(initial.current.brand);
  const [styleKit, setStyleKit] = useState(initial.current.styleKit);
  const [topic, setTopic] = useState(resume?.topic || '');
  const [material, setMaterial] = useState(resume?.material || { content:'', sources:'', context:'', refProfileId:null });
  // Retomada de um roteiro de carrossel: narrativa, objetivo, formato e composição gravados.
  const [narrative, setNarrative] = useState(resume?.narrative || 'editorial');
  const [path, setPath] = useState(resume?.path || 'auto');
  const [objective, setObjective] = useState(resume?.objective || 'auto');
  const [count, setCount] = useState(resume?.count || (initialProductKind === 'apresentacao' ? '10' : '6'));
  const [countEdited, setCountEdited] = useState(!!resume);
  const [formatId, setFormatId] = useState(resume?.formatId || (initialProductKind === 'apresentacao' ? 'apresentacao' : 'carrossel'));
  const [density, setDensity] = useState(resume?.density || '1_2');
  const [visualPreset, setVisualPreset] = useState(resume ? resume.visualPreset : 'auto');
  // "Cores da marca / Cores do estilo" (defeitos 09/12, item 2). Com marca, o padrão é a marca.
  const [brandColorSource, setBrandColorSource] = useState(resume?.brandColorSource === 'style' ? 'style' : 'brand');
  const [cardStyle, setCardStyle] = useState(resume?.cardStyle || 'full');
  const [wantImages, setWantImages] = useState(resume?.wantImages === true);
  // Pedido do João (27/11): "Gerar texto e imagens" e o Livre já vêm marcados.
  // Só valem enquanto a pessoa não escolheu outra coisa.
  // Projeto criado pelo MCP (freshDefaults): imagens e Livre seguem o padrão do
  // app, salvo quando o pedido desligou as imagens.
  const [imagesTouched, setImagesTouched] = useState(!!resume && !(resume.freshDefaults && resume.wantImages !== false));
  const [visualTouched, setVisualTouched] = useState(!!resume && !resume.freshDefaults);
  const [planFirstChoice, setPlanFirstChoice] = useState(readPlanFirst);
  const [carouselPlanFirstChoice, setCarouselPlanFirstChoice] = useState(readCarouselPlanFirst);
  const [imageDensity, setImageDensity] = useState(() => (resume?.imageDensity ? normalizePresentationImageDensity(resume.imageDensity) : readImageDensity()));
  const [carouselImageDensity, setCarouselImageDensity] = useState(() => (resume?.carouselImageDensity ? normalizeCarouselImageDensity(resume.carouselImageDensity) : readCarouselImageDensity()));
  // "Voltar às escolhas" fecha o editor do roteiro só nesta tela; o roteiro continua esperando.
  const [planEditorClosed, setPlanEditorClosed] = useState(false);
  const [params, setParams] = useState(resume?.params || { fidelity:50, creativity:50, irreverence:50, objectivity:50 });
  const [busy, setBusy] = useState(false);
  const [generationStartedAt, setGenerationStartedAt] = useState(null);
  const generating = busy && step === 6;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [importedNames, setImportedNames] = useState([]);
  const alive = useRef(true);
  const asyncVersion = useRef(0);
  const pendingRef = useRef(false);
  const busyRef = useRef(false);
  const mainRef = useRef(null);
  const errorRef = useRef(null);
  const lastGenerationStageRef = useRef('');
  const isPresentation = productKind === 'apresentacao';
  const planAwaiting = planReview?.status === 'awaiting' && planReviewProductKind(planReview) === productKind;
  const showPlanEditor = step === 6 && planAwaiting && !generating && !planEditorClosed;
  const explicitCardScript = useMemo(() => {
    if (isPresentation) return null;
    const candidate = parseExplicitCardScript(topic) || parseExplicitCardScript(material.content);
    return canAutoApplyExplicitCardScript(candidate) ? candidate : null;
  }, [isPresentation, material.content, topic]);
  const explicitCardCount = explicitCardScript?.count || 0;
  // Roteiro editável: apresentação e, desde 03/12, carrossel. Roteiro explícito
  // por card (blocos numerados no material) já é o roteiro e gera direto.
  const offersPlanFirst = !freePlan && (isPresentation || !explicitCardCount);
  // Já tenho o roteiro: apresentação e carrossel (03/12); o modo liga só com o clique da pessoa.
  const [ownScriptMode, setOwnScriptMode] = useState(resume?.ownScriptMode === true);
  // Caminho (apresentação) e quantidade (carrossel) escolhidos antes do modo:
  // voltam quando a pessoa desiste dele. A narrativa do carrossel não muda.
  const pathBeforeOwn = useRef(null);
  const countBeforeOwn = useRef(null);
  const ownScript = useMemo(() => ownScriptFromText(material, topic), [material, topic]);
  const ownActive = ownScriptMode && !!ownScript;
  // M15: roteiro colado sem marcação; o Conteúdo avisa na hora como marcar.
  const ownScriptUnmarked = useMemo(() => !ownScript && ownScriptLooksUnmarked(material), [ownScript, material]);
  const countLocked = explicitCardCount > 0 || ownActive;
  // Roteiro próprio gera direto, sem a pausa de revisão do roteiro. No
  // carrossel, a revisão pede pelo menos 3 cards (capa, meio e fecho).
  const planFirstAvailable = offersPlanFirst && !ownActive && (isPresentation || Number(count) >= CAROUSEL_PLAN_MIN_CARDS);
  const planFirstPicked = isPresentation ? planFirstChoice : carouselPlanFirstChoice;
  const planFirst = planFirstAvailable && planFirstPicked;
  const materialLimits = creationMaterialLimits(productKind);
  const materialOverageMessage = creationMaterialOverageMessage(material, productKind);
  const hasMaterialOverage = Boolean(materialOverageMessage);
  const item = isPresentation ? 'slides' : 'cards';
  const quantityUnit = !isPresentation && Number(count) === 1 ? 'card' : item;
  const minCount = creationMinCount(productKind, { ownScript: ownActive });
  const hasTextAI = hasOpenAI || hasAnthropic;
  const countValid = validCreationCount(count, productKind, { ownScript: ownActive });
  const sourceReady = !!topic.trim() || creationMaterialHasContent(material) || !!styleKit.contextMd.trim();
  const specialPacks = CREATIVE_PRESETS.filter(p => p.id !== 'livre' && p.id !== 'apresentacao');
  const isSpecial = specialPacks.some(p => p.id === narrative);
  const selectedNarrative = isPresentation ? PATH_LABELS[path] : (NARRATIVE_CHOICES.find(c => c.id === narrative)?.label || PACK_LABELS[narrative] || specialPacks.find(p => p.id === narrative)?.label);
  const presets = useMemo(() => {
    const matching = visualPresets.filter(p => p && (isPresentation ? p.productKind === 'apresentacao' : p.productKind !== 'apresentacao'));
    return matching.length ? matching : (isPresentation ? PRESENTATION_VISUAL_PRESETS : SOCIAL_VISUAL_PRESET_CATALOG);
  }, [visualPresets, isPresentation]);
  const customPresets = presets.filter(p => p.isCustom);
  const visualSelection = resolveCreationVisualSelection({
    selection: visualPreset, productKind, narrative, presentationPath: path, presets,
    preserveIdentity: identityPath !== 'moont' || identityVisualEdited,
    colorSource: brandColorSource,
  });
  const selectedVisualLabel = visualSelection.preset?.label || 'Identidade configurada';
  // Teste real 03/12: o Livre decide a paleta e usa só as fontes da biblioteca dele.
  const freeIdentityNotice = visualSelection.preset?.isFree ? freeStyleIdentityNotice(brandVisualOverrides, { isPresentation }) : '';
  const visualSummary = visualSelection.automatic
    ? `${selectedVisualLabel} · recomendado${visualSelection.preserveBrandIdentity ? ' · cores e fontes da marca' : ''}`
    : selectedVisualLabel;
  // Livre é uma opção explícita; a recomendação e a seleção automática não mudam.
  const recommendedPresets = [
    ...presets.filter(p => p.isFree),
    visualSelection.preset,
    ...['caso_de_marca', 'tabloid_keywords', 'social_revista', 'minimal_clean', 'social_documental', 'presentation_editorial_magazine', 'presentation_modular_cards', 'presentation_premium_dark'].map(id => presets.find(p => p.id === id)),
    ...presets.filter(p => !p.hidden && !p.isCustom)]
    .filter((p, i, all) => p && all.findIndex(item => item?.id === p.id) === i).slice(0, presets.some(p => p.isFree) ? 4 : 3);
  const identitySummary = creationIdentitySummary(brand, styleKit);
  const identityLabel = identityPath === 'moont' ? 'Padrão do Moont' : identityPath === 'saved' ? (brandRoster.find(b => b.id === brandId)?.name || (visualPreset ? presets.find(p => p.id === visualPreset)?.label : 'Preset salvo')) : 'Identidade personalizada';
  const canContinue = step === 0 ? !!name.trim() : step === 1 ? brandId !== '__new__' || !!brand.name?.trim() : step === 2 ? sourceReady && !hasMaterialOverage : step === 3 ? !(ownScriptMode && !ownScript) : step === 4 ? countValid : true;
  // Roteiro esperando com a mesma quantidade escolhida: tempo e imagens são os do roteiro revisado.
  const costCount = planAwaiting && Number(count) === Number(planReview.context?.generation?.count) ? planReview.draft.slides.length : count;
  const estimatedMinutes = wantImages
    ? `${Math.max(4, Math.ceil(Number(costCount || 1) * 0.8))}–${Math.max(8, Math.ceil(Number(costCount || 1) * 1.8))} min`
    : '2–5 min';
  // Carrossel: o teto de imagens da quantidade escolhida (todos, maioria ou só onde ajudam).
  const imageCount = isPresentation ? costCount : carouselImageBudget(carouselImageDensity, costCount);
  const imageConsumption = creationImageConsumptionLabel({ wantImages, hasImageAI: hasOpenAI, count: imageCount, imageQuota, useOwnImageKey });
  const imageShortfall = creationImageShortfall({ wantImages, hasImageAI: hasOpenAI, count: imageCount, imageQuota, useOwnImageKey });
  useEffect(() => { alive.current = true; return () => { alive.current = false; asyncVersion.current++; }; }, []);
  // Teste real 03/12: logo e referências do rascunho só existem aqui até
  // "Criar". Registradas para nenhuma limpeza (desta ou de outra aba) as apagar.
  const draftScope = useRef(null);
  if (!draftScope.current) draftScope.current = `creation-draft:${Math.random().toString(36).slice(2)}`;
  const draftImageIdsKey = draftImageIds({ styleKit, brand }).sort().join('|');
  useEffect(() => {
    setLiveImageIds(draftScope.current, draftImageIdsKey ? draftImageIdsKey.split('|') : []);
  }, [draftImageIdsKey]);
  useEffect(() => () => { clearLiveImageIds(draftScope.current); }, []);
  useEffect(() => {
    mainRef.current?.focus({ preventScroll:true });
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [step, busy]);
  useEffect(() => {
    if (generating && progress?.label) lastGenerationStageRef.current = progress.label;
  }, [generating, progress?.label]);
  useEffect(() => {
    if (!error) return undefined;
    const frame = window.requestAnimationFrame(() => {
      errorRef.current?.focus({ preventScroll:true });
      errorRef.current?.scrollIntoView({ block:'nearest', behavior:'auto' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [error, busy]);
  useEffect(() => {
    if (planAwaiting) setPlanEditorClosed(false);
  }, [planAwaiting]);
  useEffect(() => {
    if (!imagesTouched && hasOpenAI && !freePlan) setWantImages(true);
  }, [imagesTouched, hasOpenAI, freePlan]);
  const freePresetId = presets.find(p => p.isFree)?.id || null;
  useEffect(() => {
    if (visualTouched || visualPreset !== 'auto' || !freePresetId) return;
    const preset = presets.find(p => p.id === freePresetId);
    setVisualPreset(freePresetId);
    setBrand(current => applyCreationVisualChoice(current, identityVisualBase.current, preset));
  }, [visualTouched, visualPreset, freePresetId, presets]);
  // Roteiro próprio: a quantidade é a de blocos. Apagados os blocos com o
  // modo ligado, o modo desliga e o caminho volta para o automático.
  const hadOwnScript = useRef(false);
  const useOwnScript = () => {
    if (!ownScriptMode) { pathBeforeOwn.current = path; countBeforeOwn.current = count; }
    setOwnScriptMode(true);
    if (isPresentation) setPath('auto');
  };
  // Sem o modo, o caminho anterior volta e a quantidade travada nos blocos
  // volta ao padrão do caminho quando ficou abaixo do mínimo. No carrossel, a
  // quantidade anterior volta, salvo quando o roteiro explícito a trava.
  const dropOwnScript = (nextPath = pathBeforeOwn.current || 'auto') => {
    setOwnScriptMode(false);
    pathBeforeOwn.current = null;
    const previousCount = countBeforeOwn.current;
    countBeforeOwn.current = null;
    if (!isPresentation) {
      if (previousCount != null && !explicitCardCount && validCreationCount(previousCount, productKind)) setCount(String(previousCount));
      return;
    }
    setPath(nextPath);
    if (!validCreationCount(count, productKind)) setCount(String(getPresentationPath(nextPath).defaultSlideCount));
  };
  useEffect(() => {
    if (ownActive) setCount(current => String(current) === String(ownScript.count) ? current : String(ownScript.count));
  }, [ownActive, ownScript]);
  useEffect(() => {
    if (hadOwnScript.current && !ownScript && ownScriptMode) dropOwnScript();
    hadOwnScript.current = !!ownScript;
  }, [ownScript, ownScriptMode]);
  useEffect(() => {
    if (!explicitCardCount || isPresentation) return;
    setCount(current => String(current) === String(explicitCardCount) ? current : String(explicitCardCount));
  }, [explicitCardCount, isPresentation]);
  const go = next => {
    if (busy || pending) return;
    // Sair do passo 7 com o roteiro esperando fecha o editor: a volta passa por
    // "Revisar o roteiro", que confere se alguma escolha mudou.
    if (planAwaiting && next !== 6) setPlanEditorClosed(true);
    setError(''); setNotice(''); setReturnStep(null); setStep(next); setFurthest(v => Math.max(v, next));
  };
  const chooseProduct = next => {
    if (next === productKind) return;
    setProductKind(next); setFormatId(next === 'apresentacao' ? 'apresentacao' : 'carrossel'); setVisualTouched(false);
    setBrand(current => applyCreationVisualChoice(current, identityVisualBase.current));
    setVisualPreset('auto'); setBrandVisualOverrides({ ...identityBaseOverrides.current });
    setIdentityVisualEdited(Object.keys(identityBaseOverrides.current).length > 0);
    if (!countEdited) setCount(next === 'apresentacao' ? String(getPresentationPath(path).defaultSlideCount) : '6');
  };
  const resetIdentity = () => {
    const next = neutralCreationIdentity(defaultBrand);
    setBrandId(next.brandId); setBrand(next.brand); setStyleKit(next.styleKit);
    identityVisualBase.current = captureCreationVisualIdentity(next.brand); identityBaseOverrides.current = {};
    setVisualPreset('auto'); setIdentityVisualEdited(false); setBrandVisualOverrides({});
  };
  const chooseBrand = id => {
    asyncVersion.current++;
    const profile = brandRoster.find(b => b.id === id);
    const cloned = profile ? cloneCreationBrand(profile) : neutralCreationIdentity(defaultBrand);
    setBrandId(id); setBrand(cloned.brand); setStyleKit(cloned.styleKit);
    identityVisualBase.current = captureCreationVisualIdentity(cloned.brand); identityBaseOverrides.current = {};
    setVisualPreset('auto'); setIdentityVisualEdited(false); setBrandVisualOverrides({});
  };
  const chooseIdentityPath = next => {
    if (pending || next === identityPath) return;
    setIdentityPath(next); setIdentityAdjustmentsOpen(false); setError('');
    if (next === 'moont') resetIdentity();
    else if (next === 'saved') {
      const profile = brandRoster.find(b => b.id === activeBrandId) || brandRoster[0];
      chooseBrand(profile?.id || '__local__');
    } else setBrandId('__local__');
  };
  const chooseVisualPreset = (id, colorSource = brandColorSource) => {
    setVisualTouched(true);
    const chosen = presets.find(p => p.id === id);
    // "Cores da marca": o estilo entra sem destaque, fontes e logo; esses ficam os da marca.
    const keepsBrand = chosen && !chosen.isFree && colorSource !== 'style' && (identityPath !== 'moont' || identityVisualEdited);
    const preset = keepsBrand ? { ...chosen, brand: withoutBrandIdentity(chosen.brand) } : chosen;
    setVisualPreset(id === 'auto' ? 'auto' : chosen?.id || null);
    setBrand(current => applyCreationVisualChoice(current, identityVisualBase.current, preset));
    // Livre: a paleta e as fontes vêm do roteiro (deckDesign); as cores padrão do
    // cartão não são escolha da pessoa e não sobrepõem a proposta.
    setBrandVisualOverrides({ ...identityBaseOverrides.current, ...(preset && !preset.isFree ? sanitizeCustomVisualPresetBrand(preset.brand) : {}) });
    setIdentityVisualEdited(!preset && Object.keys(identityBaseOverrides.current).length > 0);
  };
  const chooseColorSource = source => {
    if (source === brandColorSource) return;
    setBrandColorSource(source);
    if (visualPreset && visualPreset !== 'auto') chooseVisualPreset(visualPreset, source);
  };
  const editIdentityVisual = patch => {
    const next = { ...brand, ...patch };
    const tokens = sanitizeCustomVisualPresetBrand(patch);
    setBrand(next); setIdentityVisualEdited(true);
    setBrandVisualOverrides(current => ({ ...current, ...tokens }));
    if (!visualPreset || visualPreset === 'auto') {
      identityVisualBase.current = captureCreationVisualIdentity(next);
      identityBaseOverrides.current = { ...identityBaseOverrides.current, ...tokens };
    } else if (!visualTouched) {
      // Teste real 03/12: o Livre já vem marcado (27/11) e a edição feita no
      // passo Marca era tratada como ajuste do preset; ao clicar um estilo na
      // etapa Visual, a cor de fundo e as fontes escolhidas sumiam. Sem escolha
      // da pessoa na etapa Visual, a edição é da identidade: só os campos
      // editados entram na base, sem levar junto as cores do preset marcado.
      identityVisualBase.current = { ...identityVisualBase.current, ...captureCreationVisualIdentity({ ...tokens, customTitleFont:next.customTitleFont, customBodyFont:next.customBodyFont }) };
      identityBaseOverrides.current = { ...identityBaseOverrides.current, ...tokens };
    }
  };
  const changeCount = value => { setCount(String(value)); setCountEdited(true); };
  const runUpload = async work => {
    if (pendingRef.current || busyRef.current) return;
    pendingRef.current = true; setPending(true); setError('');
    const version = ++asyncVersion.current;
    try { await work(() => alive.current && version === asyncVersion.current); }
    catch (e) { if (alive.current && version === asyncVersion.current) setError(e.message || 'Não foi possível importar o arquivo.'); }
    finally { pendingRef.current = false; if (alive.current) setPending(false); }
  };
  const importText = event => {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    void runUpload(async current => {
      const text = await readCreationTextFile(file);
      if (!current()) return;
      const joined = [material.content, text].filter(Boolean).join('\n\n');
      if (joined.length > materialLimits.content) {
        setNotice(`O texto ultrapassou o limite deste ${isPresentation ? 'projeto' : 'carrossel'}. Mantivemos os primeiros ${materialLimits.content.toLocaleString('pt-BR')} caracteres; revise o recorte antes de gerar.`);
      }
      setMaterial(old => ({ ...old, content:[old.content, text].filter(Boolean).join('\n\n').slice(0, materialLimits.content) }));
      setImportedNames(old => [...old, file.name]);
    });
  };
  const updateMaterial = (field, value) => {
    const limit = materialLimits[field];
    const raw = String(value || '');
    if (raw.length > limit) {
      const label = field === 'content' ? 'Texto de apoio' : field === 'sources' ? 'Links e fontes' : 'Instruções adicionais';
      setNotice(`${label}: o limite usado pela geração é ${limit.toLocaleString('pt-BR')} caracteres. O excedente não foi incluído.`);
    }
    setMaterial(old => ({ ...old, [field]:raw.slice(0, limit) }));
  };
  const updateTopic = value => {
    const raw = String(value || '');
    // Roteiro colado no tema (defeitos 09/12, item 7): com 2 blocos ou mais,
    // vai inteiro para o Texto de apoio em vez de ser cortado em 1.500 caracteres.
    const pasted = ownScriptTopicPaste(raw, material.content, { topicLimit: GENERATION_TOPIC_MAX_CHARS, contentLimit: materialLimits.content });
    if (pasted.moved) {
      setNotice(pasted.truncated
        ? `O roteiro foi para o Texto de apoio, que guarda até ${materialLimits.content.toLocaleString('pt-BR')} caracteres; revise o fim antes de gerar.`
        : 'O roteiro era longo para este campo e foi inteiro para o Texto de apoio.');
      setMaterial(old => ({ ...old, content: pasted.content }));
      setTopic(pasted.topic);
      return;
    }
    if (raw.length > GENERATION_TOPIC_MAX_CHARS) {
      setNotice(`Ideia principal: o limite usado pela geração é ${GENERATION_TOPIC_MAX_CHARS.toLocaleString('pt-BR')} caracteres. O excedente não foi incluído.`);
    }
    setTopic(raw.slice(0, GENERATION_TOPIC_MAX_CHARS));
  };
  const importLogo = event => {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    void runUpload(async current => {
      const stored = await storeSlideLogo(file);
      const logo = projectLogoFromStored(stored, file.name);
      if (stored.logoImage?.startsWith('blob:')) URL.revokeObjectURL(stored.logoImage);
      if (current()) { setStyleKit(old => ({ ...old, logo, logoOnGenerate:true })); setIdentityPath(path => path === 'moont' ? 'custom' : path); }
    });
  };
  const importRefs = event => {
    const files = Array.from(event.target.files || []); event.target.value = ''; if (!files.length) return;
    void runUpload(async current => {
      if (files.length + styleKit.refImages.length > MAX_REF_IMAGES) throw new Error(`Escolha até ${MAX_REF_IMAGES - styleKit.refImages.length} novas referências. O projeto comporta ${MAX_REF_IMAGES} imagens de referência.`);
      for (const file of files) {
        if (!file.type.startsWith('image/')) throw new Error('Escolha apenas arquivos de imagem.');
        const ref = await storeProjectReference(file);
        if (!current()) return;
        setStyleKit(old => ({ ...old, refImages:[...old.refImages, ref] }));
        setIdentityPath(path => path === 'moont' ? 'custom' : path);
      }
    });
  };
  // O que o projeto recebe ao criar: identidade, material e escolhas da geração.
  const creationDraft = () => {
    const quickModes = { erro_comum:'editorial', tendencia:'editorial', decodificacao:'deep', comportamento:'storytelling' };
    const resolvedTopic = topic.trim() || CREATION_FALLBACK_TOPIC;
    // O rascunho nasce com a mesma identidade que será usada no resultado.
    const creationBrand = visualSelection.automatic && !visualSelection.preserveBrandIdentity
      ? applyVisualPreset(brand, visualSelection.presetId, presets) : brand;
    const draft = {
        name:name.trim(), productKind, formatId, brandId, brand:JSON.parse(JSON.stringify(creationBrand)), styleKit:JSON.parse(JSON.stringify(styleKit)), material:creationMaterialForSubmission(material, productKind),
        generation:{ topic:resolvedTopic, count:Number(count), niche:brand.niche || '', tone:generationToneOrDefault(brand.defaultTone), audience:brand.defaultAudience || '', imgMode:'dalle', imgParams:{ ...params }, mode:isPresentation ? 'editorial' : isSpecial ? (quickModes[quickTemplateIdFromPreset(narrative)] || 'editorial') : narrative, creativePreset:isPresentation ? 'apresentacao' : isSpecial ? narrative : 'livre', contentObjective:isPresentation ? 'auto' : objective, presentationPath:isPresentation ? path : undefined, slideTextDensity:density, cardVisualStyle:isPresentation ? 'full' : cardStyle, planFirst, visualPreset:visualSelection.presetId, preserveBrandIdentity:visualSelection.preserveBrandIdentity || identityVisualEdited, keepBrandIdentity:visualSelection.keepBrandIdentity, ...(visualSelection.brandColorSource ? { brandColorSource:visualSelection.brandColorSource } : {}), brandVisualOverrides:{ ...brandVisualOverrides }, fetchImagesNow:hasOpenAI && wantImages, ...(isPresentation && hasOpenAI && wantImages ? { imageDensity } : {}), ...(!isPresentation && hasOpenAI && wantImages ? { carouselImageDensity } : {}) },
    };
    // Roteiro próprio: gera direto, sem a pausa de revisão do roteiro.
    return ownActive ? { ...draft, generation: { ...ownScriptGeneration(draft.generation, ownScript, productKind), planFirst: false } } : draft;
  };
  // Escolhas com que o roteiro em revisão foi feito (ou atualizado). "Revisar o
  // roteiro" sem nenhuma escolha nova reabre o editor na hora, sem passar pela criação.
  const reviewedDraftRef = useRef(null);
  const resumeDraftPending = useRef(!!resume);
  useEffect(() => {
    if (!resumeDraftPending.current) return;
    resumeDraftPending.current = false;
    try { reviewedDraftRef.current = JSON.stringify(creationDraft()); } catch { /* material acima do limite: a criação avisa */ }
  });
  const reviewPlan = () => {
    if (busyRef.current || pendingRef.current) return;
    let current = null;
    try { current = JSON.stringify(creationDraft()); } catch { /* material acima do limite: a criação avisa */ }
    if (current && current === reviewedDraftRef.current) { setError(''); setNotice(''); setPlanEditorClosed(false); return; }
    void create();
  };
  const create = async () => {
    if (busyRef.current || pendingRef.current) return;
    if (hasMaterialOverage) {
      setError(materialOverageMessage);
      setStep(2);
      setFurthest(v => Math.max(v, 2));
      return;
    }
    if (!hasTextAI) { setError('Configure o acesso à IA para gerar este projeto. Suas escolhas continuam aqui.'); return; }
    if (!name.trim() || !sourceReady || !countValid || (brandId === '__new__' && !brand.name?.trim())) { setError('Revise o nome, o conteúdo e a quantidade antes de gerar.'); return; }
    busyRef.current = true; setBusy(true); setGenerationStartedAt(Date.now()); setError(''); setNotice(''); lastGenerationStageRef.current = '';
    try {
      const draft = creationDraft();
      const result = await onCreate(draft);
      // Teste real 03/12: outra geração em curso não é "geração interrompida"; nada começou.
      if (result?.busy && alive.current) setNotice(result.message);
      else if (result?.cancelled && alive.current) setNotice('Geração interrompida. Suas escolhas foram mantidas. Você pode tentar novamente ou abrir o rascunho disponível.');
      // Roteiro pronto (novo ou mantido): volta ao editor, mesmo depois de "Voltar às escolhas".
      if (result?.planReady && alive.current) {
        setPlanEditorClosed(false);
        // As escolhas enviadas passam a ser as do roteiro, salvo quando a pessoa preferiu manter o anterior.
        if (!result.choicesIgnored) reviewedDraftRef.current = JSON.stringify(draft);
      }
    } catch (e) { if (alive.current) setError(e.message || 'Não foi possível gerar. Suas escolhas continuam aqui para tentar novamente.'); }
    finally { busyRef.current = false; if (alive.current) setBusy(false); }
  };
  const choosePlanFirst = value => {
    if (isPresentation) { setPlanFirstChoice(value); writePlanFirst(value); }
    else { setCarouselPlanFirstChoice(value); writeCarouselPlanFirst(value); }
  };
  const chooseImageDensity = value => { setImageDensity(value); writeImageDensity(value); };
  const chooseCarouselImageDensity = value => { setCarouselImageDensity(value); writeCarouselImageDensity(value); };
  // Escrever a partir do roteiro revisado mostra o mesmo acompanhamento da geração.
  const writePlan = async () => {
    if (busyRef.current || pendingRef.current || typeof onWritePlan !== 'function') return;
    busyRef.current = true; setBusy(true); setGenerationStartedAt(Date.now()); setError(''); setNotice(''); lastGenerationStageRef.current = '';
    try {
      const result = await onWritePlan();
      if (result?.busy && alive.current) setNotice(result.message);
      else if (result?.cancelled && alive.current) setNotice('Geração interrompida. Suas escolhas foram mantidas. Você pode tentar novamente ou abrir o rascunho disponível.');
    } catch (e) { if (alive.current) setError(e.message || 'Não foi possível gerar. Suas escolhas continuam aqui para tentar novamente.'); }
    finally { busyRef.current = false; if (alive.current) setBusy(false); }
  };
  const createBlank = async () => {
    if (busyRef.current || pendingRef.current || typeof onCreateBlank !== 'function') return;
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    try {
      await onCreateBlank({
        name:name.trim(),
        productKind,
        formatId:productKind === 'apresentacao' ? 'apresentacao' : 'carrossel',
      });
    } catch (e) {
      if (alive.current) setError(e.message || 'Não foi possível abrir o projeto vazio. Tente novamente.');
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const reviewRow = (label, value, target) => <div key={label}><dt>{label}</dt><dd>{value}</dd><button type="button" disabled={busy || pending} onClick={() => go(target)} aria-label={`Alterar ${label.toLowerCase()}`}>Alterar</button></div>;
  const hasLogo = !!(styleKit.logo || brand.logoImageId || brand.logo);
  const logoAndReferences = <div className="vc-create-uploads">
    <UploadTile title="Logo da marca" hint="PNG com fundo transparente. Opcional." icon={Upload}
      action={hasLogo ? 'Trocar logo' : 'Enviar logo'} done={hasLogo} ariaLabel="Enviar logo da marca"
      accept="image/png,image/jpeg,image/webp" disabled={pending} onChange={importLogo}>
      {hasLogo && <em>{styleKit.logo?.name || 'Logo da marca salva será usada.'}</em>}
      <label className="vc-create-upload-check"><input type="checkbox" checked={styleKit.logoOnGenerate !== false} onChange={e => setStyleKit(k => ({ ...k, logoOnGenerate:e.target.checked }))}/> Incluir a logo nos novos {item}</label>
    </UploadTile>
    <UploadTile title="Referências visuais" hint={`Até ${MAX_REF_IMAGES} imagens para orientar cores, luz e estilo. Opcional.`} icon={ImagePlus}
      action={styleKit.refImages.length ? 'Adicionar mais' : 'Enviar referências'} done={styleKit.refImages.length > 0}
      ariaLabel="Adicionar referências visuais" accept="image/*" multiple
      disabled={pending || styleKit.refImages.length >= MAX_REF_IMAGES} onChange={importRefs}>
      {styleKit.refImages.length > 0 && <ul className="vc-create-files">{styleKit.refImages.map(ref => <li key={ref.id || ref.imageId}><span>{ref.name}</span><button type="button" disabled={pending} aria-label={`Remover referência ${ref.name}`} onClick={() => setStyleKit(k => ({ ...k, refImages:k.refImages.filter(r => r !== ref) }))}><X size={12}/></button></li>)}</ul>}
    </UploadTile>
  </div>;
  const identityEditor = <div className="vc-create-stack">
    <Field label={brandId === '__new__' ? 'Nome da nova marca' : 'Nome da marca no projeto'} hint={brandId === '__new__' ? 'Dê um nome para salvar esta marca. Se não quiser salvar, escolha Somente neste projeto.' : 'Opcional. Pode ficar vazio.'}><input className="vc-input" value={brand.name || ''} onChange={e => setBrand(b => ({ ...b, name:e.target.value }))} maxLength={80} placeholder="Ex.: Clínica Janine Araújo"/></Field>
    <div className="vc-create-grid"><Field label="Para quem é o conteúdo?" hint="Opcional."><input className="vc-input" value={brand.defaultAudience || ''} onChange={e => setBrand(b => ({ ...b, defaultAudience:e.target.value }))} placeholder="Ex.: profissionais de saúde"/></Field><Field label="Como a marca deve falar?" hint="Opcional. O tom salvo é reutilizado quando disponível."><input className="vc-input" value={brand.defaultTone || ''} onChange={e => setBrand(b => ({ ...b, defaultTone:e.target.value, brandTone:null }))} placeholder="Ex.: acolhedora, clara e profissional"/></Field></div>
    <Field label="O que o Moont precisa saber sobre a marca?" hint="Opcional. Produto, diferencial, público e cuidados com a comunicação."><textarea className="vc-input" rows={4} value={styleKit.contextMd} maxLength={CONTEXT_MD_MAX} onChange={e => setStyleKit(k => ({ ...k, contextMd:e.target.value }))}/></Field>
    <details className="vc-create-details"><summary>Cores e fontes — opcional</summary>{freeIdentityNotice && <p className="vc-create-note" role="note" data-vc-free-identity-notice>{freeIdentityNotice}</p>}{visualPreset && visualPreset !== 'auto' && visualTouched && <p className="vc-create-note">Estes ajustes personalizam o preset neste projeto. Ao voltar para a identidade configurada ou trocar o tipo de projeto, as cores e fontes da identidade serão restauradas.</p>}<div className="vc-create-stack"><div className="vc-create-colors">{[{ key:'bg',label:'Cor de fundo' },{ key:'titleColor',label:'Cor dos títulos' },{ key:'textColor',label:'Cor do texto' },{ key:'accent',label:'Cor de destaque' }].map(field => <Field key={field.key} label={field.label}><input type="color" aria-label={field.label} value={/^#[0-9a-f]{6}$/i.test(brand[field.key] || '') ? brand[field.key] : '#000000'} onChange={e => editIdentityVisual(field.key === 'textColor' ? { textColor:e.target.value, subtitleColor:e.target.value } : { [field.key]:e.target.value })}/></Field>)}</div><div className="vc-create-grid"><Field label="Fonte dos títulos"><select className="vc-input" value={brand.titleFont || TITLE_FONTS[0].val} onChange={e => editIdentityVisual({ titleFont:e.target.value, customTitleFont:null })}>{!TITLE_FONTS.some(f => f.val === brand.titleFont) && brand.titleFont && <option value={brand.titleFont}>Fonte da identidade salva</option>}{TITLE_FONTS.map(f => <option key={f.val} value={f.val}>{f.name}</option>)}</select></Field><Field label="Fonte do texto"><select className="vc-input" value={brand.bodyFont || BODY_FONTS[0].val} onChange={e => editIdentityVisual({ bodyFont:e.target.value, customBodyFont:null })}>{!BODY_FONTS.some(f => f.val === brand.bodyFont) && brand.bodyFont && <option value={brand.bodyFont}>Fonte da identidade salva</option>}{BODY_FONTS.map(f => <option key={f.val} value={f.val}>{f.name}</option>)}</select></Field></div></div></details>
    {logoAndReferences}
  </div>;
  return <section className="vc-create-flow" aria-label="Criar novo projeto">
    <header className="vc-create-header"><BrandLogo height={27}/><button type="button" className="vc-btn vc-btn-ghost" disabled={busy} onClick={onCancel}><X size={15} aria-hidden/> Sair da criação</button></header>
    <nav className="vc-create-progress" aria-label="Etapas da criação" hidden={freePlan} style={freePlan ? { display:'none' } : undefined}>{CREATION_STEPS.map((label, i) => <button type="button" key={label} aria-label={`${i + 1}. ${label}`} aria-current={step === i ? 'step' : undefined} disabled={i > furthest || busy || pending} onClick={() => go(i)}><span className="vc-create-step-number" aria-hidden>{i + 1}</span><span className="vc-create-step-label" aria-hidden>. {label}</span></button>)}</nav>
    <main className="vc-create-main" ref={mainRef} tabIndex={-1} aria-labelledby="vc-create-title">
      <p className="vc-create-kicker">{freePlan ? 'Plano grátis · criação manual' : `Passo ${step + 1} de ${CREATION_STEPS.length} · ${CREATION_STEPS[step]}`}</p><h1 id="vc-create-title">{generating ? 'Criando seu projeto.' : step === 4 ? `Quantos ${item} vamos criar?` : TITLE[step]}</h1><p className="vc-create-intro">{generating ? (ownActive ? `Você pode acompanhar os ${item} enquanto o Moont diagrama o seu texto.` : 'Você pode acompanhar os textos enquanto o Moont revisa a sequência.') : showPlanEditor ? `O roteiro está pronto. Confira a sequência antes de o Moont escrever os ${item}.` : INTRO[step]}</p>
      {error && <div ref={errorRef} tabIndex={-1} role="alert" aria-live="assertive" className="vc-create-error vc-create-generation-error">
        <strong>{step === 6 ? 'Não foi possível concluir a geração.' : 'Revise esta etapa.'}</strong>
        {step === 6 && lastGenerationStageRef.current && <span className="vc-create-error-stage">{lastGenerationStageRef.current}</span>}
        <p>{error}</p>
        {step === 6 && <p>Suas escolhas continuam aqui. Você pode ajustar o material ou tentar novamente.</p>}
      </div>}
      {showPlanEditor && !busy && hasDraft && onOpenDraft && <div className="vc-create-details">
        <p>{isPresentation ? 'Parte da apresentação já foi escrita.' : 'Parte do carrossel já foi escrita.'} Você pode abrir o que ficou pronto ou escrever de novo a partir do roteiro.</p>
        <button type="button" className="vc-btn vc-btn-ghost" onClick={onOpenDraft}>Abrir rascunho no editor</button>
      </div>}
      {showPlanEditor && <PlanReviewEditor kind={isPresentation ? 'presentation' : 'carousel'} draft={planReview.draft} gaps={planReview.originalPlan?.gaps} busy={busy || pending} onChange={draft => onPlanReviewChange?.(draft)} onWrite={writePlan} onBack={() => setPlanEditorClosed(true)}/>}
      {!showPlanEditor && (generating || (step === 6 && (previewSlides.length > 0 || generationPlan))) && <GenerationPreview active={generating} startedAt={generationStartedAt} progress={progress} slides={previewSlides} phase={previewPhase} isPresentation={isPresentation} plan={generationPlan} completedCount={previewCompletedCount} totalCount={previewTotalCount}/>}
      <fieldset disabled={busy} className="vc-create-group vc-create-stack" style={generating || showPlanEditor ? { display:'none' } : undefined}>
      {step === 0 && <><div className="vc-create-grid" role="radiogroup" aria-label="Tipo de projeto"><Option label="Carrossel para redes" desc="Conteúdo em sequência para feed, quadrado ou Stories." selected={!isPresentation} onClick={() => chooseProduct('carrossel')}/><Option label="Apresentação" desc="Slides para uma reunião, proposta, aula, relatório ou pitch." selected={isPresentation} onClick={() => chooseProduct('apresentacao')}/></div><Field label="Nome do projeto" hint="Opcional no editor vazio. Se deixar em branco, o Moont cria um nome provisório."><input className="vc-input" value={name} maxLength={120} onChange={e => setName(e.target.value)} placeholder="Ex.: Campanha de lançamento — outubro" autoComplete="off"/></Field>{freePlan
        ? <div className="vc-create-editor-shortcut" data-vc-free-create><div><strong>No plano grátis você cria à mão.</strong><span>O projeto abre com um {isPresentation ? 'slide' : 'card'} vazio para você escrever, escolher o estilo e enviar suas fotos. Criar com IA faz parte dos planos pagos.</span></div>{onUpgrade && <button type="button" className="vc-btn vc-btn-ghost" disabled={pending || busy} onClick={() => onUpgrade('text')}>Ver planos com IA</button>}</div>
        : <div className="vc-create-editor-shortcut"><div><strong>Quer começar do zero?</strong><span>Abra agora um projeto com um único {isPresentation ? 'slide' : 'card'}, sem texto e sem imagem.</span></div><button type="button" className="vc-btn vc-btn-ghost" disabled={pending || busy || !onCreateBlank} onClick={createBlank}>Ir para o editor <ArrowRight size={14} aria-hidden/></button></div>}</>}
      {step === 1 && <>
        <div className="vc-create-grid vc-create-identity-paths" role="radiogroup" aria-label="Como começar a identidade">
          <Option label="Usar um preset salvo" desc="Reaproveite uma marca completa ou um padrão visual que você já criou." selected={identityPath === 'saved'} disabled={pending} onClick={() => chooseIdentityPath('saved')}/>
          <Option label="Personalizar agora" desc="Escolha só o que quiser: logo, referências, cores, fontes e tom de voz." selected={identityPath === 'custom'} disabled={pending} onClick={() => chooseIdentityPath('custom')}/>
          <Option label="Seguir com o padrão do Moont" desc="Comece com uma identidade neutra. Você pode personalizar depois." selected={identityPath === 'moont'} disabled={pending} onClick={() => chooseIdentityPath('moont')}/>
        </div>
        {identityPath === 'moont' && <p className="vc-create-note">Tudo pronto para continuar. Não é necessário enviar logo, cadastrar marca ou definir um tom de voz.</p>}
        {identityPath === 'saved' && <>
          <Field label="Marca deste projeto" hint="Reutiliza o que estiver salvo na marca: identidade, logo, referências, briefing e tom de voz. Trocar a marca reinicia os ajustes desta página."><select className="vc-input" value={brandId} disabled={pending} onChange={e => chooseBrand(e.target.value)}><option value="__local__">Sem marca salva</option>{brandRoster.map(b => <option key={b.id} value={b.id}>{b.name || 'Marca sem nome'}</option>)}</select></Field>
          <Field label="Padrão visual salvo" hint="Opcional. Reutiliza cores, fontes e composição dos cards. Logos, referências e tom de voz vêm da marca escolhida acima. Escolher Manter restaura as cores e fontes da identidade, sem os ajustes feitos sobre o preset."><select className="vc-input" value={customPresets.some(p => p.id === visualPreset) ? visualPreset : ''} onChange={e => chooseVisualPreset(e.target.value || null)}><option value="">Manter a identidade escolhida</option>{customPresets.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></Field>
          {!customPresets.length && <p className="vc-create-note">Você ainda não tem padrões visuais salvos para este formato. Pode usar uma marca ou explorar os estilos do Moont na etapa Visual.</p>}
          <div className="vc-create-identity-summary"><strong>{identityLabel}</strong><span>{identitySummary.logo} · {identitySummary.references} referências visuais{identitySummary.hasBrief ? ' · briefing incluído' : ''}</span><span>Tom de voz: {identitySummary.tone || 'sem orientação adicional'}.</span>{visualSelection.preset && <span>Padrão visual: {visualSummary}.</span>}<small>As alterações ficam apenas neste projeto. O preset salvo continua disponível como antes.</small></div>
          <details className="vc-create-details" open={identityAdjustmentsOpen} onToggle={e => setIdentityAdjustmentsOpen(e.currentTarget.open)}><summary>Ajustar para este projeto</summary>{identityEditor}</details>
        </>}
        {identityPath === 'custom' && <>
          <Field label="Marca deste projeto" hint="Não precisa cadastrar uma marca para continuar."><select className="vc-input" value={brandId === '__new__' ? '__new__' : '__local__'} disabled={pending} onChange={e => setBrandId(e.target.value)}><option value="__local__">Somente neste projeto</option><option value="__new__">Criar uma nova marca — opcional</option></select></Field>
          {identityEditor}
        </>}
      </>}
      {step === 2 && <>
        {hasMaterialOverage && <div role="alert" className="vc-create-error">{materialOverageMessage}</div>}
        <Field label="Sobre o que vamos criar?" hint={`${topic.length.toLocaleString('pt-BR')} de ${GENERATION_TOPIC_MAX_CHARS.toLocaleString('pt-BR')} caracteres. Diga o tema, a mensagem principal e o resultado que espera.`}><textarea className="vc-input" rows={4} value={topic} onChange={e => updateTopic(e.target.value)} placeholder={isPresentation ? 'Ex.: um pitch para explicar nosso negócio a investidores.' : 'Ex.: apresentar nossa campanha de Halloween e convidar o público a conhecer a oferta.'}/></Field>
        <Field label="Texto de apoio" hint={`${material.content.length.toLocaleString('pt-BR')} de ${materialLimits.content.toLocaleString('pt-BR')} caracteres usados pela geração.`}><textarea className="vc-input" rows={7} value={material.content} onChange={e => updateMaterial('content', e.target.value)}/></Field>
        {explicitCardCount > 0 && <p role="status" className="vc-create-note"><strong>Roteiro reconhecido: {explicitCardCount} cards.</strong> A quantidade e a ordem serão mantidas na geração.</p>}
        {ownScript && <OwnScriptNotice count={ownScript.count} unit={item} heading={isPresentation || explicitCardCount !== ownScript.count} active={ownScriptMode} onUse={useOwnScript} onDrop={() => dropOwnScript()}/>}
        {!ownScript && (ownScriptMode || ownScriptUnmarked) && <OwnScriptUnmarkedNotice chosen={ownScriptMode} carousel={!isPresentation}/>}
        <label className="vc-create-upload">Adicionar arquivo de texto (.txt ou .md)<input type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" aria-label="Importar texto de apoio" disabled={pending} onChange={importText}/><span className="vc-create-note">O texto é acrescentado ao apoio. Para PDF ou Word, cole o conteúdo no campo acima.</span>{importedNames.length > 0 && <span>{importedNames.join(' · ')}</span>}</label>
        <Field label="Links e fontes" hint={`${material.sources.length.toLocaleString('pt-BR')} de ${materialLimits.sources.toLocaleString('pt-BR')} caracteres. Cole referências que sustentam o conteúdo.`}><textarea className="vc-input" rows={3} value={material.sources} onChange={e => updateMaterial('sources', e.target.value)} placeholder="https://…"/></Field>
        <Field label="Instruções adicionais" hint={`${material.context.length.toLocaleString('pt-BR')} de ${materialLimits.context.toLocaleString('pt-BR')} caracteres. Idioma, palavras a evitar, informações obrigatórias ou convite final.`}><textarea className="vc-input" rows={3} value={material.context} onChange={e => updateMaterial('context', e.target.value)}/></Field>
      </>}
      {step === 3 && <>{isPresentation ? <><div className="vc-create-grid" role="radiogroup" aria-label="Objetivo da apresentação"><Option {...OWN_SCRIPT_OPTION} selected={ownScriptMode} onClick={useOwnScript}/>{PRESENTATION_PATHS.map(route => <Option key={route.id} label={PATH_LABELS[route.id] || route.label} desc={route.description} example={PATH_EXAMPLES[route.id]} selected={!ownScriptMode && path === route.id} onClick={() => { if (ownScriptMode) dropOwnScript(route.id); setPath(route.id); if (!countEdited) setCount(String(route.defaultSlideCount)); }}/>)}</div>{ownScriptMode && <OwnScriptGuide found={!!ownScript} onGoToContent={() => go(2)}/>}</> : <>
        <div className="vc-create-grid" role="radiogroup" aria-label="Roteiro próprio"><Option {...OWN_SCRIPT_CAROUSEL_OPTION} selected={ownScriptMode} onClick={useOwnScript}/></div>
        {ownScriptMode && <OwnScriptGuide carousel found={!!ownScript} onGoToContent={() => go(2)}/>}
        <div className="vc-create-grid" role="radiogroup" aria-label="Como contar sua ideia">{NARRATIVE_CHOICES.map(choice => <Option key={choice.id} {...choice} selected={!ownScriptMode && narrative === choice.id} onClick={() => { if (ownScriptMode) dropOwnScript(); setNarrative(choice.id); }}/>)}</div>
        <details className="vc-create-details" open={isSpecial || undefined}><summary>Outras estruturas prontas</summary><p className="vc-create-note">Escolher uma destas opções substitui a narrativa selecionada acima.</p><div className="vc-create-grid" role="radiogroup" aria-label="Estruturas prontas">{specialPacks.map(p => <Option key={p.id} label={PACK_LABELS[p.id] || p.label} desc={PACK_DESCS[p.id] || p.desc} selected={!ownScriptMode && narrative === p.id} onClick={() => { if (ownScriptMode) dropOwnScript(); setNarrative(p.id); }}/>)}</div></details>
        <details className="vc-create-details"><summary>Qual ação você quer incentivar? — opcional</summary><Field label="Objetivo do conteúdo"><select className="vc-input" value={objective} onChange={e => setObjective(e.target.value)}>{CONTENT_OBJECTIVES.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field><p className="vc-create-note">{CONTENT_OBJECTIVES.find(o => o.id === objective)?.desc}</p></details>
      </>}</>}
      {step === 4 && <>
        <div><label className="vc-create-field" htmlFor="creation-count">Quantidade de {item}</label><div className="vc-create-count" style={{ marginTop:12 }}><button type="button" aria-label={`Diminuir quantidade de ${item}`} disabled={countLocked || !countValid || Number(count) <= minCount} onClick={() => changeCount(Number(count) - 1)}>−</button><input id="creation-count" type="number" inputMode="numeric" min={minCount} max={24} step={1} value={count} disabled={countLocked} onChange={e => changeCount(e.target.value)} aria-invalid={!countValid}/><button type="button" aria-label={`Aumentar quantidade de ${item}`} disabled={countLocked || !countValid || Number(count) >= 24} onClick={() => changeCount(Number(count) + 1)}>+</button></div><div className="vc-create-shortcuts">{(isPresentation ? [8,10,12,16] : [5,6,8,10]).map(n => <button type="button" key={n} aria-pressed={Number(count) === n} disabled={countLocked} onClick={() => changeCount(n)}>{n}</button>)}</div>{ownActive ? <OwnScriptCountNote count={ownScript.count} carousel={!isPresentation}/> : explicitCardCount > 0 ? <p role="status" className="vc-create-note"><strong>Roteiro reconhecido: {explicitCardCount} cards.</strong> Para mudar a quantidade, adicione ou remova blocos “Card” no conteúdo.</p> : <p className="vc-create-note">Escolha de {minCount} a 24 {item}. A quantidade inclui a abertura e o encerramento.</p>}{!countValid && <p role="alert" className="vc-create-note">Digite um número inteiro de {minCount} a 24.</p>}</div>
        <fieldset className="vc-create-group"><legend>Formato do projeto</legend>{isPresentation ? <p className="vc-create-note">Apresentação horizontal 16:9 — pronta para tela e PDF.</p> : <div className="vc-create-grid" role="radiogroup" aria-label="Formato do projeto">{['carrossel','quadrado','stories'].map(id => <Option key={id} label={FORMAT_LABELS[id]} desc={id === 'carrossel' ? 'Vertical · 1080 × 1350' : id === 'quadrado' ? 'Quadrado · 1080 × 1080' : 'Vertical · 1080 × 1920'} selected={formatId === id} onClick={() => setFormatId(id)}/>)}</div>}</fieldset>
        <fieldset className="vc-create-group"><legend>Quanto texto por {isPresentation ? 'slide' : 'card'}?</legend><div className="vc-create-grid" role="radiogroup" aria-label="Quantidade de texto">{CREATION_DENSITIES.map(d => <Option key={d.id} {...d} selected={density === d.id} onClick={() => setDensity(d.id)}/>)}</div></fieldset>
      </>}
      {step === 5 && <>
        <div className="vc-create-grid" role="group" aria-label="Direção de design">
          <button type="button" className="vc-create-option" aria-pressed={visualPreset === 'auto'} onClick={() => chooseVisualPreset('auto')}><strong>Design recomendado pelo Moont</strong><span>{visualSelection.recommendedId ? presets.find(p => p.id === visualSelection.recommendedId)?.label : 'Estilo para esta narrativa'} · composição, hierarquia e tipografia pensadas para este conteúdo.</span><small>{(identityPath !== 'moont' || identityVisualEdited) && brandColorSource !== 'style' ? 'Preserva as cores, fontes e arquivos da sua identidade.' : 'Aplica a paleta e as fontes do estilo recomendado. Você pode trocar abaixo.'}</small></button>
          <button type="button" className="vc-create-option" aria-pressed={visualPreset === null} onClick={() => chooseVisualPreset(null)}><strong>Usar somente minha identidade</strong><span>Mantém as cores e fontes configuradas. A organização do conteúdo continua automática.</span></button>
        </div>
        <VisualStylePicker value={visualSelection.presetId} suggestedId={visualSelection.recommendedId} onChange={chooseVisualPreset} presets={recommendedPresets} title="Estilos para começar" aspectRatio={isPresentation ? '16 / 9' : '4 / 5'} allowGenerationOnly/>
        {visualSelection.brandColorSource && visualSelection.preset && !visualSelection.preset.isFree && <fieldset className="vc-create-group" data-vc-brand-color-source><legend>Cores</legend><div className="vc-create-grid" role="radiogroup" aria-label="Cores do projeto"><Option label="Cores da marca" desc="Destaque, fontes e logo da sua marca. O estilo traz o desenho." selected={visualSelection.brandColorSource === 'brand'} onClick={() => chooseColorSource('brand')}/><Option label="Cores do estilo" desc="Paleta e fontes do estilo escolhido." selected={visualSelection.brandColorSource === 'style'} onClick={() => chooseColorSource('style')}/></div></fieldset>}
        {freeIdentityNotice && <p className="vc-create-note" role="note" data-vc-free-identity-notice>{freeIdentityNotice}</p>}
        <details className="vc-create-details"><summary>Ver todos os estilos visuais{visualSelection.preset ? ` · ${selectedVisualLabel}` : ''}</summary><VisualStylePicker value={visualSelection.presetId} suggestedId={visualSelection.recommendedId} onChange={chooseVisualPreset} presets={presets} title={isPresentation ? 'Estilos para apresentação' : 'Estilos para redes'} aspectRatio={isPresentation ? '16 / 9' : '4 / 5'} allowGenerationOnly/></details>
        <fieldset className="vc-create-group"><legend>Como quer começar com as imagens?</legend><div className="vc-create-grid" role="radiogroup" aria-label="Imagens do projeto"><Option label="Gerar texto e imagens" featured desc={hasOpenAI ? 'Cria imagens junto com o conteúdo. Essa opção leva mais tempo.' : 'Configure o acesso à geração de imagens para usar esta opção.'} selected={wantImages && hasOpenAI} disabled={!hasOpenAI} onClick={() => { setImagesTouched(true); setWantImages(true); }}/><Option label="Criar o texto primeiro" desc="Organiza o conteúdo agora. Você pode enviar fotos ou gerar imagens no editor." selected={!wantImages || !hasOpenAI} onClick={() => { setImagesTouched(true); setWantImages(false); }}/></div>{!hasOpenAI && onOpenKeys && <button type="button" className="vc-btn vc-btn-ghost" onClick={onOpenKeys}>Configurar geração de imagens</button>}</fieldset>
        {isPresentation && wantImages && hasOpenAI && <fieldset className="vc-create-group"><legend>Quantas imagens?</legend><div className="vc-create-grid" role="radiogroup" aria-label="Quantidade de imagens"><Option label="Só onde ajudam" desc="O Moont escolhe os slides que pedem imagem. Gasta menos créditos." selected={imageDensity === 'auto'} onClick={() => chooseImageDensity('auto')}/><Option label="Na maioria dos slides" desc="Imagem em quase todos os slides, menos tabelas e gráficos. Gasta mais créditos, até 1 por slide." selected={imageDensity === 'most'} onClick={() => chooseImageDensity('most')}/></div></fieldset>}
        {!isPresentation && wantImages && hasOpenAI && <fieldset className="vc-create-group"><legend>Quantas imagens?</legend><div className="vc-create-grid" role="radiogroup" aria-label="Quantidade de imagens"><Option label="Em todos os cards" desc={`Cada card com cena ganha imagem. Até ${carouselImageBudget('all', costCount)} créditos.`} selected={carouselImageDensity === 'all'} onClick={() => chooseCarouselImageDensity('all')}/><Option label="Na maioria dos cards" desc={`Capa sempre com imagem; tabelas e dados ficam só com texto. Até ${carouselImageBudget('most', costCount)} créditos.`} selected={carouselImageDensity === 'most'} onClick={() => chooseCarouselImageDensity('most')}/><Option label="Só onde ajudam" desc={`Capa, fecho e cards de cena ou exemplo; listas e dados ficam só com texto. Até ${carouselImageBudget('auto', costCount)} créditos.`} selected={carouselImageDensity === 'auto'} onClick={() => chooseCarouselImageDensity('auto')}/></div></fieldset>}
        {wantImages && hasOpenAI && <details className="vc-create-details"><summary>Ajustar a direção das imagens — opcional</summary><ImgParamsPanel value={params} onChange={(key, value) => setParams(p => ({ ...p, [key]:value }))}/></details>}
        <Field label="Direção visual adicional" hint="Ex.: fotografia natural, fundo claro, poucas cores e títulos elegantes."><textarea className="vc-input" rows={3} maxLength={STYLE_PROMPT_MAX} value={styleKit.stylePrompt} onChange={e => setStyleKit(k => ({ ...k, stylePrompt:e.target.value }))}/></Field>
        {!isPresentation && <details className="vc-create-details"><summary>Organização da foto e do texto — opcional</summary><div className="vc-create-grid" role="radiogroup" aria-label="Composição dos cards">{[{ id:'full', label:'Imagem no fundo', desc:'Texto sobre a imagem.' },{ id:'inset_h_top', label:'Foto no topo', desc:'Texto abaixo da foto.' },{ id:'inset_h_middle', label:'Foto no meio', desc:'Título acima e apoio abaixo.' },{ id:'inset_h_bottom', label:'Foto embaixo', desc:'Texto acima da foto.' }].map(v => <Option key={v.id} {...v} selected={cardStyle === v.id} onClick={() => setCardStyle(v.id)}/>)}</div></details>}
        <fieldset className="vc-create-group"><legend>Logo e referências</legend>{logoAndReferences}</fieldset>
      </>}
      {step === 6 && <>
        {hasMaterialOverage && <div role="alert" className="vc-create-error">{materialOverageMessage}</div>}
        {explicitCardCount > 0 && <p role="status" className="vc-create-note"><strong>Roteiro reconhecido: {explicitCardCount} cards.</strong> Cada bloco será usado no card correspondente, na ordem informada.</p>}
        {planFirstAvailable && !planAwaiting && <fieldset className="vc-create-group"><legend>Como você quer criar?</legend><div className="vc-create-grid">
          <label className="vc-plan-choice"><input type="radio" name="vc-plan-first" checked={!planFirstPicked} onChange={() => choosePlanFirst(false)}/><span><strong>{isPresentation ? 'Gerar a apresentação completa' : 'Gerar o carrossel completo'}</strong><span>{wantImages && hasOpenAI ? 'Roteiro, texto e imagens de uma vez.' : 'Roteiro e texto de uma vez, sem gerar imagens.'} Você edita depois, no projeto.</span></span></label>
          <label className="vc-plan-choice"><input type="radio" name="vc-plan-first" checked={planFirstPicked} onChange={() => choosePlanFirst(true)}/><span><strong>Revisar o roteiro antes</strong><span>{isPresentation ? 'O Moont organiza a sequência e para. Você confere, ajusta e manda escrever.' : 'O Moont organiza a sequência dos cards e para. Você confere, ajusta e manda escrever.'}</span></span></label>
        </div></fieldset>}
        <dl className="vc-create-review">{reviewRow('Projeto', name, 0)}{reviewRow('Identidade', identityLabel, 1)}{reviewRow('Logo e referências', `${identitySummary.logo} · ${identitySummary.references} referências`, 1)}{reviewRow('Tom de voz', identitySummary.tone || 'Sem orientação adicional', 1)}{reviewRow('Tema', topic || 'Usar o material e o briefing fornecidos', 2)}{reviewRow('Material', `${material.content.length.toLocaleString('pt-BR')} caracteres de apoio${material.sources.trim() ? ' · fontes incluídas' : ''}${material.context.trim() ? ' · instruções incluídas' : ''}`, 2)}{reviewRow('Narrativa', ownActive ? OWN_SCRIPT_REVIEW_LABEL : selectedNarrative, 3)}{reviewRow('Quantidade', `${count} ${quantityUnit} · ${FORMAT_LABELS[formatId]}`, 4)}{reviewRow('Texto', CREATION_DENSITIES.find(d => d.id === density)?.label, 4)}{reviewRow('Visual', `${visualSummary}${identityVisualEdited ? ' · ajustado neste projeto' : ''}`, 5)}{reviewRow('Imagens', wantImages && hasOpenAI ? `Gerar texto e imagens · ${isPresentation ? IMAGE_DENSITY_LABELS[imageDensity] : CAROUSEL_IMAGE_DENSITY_LABELS[carouselImageDensity]}` : 'Criar o texto primeiro', 5)}</dl>
        {isPresentation && !ownActive && <PresentationStructureSummary presentationPath={path} count={count}/>}
        {!hasTextAI && <div className="vc-create-details"><p>Configure o acesso à IA para gerar. Suas escolhas ficam mantidas nesta tela.</p>{onOpenKeys && <button type="button" className="vc-btn vc-btn-ghost" onClick={onOpenKeys}>Configurar acesso à IA</button>}</div>}
        {planFirst && !planAwaiting
          ? <p className="vc-create-generation-cost">Agora o Moont faz só o roteiro. O texto e as imagens vêm depois que você aprovar.</p>
          : <p className="vc-create-generation-cost"><strong>Antes de gerar:</strong> tempo estimado de {estimatedMinutes} · {imageConsumption}.</p>}
        {!(planFirst && !planAwaiting) && imageShortfall && <p role="alert" className="vc-create-error" data-vc-image-shortfall>{imageShortfall}</p>}
        <p className="vc-create-note">{ownActive ? 'O Moont diagrama o seu texto na ordem dos blocos, sem reescrever. Depois, você pode editar cada detalhe no projeto.' : 'O Moont organiza a sequência e revisa o texto. Depois, você pode editar cada detalhe no projeto.'}</p>
        {!busy && hasDraft && onOpenDraft && <button type="button" className="vc-btn vc-btn-ghost" onClick={onOpenDraft}>Abrir rascunho no editor</button>}
      </>}
      </fieldset>
      {pending && <p role="status" className="vc-create-note" style={{ marginTop:18 }}>Importando arquivo…</p>}
      {notice && <p role="status" className="vc-create-note" style={{ marginTop:24 }}>{notice}</p>}
    </main>
    <footer className="vc-create-footer"><button type="button" className="vc-btn vc-btn-ghost" disabled={pending || (busy && !onCancelGeneration)} onClick={busy ? onCancelGeneration : showPlanEditor ? () => setPlanEditorClosed(true) : step > 0 ? () => go(step - 1) : onCancel}><ArrowLeft size={15} aria-hidden/>{busy ? 'Cancelar geração' : step > 0 ? 'Voltar' : 'Cancelar'}</button><span className="vc-create-note">{freePlan ? 'Plano grátis · criação manual' : `${step + 1} de ${CREATION_STEPS.length}${showPlanEditor ? ` · ${planReview.draft.slides.length} ${item}` : step >= 4 && countValid ? ` · ${count} ${quantityUnit}` : ''}`}</span>{freePlan ? <button type="button" className="vc-create-primary" disabled={pending || busy || !onCreateBlank} onClick={createBlank}>Criar e abrir o editor <ArrowRight size={14} aria-hidden/></button> : step < 6 ? <button type="button" className="vc-create-primary" disabled={!canContinue || pending || busy} onClick={() => go(returnStep != null && returnStep > step ? returnStep : step + 1)}>Continuar <ArrowRight size={14} aria-hidden/></button> : showPlanEditor ? <button type="button" className="vc-create-primary" disabled={busy || pending || planReviewIncompleteSlide(planReview.draft) >= 0} onClick={writePlan}><Sparkles size={15} aria-hidden/> {isPresentation ? 'Escrever a apresentação' : 'Escrever o carrossel'} <span style={{ whiteSpace:'nowrap' }}>{`(${planReview.draft.slides.length} ${item})`}</span></button> : planAwaiting && !busy ? <button type="button" className="vc-create-primary" disabled={pending} onClick={reviewPlan}><Sparkles size={15} aria-hidden/> Revisar o roteiro</button> : <button type="button" className="vc-create-primary" disabled={busy || pending || !countValid || !sourceReady || !hasTextAI || hasMaterialOverage} title={hasMaterialOverage ? 'Reduza o material na etapa Conteúdo antes de criar.' : undefined} onClick={create}>{busy ? <Loader2 size={15} aria-hidden/> : <Sparkles size={15} aria-hidden/>} {busy ? 'Gerando…' : planFirst ? `Criar roteiro de ${count} ${item}` : `Criar e gerar ${count} ${quantityUnit}`}</button>}</footer>
  </section>;
}
