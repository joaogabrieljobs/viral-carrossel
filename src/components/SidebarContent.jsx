import { ApprovalPanel } from './panels/ApprovalPanel.jsx';
import { SlideLogoPanel } from './panels/SlideLogoPanel.jsx';
import { LOGO_SIZE_MIN, LOGO_SIZE_MAX, LOGO_SIZE_DEFAULT, ownPhotoOverlay } from '../utils/slide-logo.js';
import { applyFormatEditToAll } from '../utils/format-view.js';
import { RemixPanel } from './panels/RemixPanel.jsx';
// Extraído de ViralCarrossel.jsx pelo extrator AST (scripts/extract-module.mjs).
import React, { useState, useLayoutEffect, useRef, useCallback } from 'react';
import { Sparkles, Search, Download, Trash2, Copy, Palette, Layout, Crop, Wand2, Loader2, Bookmark, Move, Video, TrendingUp, RefreshCw, X, Upload, Link as LinkIcon, FileText, Type, BookOpen, Image as ImageIcon, ArrowUp, ArrowDown, Zap, Highlighter, ChevronRight, ChevronDown, Check, Instagram, Home, Layers, SlidersHorizontal, FolderPlus } from 'lucide-react';
import { extractDominantColor } from '../utils/color-extraction.js';
import { footerPillColors } from '../utils/card-chrome.js';
import { saveHookToLibrary } from '../utils/hooks-library.js';
import VisualStylePicker from './VisualStylePicker.jsx';
import { VISUAL_PRESETS } from '../styles/visual-presets.jsx';
import { hydrateBrandTextColors, effectiveTitleFontFamily, resolveSlideBrandBg } from '../utils/brand-helpers.js';
import { SectionLabel as S } from './ui/SectionLabel.jsx';
import { PALETTES, TITLE_FONTS } from '../utils/design-data.js';
import { clampTitleWeight } from '../utils/slide-design-system.js';
import { normalizeMaterialField, materialHasUserInput } from '../utils/generation-prompts.js';
import { effectiveBodyFontFamily, LAYOUTS, normalizePhotoRegion, normalizeSlideImgMode, slideStoredPresentationCssFilter, vcHandleAvatarImgStyle } from './card/SlideCardInner.jsx';
import { DEFAULT_PRESENTATION_IMG_ADJUST, presentationAdjustIsNeutral, presentationImgAdjustEquivalent } from './card/FullscreenViewer.jsx';
import { PerSlideImageRefBlock } from './panels/PerSlideImageRefBlock.jsx';
import { ProjectStyleKitPanel } from './panels/ProjectStyleKitPanel.jsx';
import { NarrativaStudioPanels, BTN_CAPS } from './panels/NarrativaStudioPanels.jsx';
import { CriarRapidoHome, PostGenerateActions } from './panels/CriarRapidoHome.jsx';
import { QuickAdjustmentsPanel } from './panels/QuickAdjustmentsPanel.jsx';
import { SignatureTextFields } from './panels/SignatureTextFields.jsx';
import { readStyleScope, writeStyleScope } from '../utils/style-scope-memory.js';
import { ImportTextModal } from './panels/ImportTextModal.jsx';
import { TeamSharePanel } from './panels/TeamSharePanel.jsx';
import { BrandWorkspacePanel } from './panels/BrandWorkspacePanel.jsx';
import { ElementsPanel } from './panels/ElementsPanel.jsx';
import { TextAreaPanel } from './panels/TextAreaPanel.jsx';
import { applyTextFontToAllCards } from '../utils/card-text-fonts.js';
import { CardTextFontPanel } from './panels/CardTextFontPanel.jsx';
import { resolvePresetChromeDetalhado, textoParaEdicao } from '../utils/preset-tokens.js';
import { addOverlayToSlide, removeOverlayFromSlide, overlayMoveKey, parseOverlayMoveKey } from '../utils/card-overlays.js';
import { projectsForBrand, projectsForPanel } from '../utils/brand-context.js';
import { projectHasCarouselContent } from '../utils/context-status.js';
import { trackEvent, lsGet } from '../utils/telemetry.js';
import { appModeLabel } from '../utils/ui-depth-labels.js';
import { SK, lsSet } from '../utils/storage.js';
import { OrganizeForPublish } from './panels/OrganizeForPublish.jsx';
import { ObjectiveTemplateChips } from './panels/ObjectiveTemplateChips.jsx';
import { ExportMoreFormats } from './panels/ExportMoreFormats.jsx';
import { RefineBtn } from './ui/editor-chrome.jsx';
import SlideChatPanel from './panels/SlideChatPanel.jsx';
import { SLIDE_CHAT_SHORTCUTS } from '../utils/slide-chat.js';
import { MOVABLE_ELEMENTS, hasElementOffset, resetElementOffsetsPatch, unlockGroupedElementsPatch } from '../utils/card-elements.js';
import { suggestVisualPresetForCreative } from '../utils/slide-design-system.js';
import { FontPairingPicker, FontPicker } from './ui/font-pickers.jsx';
import { LayoutMiniIcon, ImageFocalMiniIcon, PhotoRegionMiniIcon } from './ui/mini-icons.jsx';
import { MOONT_NARRATIVES, moontNarrative, moontProjectFormat } from '../config/moont-brand.js';
import { Slider, Toggle, ColorRow } from './ui/primitives.jsx';
import { brandMatchesPalette, BODY_FONTS } from '../utils/brand-visuals.js';
import { slideAutoAdjustPatch, slideHasPendingPhotoIntent } from '../utils/canvas-zones.js';
import { REMOVE_CANVAS_LAYOUT_LABEL, canvasLayoutScopeNotice } from '../utils/canvas-layout-copy.js';
import { normalizeDestaqueSpansForLen, remapDestaqueSpansOnEdit } from '../utils/text-spans.js';
import { DEFAULT_SLIDE_TEXT_INSET } from '../utils/canvas-layout.js';
import { guardarImagemDoSlide } from '../utils/image-store.js';
import { styleKitHasContent } from '../utils/style-kit.js';
import { slideImageGenerationState, slidesPendingImageGeneration } from '../utils/image-generation-readiness.js';
import { deckNeedsArt } from '../utils/deck-art.js';
import { creationMaterialLimits, creationMaterialOverages } from '../utils/create-project-flow.js';

function guessFontFileFormat(file) {
  const n = (file?.name || '').toLowerCase();
  if (n.endsWith('.woff2')) return 'woff2';
  if (n.endsWith('.woff')) return 'woff';
  if (n.endsWith('.ttf')) return 'truetype';
  if (n.endsWith('.otf')) return 'opentype';
  const t = (file?.type || '').toLowerCase();
  if (t.includes('woff2')) return 'woff2';
  if (t.includes('woff')) return 'woff';
  if (t.includes('ttf')) return 'truetype';
  if (t.includes('otf')) return 'opentype';
  return 'woff2';
}

/** Ponto de ancoragem da foto (background-position % por slide). — Mesmos ids que LAYOUTS (tl…br). */
const IMAGE_FOCAL_XY = {
  tl: [20, 24], tc: [50, 24], tr: [80, 24],
  ml: [20, 50], mc: [50, 50], mr: [80, 50],
  bl: [20, 76], bc: [50, 76], br: [80, 76],
};

/** Presets de «modo» da imagem (encaixe + zoom). */
const IMAGE_MODE_PRESETS = [
  { id: 'full', label: 'Preencher', sub: 'cobre a zona · sem barras', patch: { bgFit: 'cover', bgX: 50, bgY: 50, bgZoom: 100 } },
  { id: 'show_all', label: 'Mais quadrado', sub: 'foto toda visível · vãos com fundo da arte', patch: { bgFit: 'contain', bgX: 50, bgY: 50, bgZoom: 100 } },
  { id: 'vertical', label: 'Mais vertical', sub: 'recorte lateral', patch: { bgFit: 'cover', bgX: 50, bgY: 50, bgZoom: 132 } },
  { id: 'wide', label: 'Mais largo', sub: 'vê mais da cena', patch: { bgFit: 'cover', bgX: 50, bgY: 50, bgZoom: 86 } },
  { id: 'manual', label: 'Manual', sub: 'zoom % · tamanho livre', patch: { bgFit: 'custom' } },
];

function activeImageModePresetId(slide) {
  const fit = slide.bgFit ?? 'cover';
  const z = slide.bgZoom ?? 100;
  const x = slide.bgX ?? 50;
  const y = slide.bgY ?? 50;
  const nearCenter = Math.abs(x - 50) < 4 && Math.abs(y - 50) < 4;
  const zNear = (t) => Math.abs(z - t) < 3;
  if (fit === 'custom') return 'manual';
  if (fit === 'contain' && zNear(100) && nearCenter) return 'show_all';
  if (fit === 'cover' && zNear(100) && nearCenter) return 'full';
  if (fit === 'cover' && z >= 124) return 'vertical';
  if (fit === 'cover' && z <= 90) return 'wide';
  return null;
}

/** Qual célula da grelha 3×3 melhor corresponde a bgX/bgY (null se fora do molde). */
function activeImageFocalLayoutId(slide) {
  const x = slide.bgX ?? 50;
  const y = slide.bgY ?? 50;
  let best = null;
  let bestD = Infinity;
  for (const l of LAYOUTS) {
    const [px, py] = IMAGE_FOCAL_XY[l.id];
    const d = (x - px) ** 2 + (y - py) ** 2;
    if (d < bestD) { bestD = d; best = l.id; }
  }
  return bestD < 12 * 12 ? best : null;
}

const PHOTO_REGION_GRID = [
  { id: 'full', lab1: 'FUNDO', lab2: 'CHEIO' },
  { id: 'inset_h_top', lab1: 'FAIXA', lab2: 'TOPO' },
  { id: 'inset_h_middle', lab1: 'FAIXA', lab2: 'MEIO' },
  { id: 'inset_h_bottom', lab1: 'FAIXA', lab2: 'BASE' },
  { id: 'inset_h_narrow_mid', lab1: 'FAIXA', lab2: 'FINA' },
];

const BG_PATTERN_OPTIONS = [
  { id: 'none', label: 'Nenhum' },
  { id: 'grid', label: 'Grade (quadriculado)' },
  { id: 'dots', label: 'Bolinhas' },
  { id: 'hlines', label: 'Linhas horizontais' },
  { id: 'dlines', label: 'Linhas diagonais' },
  { id: 'diag_grid', label: 'Xadrez diagonal' },
];

/** Presets de filtro pré-configurados — atalho pra ajuste rápido na sidebar.
 *  Aplicados via `updateSlide({ presentationImgAdjust: PRESET[id] })`. */
const PRESENTATION_IMG_FILTER_PRESETS = [
  { id: 'neutro',    label: 'Neutro',    desc: 'Sem filtro', vals: { ...DEFAULT_PRESENTATION_IMG_ADJUST } },
  { id: 'editorial', label: 'Editorial', desc: 'Contraste +, cor sutil', vals: { exposure:0, brightness:-3, contrast:14, color:-6, blacks:6, tonalidade:0 } },
  { id: 'vintage',   label: 'Vintage',   desc: 'Quente + suave',           vals: { exposure:4, brightness:2, contrast:-6, color:10, blacks:-8, tonalidade:12 } },
  { id: 'bw',        label: 'P&B',       desc: 'Preto e branco contrastado', vals: { exposure:0, brightness:0, contrast:18, color:-50, blacks:8, tonalidade:0 } },
];

function unionDestaqueRangeIntoSpans(spansIn, selA, selB, len) {
  const lo = Math.max(0, Math.min(len, Math.min(selA, selB)));
  const hi = Math.max(0, Math.min(len, Math.max(selA, selB)));
  if (hi <= lo || !len) return normalizeDestaqueSpansForLen(spansIn, len);
  return normalizeDestaqueSpansForLen([...(spansIn || []), [lo, hi]], len);
}

// Fonte única das tabs do editor (sidebar desktop + bottom bar mobile).
// Criar rápido reúne a edição em Ajustes; os demais modos mantêm suas áreas.
const EDITOR_TABS = [
  { id:'home',      icon:Home,     label:'Início',      mode:'criador' },
  { id:'brand',     icon:Instagram,label:'Marca',     mode:'criador' },
  { id:'narrativa', icon:Wand2,    label:'Narrativa', mode:'criador' },
  { id:'visual',    icon:Palette,  label:'Visual',    mode:'criador' },
  { id:'imagem',    icon:ImageIcon,label:'Imagem',    mode:'criador' },
  { id:'texto',     icon:Type,     label:'Texto',     mode:'criador' },
  { id:'layout',    icon:Layout,   label:'Layout',    mode:'studio' },
];
const APP_MODE_RANK = { criador: 1, diretor: 2, studio: 3 };
const visibleEditorTabs = (appMode) =>
  !APP_MODE_RANK[appMode] || appMode === 'criador'
    ? [EDITOR_TABS[0], { id:'ajustes', icon:SlidersHorizontal, label:'Ajustes', mode:'criador' }]
    : EDITOR_TABS.filter((t) => APP_MODE_RANK[t.mode] <= APP_MODE_RANK[appMode]);

// O Studio tem sete áreas. Uma grelha fixa de três colunas deixava a última
// aba sozinha numa terceira linha. Dividimos cada linha nas mesmas 12 colunas:
// 7 abas viram 4 + 3, 6 viram 3 + 3 e 5 viram 3 + 2, sem células vazias.
function editorTabGridSpan(total, index) {
  const safeTotal = Math.max(1, Number(total) || 1);
  if (safeTotal <= 2) return `span ${12 / safeTotal}`;
  const firstRowCount = Math.ceil(safeTotal / 2);
  const rowCount = index < firstRowCount
    ? firstRowCount
    : Math.max(1, safeTotal - firstRowCount);
  return `span ${12 / rowCount}`;
}

const HOME_CREATION_TYPES = [
  { ...MOONT_NARRATIVES.carrossel, label: MOONT_NARRATIVES.carrossel.family, flow: 'Faça uma ideia circular', icon: Layers },
  { ...MOONT_NARRATIVES.apresentacao, label: MOONT_NARRATIVES.apresentacao.family, flow: 'Faça uma ideia avançar', icon: Layout },
];

const projectKindOf = (entry) => (
  entry?.doc?.productKind === 'apresentacao'
  || entry?.doc?.fmt === 'apresentacao'
  || entry?.doc?.creativePreset === 'apresentacao'
    ? 'apresentacao'
    : 'carrossel'
);

const storyboardThumbDimensions = (isPresentation) => (
  isPresentation ? { width: 64, height: 36 } : { width: 36, height: 44 }
);

function imageTargetMatches(current, expected) {
  return Boolean(
    current
    && expected
    && current.projectId === expected.projectId
    && current.slideId === expected.slideId,
  );
}

function UnlockGroupedElementsNotice({ onUnlock, itemLabel = 'card' }) {
  return (
    <div style={{
      display:'flex', flexDirection:'column', gap:8, padding:10,
      border:'1px solid var(--glass-border-strong)', borderRadius:10,
      background:'var(--bg-card)',
    }}>
      <p style={{ fontSize:11, color:'var(--text-secondary)', margin:0, lineHeight:1.5, fontFamily:'var(--font-ui)' }}>
        Este {itemLabel} ainda usa o movimento agrupado antigo. Separe para arrastar título, subtítulo, foto e texto final individualmente.
      </p>
      <button
        type="button"
        onClick={onUnlock}
        style={{
          width:'100%', minHeight:40, borderRadius:9999, cursor:'pointer',
          border:'1px solid var(--accent)', background:'var(--accent)', color:'var(--text-on-accent)',
          fontSize:12, fontWeight:600, fontFamily:'var(--font-ui)',
          display:'flex', alignItems:'center', justifyContent:'center', gap:7,
        }}
      >
        <Move size={14} aria-hidden /> Separar elementos deste {itemLabel}
      </button>
    </div>
  );
}

/** Entrada da galeria de modelos publicados (Visual e Ajustes rápidos). */
const TEMPLATE_ENTRY_BUTTON = { width: '100%', minHeight: 44, height: 'auto', padding: '8px 16px', whiteSpace: 'normal', lineHeight: 1.25, overflowWrap: 'anywhere', textAlign: 'center' };

function TemplateGalleryEntry({ onOpen }) {
  return (
    <div data-vc-template-gallery-entry style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--hairline)', display: 'grid', gap: 8 }}>
      <span className="vc-label-sm">Modelos da comunidade</span>
      {/* Um botão por linha: lado a lado, no painel estreito e na gaveta do
          celular, "Publicar como modelo" quebrava em três linhas e vazava. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
        <button type="button" className="vc-btn vc-btn-ghost" style={TEMPLATE_ENTRY_BUTTON} onClick={() => onOpen('gallery')}>Galeria de modelos</button>
        <button type="button" className="vc-btn vc-btn-ghost" style={TEMPLATE_ENTRY_BUTTON} onClick={() => onOpen('publish')}>Publicar como modelo</button>
      </div>
    </div>
  );
}

function SidebarContent({
  freePlan = false, onUpgrade = null, onOpenTemplateGallery = null,
  setHookLibrary,
  niche,
  slide, slides, activeIdx, brand, setBrand, updateSlide,
  onSaveBrandLogo = null,
  setSlides = null,
  editDoc = null,
  addSlide, deleteSlide, duplicateSlide, moveSlide, refineSlide, refining,
  // Editar por conversa (aba Texto, só apresentação).
  chatMessages = [], chatScope = 'slide', setChatScope = () => {}, sendSlideChat = null, undoSlideChat = () => {}, applyChatPending = () => {}, cancelChatPending = () => {},
  confirmChatRecompose = () => {}, cancelSlideChat = () => {}, chartsAvailable = false, chatBusy = false,
  handleCopyCaption, handleExportPackage,
  generateCaption, genCaption, caption, setCaption, setSetupOpen, setResearchOpen, fileInputRef,
  exportSlide, exportAll, exportPDF, exportPhotosOnly = () => {}, exporting, exportProgress, tab: requestedTab, setTab,
  openaiKey, hasOpenAI=false, hasTextAI=false, setKeysOpen,
  imageGenerationAvailability = null,
  setTemplatesOpen, setHookVarsOpen, refineAll, askPrompt, toast,
  material = { content:'', sources:'', context:'' }, setMaterial = () => {},
  styleKit = { stylePrompt: '', contextMd: '', refImages: [] }, setStyleKit = () => {},
  onQuickGenerate = null,
  quickPrompt = '', setQuickPrompt = () => {},
  quickNarrativeMode = 'none',
  generationScope = 'text',
  onGenerationScopeChange = () => {},
  onQuickNarrativeModeChange = () => {},
  genBusy = false,
  imgParams = { fidelity:50, creativity:50, irreverence:50, objectivity:50 },
  setImgParams = () => {},
  setBrandsOpen, brandRoster = [], activeBrandId,
  onSelectBrand = null,
  onSaveBrandContext = null,
  setLibraryOpen = () => {}, libraryCount = 0,
  library = [],
  activeDocId = null,
  onOpenProject = null,
  onNewProject = null,
  onDeleteProject = null,
  onGenerateProject = null,
  selectedCardElement = null,
  onSelectCardElement = () => {},
  onCreateText = null,
  onPickVideo = () => {}, onRemoveVideo = () => {},
  openRefImagePicker = () => {},
  removeSlideReference = () => {},
  renameSlideReference = () => {},
  slideImgGenBusy = {},
  generateSlideImageAt = () => {},
  creativePreset = 'livre',
  setCreativePreset = () => {},
  fmt = 'carrossel',
  applyTypographyToAllCards,
  applyBrandTypographyToAllSlides,
  setBrandTypography = setBrand,
  canRestoreStyleHierarchy = false,
  restoreStyleHierarchy = null,
  canvasEditMode = false, setCanvasEditMode = () => {},
  showPreviewAlignGrid = false, setShowPreviewAlignGrid = () => {},
  anyCanvasEnabled = false,
  anyCanvasSaved = false,
  removeCanvasLayout = () => {},
  patchCanvasZonesAt = () => {},
  openPhotoZoneImport = () => {},
  /** (slideIdx, File) — import directo sem .click() em input escondido */
  onImportPhotoAt = null,
  handleBatchPhotos = () => {},
  batchPhotoInputRef = { current: null },
  enableCanvasLayout = () => {},
  disableCanvasLayout = () => {},
  onOpenImageCrop = () => {},
  onOpenPhotoPosition = () => {},
  remixWithTone = () => {},
  hasLastGenerate = false,
  visualPreset = null,
  applyVisualPreset: applyVisualPresetCb = () => {},
  visualPresets = VISUAL_PRESETS,
  saveCustomVisualPreset = null,
  appMode = 'criador',
  setActiveIdx = () => {},
  activeEntry = null,
  onOpenResults = () => {},
  analyzingBrandTone = false,
  analyzeBrandTone = null,
  setAppMode = null,
  exportDoc = null,
  generateMissingImages = null,
  imagesBatchBusy = false,
  quickCardCount = 'auto',
  setQuickCardCount = () => {},
  presentationPath = 'auto',
  setPresentationPath = () => {},
  autoAdjustAllSlides = null,
  onOpenSeries = null,
  libraryFolders = [],
  setDocFolder = null,
  setDocPublicationDate = null,
  createFolder = null,
  setDocStatus = null,
  onImportTextApply = null,
  onTeamShareLinked = null,
  onTeamDocPulled = null,
  onTeamShareJoined = null,
  historyDoc = null,
  editorFocus = null,
  saveIndicator = null,
  onReviewChange = null,
}) {
  const tab = appMode === 'criador' && requestedTab !== 'home' ? 'ajustes' : requestedTab;
  const imageTargetRef = useRef(null);
  imageTargetRef.current = { projectId: activeEntry?.id, slideId: slide?.id };
  const [dalleLoading, setDalleLoading] = React.useState(false);
  /** Accordion da aba Narrativa: context | prompt | card | null */
  const [narrativaPanel, setNarrativaPanel] = React.useState('prompt');
  const [selectedSlideIds, setSelectedSlideIds] = React.useState([]);
  const [imageBatchConfirmOpen, setImageBatchConfirmOpen] = React.useState(false);
  const [objectiveTemplateId, setObjectiveTemplateId] = React.useState(null);
  // Mesmo alcance dos Ajustes rápidos, lembrado por projeto (FE-02).
  const [visualScope, setVisualScopeState] = React.useState(() => readStyleScope(activeEntry?.id));
  const setVisualScope = (scope) => setVisualScopeState(writeStyleScope(activeEntry?.id, scope));
  React.useEffect(() => { setVisualScopeState(readStyleScope(activeEntry?.id)); }, [activeEntry?.id, tab]);
  const [customPresetName, setCustomPresetName] = React.useState('');
  const [importTextOpen, setImportTextOpen] = React.useState(false);
  const [importTextBusy, setImportTextBusy] = React.useState(false);
  const [homeCreationType, setHomeCreationType] = React.useState(() => (
    activeEntry?.doc?.productKind === 'apresentacao'
    || creativePreset === 'apresentacao'
    || fmt === 'apresentacao'
      ? 'apresentacao'
      : 'carrossel'
  ));
  const isPresentationProject = activeEntry?.doc?.productKind === 'apresentacao'
    || creativePreset === 'apresentacao'
    || fmt === 'apresentacao';
  const materialProductKind = isPresentationProject ? 'apresentacao' : 'carrossel';
  const materialLimits = creationMaterialLimits(materialProductKind);
  const materialOverages = creationMaterialOverages(material, materialProductKind);
  const contentLength = String(material?.content || '').length;
  const contentOverage = materialOverages.content;
  const hasMaterialOverage = Object.keys(materialOverages).length > 0;
  const updateBoundedMaterialField = (field, value) => {
    const next = String(value || '');
    const previous = String(material?.[field] || '');
    const limit = materialLimits[field];
    if (Number.isFinite(limit) && next.length > limit && next.length >= previous.length) {
      toast?.(`Limite de ${limit.toLocaleString('pt-BR')} caracteres. Nada foi cortado; reduza o texto antes de continuar.`, 'warning', 6000);
      return;
    }
    setMaterial({ ...material, [field]: next });
  };
  const itemLabel = isPresentationProject ? 'slide' : 'card';
  const itemsLabel = isPresentationProject ? 'slides' : 'cards';
  const editorTabs = visibleEditorTabs(appMode);
  const storyboardThumb = storyboardThumbDimensions(isPresentationProject);
  // Direção de arte, parte 4: a arte de fundo do deck que faltou conta 1 imagem.
  const pendingImageCreditCount = slidesPendingImageGeneration(slides, selectedSlideIds).length
    + (isPresentationProject && !(Array.isArray(selectedSlideIds) && selectedSlideIds.length) && deckNeedsArt(slides) ? 1 : 0);
  const editorScrollRef = useRef(null);
  useLayoutEffect(() => {
    if (editorScrollRef.current) editorScrollRef.current.scrollTop = 0;
  }, [tab]);
  useLayoutEffect(() => {
    if (!editorFocus?.section || editorFocus.slideId !== slide?.id || tab !== editorFocus.tab) return;
    const scrollToSection = () => {
      const root = editorScrollRef.current;
      const section = root?.querySelector(`[data-vc-editor-section="${editorFocus.section}"]`);
      if (!root || !section) return false;
      let node = section;
      while (node && node !== root) {
        if (node.tagName === 'DETAILS') node.open = true;
        node = node.parentElement;
      }
      const focusNode = section.querySelector('[data-vc-overlay-editor]') || section;
      const rootRect = root.getBoundingClientRect();
      const rect = focusNode.getBoundingClientRect();
      root.scrollTop += rect.top - rootRect.top - 8;
      if (editorFocus.section === 'texto-caixa') {
        section.querySelector('#vc-card-text-box')?.focus({ preventScroll: true });
      }
      return true;
    };
    if (scrollToSection()) return undefined;
    const frame = requestAnimationFrame(scrollToSection);
    return () => cancelAnimationFrame(frame);
  }, [editorFocus, tab, slide?.id]);

  // A escolha da Home também descreve o projeto aberto. Ao trocar de projeto
  // ou converter o documento, atualiza o seletor e os CTAs; uma escolha manual
  // posterior continua livre até o tipo real do projeto mudar de novo.
  React.useEffect(() => {
    setHomeCreationType(projectKindOf({ doc: {
      productKind: activeEntry?.doc?.productKind,
      fmt,
      creativePreset,
    } }));
  }, [activeEntry?.id, activeEntry?.doc?.productKind, creativePreset, fmt]);
  const productVisualPresets = React.useMemo(
    () => visualPresets.filter((preset) => (
      isPresentationProject
        ? preset.productKind === 'apresentacao'
        : preset.productKind !== 'apresentacao'
    )),
    [isPresentationProject, visualPresets],
  );
  const groupedCultureElements = !!(
    (creativePreset === 'tendencia_cultura' || slide?.useCultureLayout)
    && String(slide?.bodyAfterImage || '').trim()
    && (slide?.bgImage || slideHasPendingPhotoIntent(slide) || String(slide?.subtitle || '').trim())
    && slide?.elementsUnlocked === false
  );
  const unlockActiveCardElements = React.useCallback(() => {
    updateSlide(unlockGroupedElementsPatch(slide));
    setCanvasEditMode(false);
    toast?.(`Elementos separados neste ${itemLabel}. Agora cada parte pode ser movida individualmente.`, 'success', 5200);
  }, [itemLabel, setCanvasEditMode, slide, toast, updateSlide]);
  // O rascunho do prompt vive no editor; este painel pode desmontar no mobile.

  React.useEffect(() => {
    setSelectedSlideIds([]);
    setObjectiveTemplateId(null);
  }, [activeEntry?.id]);

  const toggleSlideSelect = React.useCallback((id, e) => {
    e?.stopPropagation?.();
    setSelectedSlideIds((prev) => (
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    ));
  }, []);

  /** Barra de tamanho de um item da assinatura (barra editorial, selo, rodapé…). */
  const BarraTamanho = ({ campo, rotulo, padrao = 100 }) => {
    const valor = Number(brand[campo] ?? padrao);
    return (
      <div style={{ display:'grid', gap:4, marginTop:8 }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline' }}>
          <label htmlFor={`vc-tam-${campo}`} className="vc-label-sm">{rotulo}</label>
          <span style={{ fontSize:10, color:'var(--text-muted)', fontFamily:'var(--font-mono, var(--font-ui))' }}>
            {Math.round(valor)}%
          </span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <input
            id={`vc-tam-${campo}`}
            type="range"
            min={50}
            max={200}
            step={5}
            value={valor}
            onChange={(e) => setBrand({ ...brand, [campo]: Number(e.target.value) })}
            style={{ flex:1 }}
            aria-label={`${rotulo} em porcentagem`}
          />
          <button
            type="button"
            onClick={() => setBrand({ ...brand, [campo]: padrao })}
            disabled={Math.round(valor) === padrao}
            title="Voltar ao tamanho padrão"
            style={{
              height:24, padding:'0 8px', borderRadius:9999, cursor: Math.round(valor) === padrao ? 'default' : 'pointer',
              border:'1px solid var(--border)', background:'var(--bg-card)', color:'var(--text-muted)',
              fontSize:10, fontFamily:'var(--font-ui)', opacity: Math.round(valor) === padrao ? 0.5 : 1,
            }}
          >
            padrão
          </button>
        </div>
      </div>
    );
  };

  const applyDalleQuery = async (q) => {
    if (!hasOpenAI) { toast?.('Para gerar imagens, confirme o seu plano ou a sua chave em Configurar IA.', 'error'); return; }
    const target = imageTargetRef.current;
    setDalleLoading(true);
    try {
      await generateSlideImageAt(activeIdx, null, {
        ...target,
        queryOverride: String(q || '').trim(),
      });
    } finally {
      setDalleLoading(false);
    }
  };

  const replaceImg = async () => {
    const q = await askPrompt({
      title: 'Buscar imagem',
      label: 'PALAVRAS-CHAVE EM INGLÊS',
      defaultValue: slide.imageQuery || 'dramatic dark portrait',
      placeholder: 'Ex: cinematic moody portrait studio',
      cta: 'Aplicar',
    });
    if (!q) return;
    await applyDalleQuery(q);
  };

  const refreshImg = async () => {
    if (!slide.imageQuery) return replaceImg();
    await applyDalleQuery(slide.imageQuery);
  };

  const askUrlImg = async () => {
    const target = imageTargetRef.current;
    const u = await askPrompt({
      title: 'Imagem por URL',
      label: 'URL DA IMAGEM',
      defaultValue: '',
      placeholder: 'https://...',
      cta: 'Usar imagem',
    });
    if (!u) return;
    try {
      const patch = await guardarImagemDoSlide(u);
      if (!imageTargetMatches(imageTargetRef.current, target)) return;
      updateSlide({
        ...patch,
        bgImageSource: 'imported',
        bgImageFailed: false,
        bgImageError: null,
        overlay: ownPhotoOverlay(slide.overlay),
      });
    } catch (error) {
      if (imageTargetMatches(imageTargetRef.current, target)) {
        toast?.(error?.message || 'Não foi possível carregar a imagem desta URL.', 'error');
      }
    }
  };

  const btnStyle = (active) => ({
    padding: '8px 0',
    borderRadius: 10,
    fontSize: 11,
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'var(--font-ui)',
    transition: 'all 0.12s',
    border: '1px solid',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    background: active ? 'var(--accent)' : 'var(--bg-card)',
    borderColor: active ? 'var(--accent)' : 'var(--glass-border-strong)',
    color: active ? '#fff' : 'var(--text-secondary)',
  });

  const bgFitKey = slide.bgFit ?? 'custom';
  const sidebarBgPreviewFilter = slide.bgImage ? slideStoredPresentationCssFilter(slide) : undefined;

  const titleTaRef = React.useRef(null);
  const subtitleTaRef = React.useRef(null);
  React.useEffect(() => {
    if (tab !== 'narrativa' || narrativaPanel !== 'card') return;
    const frame = requestAnimationFrame(() => {
      const field = titleTaRef.current;
      const root = editorScrollRef.current;
      if (!field || !root) return;
      root.scrollTop += field.getBoundingClientRect().top - root.getBoundingClientRect().top - 40;
      field.focus({ preventScroll:true });
    });
    return () => cancelAnimationFrame(frame);
  }, [tab, narrativaPanel, slide?.id]);

  const sandwichBodyTaRef = React.useRef(null);
  const lastTextFieldRef = React.useRef('title');
  const pendTitleSel = React.useRef(null);
  const pendSubtitleSel = React.useRef(null);
  const pendSandwichBodySel = React.useRef(null);
  // Captura a última seleção feita em qualquer textarea — usada como source-of-truth pelo
  // botão "Marcar Destaque" (mais robusto que document.activeElement, que pode mudar em
  // mobile quando o user toca o botão).
  const lastSelectionRef = React.useRef({ field: null, start: 0, end: 0, text: '' });
  const captureSelection = React.useCallback((field, ta) => {
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    if (end <= start) return; // só guarda quando há seleção real (range > 0)
    lastSelectionRef.current = { field, start, end, text: (ta.value || '').slice(start, end) };
  }, []);

  React.useLayoutEffect(() => {
    const p = pendTitleSel.current;
    pendTitleSel.current = null;
    if (!p) return;
    const el = titleTaRef.current;
    if (!el) return;
    el.selectionStart = p.s;
    el.selectionEnd = p.e;
  }, [slide.title]);

  React.useLayoutEffect(() => {
    const p = pendSubtitleSel.current;
    pendSubtitleSel.current = null;
    if (!p) return;
    const el = subtitleTaRef.current;
    if (!el) return;
    el.selectionStart = p.s;
    el.selectionEnd = p.e;
  }, [slide.subtitle]);

  React.useLayoutEffect(() => {
    const p = pendSandwichBodySel.current;
    pendSandwichBodySel.current = null;
    if (!p) return;
    const el = sandwichBodyTaRef.current;
    if (!el) return;
    el.selectionStart = p.s;
    el.selectionEnd = p.e;
  }, [slide.bodyAfterImage]);

  const marcarDestaque = React.useCallback(() => {
    const cultureBody = creativePreset === 'tendencia_cultura' || slide.useCultureLayout;
    const sel = lastSelectionRef.current;
    // Lista de candidatos de campo onde a seleção pode estar — ordenada pela prioridade
    // (campo capturado no onSelect primeiro). Cada candidato é {key, text}.
    const candidates = [];
    const pushCand = (key, text) => {
      if (typeof text === 'string') candidates.push({ key, text });
    };
    if (sel.field === 'title') pushCand('title', slide.title);
    else if (sel.field === 'subtitle') pushCand('subtitle', slide.subtitle);
    else if (sel.field === 'bodyAfterImage' && cultureBody) pushCand('bodyAfterImage', slide.bodyAfterImage);
    // Fallback: tenta os outros campos também, por se o sel.field estiver stale (raro mas possível)
    if (slide.title != null) pushCand('title', slide.title);
    if (slide.subtitle != null) pushCand('subtitle', slide.subtitle);
    if (cultureBody && slide.bodyAfterImage != null) pushCand('bodyAfterImage', slide.bodyAfterImage);

    // Tenta achar o trecho selecionado em cada candidato. Critério:
    //  1. preferir match exato nos índices capturados (mais rápido + preserva intenção)
    //  2. fallback: substring search (text contains sel.text) — se houver, calcular offset
    //  3. CRÍTICO: usar índices contra a versão TRIMMED do texto, pois o renderer trima
    //     antes de aplicar os spans (linha 5449: bodyAfterCulture = slide.bodyAfterImage.trim())
    let resolved = null;
    const wanted = (sel.text || '').trim();
    if (!wanted) {
      toast?.('Selecione um trecho de texto antes de marcar.', 'info');
      return;
    }
    // Renderer trata cada campo diferente:
    //  - title:          text={slide.title || ''}                — usa RAW
    //  - subtitle:       text={slide.subtitle}                   — usa RAW
    //  - bodyAfterImage: text={(slide.bodyAfterImage||'').trim()} — usa TRIMMED
    // Spans precisam ser armazenados contra a versão que o renderer recebe.
    const renderedTextFor = (key, raw) => key === 'bodyAfterImage' ? String(raw || '').trim() : String(raw || '');
    for (const c of candidates) {
      const raw = c.text || '';
      const rendered = renderedTextFor(c.key, raw);
      const renderOffset = rendered ? raw.indexOf(rendered) : 0;
      // Tentativa 1: índices capturados batem (texto identico no raw na faixa selecionada)
      const liveAtIdx = raw.slice(sel.start, sel.end);
      if (liveAtIdx === sel.text) {
        const renderStart = Math.max(0, sel.start - Math.max(0, renderOffset));
        const renderEnd = Math.min(rendered.length, sel.end - Math.max(0, renderOffset));
        if (renderEnd > renderStart && rendered.slice(renderStart, renderEnd) === sel.text) {
          resolved = { key: c.key, text: rendered, start: renderStart, end: renderEnd };
          break;
        }
      }
      // Tentativa 2: substring search no texto que o renderer realmente recebe
      const found = rendered.indexOf(wanted);
      if (found >= 0) {
        resolved = { key: c.key, text: rendered, start: found, end: found + wanted.length };
        break;
      }
    }

    if (!resolved) {
      toast?.('Não encontrei o trecho selecionado em nenhum campo. Selecione de novo e tente.', 'info');
      return;
    }

    const dsPrev = slide.destaqueSpans && typeof slide.destaqueSpans === 'object' ? slide.destaqueSpans : {};
    const curField = dsPrev[resolved.key] ?? [];
    const merged = unionDestaqueRangeIntoSpans(curField, resolved.start, resolved.end, resolved.text.length);
    console.log('[Destaque]', {
      field: resolved.key,
      selectedText: wanted,
      indexRange: [resolved.start, resolved.end],
      textInRender: resolved.text.slice(resolved.start, resolved.end),
      mergedSpans: merged,
      brandAccentHex: brand?.accent,
    });
    updateSlide({
      destaqueSpans: {
        ...dsPrev,
        [resolved.key]: merged,
      },
    });
    const preview = wanted.length > 30 ? wanted.slice(0, 30) + '…' : wanted;
    const fieldLabel = resolved.key === 'title' ? 'título' : resolved.key === 'subtitle' ? 'subtítulo' : 'texto';
    toast?.(`Destaque aplicado em "${preview}" (${fieldLabel}). Cor: ${brand?.accent || 'auto'}`, 'success', 3500);
  }, [slide.title, slide.subtitle, slide.bodyAfterImage, slide.destaqueSpans, creativePreset, slide.useCultureLayout, updateSlide, toast, brand?.accent]);

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden' }}>
      {/* Tab bar — sub-nav. Polish: ícone 13 (era 11), aria-label,
          aria-current, role=tab pra screen readers. Sombra inset abaixo
          + borda mais escura pra separar visualmente do conteúdo
          (especialmente no drawer mobile, onde tab bar e body têm mesmo
          bg-sidebar e antes fundiam visualmente). */}
      <div
        data-vc-tour="sidebar-tabs"
        role="tablist"
        aria-label="Áreas de edição do projeto"
        style={{
          // Doze colunas permitem equilibrar 5, 6 ou 7 áreas em duas linhas,
          // sempre ocupando toda a largura (Studio fica 4 + 3).
          display:'grid',
          gridTemplateColumns:'repeat(12, minmax(0, 1fr))',
          rowGap: 0,
          borderBottom:'1px solid var(--border)',
          boxShadow:'0 6px 12px -8px rgba(0,0,0,0.18)',
          flexShrink:0,
          position:'relative', zIndex:1,
        }}
      >
        {editorTabs.map((t, index)=>{
          const active = tab===t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-current={active ? 'page' : undefined}
              onClick={()=>setTab(t.id)}
              className={`tab-bar-item ${active?'active':''}`}
              style={{ gridColumn: editorTabGridSpan(editorTabs.length, index), minWidth: 0 }}
            >
              <t.icon size={13} strokeWidth={active ? 2.25 : 2}/>{t.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable body */}
      <div ref={editorScrollRef} style={{ flex:1, overflowY:'auto', padding:16, display:'flex', flexDirection:'column', gap:16, paddingBottom:28 }}>

        {tab === 'ajustes' && appMode === 'criador' && (
          <QuickAdjustmentsPanel
            onOpenTemplateGallery={onOpenTemplateGallery}
            slide={slide} brand={brand} activeIdx={activeIdx} cardCount={slides.length}
            isPresentation={isPresentationProject} projectId={activeDocId || activeEntry?.id}
            visualPreset={visualPreset} presets={productVisualPresets}
            applyVisualPreset={applyVisualPresetCb} updateSlide={updateSlide}
            creativePreset={creativePreset}
            onImportPhotoAt={onImportPhotoAt} onOpenPhotoPosition={onOpenPhotoPosition}
            onSaveBrandLogo={onSaveBrandLogo}
            onRemix={(hint) => refineAll?.(`Reescreva com tom ${hint}. Preserve os fatos, a ideia, a ordem, a quantidade de cards e o volume aproximado de texto. Não invente informação nem preencha campos vazios.`)}
            busy={refining || genBusy} hasTextAI={hasTextAI}
            onAutoAdjust={() => {
              updateSlide(slideAutoAdjustPatch(slide, { creativePreset, fmt }));
              toast?.(`${isPresentationProject ? 'Slide organizado' : 'Card organizado'}. Você pode desfazer pelo botão no topo.`, 'success');
            }}
            onMoreControl={() => { setAppMode?.('diretor'); setTab('visual'); }}
            editorFocus={editorFocus} toast={toast}
          />
        )}

        {tab === 'texto' && isPresentationProject && sendSlideChat && (
          <SlideChatPanel
            messages={chatMessages} busy={chatBusy} scope={chatScope} onScopeChange={setChatScope}
            onSend={sendSlideChat} onUndo={undoSlideChat} onApplyPending={applyChatPending} onCancelPending={cancelChatPending}
            onConfirmRecompose={confirmChatRecompose} onCancel={cancelSlideChat}
            hasTextAI={hasTextAI} freePlan={freePlan} onUpgrade={onUpgrade} chartsAvailable={chartsAvailable}
            slideNumber={activeIdx + 1} slideCount={slides.length}
          />
        )}

        {tab === 'texto' && (
          <CardTextFontPanel
            slide={slide}
            brand={brand}
            cardCount={slides.length}
            selectedKey={selectedCardElement?.slideId === slide?.id ? selectedCardElement.key : null}
            onSelect={onSelectCardElement}
            onUpdate={updateSlide}
            onUpdateBrand={setBrand}
            onApplyAll={(key, fontFamily, sourceSlideId) => {
              setSlides(current => applyTextFontToAllCards(current, sourceSlideId, key, fontFamily));
              toast?.('Fonte aplicada aos cards correspondentes.', 'success', 2500);
            }}
          />
        )}

        {tab === 'texto' && (
          <S title="Cor do texto" hint={slide.visualBrand ? `Este ${itemLabel} tem um padrão próprio. Os ajustes de cor e tipografia valem para ele.` : `Título = primeira e última folha · Subtítulo = linha curta nos ${itemsLabel} do meio · Texto = parágrafos e blocos de corpo. Destaques = trechos marcados no editor. A cor dentro de Tipografia vale só neste card.`}>
            {(() => {
              const bh = hydrateBrandTextColors(brand);
              const activeBgImage = slides[activeIdx]?.bgImage;
              return (
                <>
                  <ColorRow label="Título" value={bh.titleColor} onChange={v=>setBrand({...brand,titleColor:v,visualIdentityLocked:true})} contrastBg={brand.bg} contrastKind="large"/>
                  <ColorRow label="Subtítulo (meio)" value={bh.subtitleColor} onChange={v=>setBrand({...brand,subtitleColor:v,visualIdentityLocked:true})} contrastBg={brand.bg} contrastKind="body"/>
                  <ColorRow label="Texto" value={bh.textColor} onChange={v=>setBrand({...brand,textColor:v,visualIdentityLocked:true})} contrastBg={brand.bg} contrastKind="body"/>
                  <ColorRow label="Destaques" value={brand.accent} onChange={v=>setBrand({...brand,accent:v,visualIdentityLocked:true})} contrastBg={brand.bg} contrastKind="body"/>
                  {activeBgImage ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const hex = await extractDominantColor(activeBgImage);
                        if (hex) {
                          setBrand({ ...brand, accent: hex, visualIdentityLocked: true });
                          toast(`Cor de destaque extraída da foto: ${hex}`, 'success');
                        } else {
                          toast('Não consegui extrair cor dominante (imagem muito uniforme?).', 'warning');
                        }
                      }}
                      style={{
                        marginTop: 6, padding: '8px 12px', borderRadius: 8, cursor: 'pointer',
                        background: 'var(--bg-card)', border: '1px solid var(--border)',
                        color: 'var(--text-secondary)', fontSize: 12, fontFamily: 'var(--font-ui)',
                        letterSpacing: '-0.011em', textAlign: 'left',
                        display: 'flex', alignItems: 'center', gap: 8,
                      }}
                    >
                      <Sparkles size={14} style={{ color: 'var(--accent)' }} aria-hidden/>
                      <span>Usar cor dominante da foto do {itemLabel} atual como «Destaques»</span>
                    </button>
                  ) : null}
                </>
              );
            })()}
          </S>
        )}

        {tab === 'texto' && (
          <TextAreaPanel
            slide={slide}
            brand={brand}
            onCreate={onCreateText}
            selectedOverlayId={
              selectedCardElement?.slideId === slide?.id
                ? parseOverlayMoveKey(selectedCardElement.key)
                : null
            }
            onUpdate={(overlays) => updateSlide({ overlays })}
            onRemove={(overlayId) => {
              const next = removeOverlayFromSlide(slide, overlayId);
              const elementOffsets = { ...(slide?.elementOffsets || {}) };
              delete elementOffsets[`ov_${overlayId}`];
              updateSlide({ overlays: next.overlays, elementOffsets });
            }}
          />
        )}

        {tab === 'narrativa' && narrativaPanel !== 'card' && appMode === 'criador' && projectHasCarouselContent(slides) && (
          <S title="Depois de gerar" hint={`Revise, baixe ou abra mais controles — sem recriar ${isPresentationProject ? 'a apresentação' : 'o carrossel'}.`}>
            <PostGenerateActions
              onAdjustText={() => setNarrativaPanel('card')}
              onGenerateImages={generateMissingImages}
              onDownload={() => { trackEvent('criar_rapido_export', { surface: 'narrativa' }); handleExportPackage(); }}
              onMoreControl={() => {
                setAppMode?.('diretor');
                trackEvent('depth_switch', { to: 'diretor', from: 'criar_rapido' });
                toast?.(`${appModeLabel('diretor')} ativo.`, 'success', 3500);
              }}
              exporting={exporting}
              imagesBusy={imagesBatchBusy}
              hasOpenAI={hasOpenAI}
              itemLabel={creativePreset === 'apresentacao' || fmt === 'apresentacao' ? 'slides' : 'cards'}
            />
            {!isPresentationProject && <div style={{ marginTop: 10 }}>
              <OrganizeForPublish
                projectId={activeDocId || activeEntry?.id}
                folderId={activeEntry?.folderId || ''}
                publicationDate={activeEntry?.publicationDate || ''}
                folders={libraryFolders}
                onSetFolder={setDocFolder}
                onSetPublicationDate={setDocPublicationDate}
                onCreateFolder={createFolder}
                toast={toast}
                compact
              />
            </div>}
          </S>
        )}

        {tab === 'narrativa' && (
          <NarrativaStudioPanels
            key={activeEntry?.id}
            panel={narrativaPanel}
            setPanel={setNarrativaPanel}
            styleKit={styleKit}
            quickPrompt={quickPrompt}
            setQuickPrompt={setQuickPrompt}
            onQuickGenerate={async (text, options) => {
              const result = await onQuickGenerate?.(text, options);
              if (result && !result.cancelled) setNarrativaPanel('card');
            }}
            genBusy={genBusy}
            hasImages={hasOpenAI}
            generationScope={generationScope}
            onGenerationScopeChange={onGenerationScopeChange}
            narrativeMode={quickNarrativeMode}
            onNarrativeModeChange={onQuickNarrativeModeChange}
            isPresentation={isPresentationProject}
            presentationPath={presentationPath}
            onPresentationPathChange={setPresentationPath}
            brand={brand}
            setBrand={setBrand}
            hasOpenAI={hasTextAI}
            onOpenBrandContext={() => setTab('brand')}
            activeIdx={activeIdx}
            slidesCount={slides.length}
            materialSummary={(() => {
              const { c, s, x } = (() => {
                try {
                  return {
                    c: normalizeMaterialField(material.content),
                    s: normalizeMaterialField(material.sources),
                    x: normalizeMaterialField(material.context),
                  };
                } catch {
                  return { c: '', s: '', x: '' };
                }
              })();
              const bits = [
                c ? `base ${c.length.toLocaleString('pt-BR')}` : null,
                s ? 'fontes' : null,
                x ? 'contexto' : null,
              ].filter(Boolean);
              return bits.length ? bits.join(' · ') : 'Vazio — cola texto, fontes ou regras';
            })()}
          />
        )}

        {/* FASE 1 Narrative OS: split Cards em Imagem + Layout + (Tipografia
            em Visual + Texto card em Narrativa). Outer condition cobre os 4
            tabs que reusam seções daqui; cada section interno gate por tab. */}
        {(tab==='imagem' || tab==='layout' || tab==='texto' || tab==='narrativa' || tab==='slide') && (
          <>
            {(tab==='layout'||tab==='slide') && (<S
              title="Composição"
              hint={`Divide o ${itemLabel} em áreas: texto e foto. Opcional.`}
            >
              {/* Polish: CTA primário com fontWeight 600 + ícone (era 400 e
                  parecia botão fantasma). Quando ativo, vira selo de sucesso
                  com Check em vez de só trocar cor. Desativar fica como link
                  sutil pra reduzir peso visual. Toggle vai pra baixo — só faz
                  sentido depois de ativar. */}
              <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                <button
                  type="button"
                  onClick={enableCanvasLayout}
                  disabled={anyCanvasEnabled}
                  style={{
                    width:'100%', minHeight:44, padding:'0 18px', borderRadius:9999,
                    cursor: anyCanvasEnabled ? 'default' : 'pointer',
                    // Secundário: composição é opção avançada, o rosa fica para "Gerar com IA".
                    border:`1px solid ${anyCanvasEnabled ? 'var(--success, #16a34a)' : 'var(--border)'}`,
                    background: anyCanvasEnabled ? 'var(--success, #16a34a)' : 'var(--bg-card)',
                    // UX-07: branco sobre o verde dava 3,2:1; o texto escuro passa de 6:1.
                    color: anyCanvasEnabled ? 'var(--bg-primary)' : 'var(--text-primary)',
                    fontSize:13, fontWeight:600, fontFamily:'var(--font-ui)', letterSpacing:'-0.011em',
                    display:'flex', alignItems:'center', justifyContent:'center', gap:8,
                    transition:'background-color 0.15s var(--ease-smooth), transform 0.1s var(--ease-smooth)',
                  }}
                  onMouseDown={(e) => { if (!anyCanvasEnabled) e.currentTarget.style.transform = 'scale(0.97)'; }}
                  onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  {anyCanvasEnabled
                    ? <><Check size={14} strokeWidth={2.5}/>Composição ativa</>
                    : <><Sparkles size={14}/>{slides.some((item) => item.canvas?.applied) ? `Editar composição em todos os ${itemsLabel}` : `Ativar composição em todos os ${itemsLabel}`}</>}
                </button>
                {/* Reteste 22/11: ativar num card mudava o layout de todos sem avisar. */}
                {!anyCanvasEnabled && slides.length > 1 && (
                  <p style={{ margin:0, fontSize:11.5, lineHeight:1.45, color:'var(--text-muted)' }}>
                    {canvasLayoutScopeNotice(slides.length, itemsLabel)}
                  </p>
                )}
                {anyCanvasEnabled && (
                  <button
                    type="button"
                    onClick={disableCanvasLayout}
                    aria-label={`Concluir edição da composição em todos os ${itemsLabel}`}
                    style={{
                      alignSelf:'center', minHeight:32, padding:'0 14px',
                      cursor:'pointer', border:'none', background:'transparent',
                      color:'var(--text-muted)', fontSize:11, fontFamily:'var(--font-ui)',
                      letterSpacing:'-0.005em', textDecoration:'underline',
                      textUnderlineOffset:'3px', textDecorationColor:'var(--hairline)',
                      transition:'color 0.12s, text-decoration-color 0.12s',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.color='var(--text-secondary)'; e.currentTarget.style.textDecorationColor='var(--text-muted)'; }}
                    onMouseLeave={e => { e.currentTarget.style.color='var(--text-muted)'; e.currentTarget.style.textDecorationColor='var(--hairline)'; }}
                  >
                    Concluir edição
                  </button>
                )}
                {anyCanvasSaved && (
                  <button
                    type="button"
                    onClick={removeCanvasLayout}
                    aria-label="Remover composição e voltar ao layout padrão"
                    style={{
                      alignSelf:'center', minHeight:28, padding:'0 14px',
                      cursor:'pointer', border:'none', background:'transparent',
                      color:'var(--text-muted)', fontSize:11, fontFamily:'var(--font-ui)',
                      letterSpacing:'-0.005em', textDecoration:'underline',
                      textUnderlineOffset:'3px', textDecorationColor:'var(--hairline)',
                    }}
                  >
                    {REMOVE_CANVAS_LAYOUT_LABEL}
                  </button>
                )}
              </div>
              {/* Toggle só faz sentido depois de ativar — fica desabilitado e
                  com hint visual claro do porquê quando canvas está off. */}
              <div
                aria-disabled={!anyCanvasEnabled || undefined}
                title={anyCanvasEnabled ? undefined : 'Ative a composição primeiro'}
                style={{ opacity: anyCanvasEnabled ? 1 : 0.45, cursor: anyCanvasEnabled ? undefined : 'not-allowed', transition:'opacity 0.15s' }}
              >
                <Toggle
                  label={`Mostrar zonas no ${itemLabel}`}
                  value={canvasEditMode}
                  onChange={(v) => {
                    if (!anyCanvasEnabled) {
                      toast?.('Ative primeiro a composição com o botão acima.', 'info');
                      return;
                    }
                    setCanvasEditMode(v);
                  }}
                />
                {!anyCanvasEnabled && (
                  <div style={{ fontSize:10, color:'var(--text-muted)', fontFamily:'var(--font-ui)', marginTop:4, letterSpacing:'-0.005em' }}>
                    {anyCanvasSaved
                      ? 'O layout salvo continua aplicado. Clique em Editar composição para mover as áreas.'
                      : `Crie a composição para dividir o ${itemLabel} em áreas editáveis.`}
                  </div>
                )}
              </div>
            </S>)}

            {(tab==='imagem'||tab==='slide') && (<S
              title="Importar imagens"
              hint={`Separa da tipografia: só afeta a foto de fundo mostrada na zona de imagem do ${itemLabel}. O primeiro arquivo vai para o ${itemLabel} 1, o segundo para o ${itemLabel} 2, e assim por diante.`}
            >
              {/* Polish: 3 botões com mesmo padrão drop-zone (ícone num
                  círculo accent + label primary + subtítulo). Hover puxa
                  fundo accent-surface + borda accent. Visual e a11y unificados
                  com os uploads da Marca. */}
              {(() => {
                const importBtnStyle = {
                  width:'100%', minHeight:60, padding:'10px 14px', borderRadius:11,
                  cursor:'pointer', border:'1px solid var(--hairline)',
                  background:'var(--bg-card)', fontFamily:'var(--font-ui)',
                  display:'flex', alignItems:'center', gap:12, textAlign:'left',
                  transition:'background-color 0.15s var(--ease-smooth), border-color 0.15s var(--ease-smooth)',
                };
                const importIconWrap = {
                  width:30, height:30, borderRadius:'50%', flexShrink:0,
                  display:'flex', alignItems:'center', justifyContent:'center',
                  background:'var(--accent-surface)', color:'var(--accent)',
                };
                const importTextWrap = { display:'flex', flexDirection:'column', gap:2, flex:1, minWidth:0 };
                const importTitle = { fontSize:12, fontWeight:600, color:'var(--text-primary)', letterSpacing:'-0.011em', lineHeight:1.3 };
                const importSub = { fontSize:10, color:'var(--text-muted)', letterSpacing:'-0.005em', lineHeight:1.35 };
                const onEnter = e => { e.currentTarget.style.borderColor='var(--accent)'; e.currentTarget.style.background='var(--accent-surface)'; };
                const onLeave = e => { e.currentTarget.style.borderColor='var(--hairline)'; e.currentTarget.style.background='var(--bg-card)'; };
                // htmlFor + input clipado: Safari/WebKit abre o seletor de forma
                // fiável. Overlay com opacity~0 continua a falhar em alguns iOS.
                const batchInputId = 'vc-batch-photo-input';
                const singleInputId = `vc-single-photo-input-${activeIdx}`;
                const srFileStyle = {
                  position: 'absolute',
                  width: 1,
                  height: 1,
                  padding: 0,
                  margin: -1,
                  overflow: 'hidden',
                  clip: 'rect(0, 0, 0, 0)',
                  whiteSpace: 'nowrap',
                  border: 0,
                  opacity: 0.01,
                };
                return (
                  <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                    <input
                      id={batchInputId}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      multiple
                      className="vc-batch-photo-input"
                      aria-label="Importar imagens em lote"
                      onChange={(e) => {
                        handleBatchPhotos?.(e);
                      }}
                      style={srFileStyle}
                    />
                    <label
                      htmlFor={batchInputId}
                      style={importBtnStyle}
                      onMouseEnter={onEnter}
                      onMouseLeave={onLeave}
                    >
                      <span style={importIconWrap} aria-hidden><Upload size={14} strokeWidth={2.25}/></span>
                      <span style={importTextWrap}>
                        <span style={importTitle}>Importar em lote</span>
                        <span style={importSub}>1 arquivo = 1 {itemLabel}; cria {itemLabel}s novos se faltar</span>
                      </span>
                    </label>
                    <input
                      id={singleInputId}
                      type="file"
                      accept="image/*,.jpg,.jpeg,.png,.webp,.gif"
                      className="vc-single-photo-input"
                      aria-label={`Importar foto no ${itemLabel} ${activeIdx + 1}`}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (typeof onImportPhotoAt === 'function') {
                          onImportPhotoAt(activeIdx, file);
                          return;
                        }
                        openPhotoZoneImport?.(activeIdx);
                      }}
                      style={srFileStyle}
                    />
                    <label
                      htmlFor={singleInputId}
                      style={importBtnStyle}
                      onMouseEnter={onEnter}
                      onMouseLeave={onLeave}
                    >
                      <span style={importIconWrap} aria-hidden><ImageIcon size={14} strokeWidth={2.25}/></span>
                      <span style={importTextWrap}>
                        <span style={importTitle}>Importar foto neste {itemLabel}</span>
                        <span style={importSub}>Substitui só a zona de imagem do {itemLabel} {activeIdx + 1}</span>
                      </span>
                    </label>
                    <button type="button" onClick={() => onPickVideo?.()} style={importBtnStyle} onMouseEnter={onEnter} onMouseLeave={onLeave} aria-label="MP4 / MOV / WebM até 60 MB. Substitui foto se houver." title="MP4 / MOV / WebM até 60 MB. Substitui foto se houver.">
                      <span style={importIconWrap} aria-hidden><Video size={14} strokeWidth={2.25}/></span>
                      <span style={importTextWrap}>
                        <span style={importTitle}>Importar vídeo neste {itemLabel}</span>
                        <span style={importSub}>MP4 · MOV · WebM — até 60 MB · substitui a foto</span>
                      </span>
                    </button>
                    {slide.videoId ? (
                      <button
                        type="button"
                        onClick={() => onRemoveVideo?.()}
                        style={{
                          alignSelf:'center', minHeight:32, padding:'0 14px',
                          cursor:'pointer', border:'none', background:'transparent',
                          color:'var(--text-muted)', fontSize:11, fontFamily:'var(--font-ui)',
                          letterSpacing:'-0.005em',
                          display:'inline-flex', alignItems:'center', gap:6,
                          transition:'color 0.12s',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.color='var(--accent)'; }}
                        onMouseLeave={e => { e.currentTarget.style.color='var(--text-muted)'; }}
                      >
                        <Trash2 size={11} aria-hidden/>
                        Remover vídeo do {itemLabel}
                        {slide.videoName ? <span style={{ opacity:0.6, marginLeft:4 }}>({slide.videoName.slice(0, 18)}…)</span> : null}
                      </button>
                    ) : null}
                  </div>
                );
              })()}
            </S>)}

            {(tab==='imagem'||tab==='slide') && slide.bgImage ? (
              <S title="Posicionar foto" hint="Arraste a foto em uma prévia grande para centralizar.">
                <button
                  type="button"
                  onClick={() => onOpenPhotoPosition()}
                  style={{
                    width: '100%', minHeight: 40, borderRadius: 11, cursor: 'pointer',
                    border: '1px solid var(--accent)', background: 'var(--success-surface)',
                    color: 'var(--text-primary)', fontSize: 13, fontWeight: 600,
                    fontFamily: 'var(--font-ui)', letterSpacing: '-0.011em',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  }}
                >
                  <Move size={14} aria-hidden/>
                  Abrir preview grande pra arrastar
                </button>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-ui)', lineHeight: 1.5 }}>
                  Tem grade de rule-of-thirds + crosshair pra centralizar com precisão.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateSlide({
                      bgImage: null,
                      bgImageId: null,
                      bgImageSource: null,
                      bgImageFailed: false,
                      bgX: 50,
                      bgY: 50,
                      bgZoom: 100,
                      bgFit: 'cover',
                      bgMirror: false,
                      presentationImgAdjust: undefined,
                    });
                    toast?.(`Imagem removida deste ${itemLabel}. Use desfazer se precisar.`, 'success');
                  }}
                  style={{
                    width:'100%', minHeight:40, borderRadius:11, cursor:'pointer',
                    border:'1px solid rgba(239,68,68,.45)', background:'rgba(239,68,68,.08)',
                    color:'var(--danger, #ef4444)', fontSize:12, fontWeight:600,
                    fontFamily:'var(--font-ui)', display:'flex', alignItems:'center',
                    justifyContent:'center', gap:7,
                  }}
                >
                  <Trash2 size={14} aria-hidden/> Excluir imagem deste {itemLabel}
                </button>
              </S>
            ) : null}

            {/* D4: Filtros pré-configurados — só faz sentido se há foto no slide ativo */}
            {(tab==='imagem'||tab==='slide') && slide.bgImage ? (
              <S title="Filtro da foto (preset)" hint="Atalho rápido. Pra ajuste fino use o painel «Ajustes da foto» em tela cheia.">
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
                  {PRESENTATION_IMG_FILTER_PRESETS.map((p) => {
                    const isActive = (() => {
                      if (p.id === 'neutro') return presentationAdjustIsNeutral(slide.presentationImgAdjust);
                      return presentationImgAdjustEquivalent(slide.presentationImgAdjust, p.vals);
                    })();
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          if (p.id === 'neutro') {
                            updateSlide({ presentationImgAdjust: undefined });
                          } else {
                            updateSlide({ presentationImgAdjust: { ...p.vals } });
                          }
                        }}
                        style={{
                          padding:'10px 12px', borderRadius:8, cursor:'pointer',
                          border: isActive ? '1px solid var(--accent)' : '1px solid var(--border)',
                          background: isActive ? 'var(--success-surface)' : 'var(--bg-card)',
                          color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                          fontSize:12, fontFamily:'var(--font-ui)', textAlign:'left',
                          display:'flex', flexDirection:'column', gap:2, letterSpacing:'-0.011em',
                        }}
                      >
                        <span style={{ fontWeight:600 }}>{p.label}</span>
                        <span style={{ fontSize:10, color:'var(--text-muted)' }}>{p.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </S>
            ) : null}

            {(tab==='slide' || (tab==='narrativa' && narrativaPanel==='card')) && (<S title={`Texto — ${isPresentationProject ? 'slide' : 'card'} ${activeIdx+1} / ${slides.length}`}>
              {groupedCultureElements ? (
                <UnlockGroupedElementsNotice onUnlock={unlockActiveCardElements} itemLabel={itemLabel} />
              ) : null}
              <div>
                <label className="vc-label-sm" style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8 }}>
                  <span>Título</span>
                  {!isPresentationProject && (slide.title || '').trim() ? (
                    <button
                      type="button"
                      onClick={() => {
                        setHookLibrary(prev => saveHookToLibrary(prev, {
                          hook: slide.title,
                          niche,
                          tone: brand.tone,
                        }));
                        toast('Hook salvo na biblioteca — vai aparecer em futuras gerações do mesmo nicho.', 'success');
                      }}
                      title="Salvar este título na biblioteca de hooks para reutilizar em novos carrosséis"
                      style={{
                        background:'none', border:'none', cursor:'pointer',
                        color:'var(--text-muted)', fontSize:10, fontFamily:'var(--font-ui)',
                        padding:'4px 8px', borderRadius:6, letterSpacing:'-0.011em',
                        display:'inline-flex', alignItems:'center', gap:4,
                      }}
                      onMouseEnter={e => e.currentTarget.style.color = 'var(--accent)'}
                      onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                    >
                      <Bookmark size={11} aria-hidden/> Salvar como hook
                    </button>
                  ) : null}
                </label>
                <textarea
                  ref={titleTaRef}
                  aria-label="Título do card"
                  onFocus={(e) => {
                    lastTextFieldRef.current = 'title';
                    if (e.currentTarget.value.trim() === 'Seu título aqui') e.currentTarget.select();
                  }}
                  onClick={(e) => {
                    if (e.currentTarget.value.trim() === 'Seu título aqui') e.currentTarget.select();
                  }}
                  onSelect={(e) => captureSelection('title', e.currentTarget)}
                  onKeyUp={(e) => captureSelection('title', e.currentTarget)}
                  value={slide.title}
                  onChange={(e) => {
                    const nw = e.target.value;
                    const old = slide.title ?? '';
                    const ds = slide.destaqueSpans && typeof slide.destaqueSpans === 'object' ? slide.destaqueSpans : {};
                    const nextTitleSpans = remapDestaqueSpansOnEdit(old, nw, ds.title ?? []);
                    updateSlide({
                      title: nw,
                      destaqueSpans: { ...ds, title: nextTitleSpans },
                    });
                  }}
                  rows={2}
                  placeholder="Seu título aqui"
                  className="vc-input vc-textarea"
                  style={{ fontSize:17, fontWeight:600 }}
                />
              </div>
              <div>
                <label className="vc-label-sm">Subtítulo</label>
                <textarea
                  ref={subtitleTaRef}
                  aria-label="Subtítulo do card"
                  onFocus={() => { lastTextFieldRef.current = 'subtitle'; }}
                  onSelect={(e) => captureSelection('subtitle', e.currentTarget)}
                  onKeyUp={(e) => captureSelection('subtitle', e.currentTarget)}
                  value={slide.subtitle}
                  onChange={(e) => {
                    const nw = e.target.value;
                    const old = slide.subtitle ?? '';
                    const ds = slide.destaqueSpans && typeof slide.destaqueSpans === 'object' ? slide.destaqueSpans : {};
                    const nextSubSpans = remapDestaqueSpansOnEdit(old, nw, ds.subtitle ?? []);
                    updateSlide({
                      subtitle: nw,
                      destaqueSpans: { ...ds, subtitle: nextSubSpans },
                    });
                  }}
                  rows={3}
                  className="vc-input vc-textarea"
                  style={{ fontSize:17, color:'var(--text-secondary)', fontWeight:400 }}
                />
              </div>
              {isPresentationProject && (
                <div>
                  {/* Direção de arte, parte 5: rótulo acima do título (1 a 3 palavras, caixa alta). */}
                  <label className="vc-label-sm" htmlFor="vc-presentation-eyebrow">Rótulo acima do título</label>
                  <input
                    id="vc-presentation-eyebrow"
                    data-key="presentation-eyebrow"
                    value={slide.eyebrow ?? ''}
                    maxLength={32}
                    placeholder="Ex.: A FESTA"
                    onChange={(e) => updateSlide({ eyebrow: e.target.value })}
                    className="vc-input"
                    style={{ fontSize:15, textTransform:'uppercase', letterSpacing:'0.06em' }}
                  />
                </div>
              )}
              {(creativePreset === 'tendencia_cultura' || slide.useCultureLayout) && (
                <>
                  <div>
                    <label className="vc-label-sm">Texto abaixo da imagem (sandwich)</label>
                    <textarea
                      ref={sandwichBodyTaRef}
                      onFocus={() => { lastTextFieldRef.current = 'bodyAfter'; }}
                      onSelect={(e) => captureSelection('bodyAfterImage', e.currentTarget)}
                      onKeyUp={(e) => captureSelection('bodyAfterImage', e.currentTarget)}
                      value={slide.bodyAfterImage ?? ''}
                      onChange={(e) => {
                        const nw = e.target.value;
                        const old = slide.bodyAfterImage ?? '';
                        const ds = slide.destaqueSpans && typeof slide.destaqueSpans === 'object' ? slide.destaqueSpans : {};
                        const nextB = remapDestaqueSpansOnEdit(old, nw, ds.bodyAfterImage ?? []);
                        updateSlide({
                          bodyAfterImage: nw,
                          destaqueSpans: { ...ds, bodyAfterImage: nextB },
                        });
                      }}
                      rows={4}
                      placeholder={
                        'Parágrafo abaixo da foto no layout editorial. Marque Destaque na barra lateral ou mantenha **trecho** nos slides antigos.'
                      }
                      className="vc-input vc-textarea"
                      style={{ fontSize:17, color:'var(--text-secondary)', fontWeight:400 }}
                    />
                  </div>
                  <div>
                    <label className="vc-label-sm">Superfície (auto = claro/escuro alternado)</label>
                    <select
                      value={slide.cultureTone || ''}
                      onChange={e=>updateSlide({ cultureTone: e.target.value })}
                      className="vc-input"
                      style={{ fontSize:12, height:36 }}
                    >
                      <option value="">Automático</option>
                      <option value="light">Claro</option>
                      <option value="dark">Escuro</option>
                      <option value="accent">Cor Destaques da marca (superfície)</option>
                    </select>
                  </div>
                </>
              )}
              <button
                type="button"
                onMouseDown={(e) => {
                  if (refining) return;
                  e.preventDefault(); // mantém foco no textarea (desktop)
                  e.currentTarget.style.transform = 'scale(0.95)';
                }}
                onTouchStart={(e) => {
                  if (refining) return;
                  // Em touch o blur do textarea acontece ANTES do click — captura a seleção viva agora
                  const ae = typeof document !== 'undefined' ? document.activeElement : null;
                  if (ae === titleTaRef.current) captureSelection('title', titleTaRef.current);
                  else if (ae === subtitleTaRef.current) captureSelection('subtitle', subtitleTaRef.current);
                  else if (ae === sandwichBodyTaRef.current) captureSelection('bodyAfterImage', sandwichBodyTaRef.current);
                  e.currentTarget.style.transform = 'scale(0.95)';
                }}
                onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                onTouchEnd={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                onClick={marcarDestaque}
                disabled={refining}
                title="Aplica a cor Destaques da marca ao trecho selecionado (sem alterar o texto). Use no título, subtítulo ou bloco inferior."
                aria-label="Marcar destaque no texto selecionado"
                style={{
                  width:'100%', minHeight:36, borderRadius:9999, cursor: refining ? 'not-allowed' : 'pointer',
                  border:'1px solid var(--accent)', background:'var(--bg-pearl)', color:'var(--accent)',
                  fontSize:12,
                  display:'flex', alignItems:'center', justifyContent:'center', gap:8,
                  opacity: refining ? 0.5 : 1,
                  transition:'transform 0.1s var(--ease-smooth)',
                  ...BTN_CAPS,
                }}
              >
                <Highlighter size={15} aria-hidden />
                Marcar Destaque
              </button>
              {/* Em apresentação, o pedido vai para a conversa da aba Texto, com Desfazer. */}
              {isPresentationProject && sendSlideChat
                ? <RefineBtn onRefine={(value) => { setChatScope('slide'); sendSlideChat(value); }} busy={refining || chatBusy} label="Refinar com IA" presets={SLIDE_CHAT_SHORTCUTS.filter(item => chartsAvailable || item.id !== 'chart').map(item => item.label)}/>
                : <RefineBtn onRefine={refineSlide} busy={refining} label="Refinar com IA"/>}
              {!isPresentationProject && <button
                onClick={()=>setHookVarsOpen(true)}
                disabled={refining}
                aria-label="Gerar variações de gancho"
                style={{
                  width:'100%', height:36, borderRadius:8, cursor:'pointer',
                  background:'var(--bg-card)', border:'1px solid var(--border)',
                  color:'var(--text-secondary)', fontSize:11,
                  display:'flex', alignItems:'center', justifyContent:'center', gap:6, transition:'all 0.12s',
                  ...BTN_CAPS,
                }}
                onMouseEnter={e=>{e.currentTarget.style.color='var(--text-primary)';e.currentTarget.style.borderColor='var(--accent)';}}
                onMouseLeave={e=>{e.currentTarget.style.color='var(--text-secondary)';e.currentTarget.style.borderColor='var(--border)';}}
              >
                <Zap size={11} style={{ color:'var(--accent)' }}/>Gerar 5 variações de gancho
              </button>}
              <button
                type="button"
                disabled={!String(slide.title || '').trim() && !String(slide.subtitle || '').trim() && !String(slide.bodyAfterImage || '').trim()}
                onClick={() => {
                  updateSlide({
                    title: '',
                    subtitle: '',
                    bodyAfterImage: '',
                    destaqueSpans: undefined,
                  });
                  toast?.(`Textos removidos deste ${isPresentationProject ? 'slide' : 'card'}. Use desfazer se precisar.`, 'success');
                }}
                style={{
                  width:'100%', minHeight:40, borderRadius:11,
                  cursor: (!String(slide.title || '').trim() && !String(slide.subtitle || '').trim() && !String(slide.bodyAfterImage || '').trim()) ? 'not-allowed' : 'pointer',
                  border:'1px solid rgba(239,68,68,.45)', background:'rgba(239,68,68,.08)',
                  color:'var(--danger, #ef4444)', fontSize:12, fontWeight:600,
                  fontFamily:'var(--font-ui)', display:'flex', alignItems:'center',
                  justifyContent:'center', gap:7,
                  opacity: (!String(slide.title || '').trim() && !String(slide.subtitle || '').trim() && !String(slide.bodyAfterImage || '').trim()) ? 0.45 : 1,
                }}
              >
                <Trash2 size={14} aria-hidden/> Limpar textos deste {itemLabel}
              </button>
            </S>)}

            {(tab==='slide' || (tab==='narrativa' && narrativaPanel==='card')) && (
              <S
                title={`Textos de assinatura deste ${itemLabel}`}
                hint={`Vêm preenchidos pelos padrões visuais (Bold Promo, Case Study…). São por ${itemLabel} — deixe vazio para esconder.`}
              >
                <SignatureTextFields slide={slide} creativePreset={creativePreset} itemLabel={itemLabel} updateSlide={updateSlide} />
              </S>
            )}

            {(tab==='imagem'||tab==='slide') && (
              <PerSlideImageRefBlock
                slide={slide}
                itemLabel={itemLabel}
                onChangeExtra={(v) => updateSlide({ imgExtraPrompt: v })}
                onRemoveRef={(key) => removeSlideReference(activeIdx, key)}
                onRenameRef={(key, value) => renameSlideReference(activeIdx, key, value)}
                onPickRef={() => openRefImagePicker(activeIdx)}
                onReuploadRef={(key) => openRefImagePicker(activeIdx, key)}
                onGenerateImage={() => generateSlideImageAt(activeIdx)}
                generateImageBusy={!!slideImgGenBusy[slide.id]}
                generationState={slideImageGenerationState(slide, imageGenerationAvailability || {
                  canGenerate: hasOpenAI,
                  message: 'Confirme seu acesso às imagens em Configurar IA.',
                }, styleKit)}
              />
            )}

            {(tab==='imagem'||tab==='slide') && (<S sectionId="imagem-ajustes" title={slide.canvas?.enabled ? 'Imagem na área da foto' : 'Imagem de fundo'}>
              {slide.bgImage && (
                <div style={{ position:'relative', marginBottom:2, borderRadius:8, overflow:'hidden' }}>
                  <img
                    src={slide.bgImage}
                    alt=""
                    style={{
                      width:'100%',
                      height:80,
                      objectFit:'cover',
                      display:'block',
                      ...(sidebarBgPreviewFilter ? { filter: sidebarBgPreviewFilter } : {}),
                    }}
                  />
                  {/* overlay label showing query */}
                  {slide.imageQuery && (
                    <div style={{
                      position:'absolute', bottom:0, left:0, right:0,
                      background:'linear-gradient(transparent, rgba(0,0,0,0.7))',
                      padding:'12px 8px 6px', fontSize:9,
                      color:'rgba(255,255,255,0.65)', fontFamily:'var(--font-mono)',
                      letterSpacing:'0.04em', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis',
                    }}>{slide.imageQuery}</div>
                  )}
                  {/* action buttons */}
                  <div style={{ position:'absolute', top:5, right:5, display:'flex', gap:4 }}>
                    {slide.imageQuery && (
                      <button onClick={refreshImg} disabled={dalleLoading} aria-label="Nova foto (mesmo tema)" title="Nova foto (mesmo tema)" style={{
                        background:'rgba(0,0,0,0.7)', border:'1px solid rgba(255,255,255,0.1)',
                        color:'#fff', padding:'4px 5px', borderRadius:5, cursor:dalleLoading?'wait':'pointer', display:'flex',
                        opacity:dalleLoading?0.45:1,
                      }}><RefreshCw size={10}/></button>
                    )}
                    <button onClick={()=>updateSlide({bgImage:null, bgImageId:null})} aria-label="Remover imagem" title="Remover imagem" style={{
                      background:'rgba(0,0,0,0.7)', border:'1px solid rgba(255,255,255,0.1)',
                      color:'#fff', padding:'4px 5px', borderRadius:5, cursor:'pointer', display:'flex',
                    }}><Trash2 size={10}/></button>
                  </div>
                </div>
              )}
              <div style={{
                fontSize:11, lineHeight:1.47, letterSpacing:'-0.011em', fontFamily:'var(--font-ui)',
                color:'var(--text-muted)',
                background:'var(--bg-pearl)', border:'1px solid var(--hairline)', borderRadius:11,
                padding:'8px 10px',
              }}>
                {hasOpenAI
                  ? 'Fundo: GPT Image 2. Buscar altera as palavras-chave; ⟳ gera outra imagem com o mesmo tema.'
                  : 'Para gerar fundos com IA, confirme o plano ou a chave em Configurar IA. Até lá, use Upload ou URL.'}
              </div>

              {(() => {
                const bodyCv = (String(slide.bodyAfterImage || '')).trim();
                const sandwichLike =
                  (creativePreset === 'tendencia_cultura' || slide.useCultureLayout) &&
                  !!bodyCv &&
                  (!!slide.bgImage || slideHasPendingPhotoIntent(slide));
                const cultureStatFlatLike =
                  (creativePreset === 'tendencia_cultura' || slide.useCultureLayout) &&
                  !slide.bgImage &&
                  !slideHasPendingPhotoIntent(slide) &&
                  !!bodyCv &&
                  !!(String(slide.subtitle || '').trim());
                const photoInsetBlocked = !!slide.canvas?.enabled || sandwichLike || cultureStatFlatLike;
                const pr = normalizePhotoRegion(slide);
                return (
                  <div>
                    <div style={{
                      fontFamily:'var(--font-mono)',
                      fontSize:10,
                      letterSpacing:'0.06em',
                      fontWeight:600,
                      color:'var(--text-muted)',
                      textTransform:'uppercase',
                      marginBottom:6,
                    }}>Área da foto no {itemLabel}</div>
                    {photoInsetBlocked ? (
                      <div style={{
                        fontSize:11, lineHeight:1.47, color:'var(--text-muted)', fontFamily:'var(--font-ui)',
                        background:'var(--bg-pearl)', border:'1px solid var(--hairline)', borderRadius:11, padding:'8px 10px',
                      }}>
                        Faixa com margens e cantos arredondados só no <strong style={{ fontWeight:600 }}>layout clássico</strong>
                        {' '}(sem canvas e sem sanduíche cultura neste {itemLabel}).
                      </div>
                    ) : (
                      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:4 }}>
                        {PHOTO_REGION_GRID.map((row) => {
                          const active = pr === row.id;
                          return (
                            <button
                              key={row.id}
                              type="button"
                              onClick={() => updateSlide({ photoRegion: row.id })}
                              style={{
                                ...btnStyle(active),
                                flexDirection: 'column',
                                gap: 4,
                                padding: '8px 4px 6px',
                                minHeight: 72,
                              }}
                              aria-label={`${row.lab1} ${row.lab2}`}
                            >
                              <PhotoRegionMiniIcon regionId={row.id} active={active} />
                              <span style={{
                                fontSize:8,
                                fontWeight:600,
                                fontFamily:'var(--font-mono)',
                                letterSpacing:'0.04em',
                                lineHeight:1.15,
                                textAlign:'center',
                                color: active ? '#fff' : 'var(--text-muted)',
                              }}>
                                {row.lab1}<br />{row.lab2}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Action buttons */}
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
                {[
                  { icon:Upload, label:'Upload', action:()=>fileInputRef.current?.click() },
                  { icon:LinkIcon, label:'URL', action:askUrlImg },
                  { icon:Search, label:'Buscar', action:()=>replaceImg() },
                  {
                    icon: Crop,
                    label: 'Recortar',
                    action: () => onOpenImageCrop?.(),
                    disabled: !slide.bgImage,
                  },
                  {
                    icon: Trash2,
                    label: 'Excluir',
                    // Limpa a foto e o enquadramento: sem isto, a próxima imagem
                    // herdava zoom e posição da anterior. As palavras-chave ficam,
                    // para poder gerar outra no mesmo tema. Cmd+Z desfaz.
                    action: () => updateSlide({
                      bgImage: null,
                      bgImageId: null,
                      bgImageFailed: false,
                      bgImageSource: null,
                      bgX: 50,
                      bgY: 50,
                      bgZoom: 100,
                      bgFit: 'cover',
                      bgMirror: false,
                    }),
                    disabled: !slide.bgImage,
                    danger: true,
                  },
                ].map(({ icon: Icon, label, action, disabled, danger })=>(
                  <button
                    key={label}
                    type="button"
                    onClick={action}
                    disabled={disabled}
                    style={{
                      background: disabled ? 'var(--bg-pearl)' : 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      padding:'8px 0',
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      display:'flex', flexDirection:'column',
                      alignItems:'center', gap:4, transition:'all 0.12s',
                      color: 'var(--text-muted)',
                      opacity: disabled ? 0.55 : 1,
                    }}
                    onMouseEnter={(e)=>{
                      if (disabled) return;
                      e.currentTarget.style.color = danger ? '#ff5470' : 'var(--text-primary)';
                      e.currentTarget.style.borderColor = danger ? '#ff5470' : 'var(--accent)';
                    }}
                    onMouseLeave={(e)=>{
                      if (disabled) return;
                      e.currentTarget.style.color='var(--text-muted)';
                      e.currentTarget.style.borderColor='var(--border)';
                    }}
                  >
                    <Icon size={12}/><span style={{ fontSize:11, fontWeight:600, letterSpacing:'-0.011em' }}>{label}</span>
                  </button>
                ))}
              </div>

              {slide.imageQuery && (
                <div style={{
                  fontSize:11, color:'var(--text-muted)', fontFamily:'var(--font-mono)',
                  background:'var(--accent-surface)', border:'1px solid rgba(0,0,0,0.1)',
                  borderRadius:8, padding:'6px 10px', lineHeight:1.5,
                }}>
                  {hasOpenAI ? 'GPT · ' : ''}Palavras-chave · &quot;{slide.imageQuery}&quot;
                </div>
              )}

              {slide.bgImage && (
                <>
                  {slide.canvas?.enabled && (
                    <div style={{
                      fontSize:11, lineHeight:1.47, letterSpacing:'-0.011em', fontFamily:'var(--font-ui)',
                      color:'var(--text-muted)',
                      background:'var(--bg-pearl)', border:'1px solid var(--hairline)', borderRadius:11,
                      padding:'8px 10px',
                    }}>
                      Com <strong style={{ fontWeight:600 }}>composição</strong> ativo, o modo e o foco aplicam-se à{' '}
                      <strong style={{ fontWeight:600 }}>foto dentro da zona de imagem</strong> — arraste a moldura no preview para mudar o quadro.
                    </div>
                  )}
                  <div>
                    <div style={{
                      fontFamily:'var(--font-mono)',
                      fontSize:10,
                      letterSpacing:'0.06em',
                      fontWeight:600,
                      color:'var(--text-muted)',
                      textTransform:'uppercase',
                      marginBottom:6,
                    }}>Modo da imagem</div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:4 }}>
                      {IMAGE_MODE_PRESETS.map((m) => {
                        const on = activeImageModePresetId(slide) === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => updateSlide(m.patch)}
                            style={{
                              ...btnStyle(on),
                              flexDirection: 'column',
                              gap: 2,
                              padding: '8px 6px',
                              minHeight: 52,
                              textAlign: 'center',
                            }}
                            aria-label={`${m.label}: ${m.sub}`}
                          >
                            <span style={{ fontSize:11, fontWeight:600, fontFamily:'var(--font-ui)', letterSpacing:'-0.011em' }}>{m.label}</span>
                            <span style={{ fontSize:9, fontFamily:'var(--font-ui)', opacity: on ? 0.92 : 1, color: on ? 'rgba(255,255,255,0.92)' : 'var(--text-muted)' }}>{m.sub}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div style={{
                      fontFamily:'var(--font-mono)',
                      fontSize:10,
                      letterSpacing:'0.06em',
                      fontWeight:600,
                      color:'var(--text-muted)',
                      textTransform:'uppercase',
                      marginBottom:6,
                    }}>Foco no recorte</div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:4 }}>
                      {LAYOUTS.map((l) => {
                        const active = activeImageFocalLayoutId(slide) === l.id;
                        const [px, py] = IMAGE_FOCAL_XY[l.id];
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => updateSlide({ bgX: px, bgY: py })}
                            style={{
                              ...btnStyle(active),
                              flexDirection: 'column',
                              gap: 4,
                              padding: '8px 4px 6px',
                              minHeight: 76,
                            }}
                            aria-label={`Foco da imagem ${l.posLab[0]} ${l.posLab[1]}`}
                            title={`Ancorar recorte: ${l.posLab.join(' ')}`}
                          >
                            <ImageFocalMiniIcon layoutId={l.id} active={active} />
                            <span style={{
                              fontSize:8,
                              fontWeight:600,
                              fontFamily:'var(--font-mono)',
                              letterSpacing:'0.04em',
                              lineHeight:1.15,
                              textAlign:'center',
                              color: active ? '#fff' : 'var(--text-muted)',
                            }}>
                              {l.posLab[0]}<br />{l.posLab[1]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <Slider label="Posição X fina" value={slide.bgX} min={0} max={100} onChange={v=>updateSlide({bgX:v})}/>
                  <Slider label="Posição Y fina" value={slide.bgY} min={0} max={100} onChange={v=>updateSlide({bgY:v})}/>
                  <Slider
                    label={bgFitKey === 'custom' ? 'Zoom (%)' : 'Escala do recorte'}
                    value={slide.bgZoom}
                    min={50}
                    max={300}
                    onChange={v=>updateSlide({bgZoom:v})}
                  />
                  <Slider label="Escurecimento" value={slide.overlay} min={0} max={100} onChange={v=>updateSlide({overlay:v})}/>
                  {editDoc ? <button type="button" className="vc-btn vc-btn-ghost" style={{ alignSelf:'flex-start', fontSize:12 }}
                    onClick={() => { editDoc(d => applyFormatEditToAll(d, { overlay: slide.overlay })); toast?.('Escurecimento aplicado em todos os cards. Use Desfazer para voltar.', 'success'); }}>
                    Usar este escurecimento em todos os cards
                  </button> : null}
                  <Slider label="Opacidade" value={slide.bgOpacity} min={0} max={100} onChange={v=>updateSlide({bgOpacity:v})}/>
                  <Toggle label="Espelhar horizontalmente" value={slide.bgMirror} onChange={v=>updateSlide({bgMirror:v})}/>
                </>
              )}
            </S>)}

            {(tab==='imagem'||tab==='slide') && (<S title="Padrão sobre o fundo" hint="Textura discreta por cima da cor e da foto (incluída nas exportações).">
              <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
                {BG_PATTERN_OPTIONS.map((opt) => {
                  const on = (slide.bgPattern ?? 'none') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSlide({ bgPattern: opt.id })}
                      style={{
                        width:'100%',
                        textAlign:'left',
                        padding:'10px 12px',
                        borderRadius:10,
                        cursor:'pointer',
                        border:`1px solid ${on ? 'var(--accent)' : 'var(--hairline)'}`,
                        background: on ? 'var(--accent-surface-strong)' : 'var(--bg-card)',
                        fontSize:12,
                        fontWeight:600,
                        fontFamily:'var(--font-ui)',
                        color:'var(--text-primary)',
                        letterSpacing:'-0.011em',
                        transition:'border-color 0.12s, background 0.12s',
                      }}
                    >{opt.label}</button>
                  );
                })}
              </div>
            </S>)}

            {(tab==='layout'||tab==='slide') && (<><details className="vc-adjust-details" style={{ border:'1px solid var(--glass-border-strong)', borderRadius:12, background:'var(--bg-card)' }}>
              <summary style={{
                padding:'10px 12px',
                cursor:'pointer',
                display:'flex',
                alignItems:'center',
                justifyContent:'space-between',
                fontFamily:'var(--font-mono)',
                fontSize:10,
                letterSpacing:'0.06em',
                fontWeight:600,
                color:'var(--text-secondary)',
                textTransform:'uppercase',
                userSelect:'none',
              }}>
                Grade de imagens
                <ChevronDown size={14} strokeWidth={2} style={{ opacity:0.45, flexShrink:0 }} aria-hidden />
              </summary>
              <div style={{ padding:'0 12px 12px' }}>
                <Toggle label="Mostrar grade" value={showPreviewAlignGrid} onChange={setShowPreviewAlignGrid} />
                <p style={{
                  margin:'8px 0 0',
                  fontSize:11,
                  lineHeight:1.47,
                  color:'var(--text-muted)',
                  fontFamily:'var(--font-ui)',
                  letterSpacing:'-0.011em',
                }}>
                  Grelha só no preview do editor — não entra nas exportações.
                </p>
              </div>
            </details>

            <details className="vc-adjust-details" open style={{ border:'1px solid var(--glass-border-strong)', borderRadius:12, background:'var(--bg-card)' }}>
              <summary style={{
                padding:'10px 12px',
                cursor:'pointer',
                display:'flex',
                alignItems:'center',
                justifyContent:'space-between',
                fontFamily:'var(--font-mono)',
                fontSize:10,
                letterSpacing:'0.06em',
                fontWeight:600,
                color:'var(--text-secondary)',
                textTransform:'uppercase',
                userSelect:'none',
              }}>
                Título & subtítulo
                <ChevronDown size={14} strokeWidth={2} style={{ opacity:0.45, flexShrink:0 }} aria-hidden />
              </summary>
              <div style={{ padding:'0 12px 12px', display:'flex', flexDirection:'column', gap:12 }}>
                {slide.canvas?.enabled && (
                  <div style={{
                    fontSize:11, lineHeight:1.47, letterSpacing:'-0.011em', fontFamily:'var(--font-ui)',
                    color:'var(--text-muted)',
                    background:'var(--bg-pearl)', border:'1px solid var(--hairline)', borderRadius:11,
                    padding:'8px 10px',
                  }}>
                    Com composição ativa, esta grade posiciona o texto <strong style={{ fontWeight:600 }}>dentro</strong>
                    {' '}das zonas (junto com «Distância das bordas»).
                    Para mover o quadro inteiro no {itemLabel}, ligue «Mostrar zonas» e arraste a moldura na prévia.
                  </div>
                )}
                <div>
                  <div style={{
                    fontFamily:'var(--font-mono)',
                    fontSize:10,
                    letterSpacing:'0.06em',
                    fontWeight:600,
                    color:'var(--text-muted)',
                    textTransform:'uppercase',
                    marginBottom:6,
                  }}>Layout & posição</div>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:4 }}>
                    {LAYOUTS.map((l) => {
                      const active = slide.layout === l.id;
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => updateSlide({ layout: l.id })}
                          style={{
                            ...btnStyle(active),
                            flexDirection: 'column',
                            gap: 4,
                            padding: '8px 4px 6px',
                            minHeight: 76,
                          }}
                          aria-label={`${l.posLab[0]} ${l.posLab[1]}`}
                          title={`${l.posLab[0]} ${l.posLab[1]}`}
                        >
                          <LayoutMiniIcon layoutId={l.id} active={active} />
                          <span style={{
                            fontSize:8,
                            fontWeight:600,
                            fontFamily:'var(--font-mono)',
                            letterSpacing:'0.04em',
                            lineHeight:1.15,
                            textAlign:'center',
                            color: active ? '#fff' : 'var(--text-muted)',
                          }}>
                            {l.posLab[0]}<br />{l.posLab[1]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <Toggle label="Fundo translúcido ao redor do texto" value={!!slide.textBg} onChange={(v) => updateSlide({ textBg: v })} />
                {slide.textBg && (
                  <Slider label="Opacidade do glass" value={slide.textBgOpacity ?? 55} min={10} max={90} onChange={(v) => updateSlide({ textBgOpacity: v })} />
                )}
                <Slider label="Distância das bordas" value={slide.textInset ?? DEFAULT_SLIDE_TEXT_INSET} min={1} max={20} onChange={(v) => updateSlide({ textInset: v })} />
              </div>
            </details></>)}

            {(tab==='layout'||tab==='slide') && (<S
              title="Ajuste automático"
              hint="Ajusta a foto e o tamanho do texto. Com composição ativa, reorganiza a foto e as zonas de texto juntas para caber dentro da margem do card, sem cortes."
            >
              <button
                type="button"
                onClick={() => {
                  const p = slideAutoAdjustPatch(slide, { creativePreset, fmt });
                  if (!Object.keys(p).length) {
                    toast?.('Nada urgente a ajustar neste cartão.', 'info');
                    return;
                  }
                  updateSlide(p);
                  const parts = [];
                  if (p.bgFit != null || p.bgX != null || p.bgY != null || p.bgZoom != null) parts.push('foto preenchendo a zona');
                  if (p.canvas) parts.push('zonas reorganizadas');
                  if (p.titleSize != null || p.subSize != null || p.bodyAfterSize != null || p.titleLeading != null || p.subLeading != null || p.textInset != null) {
                    parts.push('tipografia calibrada');
                  }
                  if (p.layout != null || p.align != null) parts.push('bloco de texto reposicionado');
                  toast?.(`Ajuste aplicado: ${parts.join(' · ')}.`, 'success');
                }}
                style={{
                  width:'100%', minHeight:40, borderRadius:9999, cursor:'pointer',
                  border:'1px solid var(--accent)',
                  background:'var(--accent)', color:'#fff',
                  fontSize:13, fontWeight:400, fontFamily:'var(--font-ui)', letterSpacing:'-0.011em',
                  display:'flex', alignItems:'center', justifyContent:'center', gap:10,
                  transition:'transform 0.1s var(--ease-smooth)',
                }}
                onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.95)'; }}
                onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
              >
                <SlidersHorizontal size={15} aria-hidden/>
                Ajuste automático
              </button>
            </S>)}

            {(tab==='texto'||tab==='slide') && (<S title="Tamanho">
              <Slider label="Tamanho título"    value={slide.titleSize} min={50} max={180} onChange={v=>updateSlide({titleSize:v})}/>
              <Slider label="Tamanho subtítulo" value={slide.subSize}   min={50} max={180} onChange={v=>updateSlide({subSize:v})}/>
              {(creativePreset === 'tendencia_cultura' || slide.useCultureLayout || !!(String(slide.bodyAfterImage || '').trim())) ? (
                <Slider
                  label="Tamanho — texto abaixo da foto"
                  value={slide.bodyAfterSize ?? slide.subSize ?? 100}
                  min={50}
                  max={180}
                  onChange={(v) => updateSlide({ bodyAfterSize: v })}
                />
              ) : null}
            </S>)}

            {(tab==='texto'||tab==='slide') && (<S title="Estilo do título" hint="Peso e caixa são os controles principais. Espaço entre letras e entre linhas ficam em «Ajustes avançados».">
              <div>
                <label className="vc-label-sm">
                  Peso da fonte
                </label>
                <div className="vc-seg" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                  {[400, 600, 700, 800].map(w => (
                    <button
                      key={w}
                      type="button"
                      className={`vc-seg-item${(slide.titleWeight ?? 800) === w ? ' active' : ''}`}
                      aria-pressed={(slide.titleWeight ?? 800) === w}
                      onClick={() => updateSlide({ titleWeight: w })}
                      style={{ fontWeight: w, fontFamily: effectiveTitleFontFamily(brand) }}
                    >{w}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="vc-label-sm">
                  Caixa
                </label>
                <div className="vc-seg" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                  {[
                    { id:'normal', label:'Normal' },
                    { id:'upper',  label:'AaA → AAA' },
                    { id:'lower',  label:'AaA → aaa' },
                  ].map(c => (
                    <button
                      key={c.id}
                      type="button"
                      className={`vc-seg-item${(slide.titleCase ?? 'normal') === c.id ? ' active' : ''}`}
                      aria-pressed={(slide.titleCase ?? 'normal') === c.id}
                      onClick={() => updateSlide({ titleCase: c.id })}
                      style={{ fontSize: 10 }}
                    >{c.label}</button>
                  ))}
                </div>
              </div>
              {/* Ajustes avançados: tracking + leading do título.
                  Escondidos por default — reduz cognitive overload no
                  domínio Texto (90% dos users não vão mexer aqui). */}
              <details className="vc-adjust-details" style={{ marginTop:6, border:'1px solid var(--hairline)', borderRadius:11, background:'var(--bg-pearl)' }}>
                <summary style={{
                  padding:'10px 12px', cursor:'pointer',
                  display:'flex', alignItems:'center', justifyContent:'space-between',
                  fontFamily:'var(--font-mono)', fontSize:10, letterSpacing:'0.06em',
                  fontWeight:600, color:'var(--text-secondary)', textTransform:'uppercase',
                  userSelect:'none',
                }}>
                  Ajustes avançados (título)
                  <ChevronDown size={14} strokeWidth={2} style={{ opacity:0.45, flexShrink:0 }} aria-hidden/>
                </summary>
                <div style={{ padding:'0 12px 12px' }}>
                  <Slider label="Entre letras (tracking)" value={slide.titleTracking ?? 0} min={-10} max={30} onChange={v=>updateSlide({titleTracking:v})}/>
                  <Slider label="Entre linhas (leading)"  value={slide.titleLeading ?? 105} min={80} max={180} onChange={v=>updateSlide({titleLeading:v})}/>
                </div>
              </details>
            </S>)}

            {/* Subtítulo: tracking/leading também vão atrás de details
                (são ajustes finos, não primary controls). */}
            {(tab==='texto'||tab==='slide') && (<S title="Estilo do subtítulo" hint="Ajustes finos de espaçamento em «Ajustes avançados».">
              <details className="vc-adjust-details" style={{ border:'1px solid var(--hairline)', borderRadius:11, background:'var(--bg-pearl)' }}>
                <summary style={{
                  padding:'10px 12px', cursor:'pointer',
                  display:'flex', alignItems:'center', justifyContent:'space-between',
                  fontFamily:'var(--font-mono)', fontSize:10, letterSpacing:'0.06em',
                  fontWeight:600, color:'var(--text-secondary)', textTransform:'uppercase',
                  userSelect:'none',
                }}>
                  Ajustes avançados (subtítulo)
                  <ChevronDown size={14} strokeWidth={2} style={{ opacity:0.45, flexShrink:0 }} aria-hidden/>
                </summary>
                <div style={{ padding:'0 12px 12px' }}>
                  <Slider label="Entre letras (tracking)" value={slide.subTracking ?? 0} min={-10} max={30} onChange={v=>updateSlide({subTracking:v})}/>
                  <Slider label="Entre linhas (leading)"  value={slide.subLeading ?? 150} min={100} max={220} onChange={v=>updateSlide({subLeading:v})}/>
                </div>
              </details>
            </S>)}

            {(tab==='texto'||tab==='slide') && (<S title="Legibilidade">
              <Toggle label="Sombra no texto" value={slide.textShadow!==false} onChange={v=>updateSlide({textShadow:v})}/>
              <div style={{ marginTop:10, paddingTop:12, borderTop:'1px solid var(--hairline)' }}>
                <button
                  type="button"
                  disabled={!applyTypographyToAllCards || slides.length <= 1}
                  onClick={() => applyTypographyToAllCards?.()}
                  title={slides.length <= 1 ? `Precisa de pelo menos dois ${itemsLabel}` : `Copia tamanhos, espaçamento e legibilidade para todos os ${itemsLabel}`}
                  aria-label={`Aplicar tipografia deste ${itemLabel} a todos os ${itemsLabel}`}
                  style={{
                    width:'100%', minHeight:44,
                    padding:'0 16px',
                    borderRadius:9999,
                    border:'1px solid var(--accent)',
                    background:'var(--accent)',
                    color:'#fff',
                    fontSize:12,
                    fontWeight:600,
                    fontFamily:'var(--font-ui)',
                    letterSpacing:'-0.011em',
                    cursor: (!applyTypographyToAllCards || slides.length <= 1) ? 'not-allowed' : 'pointer',
                    opacity: (!applyTypographyToAllCards || slides.length <= 1) ? 0.45 : 1,
                    display:'flex',
                    alignItems:'center',
                    justifyContent:'center',
                    gap:8,
                    transition:'transform 0.1s var(--ease-smooth), opacity 0.12s',
                  }}
                  onMouseDown={e => { if (slides.length > 1 && applyTypographyToAllCards) e.currentTarget.style.transform = 'scale(0.95)'; }}
                  onMouseUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  <Layers size={14} strokeWidth={2}/>
                  Aplicar em todos os {itemsLabel}
                </button>
                <p style={{
                  margin:'8px 0 0',
                  fontSize:11,
                  lineHeight:1.47,
                  letterSpacing:'-0.011em',
                  color:'var(--text-muted)',
                }}>
                  Usa os ajustes de <strong style={{ fontWeight:600, color:'var(--text-secondary)' }}>Tamanho</strong>,{' '}
                  <strong style={{ fontWeight:600, color:'var(--text-secondary)' }}>Espaçamento</strong>,
                  {' '}<strong style={{ fontWeight:600, color:'var(--text-secondary)' }}>Título &amp; subtítulo</strong>{' '}
                  e <strong style={{ fontWeight:600, color:'var(--text-secondary)' }}>Legibilidade</strong> deste {itemLabel} em todos os {itemsLabel} (não altera textos nem posição no grid).
                </p>
              </div>
            </S>)}

            {(tab==='layout'||tab==='slide') && (() => {
              const movidos = MOVABLE_ELEMENTS.filter((e) => hasElementOffset(slide, e.key));
              return (
                <S
                  title="Posição livre"
                  hint={`Clique no meio de qualquer elemento do ${itemLabel} e arraste. Vale para texto, foto, barra editorial, selo e ornamentos.`}
                >
                  {groupedCultureElements ? (
                    <UnlockGroupedElementsNotice onUnlock={unlockActiveCardElements} itemLabel={itemLabel} />
                  ) : null}
                  {movidos.length ? (
                    <>
                      <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                        {movidos.map((e) => (
                          <button
                            key={e.key}
                            type="button"
                            onClick={() => updateSlide(resetElementOffsetsPatch(slide, e.key))}
                            title={`Repor ${e.label.toLowerCase()} no lugar do layout`}
                            style={{
                              display:'inline-flex', alignItems:'center', gap:5,
                              fontSize:11, padding:'6px 10px', borderRadius:9999,
                              border:'1px solid var(--hairline)', background:'var(--bg-card)',
                              color:'var(--text-secondary)', fontFamily:'var(--font-ui)',
                              cursor:'pointer', letterSpacing:'-0.011em',
                            }}
                          >
                            {e.label}<X size={10} aria-hidden/>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => updateSlide(resetElementOffsetsPatch(slide))}
                        style={{
                          alignSelf:'flex-start', fontSize:11, padding:'7px 14px',
                          borderRadius:9999, border:'1px solid var(--hairline)',
                          background:'var(--bg-card)', color:'var(--text-secondary)',
                          fontFamily:'var(--font-ui)', fontWeight:600, cursor:'pointer',
                        }}
                      >
                        Repor tudo
                      </button>
                    </>
                  ) : !groupedCultureElements ? (
                    <p style={{ fontSize:11, color:'var(--text-muted)', margin:0, lineHeight:1.5, fontFamily:'var(--font-ui)' }}>
                      Nada foi movido neste {itemLabel}. Arraste um elemento na pré-visualização
                      e ele aparece aqui para repor.
                    </p>
                  ) : null}
                </S>
              );
            })()}

            {(tab==='layout'||tab==='slide') && (<S title="Operações">
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
                {[
                  { label:'Duplicar', icon:Copy, action:()=>duplicateSlide(activeIdx), disabled:false },
                  { label:'Apagar', icon:Trash2, action:()=>deleteSlide(activeIdx), disabled:slides.length<=1, danger:true },
                  { label:'Subir', icon:ArrowUp, action:()=>moveSlide(activeIdx,-1), disabled:activeIdx===0 },
                  { label:'Descer', icon:ArrowDown, action:()=>moveSlide(activeIdx,1), disabled:activeIdx===slides.length-1 },
                ].map(({label,icon:Icon,action,disabled,danger})=>(
                  <button key={label} onClick={action} disabled={disabled} style={{
                    background:'var(--bg-card)', border:'1px solid var(--border)',
                    borderRadius:8, padding:'8px 0', cursor:disabled?'not-allowed':'pointer',
                    display:'flex', alignItems:'center', justifyContent:'center', gap:5,
                    fontSize:11, fontWeight:600, fontFamily:'var(--font-ui)',
                    color: disabled ? 'var(--text-muted)' : danger ? '#f87171' : 'var(--text-secondary)',
                    opacity: disabled ? 0.35 : 1, transition:'all 0.12s',
                  }}
                  onMouseEnter={e=>{ if(!disabled) e.currentTarget.style.color = danger ? '#ef4444' : 'var(--text-primary)'; }}
                  onMouseLeave={e=>{ if(!disabled) e.currentTarget.style.color = danger ? '#f87171' : 'var(--text-secondary)'; }}
                  >
                    <Icon size={11}/>{label}
                  </button>
                ))}
              </div>
            </S>)}
          </>
        )}

        {/* Visual (FASE 1 Narrative OS): domínio dedicado ao mood/estética.
            Padrão Visual ganha protagonismo aqui — era enterrado na Marca. */}
        {tab==='visual' && (
          <>
            <S title="Padrão visual" hint={`Paleta, fontes e tipografia de uma vez. Não altera o texto dos ${itemsLabel}.`}>
              <div role="group" aria-label="Aplicar padrão visual em" style={{ display:'flex', gap:6, marginBottom:12 }}>
                {[['all', `Todos os ${itemsLabel}`], ['card', `Este ${itemLabel}`]].map(([scope, label]) => <button key={scope} type="button" className="vc-btn vc-btn-ghost" aria-pressed={visualScope === scope} onClick={() => setVisualScope(scope)} style={{ flex:1, minHeight:44, borderColor:visualScope === scope ? 'var(--accent)' : undefined }}>{label}</button>)}
              </div>
              <VisualStylePicker
                value={visualScope === 'card' ? (slide.visualPresetId || visualPreset) : visualPreset}
                onChange={id => applyVisualPresetCb(id, visualScope, activeIdx)}
                presets={productVisualPresets}
                title=""
                suggestedId={isPresentationProject ? null : suggestVisualPresetForCreative(creativePreset)}
                aspectRatio={isPresentationProject ? '16 / 9' : '4 / 5'}
              />
              {saveCustomVisualPreset ? (
                <div style={{
                  marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--hairline)',
                  display: 'flex', flexDirection: 'column', gap: 8,
                }}>
                  <label className="vc-label-sm" htmlFor="vc-custom-preset-name">Salvar o seu padrão</label>
                  <input
                    id="vc-custom-preset-name"
                    className="vc-input"
                    value={customPresetName}
                    maxLength={50}
                    placeholder="Ex.: Padrão da minha marca"
                    onChange={(event) => setCustomPresetName(event.target.value)}
                  />
                  <button
                    type="button"
                    className="vc-btn"
                    onClick={() => {
                      saveCustomVisualPreset(customPresetName);
                      setCustomPresetName('');
                    }}
                    style={{
                      minHeight: 44, borderRadius: 9999, border: 'none',
                      background: 'var(--accent)', color: 'var(--accent-on-dark, #fff)',
                      fontWeight: 700,
                    }}
                  >
                    <Bookmark size={14} /> Salvar padrão personalizado
                  </button>
                  <p style={{ margin: 0, fontSize: 11, lineHeight: 1.45, color: 'var(--text-muted)' }}>
                    Ele entra nesta biblioteca e fica disponível nos outros projetos deste navegador.
                  </p>
                </div>
              ) : null}
              {onOpenTemplateGallery && <TemplateGalleryEntry onOpen={onOpenTemplateGallery} />}
            </S>
            <S sectionId="visual-elementos" title="Elementos" hint="CTAs e traços premium — clique para inserir; edite texto e cores do item selecionado.">
              <ElementsPanel
                brand={brand}
                slide={slide}
                toast={toast}
                selectedOverlayId={
                  selectedCardElement?.slideId === slide?.id
                    ? parseOverlayMoveKey(selectedCardElement.key)
                    : null
                }
                onInsert={(overlay) => {
                  const next = addOverlayToSlide(slide, overlay);
                  updateSlide({
                    overlays: next.overlays,
                    elementsUnlocked: true,
                  });
                  onSelectCardElement(overlayMoveKey(overlay.id));
                }}
                onSelect={(overlayId) => onSelectCardElement(overlayMoveKey(overlayId))}
                onRemove={(overlayId) => {
                  const next = removeOverlayFromSlide(slide, overlayId);
                  const elementOffsets = { ...(slide.elementOffsets || {}) };
                  delete elementOffsets[`ov_${overlayId}`];
                  updateSlide({ overlays: next.overlays, elementOffsets });
                }}
                onUpdate={(overlays) => updateSlide({ overlays })}
              />
            </S>
          </>
        )}

        {/* FASE 1 final + 6 domínios: outer cobre brand+visual+texto.
            Marca = identidade pura, Visual = mood/paletas, Texto = fontes. */}
        {(tab==='brand' || tab==='visual' || tab==='texto') && (
          <>
            {/* Switcher de perfis de marca — útil pra freelance/agência alternar entre clientes */}
            {tab==='brand' && setBrandsOpen && (
              <S title="Marcas" hint="Troca a marca ativa. O brief fechado abaixo vale só para projetos novos.">
                <button
                  onClick={() => setBrandsOpen(true)}
                  style={{
                    width:'100%', padding:'10px 12px', borderRadius:9, cursor:'pointer',
                    background:'var(--bg-card)', border:'1px solid var(--border)',
                    display:'flex', alignItems:'center', justifyContent:'space-between', gap:10,
                    transition:'all 0.12s',
                  }}
                  onMouseEnter={e=>e.currentTarget.style.borderColor='var(--accent)'}
                  onMouseLeave={e=>e.currentTarget.style.borderColor='var(--border)'}
                >
                  <div style={{ display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
                    <div style={{ display:'flex', gap:2, flexShrink:0 }}>
                      {(() => {
                        const sw = hydrateBrandTextColors(brand);
                        return [brand.bg, brand.titleColor, sw.subtitleColor, sw.textColor, brand.accent];
                      })().map((c,i)=>(
                        <div key={i} style={{ width:14, height:14, borderRadius:3, background:c, border:'1px solid rgba(255,255,255,0.08)' }}/>
                      ))}
                    </div>
                    <div style={{ textAlign:'left', minWidth:0, flex:1 }}>
                      <div style={{ fontSize:12, fontWeight:600, color:'var(--text-primary)', letterSpacing:'-0.011em', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                        {brandRoster.find(b => b.id === activeBrandId)?.name || 'Marca personalizada'}
                      </div>
                      <div style={{ fontSize:10, color:'var(--text-muted)', fontFamily:'var(--font-mono)', letterSpacing:'0.04em' }}>
                        {brandRoster.length} {brandRoster.length === 1 ? 'marca' : 'marcas'}
                        {brandRoster.find(b => b.id === activeBrandId)?.styleKit?.contextMd?.trim() ? ' · contexto ON' : ''}
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={13} color="var(--text-muted)"/>
                </button>
                {appMode === 'criador' && onSaveBrandContext && activeBrandId ? (
                  <button
                    type="button"
                    className="vc-btn vc-btn-ghost"
                    onClick={() => {
                      onSaveBrandContext(activeBrandId, styleKit);
                      toast?.('Contexto deste projeto salvo na marca. Novos projetos herdam.', 'success', 4000);
                    }}
                    style={{ width: '100%', minHeight: 36, fontSize: 12, marginTop: 8 }}
                  >
                    Usar contexto deste projeto na marca
                  </button>
                ) : null}
              </S>
            )}

            {tab==='brand' && appMode !== 'criador' ? (
              <S fold title="Brief da marca" hint="Estilo e texto que só entram em projetos novos">
                <BrandWorkspacePanel
                  part="editors"
                  brandRoster={brandRoster}
                  activeBrandId={activeBrandId}
                  onSaveBrandContext={onSaveBrandContext}
                  projectCount={projectsForBrand(library, activeBrandId).length}
                  toast={toast}
                />
                {onSaveBrandContext && activeBrandId ? (
                  <button
                    type="button"
                    className="vc-btn vc-btn-ghost"
                    onClick={() => {
                      onSaveBrandContext(activeBrandId, styleKit);
                      toast?.('Contexto deste projeto salvo na marca. Novos projetos herdam.', 'success', 4000);
                    }}
                    style={{ width: '100%', minHeight: 36, fontSize: 12 }}
                  >
                    Usar contexto deste projeto na marca
                  </button>
                ) : null}
              </S>
            ) : null}

            {tab==='brand' && (
              <S
                fold
                title="Deste projeto"
                hint={`${activeEntry?.name || 'Projeto'} · brief, estilo, referências e logo só deste projeto.`}
              >
                <ProjectStyleKitPanel
                  key={activeEntry?.id}
                  styleKit={styleKit}
                  setStyleKit={setStyleKit}
                  toast={toast}
                  projectName={activeEntry?.name}
                  projectId={activeDocId || activeEntry?.id}
                  brand={brand}
                  setBrand={setBrand}
                  onAnalyzeBrandTone={analyzeBrandTone}
                  analyzingBrandTone={analyzingBrandTone}
                  hasOpenAI={hasTextAI}
                  onNeedKeys={() => setKeysOpen?.(true)}
                  material={material}
                  isPresentation={fmt === 'apresentacao'}
                />
              </S>
            )}

            {/* Padrão Visual migrado pra aba Visual (FASE 1 Narrative OS).
                Marca agora foca em identidade pura: logo, handle, bio, tom. */}

            {tab==='texto' && (<S title={`Texto nos ${itemsLabel}`} hint={`Padrão da marca para tamanho, tracking e peso. ${itemsLabel[0].toUpperCase() + itemsLabel.slice(1)} novos herdam; ajustes finos por ${itemLabel} continuam na edição individual.`}>
              <div>
                <div style={{
                  fontFamily:'var(--font-mono)',
                  fontSize:10,
                  letterSpacing:'0.06em',
                  fontWeight:600,
                  color:'var(--text-muted)',
                  textTransform:'uppercase',
                  marginBottom:6,
                }}>Tamanho</div>
                <Slider label="Tamanho título" value={brand.textTitleSize ?? 100} min={50} max={180} onChange={v => setBrandTypography({ textTitleSize: v })} />
                <Slider label="Tamanho subtítulo" value={brand.textSubSize ?? 100} min={50} max={180} onChange={v => setBrandTypography({ textSubSize: v })} />
                {(creativePreset === 'tendencia_cultura' || slides.some((s) => s.useCultureLayout || !!(String(s.bodyAfterImage || '').trim()))) ? (
                  <Slider
                    label="Tamanho — texto abaixo da foto"
                    value={brand.textBodyAfterSize ?? brand.textSubSize ?? 100}
                    min={50}
                    max={180}
                    onChange={(v) => setBrandTypography({ textBodyAfterSize: v })}
                  />
                ) : null}
              </div>
              <div style={{ marginTop: 4 }}>
                <div style={{
                  fontFamily:'var(--font-mono)',
                  fontSize:10,
                  letterSpacing:'0.06em',
                  fontWeight:600,
                  color:'var(--text-muted)',
                  textTransform:'uppercase',
                  marginBottom:6,
                }}>Espaçamento — Título</div>
                <Slider label="Entre letras (tracking)" value={brand.textTitleTracking ?? 0} min={-10} max={30} onChange={v => setBrandTypography({ textTitleTracking: v })} />
                <Slider label="Entre linhas (leading)" value={brand.textTitleLeading ?? 105} min={80} max={180} onChange={v => setBrandTypography({ textTitleLeading: v })} />
                <div>
                  <label className="vc-label-sm">Peso da fonte</label>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:4 }}>
                    {[400, 600, 700, 800].map(w => (
                      <button key={w} type="button" onClick={()=>setBrandTypography({ textTitleWeight: w })}
                        style={{
                          padding:'7px 0', borderRadius:6, fontSize:11, cursor:'pointer',
                          fontWeight:w, fontFamily: effectiveTitleFontFamily(brand), transition:'all 0.12s',
                          background: (brand.textTitleWeight ?? 800) === w ? 'var(--text-primary)' : 'var(--bg-card)',
                          border: `1px solid ${(brand.textTitleWeight ?? 800) === w ? 'transparent' : 'var(--border)'}`,
                          color:    (brand.textTitleWeight ?? 800) === w ? 'var(--bg-base)'  : 'var(--text-secondary)',
                        }}
                      >{w}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="vc-label-sm">Caixa do título</label>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:6 }}>
                    {[
                      // Preview-as-label: cada botão mostra "Ab" renderizado no caso real
                      // — usuário vê o efeito antes de clicar. CSS textTransform faz o resto.
                      { id:'normal', label:'Aa',   title:'Como digitado (Title case)',  cssCase:'none',      hint:'Como digitado' },
                      { id:'upper',  label:'Aa',   title:'Tudo MAIÚSCULO',              cssCase:'uppercase', hint:'MAIÚSCULAS' },
                      { id:'lower',  label:'Aa',   title:'tudo minúsculo',              cssCase:'lowercase', hint:'minúsculas' },
                    ].map(c => {
                      const on = (brand.textTitleCase ?? 'normal') === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={()=>setBrandTypography({ textTitleCase: c.id })}
                          title={c.title}
                          aria-label={c.title}
                          aria-pressed={on}
                          style={{
                            display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
                            gap:2, padding:'8px 4px', borderRadius:8, cursor:'pointer',
                            fontFamily:'var(--font-ui)', transition:'all 0.12s',
                            background: on ? 'var(--text-primary)' : 'var(--bg-card)',
                            border: `1px solid ${on ? 'transparent' : 'var(--border)'}`,
                            color:    on ? 'var(--bg-base)' : 'var(--text-secondary)',
                          }}
                        >
                          {/* Preview tipográfico — o "Aa" é renderizado no caso real */}
                          <span style={{
                            fontSize:16, fontWeight:700, lineHeight:1, letterSpacing:'-0.02em',
                            textTransform: c.cssCase,
                          }}>{c.label}</span>
                          <span style={{
                            fontSize:9, fontFamily:'var(--font-mono)',
                            letterSpacing:'0.04em', textTransform:'uppercase',
                            opacity: on ? 0.85 : 0.6,
                          }}>{c.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div style={{ marginTop: 4 }}>
                <div style={{
                  fontFamily:'var(--font-mono)',
                  fontSize:10,
                  letterSpacing:'0.06em',
                  fontWeight:600,
                  color:'var(--text-muted)',
                  textTransform:'uppercase',
                  marginBottom:6,
                }}>Espaçamento — Subtítulo</div>
                <Slider label="Entre letras (tracking)" value={brand.textSubTracking ?? 0} min={-10} max={30} onChange={v => setBrandTypography({ textSubTracking: v })} />
                <Slider label="Entre linhas (leading)" value={brand.textSubLeading ?? 150} min={100} max={220} onChange={v => setBrandTypography({ textSubLeading: v })} />
              </div>
              <div style={{ marginTop:10, paddingTop:12, borderTop:'1px solid var(--hairline)' }}>
                <button
                  type="button"
                  onClick={() => applyBrandTypographyToAllSlides?.()}
                  aria-label={`Aplicar tipografia da marca a todos os ${itemsLabel}`}
                  style={{
                    width:'100%', minHeight:44,
                    padding:'0 16px',
                    borderRadius:9999,
                    border:'1px solid var(--accent)',
                    background:'var(--accent)',
                    color:'#fff',
                    fontSize:12,
                    fontWeight:600,
                    fontFamily:'var(--font-ui)',
                    letterSpacing:'-0.011em',
                    cursor:'pointer',
                    display:'flex',
                    alignItems:'center',
                    justifyContent:'center',
                    gap:8,
                    transition:'transform 0.1s var(--ease-smooth)',
                  }}
                  onMouseDown={e => { e.currentTarget.style.transform = 'scale(0.95)'; }}
                  onMouseUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  <Layers size={14} strokeWidth={2}/>
                  Aplicar tipografia a todos os {itemsLabel}
                </button>
                {canRestoreStyleHierarchy ? (
                  <div data-vc-restore-hierarchy style={{ marginTop:10 }}>
                    <button
                      type="button"
                      onClick={() => restoreStyleHierarchy?.()}
                      style={{
                        width:'100%', minHeight:44, padding:'0 16px', borderRadius:9999,
                        border:'1px solid var(--border)', background:'var(--bg-card)', color:'var(--text-primary)',
                        fontSize:12, fontWeight:600, fontFamily:'var(--font-ui)', letterSpacing:'-0.011em', cursor:'pointer',
                      }}
                    >
                      Restaurar hierarquia do estilo
                    </button>
                    <p style={{ margin:'8px 0 0', fontSize:11, lineHeight:1.47, letterSpacing:'-0.011em', color:'var(--text-muted)' }}>
                      Este projeto ficou com título, subtítulo e apoio no mesmo tamanho-base. Restaurar devolve os tamanhos que o estilo define para capa e miolo, sem mexer no texto nem nas fotos.
                    </p>
                  </div>
                ) : null}
                <p style={{
                  margin:'8px 0 0',
                  fontSize:11,
                  lineHeight:1.47,
                  letterSpacing:'-0.011em',
                  color:'var(--text-muted)',
                }}>
                  Não altera textos nem layout — só copia os valores acima para cada {itemLabel}.
                </p>
              </div>
            </S>)}

            {tab==='brand' && (<S fold sectionId="marca-perfil" title="Perfil Instagram" hint={brand.handle ? `@${String(brand.handle).replace(/^@/, '')}` : `Foto e @ nos ${itemsLabel}`}>
              <div>
                <label className="vc-label-sm">@ Username</label>
                <input
                  value={brand.handle || ''}
                  onChange={e=>setBrand({...brand,handle:e.target.value.replace(/^\s*@+/, '').replace(/\s+/g, '')})}
                  placeholder="@seuperfil"
                  className="vc-input"
                />
              </div>
              <Toggle label={`Mostrar @ nos ${itemsLabel}`} value={brand.showHandle} onChange={v=>setBrand({...brand,showHandle:v})}/>
              <details
                className="vc-adjust-details"
                style={{
                  marginTop: 10,
                  border: '1px solid var(--hairline)',
                  borderRadius: 11,
                  background: 'var(--bg-pearl)',
                }}
              >
                <summary style={{
                  padding: '10px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  letterSpacing: '0.06em',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  textTransform: 'uppercase',
                  userSelect: 'none',
                }}>
                  Posição do @ no {itemLabel}
                  <ChevronDown size={14} strokeWidth={2} style={{ opacity: 0.45, flexShrink: 0 }} aria-hidden />
                </summary>
                <div style={{ padding: '0 12px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <p style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.45, margin: 0, fontFamily: 'var(--font-ui)' }}>
                    Percentagem da largura e da altura do cartão — referência no canto superior esquerdo da pílula. Pode alinhar ao texto ou ao fundo.
                  </p>
                  <Slider label="Da esquerda (%)" value={brand.handleBadgeX ?? 5} min={0} max={100} onChange={(v) => setBrand({ ...brand, handleBadgeX: v })} />
                  <Slider label="Do topo (%)" value={brand.handleBadgeY ?? 4} min={0} max={100} onChange={(v) => setBrand({ ...brand, handleBadgeY: v })} />
                  <button
                    type="button"
                    onClick={() => setBrand({ ...brand, handleBadgeX: 5, handleBadgeY: 4 })}
                    style={{
                      alignSelf: 'flex-start',
                      marginTop: 2,
                      fontSize: 11,
                      padding: '7px 14px',
                      borderRadius: 9999,
                      border: '1px solid var(--hairline)',
                      background: 'var(--bg-card)',
                      color: 'var(--text-secondary)',
                      fontFamily: 'var(--font-ui)',
                      fontWeight: 600,
                      cursor: 'pointer',
                      letterSpacing: '-0.011em',
                    }}
                  >
                    Repor posição padrão
                  </button>
                </div>
              </details>
              <div style={{ marginTop: 10 }}>
                <label className="vc-label-sm">Foto no ícone do @</label>
                {brand.handleAvatar ? (
                  <>
                  <div style={{
                    display:'flex', alignItems:'center', gap:10,
                    background:'var(--bg-card)', border:'1px solid var(--border)',
                    borderRadius:9, padding:10, marginTop:4,
                  }}>
                    <div style={{
                      width:48, height:48, borderRadius:'50%', flexShrink:0,
                      overflow:'hidden',
                      border:'2px solid var(--hairline)',
                      background:`conic-gradient(from 45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)`,
                      padding:2, boxSizing:'border-box',
                    }}>
                    <div style={{
                      width:'100%', height:'100%', borderRadius:'50%', overflow:'hidden',
                      background:'#0a0a0a',
                      display:'flex', alignItems:'center', justifyContent:'center',
                    }}>
                      <img
                        src={brand.handleAvatar}
                        alt=""
                        draggable={false}
                        style={vcHandleAvatarImgStyle(brand)}
                      />
                    </div>
                  </div>
                    <div style={{ flex:1, fontSize:11, color:'var(--text-secondary)', fontFamily:'var(--font-ui)', lineHeight:1.45 }}>
                      Aparece dentro do anel do badge nos {itemsLabel}.
                    </div>
                    <button
                      type="button"
                      onClick={() => setBrand({
                        ...brand,
                        handleAvatar: null,
                        handleAvatarPosX: 50,
                        handleAvatarPosY: 50,
                        handleAvatarRotate: 0,
                        handleAvatarZoom: 100,
                      })}
                      aria-label="Remover foto do perfil" title="Remover foto do perfil"
                      style={{ width:30, height:30, borderRadius:6, border:'1px solid var(--border)', background:'var(--bg-elevated)', color:'#f87171', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}
                    >
                      <Trash2 size={11}/>
                    </button>
                  </div>
                  <details
                    className="vc-adjust-details"
                    open
                    style={{
                      marginTop: 10,
                      border: '1px solid var(--hairline)',
                      borderRadius: 11,
                      background: 'var(--bg-pearl)',
                    }}
                  >
                    <summary style={{
                      padding: '10px 12px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      letterSpacing: '0.06em',
                      fontWeight: 600,
                      color: 'var(--text-secondary)',
                      textTransform: 'uppercase',
                      userSelect: 'none',
                    }}>
                      Enquadramento 360° no círculo
                      <ChevronDown size={14} strokeWidth={2} style={{ opacity: 0.45, flexShrink: 0 }} aria-hidden />
                    </summary>
                    <div style={{ padding: '0 12px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <p style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.45, margin: 0, fontFamily: 'var(--font-ui)' }}>
                        Posição, rotação e zoom valem só para a foto dentro do anel do @ nos {itemsLabel}.
                      </p>
                      <Slider label="Esquerda → direita" value={brand.handleAvatarPosX ?? 50} min={0} max={100} onChange={(v) => setBrand({ ...brand, handleAvatarPosX: v })} />
                      <Slider label="Topo → base" value={brand.handleAvatarPosY ?? 50} min={0} max={100} onChange={(v) => setBrand({ ...brand, handleAvatarPosY: v })} />
                      <Slider label="Rotação (°)" value={brand.handleAvatarRotate ?? 0} min={0} max={360} onChange={(v) => setBrand({ ...brand, handleAvatarRotate: v })} />
                      <Slider label="Zoom no círculo" value={brand.handleAvatarZoom ?? 100} min={85} max={200} onChange={(v) => setBrand({ ...brand, handleAvatarZoom: v })} />
                      <button
                        type="button"
                        onClick={() => setBrand({
                          ...brand,
                          handleAvatarPosX: 50,
                          handleAvatarPosY: 50,
                          handleAvatarRotate: 0,
                          handleAvatarZoom: 100,
                        })}
                        style={{
                          alignSelf: 'flex-start',
                          marginTop: 2,
                          fontSize: 11,
                          padding: '7px 14px',
                          borderRadius: 9999,
                          border: '1px solid var(--hairline)',
                          background: 'var(--bg-card)',
                          color: 'var(--text-secondary)',
                          fontFamily: 'var(--font-ui)',
                          fontWeight: 600,
                          cursor: 'pointer',
                          letterSpacing: '-0.011em',
                        }}
                      >
                        Repor enquadramento
                      </button>
                    </div>
                  </details>
                  </>
                ) : (
                  // Drop-zone do avatar do @: borda sólida hairline, ícone num
                  // círculo accent-surface; hover puxa fundo accent-surface sem
                  // mudar borda pra accent (evita o "tracejado vermelho" agressivo).
                  <label
                    style={{
                      display:'flex', alignItems:'center', gap:12,
                      padding:'12px 14px', minHeight:60, borderRadius:11,
                      cursor:'pointer', marginTop:6,
                      background:'var(--bg-card)', border:'1px solid var(--hairline)',
                      color:'var(--text-secondary)',
                      fontFamily:'var(--font-ui)',
                      transition:'background-color 0.15s var(--ease-smooth), border-color 0.15s var(--ease-smooth)',
                    }}
                    onMouseEnter={e=>{
                      e.currentTarget.style.borderColor='var(--accent)';
                      e.currentTarget.style.background='var(--accent-surface)';
                    }}
                    onMouseLeave={e=>{
                      e.currentTarget.style.borderColor='var(--hairline)';
                      e.currentTarget.style.background='var(--bg-card)';
                    }}
                  >
                    {/* Mesmo placeholder que o card usa sem foto: o anel do
                        Instagram com o emoji dentro, para o painel mostrar o
                        que sai impresso. */}
                    <span style={{
                      width:36, height:36, borderRadius:'50%', flexShrink:0,
                      background:'conic-gradient(from 45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)',
                      padding:2, boxSizing:'border-box',
                      display:'flex', alignItems:'center', justifyContent:'center',
                    }} aria-hidden>
                      <span style={{
                        width:'100%', height:'100%', borderRadius:'50%',
                        background:'var(--bg-elevated)', fontSize:15, lineHeight:1,
                        display:'flex', alignItems:'center', justifyContent:'center',
                      }}>📷</span>
                    </span>
                    <span style={{ display:'flex', flexDirection:'column', gap:2, flex:1, minWidth:0 }}>
                      <span style={{ fontSize:12, fontWeight:600, color:'var(--text-primary)', letterSpacing:'-0.011em', lineHeight:1.3 }}>
                        Carregar foto de perfil
                      </span>
                      <span style={{ fontSize:10, color:'var(--text-muted)', letterSpacing:'-0.005em' }}>
                        Sem foto, os {itemsLabel} mostram 📷 · PNG · JPG · WebP até 2&nbsp;MB
                      </span>
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      style={{ display:'none' }}
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 2 * 1024 * 1024) {
                          toast?.('Imagem muito grande. Máximo 2MB.', 'error');
                          e.target.value = '';
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => setBrand({ ...brand, handleAvatar: reader.result });
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
            </S>)}

            {tab==='brand' && resolvePresetChromeDetalhado(brand).ocultos.length > 0 && (
              <p
                role="note"
                data-vc-signature-hint
                style={{ margin:'4px 0 8px', padding:'8px 10px', borderRadius:8, fontSize:12, lineHeight:1.45,
                  color:'var(--text-secondary)', background:'var(--bg-card)', border:'1px solid var(--border)' }}
              >
                Este estilo tem espaço para a sua marca. Preencha o @ ou o nome, ou escreva seu texto nos campos abaixo, para que apareça nos cards. Enquanto estiver vazio, nada provisório é impresso.
              </p>
            )}

            {tab==='brand' && (
              <S
                fold
                sectionId="marca-barra"
                title="Barra editorial (topo)"
                hint="Esquerda, centro e ano. Vazio esconde."
              >
                <div>
                  <label className="vc-label-sm">Esquerda</label>
                  <input
                    value={textoParaEdicao(brand.cultureHeaderLeft)}
                    onChange={e=>setBrand({ ...brand, cultureHeaderLeft: e.target.value })}
                    className="vc-input"
                    placeholder="@seuperfil"
                    style={{ fontSize:12 }}
                  />
                </div>
                <div>
                  <label className="vc-label-sm">Centro</label>
                  <input
                    value={textoParaEdicao(brand.cultureHeaderCenter)}
                    onChange={e=>setBrand({ ...brand, cultureHeaderCenter: e.target.value })}
                    className="vc-input"
                    placeholder="Sua categoria"
                    style={{ fontSize:12 }}
                  />
                </div>
                <div>
                  <label className="vc-label-sm">Direita (ano)</label>
                  <input
                    value={textoParaEdicao(brand.cultureHeaderYear)}
                    onChange={e=>setBrand({ ...brand, cultureHeaderYear: e.target.value })}
                    className="vc-input"
                    placeholder="2026"
                    style={{ fontSize:12 }}
                  />
                </div>
                <BarraTamanho campo="cultureHeaderScale" rotulo="Tamanho da barra" />
              </S>
            )}

            {tab==='brand' && (
              <S
                fold
                sectionId="marca-selo"
                title="Selo do rodapé"
                hint={String(textoParaEdicao(brand.footerPillText) || '').trim() || 'CTA, hashtag ou @. Vazio esconde.'}
              >
                <div>
                  <label className="vc-label-sm">Texto</label>
                  <input
                    value={textoParaEdicao(brand.footerPillText)}
                    onChange={e=>setBrand({ ...brand, footerPillText: e.target.value })}
                    className="vc-input"
                    placeholder="#suahashtag"
                    style={{ fontSize:12 }}
                  />
                </div>
                {String(textoParaEdicao(brand.footerPillText) || '').trim() ? (
                  <>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                      <div>
                        <label className="vc-label-sm">Fundo</label>
                        <input
                          type="color"
                          value={brand.footerPillBg || brand.accent || '#0a0a0a'}
                          onChange={e=>setBrand({ ...brand, footerPillBg: e.target.value })}
                          aria-label="Cor de fundo do selo"
                          style={{ width:'100%', height:32, padding:0, border:'1px solid var(--border)', borderRadius:6, background:'none', cursor:'pointer' }}
                        />
                      </div>
                      <div>
                        <label className="vc-label-sm">Texto</label>
                        <input
                          type="color"
                          value={footerPillColors(brand).fg}
                          onChange={e=>setBrand({ ...brand, footerPillFg: e.target.value })}
                          aria-label="Cor do texto do selo"
                          style={{ width:'100%', height:32, padding:0, border:'1px solid var(--border)', borderRadius:6, background:'none', cursor:'pointer' }}
                        />
                      </div>
                    </div>
                    <label style={{ display:'flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-secondary)', cursor:'pointer' }}>
                      <input
                        type="checkbox"
                        checked={brand.footerPillArrow !== false}
                        onChange={e=>setBrand({ ...brand, footerPillArrow: e.target.checked })}
                      />
                      Mostrar seta circular
                    </label>
                    <BarraTamanho campo="footerPillScale" rotulo="Tamanho do selo" />
                  </>
                ) : null}
              </S>
            )}

            {tab==='brand' && (
              <S
                fold
                sectionId="marca-rodape"
                title="Barra do rodapé"
                hint="Três colunas. Use rótulo|valor. Vazio esconde."
              >
                {[
                  ['footerBarLeft', 'Esquerda', 'Tema|Growth'],
                  ['footerBarCenter', 'Centro', 'Por|@seuperfil'],
                  ['footerBarRight', 'Direita', 'Salve|↓'],
                ].map(([campo, rotulo, exemplo]) => (
                  <div key={campo}>
                    <label className="vc-label-sm">{rotulo}</label>
                    <input
                      value={textoParaEdicao(brand[campo])}
                      onChange={e=>setBrand({ ...brand, [campo]: e.target.value })}
                      className="vc-input"
                      placeholder={exemplo}
                      style={{ fontSize:12 }}
                    />
                  </div>
                ))}
                <BarraTamanho campo="footerBarScale" rotulo="Tamanho do rodapé" />
              </S>
            )}

            {tab==='brand' && (
              <S fold sectionId="marca-ornamentos" title="Ornamentos" hint="Estrela, contador e subtítulo.">
                {[
                  ['showStarOrnament', 'Estrela de 8 pontas acima do título', false],
                  ['showPageBadge', 'Contador N/M no canto superior', false],
                  ['subtitleVisible', 'Mostrar subtítulo', true],
                ].map(([campo, rotulo, padrao]) => (
                  <label key={campo} style={{ display:'flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-secondary)', cursor:'pointer' }}>
                    <input
                      type="checkbox"
                      checked={brand[campo] ?? padrao}
                      onChange={e=>setBrand({ ...brand, [campo]: e.target.checked })}
                    />
                    {rotulo}
                  </label>
                ))}
                              {brand.showPageBadge && (
                  <BarraTamanho campo="pageBadgeScale" rotulo="Tamanho do contador N/M" />
                )}
              </S>
            )}

            {tab==='brand' && (
              <S
                fold
                sectionId="marca-logo"
                title="Logo nos cards"
                hint={`Padrão da marca e ajuste do ${itemLabel} ${activeIdx + 1}. A logo do projeto fica em Deste projeto.`}
              >
                <SlideLogoPanel
                  key={`${activeEntry?.id}-${slide.id}`}
                  slide={slide}
                  updateSlide={updateSlide}
                  toast={toast}
                  styleKit={styleKit}
                  setStyleKit={setStyleKit}
                  brand={brand}
                  setBrand={setBrand}
                  setSlides={setSlides}
                  editDoc={editDoc}
                  onSaveBrandLogo={onSaveBrandLogo}
                  cardIndex={activeIdx}
                  selectedSlideIds={selectedSlideIds}
                />
              </S>
            )}

            {tab==='brand' && (<S fold title="Identidade verbal" hint={(() => {
              const filled = [brand.bio, brand.positioning, brand.defaultTone, brand.defaultAudience, brand.signature, brand.links].filter((value) => String(value || '').trim()).length;
              return filled ? `${filled} de 6 preenchidos · a IA usa isto na geração` : 'Bio, tom, público e assinatura. A IA usa isto na geração.';
            })()}>
              <div>
                <label className="vc-label-sm">Bio / o que faço</label>
                <textarea
                  value={brand.bio || ''} onChange={e=>setBrand({...brand,bio:e.target.value})} rows={2}
                  placeholder="Ex: Estrategista de marca para indústria estética. Decodifico mercado e marcas."
                  className="vc-input vc-textarea" style={{ resize:'vertical', minHeight:54 }}
                />
              </div>
              <div>
                <label className="vc-label-sm">Posicionamento</label>
                <textarea
                  value={brand.positioning || ''} onChange={e=>setBrand({...brand,positioning:e.target.value})} rows={2}
                  placeholder="Ex: Conteúdo estratégico, sem motivacional. Dois passos à frente do óbvio."
                  className="vc-input vc-textarea" style={{ resize:'vertical', minHeight:54 }}
                />
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                <div>
                  <label className="vc-label-sm">Tom padrão</label>
                  <input
                    value={brand.defaultTone || ''} onChange={e=>setBrand({...brand,defaultTone:e.target.value})}
                    placeholder="Ex: direto, provocativo"
                    className="vc-input"
                  />
                </div>
                <div>
                  <label className="vc-label-sm">Público</label>
                  <input
                    value={brand.defaultAudience || ''} onChange={e=>setBrand({...brand,defaultAudience:e.target.value})}
                    placeholder="Ex: empreendedores"
                    className="vc-input"
                  />
                </div>
              </div>
              <div>
                <label className="vc-label-sm">Assinatura / CTA recorrente</label>
                <input
                  value={brand.signature || ''} onChange={e=>setBrand({...brand,signature:e.target.value})}
                  placeholder='Ex: "Salve para revisar antes da próxima campanha."'
                  className="vc-input"
                />
              </div>
              <div>
                <label className="vc-label-sm">Links / site / portfolio</label>
                <input
                  value={brand.links || ''} onChange={e=>setBrand({...brand,links:e.target.value})}
                  placeholder="Ex: site.com.br · linktr.ee/marca"
                  className="vc-input"
                />
              </div>
            </S>)}

            {tab==='visual' && (<><S title="Paletas prontas">
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
                {PALETTES.map(p=>(
                  <button
                    key={p.name}
                    type="button"
                    className="palette-swatch"
                    aria-label={`Paleta ${p.name}`}
                    onClick={() =>
                      setBrand((b) => ({
                        ...b,
                        visualIdentityLocked: true,
                        bg: p.bg,
                        titleColor: p.title,
                        subtitleColor: p.subtitle,
                        textColor: p.text,
                        accent: p.accent,
                      }))
                    }
                    style={{
                      background:'var(--bg-card)',
                      border: brandMatchesPalette(brand, p)
                        ? '2px solid var(--accent)'
                        : '1px solid var(--border)',
                      borderRadius:8, padding:'10px 10px 8px', textAlign:'left', cursor:'pointer',
                      transition:'all 0.15s',
                    }}
                  >
                    <div style={{ display:'flex', flexWrap:'wrap', gap:4, marginBottom:6 }}>
                      {[p.bg, p.title, p.subtitle, p.text, p.accent].map((c,i)=>(
                        <div key={i} style={{ width:18, height:18, borderRadius:4, background:c, border:'1px solid rgba(255,255,255,0.08)', flexShrink:0 }}/>
                      ))}
                    </div>
                    <div style={{ fontSize:10, color:'var(--text-secondary)', fontFamily:'var(--font-ui)', fontWeight:600, letterSpacing:'0.02em' }}>{p.name}</div>
                  </button>
                ))}
              </div>
            </S>

            <S title="Cores manuais" hint={`Fundo de cada ${itemLabel}. A cor do texto fica na aba Texto.`}>
              <ColorRow label="Fundo" value={brand.bg} onChange={v=>setBrand({...brand,bg:v,visualIdentityLocked:true})}/>
              <Toggle
                label={`Intercalar fundo entre ${itemsLabel}`}
                value={!!brand.interleaveBg}
                  onChange={(v) => setBrand({
                    ...brand,
                    visualIdentityLocked: true,
                  interleaveBg: v,
                  ...((v && !(String(brand.bgAlternate || '').trim())) ? { bgAlternate: '#f5f5f7' } : {}),
                })}
              />
              {brand.interleaveBg ? (
                <div style={{
                  fontSize:11, lineHeight:1.47, letterSpacing:'-0.011em', fontFamily:'var(--font-ui)',
                  color:'var(--text-muted)', marginTop:-4, marginBottom:2,
                }}>
                  {itemsLabel[0].toUpperCase() + itemsLabel.slice(1)} 1 e 3 usam «Fundo» · 2 e 4 usam a segunda cor. Um «Fundo por {itemLabel}» substitui esta regra nesse {itemLabel}.
                </div>
              ) : null}
              {brand.interleaveBg ? (
                <ColorRow
                  label="Segundo fundo"
                  value={(brand.bgAlternate && String(brand.bgAlternate).trim()) ? brand.bgAlternate : '#f5f5f7'}
                  onChange={v=>setBrand({ ...brand, bgAlternate: v, visualIdentityLocked: true })}
                />
              ) : null}
            </S>
            </>)}

            {tab==='texto' && (<>
            <S title="Fontes próprias (arquivo)" hint="WOFF2, WOFF, TTF ou OTF até 5MB. As listas abaixo (Google) ficam como reserva se o arquivo não tiver todos os pesos.">
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                <div>
                  <label className="vc-label-sm">Ficheiro — títulos da marca</label>
                  {brand.customTitleFont?.dataUrl ? (
                    <div style={{
                      display:'flex', alignItems:'center', gap:10, marginTop:4,
                      background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:9, padding:10,
                    }}>
                      <div
                        style={{
                          fontSize:18, fontWeight:600, color:'var(--text-primary)', fontFamily: effectiveTitleFontFamily(brand),
                          letterSpacing:'-0.022em', lineHeight:1, flex:1, minWidth:0,
                        }}
                      >
                        Aa
                      </div>
                      <div style={{ fontSize:10, color:'var(--text-muted)', fontFamily:'var(--font-mono)', maxWidth:140, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }} title={brand.customTitleFont.fileName}>
                        {brand.customTitleFont.fileName || 'fonte-título'}
                      </div>
                      <button
                        type="button"
                        onClick={() => setBrand({ ...brand, customTitleFont: null })}
                        aria-label="Remover fonte de título" title="Remover fonte de título"
                        style={{ width:30, height:30, borderRadius:6, border:'1px solid var(--border)', background:'var(--bg-elevated)', color:'#f87171', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}
                      >
                        <Trash2 size={11}/>
                      </button>
                    </div>
                  ) : (
                    <label
                      style={{
                        display:'flex', alignItems:'center', gap:12,
                        padding:'10px 14px', minHeight:54, borderRadius:11,
                        cursor:'pointer', marginTop:6,
                        background:'var(--bg-card)', border:'1px solid var(--hairline)',
                        fontFamily:'var(--font-ui)',
                        transition:'background-color 0.15s var(--ease-smooth), border-color 0.15s var(--ease-smooth)',
                      }}
                      onMouseEnter={e=>{
                        e.currentTarget.style.borderColor='var(--accent)';
                        e.currentTarget.style.background='var(--accent-surface)';
                      }}
                      onMouseLeave={e=>{
                        e.currentTarget.style.borderColor='var(--hairline)';
                        e.currentTarget.style.background='var(--bg-card)';
                      }}
                    >
                      <span style={{
                        width:30, height:30, borderRadius:'50%', flexShrink:0,
                        display:'flex', alignItems:'center', justifyContent:'center',
                        background:'var(--accent-surface)', color:'var(--accent)',
                      }} aria-hidden>
                        <Upload size={13} strokeWidth={2.25}/>
                      </span>
                      <span style={{ display:'flex', flexDirection:'column', gap:2, flex:1, minWidth:0 }}>
                        <span style={{ fontSize:12, fontWeight:600, color:'var(--text-primary)', letterSpacing:'-0.011em', lineHeight:1.3 }}>
                          Carregar fonte do título
                        </span>
                        <span style={{ fontSize:10, color:'var(--text-muted)', letterSpacing:'-0.005em' }}>
                          WOFF2 · WOFF · TTF · OTF — até 5&nbsp;MB
                        </span>
                      </span>
                      <input
                        type="file"
                        accept=".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf"
                        style={{ display:'none' }}
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const max = 5 * 1024 * 1024;
                          if (file.size > max) {
                            toast?.('Arquivo muito grande. Máximo de 5 MB.', 'error');
                            e.target.value = '';
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => setBrand({
                            ...brand,
                            customTitleFont: {
                              dataUrl: reader.result,
                              format: guessFontFileFormat(file),
                              fileName: file.name,
                            },
                          });
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
                <div>
                  <label className="vc-label-sm">Ficheiro — corpo / subtítulo</label>
                  {brand.customBodyFont?.dataUrl ? (
                    <div style={{
                      display:'flex', alignItems:'center', gap:10, marginTop:4,
                      background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:9, padding:10,
                    }}>
                      <div
                        style={{
                          fontSize:14, fontWeight:400, color:'var(--text-primary)', fontFamily: effectiveBodyFontFamily(brand),
                          letterSpacing:'-0.011em', lineHeight:1.35, flex:1, minWidth:0,
                        }}
                      >
                        Texto de exemplo
                      </div>
                      <div style={{ fontSize:10, color:'var(--text-muted)', fontFamily:'var(--font-mono)', maxWidth:140, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }} title={brand.customBodyFont.fileName}>
                        {brand.customBodyFont.fileName || 'fonte-corpo'}
                      </div>
                      <button
                        type="button"
                        onClick={() => setBrand({ ...brand, customBodyFont: null })}
                        aria-label="Remover fonte de corpo" title="Remover fonte de corpo"
                        style={{ width:30, height:30, borderRadius:6, border:'1px solid var(--border)', background:'var(--bg-elevated)', color:'#f87171', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}
                      >
                        <Trash2 size={11}/>
                      </button>
                    </div>
                  ) : (
                    <label
                      style={{
                        display:'flex', alignItems:'center', gap:12,
                        padding:'10px 14px', minHeight:54, borderRadius:11,
                        cursor:'pointer', marginTop:6,
                        background:'var(--bg-card)', border:'1px solid var(--hairline)',
                        fontFamily:'var(--font-ui)',
                        transition:'background-color 0.15s var(--ease-smooth), border-color 0.15s var(--ease-smooth)',
                      }}
                      onMouseEnter={e=>{
                        e.currentTarget.style.borderColor='var(--accent)';
                        e.currentTarget.style.background='var(--accent-surface)';
                      }}
                      onMouseLeave={e=>{
                        e.currentTarget.style.borderColor='var(--hairline)';
                        e.currentTarget.style.background='var(--bg-card)';
                      }}
                    >
                      <span style={{
                        width:30, height:30, borderRadius:'50%', flexShrink:0,
                        display:'flex', alignItems:'center', justifyContent:'center',
                        background:'var(--accent-surface)', color:'var(--accent)',
                      }} aria-hidden>
                        <Upload size={13} strokeWidth={2.25}/>
                      </span>
                      <span style={{ display:'flex', flexDirection:'column', gap:2, flex:1, minWidth:0 }}>
                        <span style={{ fontSize:12, fontWeight:600, color:'var(--text-primary)', letterSpacing:'-0.011em', lineHeight:1.3 }}>
                          Carregar fonte do corpo
                        </span>
                        <span style={{ fontSize:10, color:'var(--text-muted)', letterSpacing:'-0.005em' }}>
                          WOFF2 · WOFF · TTF · OTF — até 5&nbsp;MB
                        </span>
                      </span>
                      <input
                        type="file"
                        accept=".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf"
                        style={{ display:'none' }}
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const max = 5 * 1024 * 1024;
                          if (file.size > max) {
                            toast?.('Arquivo muito grande. Máximo de 5 MB.', 'error');
                            e.target.value = '';
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => setBrand({
                            ...brand,
                            customBodyFont: {
                              dataUrl: reader.result,
                              format: guessFontFileFormat(file),
                              fileName: file.name,
                            },
                          });
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            </S>

            <FontPairingPicker
              brand={brand}
              onApply={(p) => setBrandTypography({
                titleFont: p.titleFont,
                bodyFont: p.bodyFont,
                textTitleWeight: clampTitleWeight(p.titleFont, p.textTitleWeight),
              })}
            >
              <FontPicker title="Fonte — Título" fonts={TITLE_FONTS} active={brand.titleFont} onChange={val=>setBrand({...brand,titleFont:val})}/>
              <FontPicker title="Fonte — Corpo"  fonts={BODY_FONTS}  active={brand.bodyFont}  onChange={val=>setBrand({...brand,bodyFont:val})}/>
            </FontPairingPicker>
            </>)}
          </>
        )}

        {/* Conteúdo base — painel ADD CONTEÚDO */}
        {tab==='narrativa' && narrativaPanel==='material' && (
          <>
            <S
              title="Conteúdo base"
              hint={`Texto, anotação ou rascunho que a IA usará como matéria-prima ao gerar/refinar ${itemsLabel}. Pode ser longo.`}
            >
              <button
                type="button"
                className="vc-btn vc-btn-ghost"
                onClick={() => setImportTextOpen(true)}
                style={{ width: '100%', minHeight: 44, marginBottom: 8, justifyContent: 'flex-start', gap: 8 }}
              >
                <FileText size={14} /> Importar texto (1 página = 1 {itemLabel})
              </button>
              <textarea
                value={material.content || ''}
                onChange={e => updateBoundedMaterialField('content', e.target.value)}
                rows={8}
                aria-invalid={!!contentOverage}
                aria-describedby="vc-material-content-count"
                placeholder={'Ex: cole aqui sua transcrição de aula, post antigo, outline do tema, ' +
                  'pesquisa de mercado, depoimentos de clientes, notas de leitura...\n\n' +
                  'A IA usa este texto como base de fatos antes de inventar.'}
                className="vc-input vc-textarea"
                style={{ minHeight:140, resize:'vertical', lineHeight:1.5 }}
              />
              <div
                id="vc-material-content-count"
                role={contentOverage ? 'alert' : 'status'}
                style={{
                  fontSize:10,
                  color:contentOverage ? 'var(--danger-text)' : 'var(--text-muted)',
                  fontFamily:'var(--font-mono)', letterSpacing:'0.04em', textAlign:'right', lineHeight:1.45,
                }}
              >
                {contentLength.toLocaleString('pt-BR')} / {materialLimits.content.toLocaleString('pt-BR')} caracteres
                {contentOverage
                  ? ` · reduza ${contentOverage.excess.toLocaleString('pt-BR')} para gerar; seu texto completo foi preservado.`
                  : ''}
              </div>
            </S>

            <S
              title="Fontes & referências"
              hint="URLs (uma por linha ou várias separadas por espaço): ao gerar o carrossel, o app tenta ler o texto da página no servidor e envia esse conteúdo à IA — sem isso os modelos não abrem links. Sites com paywall, login forte ou só JavaScript podem falhar."
            >
              <textarea
                value={material.sources || ''}
                onChange={e => updateBoundedMaterialField('sources', e.target.value)}
                rows={6}
                placeholder={'https://hbr.org/...\n' +
                  'Pesquisa Edelman Trust Barometer 2026\n' +
                  '"O luxo deixou de ser status. Virou tempo." — entrevista X\n' +
                  '@autor.referência'}
                className="vc-input vc-textarea"
                style={{ minHeight:110, resize:'vertical', lineHeight:1.5, fontFamily:'var(--font-mono)', fontSize:11 }}
              />
            </S>

            <S
              title="Contexto extra para o prompt"
              hint="Instruções específicas que a IA deve seguir nesta geração. Sobrepõe regras default."
            >
              <textarea
                value={material.context || ''}
                onChange={e => updateBoundedMaterialField('context', e.target.value)}
                rows={4}
                placeholder={'Ex: "Evite jargão técnico, foque em casos brasileiros. ' +
                  'Use linguagem mais informal. Cite dados quando relevante. ' +
                  'Não use a palavra X. Termine sempre com pergunta provocativa."'}
                className="vc-input vc-textarea"
                style={{ minHeight:80, resize:'vertical', lineHeight:1.5 }}
              />
            </S>

            <S title="Atalhos rápidos">
              {/* Hierarquia: CTA primário full-width, Limpar como link sutil.
                  Era grid 1fr-1fr que forçava 'Gerar com este material' a
                  quebrar em 2 linhas (apertado e feio). */}
              <button
                onClick={() => !hasMaterialOverage && setSetupOpen(true)}
                disabled={hasMaterialOverage}
                title={hasMaterialOverage ? 'Reduza os campos acima até os limites indicados para gerar sem perder conteúdo.' : undefined}
                style={{
                  width:'100%', height:44, borderRadius:9999,
                  background:'var(--accent)', border:'none',
                  color:'#fff', fontSize:12,
                  display:'flex', alignItems:'center', justifyContent:'center', gap:8,
                  whiteSpace:'nowrap',
                  opacity:hasMaterialOverage ? 0.55 : 1,
                  cursor:hasMaterialOverage ? 'not-allowed' : 'pointer',
                  transition:'background-color 0.15s var(--ease-smooth), transform 0.1s var(--ease-smooth)',
                  ...BTN_CAPS,
                }}
              >
                <Sparkles size={14}/>Gerar com este material
              </button>
              <button
                onClick={() => setMaterial({ ...material, content: '', sources: '', context: '', refProfileId: null })}
                disabled={!materialHasUserInput(material)}
                style={{
                  alignSelf:'center', minHeight:32, padding:'4px 12px',
                  cursor: !materialHasUserInput(material) ? 'not-allowed' : 'pointer',
                  border:'none', background:'transparent',
                  color:'var(--text-muted)', fontSize:11,
                  display:'inline-flex', alignItems:'center', gap:5,
                  opacity: !materialHasUserInput(material) ? 0.4 : 1,
                  transition:'color 0.12s',
                  ...BTN_CAPS,
                }}
              >
                <Trash2 size={11}/>Limpar tudo
              </button>
            </S>
          </>
        )}

        {/* HOME / Storyboard — visão geral do projeto. Sequência de cards,
            estatísticas, fluxo narrativo. "Mesa criativa" cinematográfica. */}
        {tab==='home' && (
          <>
            <S
              title="Projetos"
              hint="Abra um projeto desta marca, ou crie outro."
            >
              <BrandWorkspacePanel
                part="switcher"
                brandRoster={brandRoster}
                activeBrandId={activeBrandId}
                onSelectBrand={onSelectBrand || (() => {})}
                onOpenBrands={setBrandsOpen ? () => setBrandsOpen(true) : null}
                projectCount={projectsForPanel(library, activeBrandId, activeDocId || activeEntry?.id).length}
                toast={toast}
              />
              <div
                role="group"
                aria-label="Tipo de projeto para criar"
                style={{
                  display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4,
                  padding: 4, marginBottom: 10, borderRadius: 10,
                  border: '1px solid var(--glass-border-strong)', background: 'var(--bg-card)',
                }}
              >
                {HOME_CREATION_TYPES.map(({ id, label, name, eyebrow, format, flow, icon: Icon }) => {
                  const active = homeCreationType === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      aria-label={id === 'apresentacao' ? 'Apresentação' : 'Carrossel'}
                      title={`${name}: ${eyebrow}. ${format}. ${flow}.`}
                      onClick={() => setHomeCreationType(id)}
                      style={{
                        minHeight: 58, padding: '8px 7px', borderRadius: 8,
                        border: active ? '1px solid var(--accent)' : '1px solid transparent',
                        background: active ? 'var(--accent-surface)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                        cursor: 'pointer', fontSize: 11, fontWeight: 650,
                        fontFamily: 'var(--font-ui)', display: 'flex',
                        alignItems: 'flex-start', justifyContent: 'flex-start', gap: 6, textAlign: 'left',
                      }}
                    >
                      <Icon size={13} color={active ? 'var(--accent)' : 'currentColor'} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                        <span style={{ color: 'var(--text-primary)', lineHeight: 1.2 }}>{label}</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: 8.5, lineHeight: 1.25, fontWeight: 500 }}>{format}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div
                role="list"
                aria-label="Projetos da marca"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 8,
                  maxHeight: 280,
                  overflowY: 'auto',
                  paddingRight: 2,
                }}
              >
                {projectsForPanel(library, activeBrandId, activeDocId || activeEntry?.id).length === 0 ? (
                  <div style={{
                    gridColumn: '1 / -1',
                    padding: '14px 12px',
                    borderRadius: 12,
                    border: '1px dashed var(--glass-border-strong)',
                    fontSize: 12,
                    color: 'var(--text-muted)',
                    lineHeight: 1.45,
                    textAlign: 'center',
                  }}>
                    Nenhum projeto nesta marca ainda. Crie Comunica ou Apresenta.
                  </div>
                ) : null}
                {[...projectsForPanel(library, activeBrandId, activeDocId || activeEntry?.id)]
                  // MF-14: o projeto aberto vem primeiro, mesmo de outra marca.
                  .sort((a, b) => Number(b.id === (activeDocId || activeEntry?.id)) - Number(a.id === (activeDocId || activeEntry?.id))
                    || (b.updatedAt || 0) - (a.updatedAt || 0))
                  .map((entry) => {
                    const isActive = entry.id === (activeDocId || activeEntry?.id);
                    const slidesOf = entry.doc?.slides || [];
                    const first = slidesOf[0];
                    const bg = resolveSlideBrandBg(entry.doc?.brand || {}, 0, first || {}) || '#0a0a0a';
                    const label = (entry.name || 'Sem título').trim() || 'Sem título';
                    const projectKind = projectKindOf(entry);
                    const isPresentation = projectKind === 'apresentacao';
                    const product = moontNarrative(projectKind);
                    const typeLabel = moontProjectFormat(entry.doc);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="listitem"
                        aria-current={isActive ? 'true' : undefined}
                        aria-label={`Abrir ${product.eyebrow.toLowerCase()} ${label}`}
                        onClick={() => {
                          if (isActive) return;
                          if (onOpenProject) onOpenProject(entry.id);
                          else setLibraryOpen(true);
                        }}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 6,
                          padding: '10px 8px 10px',
                          minHeight: 108,
                          borderRadius: 12,
                          border: `1.5px solid ${isActive ? 'var(--accent)' : 'var(--glass-border-strong)'}`,
                          background: isActive ? 'var(--accent-surface)' : 'var(--bg-card)',
                          cursor: isActive ? 'default' : 'pointer',
                          textAlign: 'center',
                          minWidth: 0,
                          width: '100%',
                          boxSizing: 'border-box',
                          overflow: 'hidden',
                          transition: 'border-color 0.15s, background-color 0.15s, transform 0.1s',
                        }}
                        onMouseDown={(e) => {
                          if (!isActive) e.currentTarget.style.transform = 'scale(0.97)';
                        }}
                        onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                      >
                        <div
                          aria-hidden
                          style={{
                            width: isPresentation ? 72 : 48,
                            height: isPresentation ? 41 : 60,
                            borderRadius: 8,
                            flexShrink: 0,
                            background: bg,
                            backgroundImage: first?.bgImage ? `url(${first.bgImage})` : 'none',
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                            border: '1px solid var(--glass-border-strong)',
                            position: 'relative',
                            overflow: 'hidden',
                          }}
                        >
                          {first?.bgImage ? (
                            <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.25)' }} />
                          ) : null}
                          <span style={{
                            position: 'absolute', bottom: 3, left: 4, right: 4,
                            fontSize: 8, fontWeight: 700, color: 'rgba(255,255,255,0.85)',
                            fontFamily: 'var(--font-mono)', letterSpacing: '0.04em',
                            textShadow: '0 1px 2px rgba(0,0,0,0.5)',
                          }}>
                            {String(slidesOf.length).padStart(2, '0')}
                          </span>
                        </div>
                        <span style={{
                          fontSize: 11, fontWeight: 600, lineHeight: 1.25,
                          color: isActive ? 'var(--accent)' : 'var(--text-primary)',
                          letterSpacing: '-0.011em',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          width: '100%',
                          maxWidth: '100%',
                          wordBreak: 'break-word',
                          minWidth: 0,
                        }}>
                          {label}
                        </span>
                        <span style={{
                          width: '100%',
                          maxWidth: '100%',
                          minWidth: 0,
                          fontSize: 8, fontWeight: 650, color: 'var(--text-muted)',
                          fontFamily: 'var(--font-mono)', letterSpacing: '0.03em',
                          textTransform: 'uppercase', lineHeight: 1.2,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>
                          {typeLabel}
                        </span>
                      </button>
                    );
                  })}
                {onNewProject ? (
                  <button
                    type="button"
                    aria-label={`Criar ${homeCreationType === 'apresentacao' ? 'nova apresentação' : 'nova comunicação'}`}
                    onClick={() => onNewProject(homeCreationType)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      padding: '10px 8px 10px',
                      minHeight: 108,
                      width: '100%',
                      boxSizing: 'border-box',
                      borderRadius: 12,
                      border: '1.5px dashed var(--glass-border-strong)',
                      background: 'rgba(255,255,255,0.03)',
                      cursor: 'pointer',
                      color: 'var(--text-secondary)',
                      transition: 'border-color 0.15s, transform 0.1s',
                    }}
                    onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.97)'; }}
                    onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                  >
                    <FolderPlus size={20} strokeWidth={2} />
                    <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '-0.011em' }}>
                      {homeCreationType === 'apresentacao' ? 'Nova apresentação' : 'Nova comunicação'}
                    </span>
                  </button>
                ) : null}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="vc-btn vc-btn-ghost"
                  onClick={() => setLibraryOpen(true)}
                  style={{ flex: 1, minHeight: 40, fontSize: 12, fontWeight: 600 }}
                >
                  <Layers size={13} /> Biblioteca
                </button>
                {appMode === 'criador' ? null : (
                <button
                  type="button"
                  className="vc-btn vc-btn-primary"
                  onClick={() => {
                    if (onGenerateProject) onGenerateProject(homeCreationType);
                    else setSetupOpen?.(true);
                  }}
                  style={{ flex: 1, minHeight: 40, fontSize: 12 }}
                >
                  <Sparkles size={13} />
                  {homeCreationType === 'apresentacao' ? 'Gerar com Apresenta' : 'Gerar com Comunica'}
                </button>
                )}
                {onDeleteProject && (activeDocId || activeEntry?.id) ? (
                  <button
                    type="button"
                    className="vc-btn vc-btn-ghost"
                    onClick={() => onDeleteProject(activeDocId || activeEntry?.id)}
                    style={{
                      flex: '1 1 100%', minHeight: 40, fontSize: 12, fontWeight: 600,
                      color: '#f87171', borderColor: 'rgba(248,113,113,0.35)',
                    }}
                  >
                    <Trash2 size={13} /> Apagar projeto inteiro
                  </button>
                ) : null}
              </div>
            </S>

            {onReviewChange && activeDocId && projectHasCarouselContent(slides) && <S fold title="Aprovação do cliente" hint="Prepare a entrega e acompanhe o retorno.">
              <ApprovalPanel review={historyDoc?.clientReview} onChange={onReviewChange} onExportPDF={exportPDF} exporting={exporting} onStatus={status => setDocStatus?.(activeDocId || activeEntry?.id, status)} toast={toast} />
            </S>}

            <S
              fold title="Convidar para editar"
              hint="Acesso de edição para sua equipe. Para o cliente revisar, use Aprovação."
            >
              {freePlan ? <div data-vc-free-share style={{ display:'grid', gap:10 }}>
                <p style={{ margin:0, fontSize:13, lineHeight:1.5, color:'var(--text-muted)' }}>Convidar a equipe para editar faz parte dos planos pagos. No grátis, envie o arquivo de backup do projeto.</p>
                {onUpgrade && <button type="button" className="vc-btn vc-btn-ghost" style={{ minHeight:44 }} onClick={() => onUpgrade('share')}>Ver planos</button>}
              </div> : <TeamSharePanel
                key={activeDocId || activeEntry?.id || 'sem-projeto'}
                doc={historyDoc}
                projectId={activeDocId || activeEntry?.id || ''}
                projectName={activeEntry?.name || 'Projeto'}
                shareCode={historyDoc?.shareCode || ''}
                shareRevision={historyDoc?.shareRevision || 0}
                onShareLinked={onTeamShareLinked}
                onDocPulled={onTeamDocPulled}
                onShareJoined={onTeamShareJoined}
                toast={toast}
              />}
            </S>

            {appMode === 'criador' ? (
            <S
              title="Criar rápido"
              hint={creativePreset === 'apresentacao'
                ? 'Faça uma ideia avançar · contexto → argumento → decisão → PDF'
                : 'Faça uma ideia circular · gancho → argumento → ação → publicar'}
            >
                <CriarRapidoHome
                  brand={brand}
                  setBrand={setBrand}
                  styleKit={styleKit}
                  setStyleKit={setStyleKit}
                  material={material}
                  slides={slides}
                  quickPrompt={quickPrompt}
                  setQuickPrompt={setQuickPrompt}
                  onQuickGenerate={async (text, options) => {
                    const result = await onQuickGenerate?.(text, options);
                    if (result && !result.cancelled) {
                      setTab('ajustes');
                    }
                    return result;
                  }}
                  genBusy={genBusy}
                  hasOpenAI={hasOpenAI}
                  hasTextAI={hasTextAI}
                  narrativeMode={quickNarrativeMode}
                  onNarrativeModeChange={onQuickNarrativeModeChange}
                  onNeedKeys={() => setKeysOpen?.(true)}
                  onAnalyzeBrandTone={analyzeBrandTone}
                  analyzingBrandTone={analyzingBrandTone}
                  toast={toast}
                  onExportAll={handleExportPackage}
                  onExportBackup={exportDoc ? () => exportDoc(activeDocId || activeEntry?.id) : null}
                  exporting={exporting}
                  onMoreControl={() => {
                    setAppMode?.('diretor');
                    trackEvent('depth_switch', { to: 'diretor', from: 'criar_rapido' });
                    toast?.(`${appModeLabel('diretor')} ativo — mesmos ${itemsLabel} e identidade.`, 'success', 4000);
                  }}
                  onAdjustText={() => {
                    setTab('ajustes');
                  }}
                  onGenerateImages={generateMissingImages}
                  imagesBusy={imagesBatchBusy}
                  quickCardCount={quickCardCount}
                  onQuickCardCountChange={setQuickCardCount}
                  onAutoAdjustAll={autoAdjustAllSlides}
                  creativePreset={creativePreset}
                  onCreativePresetChange={setCreativePreset}
                  presentationPath={presentationPath}
                  onPresentationPathChange={setPresentationPath}
                  freePlan={freePlan}
                  projectId={activeDocId || activeEntry?.id}
                  folderId={activeEntry?.folderId || ''}
                  publicationDate={activeEntry?.publicationDate || ''}
                  folders={libraryFolders}
                  onSetFolder={setDocFolder}
                  onSetPublicationDate={setDocPublicationDate}
                  onCreateFolder={createFolder}
                />
            </S>
            ) : (
              <S
                title="Resultados"
                hint="Números das publicações deste projeto."
              >
                <button type="button" className="vc-btn vc-btn-ghost" onClick={onOpenResults} style={{ width: '100%', minHeight: 40 }}>
                  Resultados das publicações
                </button>
              </S>
            )}
          </>
        )}

        {tab==='narrativa' && (
          <>
            <div style={{ margin: '4px 0 12px' }}>
              <button
                type="button"
                onClick={() => setImportTextOpen(true)}
                style={{
                  width: '100%', minHeight: 48, borderRadius: 12, border: '1.5px solid var(--accent)',
                  background: 'var(--accent-surface)', color: 'var(--text-primary)',
                  cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: 'var(--font-ui)',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                }}
              >
                <FileText size={16} color="var(--accent)" />
                Importar texto para os {itemsLabel}
              </button>
              <p style={{
                margin: '8px 0 0', fontSize: 11, lineHeight: 1.4, color: 'var(--text-muted)',
                fontFamily: 'var(--font-mono)',
              }}>
                Título · Headline · Subtítulo · CTA · Legenda
              </p>
            </div>

            <S title={creativePreset === 'apresentacao' || fmt === 'apresentacao' ? 'Slides' : 'Cards'} hint={creativePreset === 'apresentacao' || fmt === 'apresentacao' ? 'Ordem do deck. Marca a caixa para ações em massa (logo).' : 'Ordem dos cards. Marca a caixa para ações em massa (logo).'}>
              {selectedSlideIds.length > 0 ? (
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                  marginBottom: 8, padding: '8px 10px', borderRadius: 10,
                  border: '1px solid var(--hairline)', background: 'var(--accent-surface)',
                  fontSize: 12,
                }}>
                  <span style={{ fontWeight: 600 }}>{selectedSlideIds.length} selecionado{selectedSlideIds.length === 1 ? '' : 's'}</span>
                  <button
                    type="button"
                    className="vc-btn vc-btn-ghost"
                    onClick={() => setSelectedSlideIds([])}
                    style={{ minHeight: 28, fontSize: 11 }}
                  >
                    Limpar
                  </button>
                </div>
              ) : null}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {slides.map((s, i) => {
                  const isActive = i === activeIdx;
                  const isSelected = selectedSlideIds.includes(s.id);
                  const hasImg = !!s.bgImage;
                  const titlePreview = (s.title || '').trim().slice(0, 50) || '— sem título —';
                  return (
                    <div
                      key={s.id}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: 8, borderRadius: 12, minHeight: 60,
                        border: `1px solid ${isActive ? 'rgba(91, 83, 232, 0.45)' : isSelected ? 'var(--accent)' : 'var(--glass-border-strong)'}`,
                        background: isActive ? 'var(--accent-surface)' : 'rgba(255, 255, 255, 0.04)',
                      }}
                    >
                      <button
                        type="button"
                        aria-label={isSelected ? `Desmarcar ${itemLabel} ${i + 1}` : `Selecionar ${itemLabel} ${i + 1}`}
                        aria-pressed={isSelected}
                        data-touch-compact=""
                        onClick={(e) => toggleSlideSelect(s.id, e)}
                        style={{
                          width: 22, height: 22, borderRadius: 6, flexShrink: 0,
                          border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--hairline)'}`,
                          background: isSelected ? 'var(--accent)' : 'transparent',
                          color: '#fff', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
                        }}
                      >
                        {isSelected ? <Check size={12} /> : null}
                      </button>
                      <button
                        type="button"
                        aria-label={`Abrir ${itemLabel} ${i + 1}: ${titlePreview}`}
                        onClick={() => setActiveIdx(i)}
                        style={{
                          flex: 1, display: 'flex', alignItems: 'center', gap: 12,
                          padding: 4, border: 'none', background: 'transparent',
                          cursor: 'pointer', textAlign: 'left', minWidth: 0,
                        }}
                      >
                        <div style={{
                          width: storyboardThumb.width, height: storyboardThumb.height, borderRadius: 6, flexShrink: 0,
                          background: s.bg || brand.bg || '#0a0a0a',
                          border: '1px solid var(--glass-border)',
                          position: 'relative', overflow: 'hidden',
                        }}>
                          {hasImg ? <img src={s.bgImage} alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', objectPosition:`${s.bgX ?? 50}% ${s.bgY ?? 50}%` }}/> : null}
                          {hasImg ? <span aria-hidden style={{ position:'absolute', inset:0, background:'rgba(0,0,0,.18)' }}/> : null}
                          <span style={{
                            position: 'absolute', bottom: 2, left: 3,
                            fontSize: 8, fontWeight: 700, color: '#fff',
                            fontFamily: 'var(--font-mono)',
                            textShadow: '0 1px 2px rgba(0,0,0,0.6)',
                          }}>{String(i + 1).padStart(2, '0')}</span>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{
                            fontSize: 13, fontWeight: 600,
                            color: isActive ? 'var(--accent)' : 'var(--text-primary)',
                            letterSpacing: '-0.011em',
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          }}>{titlePreview}</div>
                        </div>
                        {isActive ? (
                          <span style={{
                            fontSize: 9, fontWeight: 700, color: 'var(--accent)',
                            fontFamily: 'var(--font-mono)', letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                          }}>Ativo</span>
                        ) : null}
                      </button>
                    </div>
                  );
                })}
              </div>
              {imageBatchConfirmOpen ? (
                <div
                  role="group"
                  aria-label="Confirmar geração de imagens"
                  style={{
                    marginTop: 10, padding: 10, borderRadius: 11,
                    border: '1px solid var(--accent)', background: 'var(--accent-surface)',
                    display: 'flex', flexDirection: 'column', gap: 8,
                  }}
                >
                  <div style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--text-primary)' }}>
                    Gerar {pendingImageCreditCount} imagem{pendingImageCreditCount === 1 ? '' : 's'} agora?
                    {' '}Esta ação usa até <strong>{pendingImageCreditCount} crédito{pendingImageCreditCount === 1 ? '' : 's'} de imagem</strong> — 1 por {itemLabel}.
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="vc-btn vc-btn-ghost"
                      onClick={() => setImageBatchConfirmOpen(false)}
                      style={{ minHeight: 36, flex: 1, fontSize: 11 }}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="vc-btn vc-btn-primary"
                      disabled={imagesBatchBusy || pendingImageCreditCount < 1}
                      onClick={async () => {
                        setImageBatchConfirmOpen(false);
                        await generateMissingImages?.(selectedSlideIds.length ? selectedSlideIds : null);
                      }}
                      style={{ minHeight: 36, flex: 1, fontSize: 11 }}
                    >
                      Confirmar · {pendingImageCreditCount} crédito{pendingImageCreditCount === 1 ? '' : 's'}
                    </button>
                  </div>
                </div>
              ) : null}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 10 }}>
                <button
                  type="button"
                  className="vc-btn vc-btn-ghost"
                  disabled={imagesBatchBusy || !generateMissingImages}
                  onClick={() => {
                    if (pendingImageCreditCount < 1) {
                      generateMissingImages?.(selectedSlideIds.length ? selectedSlideIds : null);
                      return;
                    }
                    setImageBatchConfirmOpen(true);
                  }}
                  title={selectedSlideIds.length ? 'Gerar imagens dos itens selecionados' : 'Gerar as imagens pendentes'}
                  style={{ minHeight: 44, fontSize: 11, lineHeight: 1.15, padding: '6px 12px', textAlign: 'center' }}
                >
                  {imagesBatchBusy ? <Loader2 size={14} style={{ animation:'spin .8s linear infinite', flexShrink: 0 }}/> : <ImageIcon size={14} style={{ flexShrink: 0 }}/>}
                  {/* Rótulo curto: no grid de 2 colunas "Gerar imagens pendentes (1)"
                      quebrava em 3 linhas e passava da altura da pílula (reteste 20/11). */}
                  {`Gerar imagens (${pendingImageCreditCount})`}
                </button>
                <button
                  type="button"
                  className="vc-btn vc-btn-ghost"
                  onClick={() => autoAdjustAllSlides?.()}
                  disabled={!autoAdjustAllSlides}
                  style={{ minHeight: 44, fontSize: 11 }}
                >
                  <SlidersHorizontal size={14}/> Autoajustar todos
                </button>
                <button
                  type="button"
                  className="vc-btn vc-btn-ghost"
                  disabled={!selectedSlideIds.length}
                  onClick={() => {
                    const ids = new Set(selectedSlideIds);
                    setSlides?.((current) => current.map((item) => ids.has(item.id) ? {
                      ...item,
                      bgImage: null,
                      bgImageId: null,
                      bgImageSource: null,
                      bgImageFailed: false,
                    } : item));
                    toast?.(`Imagem removida de ${selectedSlideIds.length} ${selectedSlideIds.length === 1 ? itemLabel : itemsLabel}.`, 'success');
                  }}
                  style={{ minHeight: 44, fontSize: 11, color: selectedSlideIds.length ? 'var(--danger, #ef4444)' : undefined }}
                >
                  <Trash2 size={14}/> Excluir imagens
                </button>
                <button
                  type="button"
                  className="vc-btn vc-btn-ghost"
                  disabled={!selectedSlideIds.length}
                  onClick={() => {
                    const ids = new Set(selectedSlideIds);
                    setSlides?.((current) => current.map((item) => ids.has(item.id) ? {
                      ...item,
                      title: '',
                      subtitle: '',
                      bodyAfterImage: '',
                      destaqueSpans: undefined,
                    } : item));
                    toast?.(`Textos limpos de ${selectedSlideIds.length} ${selectedSlideIds.length === 1 ? itemLabel : itemsLabel}. Use desfazer se precisar.`, 'success');
                  }}
                  style={{ minHeight: 44, fontSize: 11, color: selectedSlideIds.length ? 'var(--danger, #ef4444)' : undefined }}
                >
                  <Trash2 size={14}/> Limpar textos
                </button>
              </div>
            </S>
          </>
        )}

        {/* Narrativa: gerar/refinar/legenda — no painel EDITAR CARD. */}
        {tab==='narrativa' && narrativaPanel==='card' && (
          <>
            <S title="Gerar conteúdo">
              {appMode !== 'criador' ? (
                <div style={{ marginBottom: 10 }}>
                  <ObjectiveTemplateChips
                    activeId={objectiveTemplateId}
                    quickPrompt={quickPrompt}
                    onApply={(applied) => {
                      setObjectiveTemplateId(applied.id);
                      if (!String(quickPrompt || '').trim()) setQuickPrompt(applied.quickPrompt);
                      onQuickNarrativeModeChange?.(applied.narrativeMode);
                      toast?.('Objetivo aplicado ao pedido.', 'success', 2800);
                    }}
                    compact
                  />
                </div>
              ) : null}
              {onOpenSeries && appMode !== 'criador' && !isPresentationProject ? (
                <button
                  type="button"
                  className="vc-btn"
                  onClick={() => { trackEvent('series_open'); onOpenSeries(); }}
                  style={{
                    width: '100%', height: 40, borderRadius: 10, marginBottom: 8,
                    border: '1px solid var(--hairline)', background: 'var(--bg-card)',
                    fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center',
                    justifyContent: 'center', gap: 8, cursor: 'pointer',
                  }}
                >
                  <Layers size={14} /> Gerar série
                </button>
              ) : null}
              <button onClick={()=>setSetupOpen(true)} style={{
                width:'100%', height:44, borderRadius:9999, border:'none', cursor:'pointer',
                background:'var(--accent)',
                color:'#fff', fontSize:12,
                display:'flex', alignItems:'center', justifyContent:'center', gap:8,
                transition:'background-color 0.15s var(--ease-smooth), transform 0.1s var(--ease-smooth)',
                ...BTN_CAPS,
              }}
              onMouseEnter={e=>e.currentTarget.style.background='var(--accent-hover)'}
              onMouseLeave={e=>e.currentTarget.style.background='var(--accent)'}
              onMouseDown={e=>e.currentTarget.style.transform='scale(0.98)'}
              onMouseUp={e=>e.currentTarget.style.transform='scale(1)'}
              >
                <Sparkles size={14}/>{isPresentationProject ? 'Criar com Moont Apresenta' : 'Criar com Moont Comunica'}
              </button>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
                {!isPresentationProject && <button onClick={()=>setTemplatesOpen?.(true)} style={{
                  height:38, borderRadius:8, cursor:'pointer',
                  background:'var(--bg-card)', border:'1px solid var(--border)',
                  color:'var(--text-secondary)', fontSize:11,
                  display:'flex', alignItems:'center', justifyContent:'center', gap:6, transition:'all 0.12s',
                  ...BTN_CAPS,
                }}
                onMouseEnter={e=>{e.currentTarget.style.color='var(--text-primary)';e.currentTarget.style.borderColor='var(--accent)';}}
                onMouseLeave={e=>{e.currentTarget.style.color='var(--text-secondary)';e.currentTarget.style.borderColor='var(--border)';}}
                aria-label="Abrir templates prontos"
                >
                  <Layout size={12}/>Templates
                </button>}
                <button onClick={()=>setResearchOpen(true)} style={{
                  height:38, borderRadius:8, cursor:'pointer',
                  background:'var(--bg-card)', border:'1px solid var(--border)',
                  color:'var(--text-secondary)', fontSize:11,
                  display:'flex', alignItems:'center', justifyContent:'center', gap:6, transition:'all 0.12s',
                  ...BTN_CAPS,
                }}
                onMouseEnter={e=>{e.currentTarget.style.color='var(--text-primary)';e.currentTarget.style.borderColor='var(--accent)';}}
                onMouseLeave={e=>{e.currentTarget.style.color='var(--text-secondary)';e.currentTarget.style.borderColor='var(--border)';}}
                aria-label="Pesquisar nicho"
                >
                  <TrendingUp size={12}/>Pesquisar
                </button>
              </div>
            </S>

            <S
              title={`Refinar todos os ${isPresentationProject ? 'slides' : 'cards'}`}
              hint={`Aplica uma instrução a ${isPresentationProject ? 'toda a apresentação preservando o caminho e as evidências' : 'todo o carrossel mantendo coerência narrativa'}.`}
            >
              {/* Variante prominent: CTA drop-zone (círculo accent + título +
                  subtítulo) pra ler como botão e não como fundo desbotado. */}
              <RefineBtn
                onRefine={refineAll}
                busy={refining}
                variant="prominent"
                label="Refinar com IA"
                subtitle={`Aplica uma instrução em todos os ${isPresentationProject ? 'slides' : 'cards'} de uma vez`}
              />
            </S>

            {hasLastGenerate ? (
              <S title="Refazer com tom alternativo" hint="Escolha o tom e o que refazer. O brief, as referências e a identidade visual do projeto continuam valendo. Você pode desfazer para comparar.">
                <RemixPanel key={activeEntry?.id} onRemix={remixWithTone} busy={refining || genBusy} hasImages={hasOpenAI} />
              </S>
            ) : null}

            <S
              title={isPresentationProject ? 'Resumo e notas deste slide' : 'Legenda da publicação'}
              hint={isPresentationProject
                ? 'Notas deste slide — não entram no visual exportado.'
                : 'Este é o texto que será copiado junto com os arquivos. Vale para a publicação inteira.'}
            >
              {(
                <>
                  <textarea
                    value={isPresentationProject ? (slide?.caption ?? '') : caption}
                    onChange={(e) => isPresentationProject ? updateSlide({ caption: e.target.value }) : setCaption(e.target.value)}
                    rows={7}
                    className="vc-input vc-textarea"
                    aria-label={isPresentationProject ? "Notas deste slide" : "Legenda da publicação"}
                    placeholder={isPresentationProject ? "Notas deste slide…" : "Escreva a legenda da publicação…"}
                    style={{ fontSize:11, lineHeight:1.6, fontFamily:'var(--font-mono)', color:'var(--text-secondary)' }}
                  />
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6 }}>
                    <button
                      type="button"
                      onClick={handleCopyCaption}
                      className="vc-btn vc-btn-ghost"
                      style={{ height:34 }}
                    >
                      <Copy size={11}/>Copiar
                    </button>
                    <button type="button" onClick={generateCaption} disabled={genCaption} className="vc-btn vc-btn-ghost" style={{ height:34, opacity:genCaption?0.5:1 }}>
                      {genCaption ? <Loader2 size={11} style={{animation:'spin 0.8s linear infinite'}}/> : <RefreshCw size={11}/>}Regerar
                    </button>
                  </div>
                </>
              )}
            </S>
          </>
        )}
      </div>

      {/* Download footer — uma única row: dropdown "Baixar" (com card N + ZIP
          + PDF + fotos limpas dentro) + Projetos + ✓ Salvo. Liberta ~80px
          que antes eram do CTA fixo "Baixar card N". */}
      <div style={{ borderTop:'1px solid var(--border)', padding:'10px 12px', display:'flex', flexWrap:'wrap', alignItems:'center', gap:8, justifyContent:'space-between', flexShrink:0 }}>
        <ExportMoreFormats
          slides={slides}
          isPresentation={isPresentationProject}
          exporting={exporting}
          exportProgress={exportProgress}
          activeIdx={activeIdx}
          onExportSlide={exportSlide}
          onExportAll={() => {
            trackEvent('export_click', { surface: 'sidebar_footer' });
            exportAll();
          }}
          onExportPDF={exportPDF}
          onExportPhotosOnly={exportPhotosOnly}
          hideSlideOption={false}
          caption={caption}
          genCaption={genCaption}
          onGenerateCaption={generateCaption}
          onCopyCaption={handleCopyCaption}
          onExportPackage={handleExportPackage}
          onExportBackup={exportDoc ? () => {
            trackEvent('backup_json');
            exportDoc(activeDocId || activeEntry?.id);
            lsSet(SK.backupNudgeDone, true);
          } : null}
        />
        <span
          title={isPresentationProject ? 'Baixe a apresentação para apresentar ou compartilhar.' : 'A Moont prepara os arquivos. A publicação é no Instagram.'}
          style={{
            display: 'none',
          }}
          aria-hidden
        />
        <button
          onClick={() => setLibraryOpen(true)}
          aria-label="Abrir biblioteca de projetos salvos"
          title={libraryCount > 1 ? `${libraryCount} projetos salvos` : 'Meus projetos salvos'}
          style={{
            minHeight:32, cursor:'pointer',
            border:'none', background:'transparent',
            color:'var(--text-muted)', fontSize:11, fontFamily:'var(--font-ui)',
            letterSpacing:'-0.005em',
            display:'inline-flex', alignItems:'center', gap:5,
            transition:'color 0.12s',
            padding:'4px 6px', borderRadius:6, whiteSpace:'nowrap',
          }}
          onMouseEnter={e => e.currentTarget.style.color = 'var(--accent)'}
          onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
        >
          <BookOpen size={11}/>
          {libraryCount > 1
            ? <>Projetos · <strong style={{ color:'inherit', fontWeight:700 }}>{libraryCount}</strong></>
            : 'Projetos'}
        </button>
        <div style={{ flexBasis:'100%' }}>{saveIndicator}</div>
      </div>

      <ImportTextModal
        open={importTextOpen}
        onClose={() => { if (!importTextBusy) setImportTextOpen(false); }}
        busy={importTextBusy}
        itemLabel={itemLabel}
        onApply={async (parsed) => {
          if (!onImportTextApply) return;
          setImportTextBusy(true);
          try {
            const applied = await onImportTextApply(parsed);
            if (applied !== false) setImportTextOpen(false);
          } finally {
            setImportTextBusy(false);
          }
        }}
      />
    </div>
  );
}

export {
  guessFontFileFormat,
  IMAGE_FOCAL_XY,
  IMAGE_MODE_PRESETS,
  activeImageModePresetId,
  activeImageFocalLayoutId,
  PHOTO_REGION_GRID,
  BG_PATTERN_OPTIONS,
  PRESENTATION_IMG_FILTER_PRESETS,
  unionDestaqueRangeIntoSpans,
  EDITOR_TABS,
  APP_MODE_RANK,
  visibleEditorTabs,
  editorTabGridSpan,
  projectKindOf,
  storyboardThumbDimensions,
  imageTargetMatches,
  SidebarContent,
};
