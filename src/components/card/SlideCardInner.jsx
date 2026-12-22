import { sanitizeCustomVisualPresetBrand } from '../../utils/custom-visual-presets.js';
import { brandWithSlideLogo, LOGO_SIZE_DEFAULT, logoContainHitRect, visibleLogoPosition, classifyLogoPixels, logoToneForSurface, logoRectPct, logoSurfaceOverPhoto, photoRegionForCover } from '../../utils/slide-logo.js';
// Extraído de ViralCarrossel.jsx pelo extrator AST (scripts/extract-module.mjs).
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { Layout, Minus, Plus, Video, User } from 'lucide-react';
import { getVideoUrl } from '../../utils/video-store.js';
import AutoFitText from '../AutoFitText.jsx';
import PresentationBlocks from '../PresentationBlocks.jsx';
import PhotoFrameEditor from './PhotoFrameEditor.jsx';
import { currentPreviewScaleUsesZoom } from '../../utils/preview-scale.js';
import PresentationArtChrome from './PresentationArtChrome.jsx';
import SocialArtChrome from './SocialArtChrome.jsx';
import { readableInk, socialScrimAlphas } from '../../utils/social-chrome.js';
import { normalizePresentationBlocks } from '../../utils/presentation-quality.js';
import { hydrateBrandTextColors, effectiveTitleFontFamily } from '../../utils/brand-helpers.js';
import { SectionLabel as S } from '../ui/SectionLabel.jsx';
import { resolveSlideBrandBg } from '../../utils/brand-helpers.js';
import { needsLightPhotoText } from '../../utils/style-kit-design.js';
import { FORMATS } from '../../utils/formats.js';
import { logoRenderPx, presentationReadingSurface } from '../../utils/format-view.js';
import { AUTOFIT_MIN_SCALE, DARK_CREAM, getComposition } from '../../utils/slide-design-system.js';
import { normalizePresentationImgAdjust, buildPresentationImageFilter, presentationAdjustIsNeutral } from './FullscreenViewer.jsx';
import { pctBox, CanvasZonesOverlay } from './CanvasZonesOverlay.jsx';
import { VcBgPatternLayer, CultureInlineRich, CultureRichParagraphs, OverflowScaler, OverflowFlagZone } from './render-primitives.jsx';
import { useTitleStackingGuard } from './useTitleStackingGuard.js';
import { titleBottomReservePx } from '../../utils/title-stacking.js';
import { vcHexToRgb, vcNormalizeHex, vcRelLuminance01, cultureReadableInks, inkIfReadable, accentInkOnSurface } from '../../utils/brand-visuals.js';
import { displayListMarkers } from '../../utils/list-markers.js';
import { groundInks, slidePaletteOverrides } from '../../utils/presentation-families.js';
import { resolvePresetChrome, PLACEHOLDER_HANDLE } from '../../utils/preset-tokens.js';
import { localizeFixedLabel } from '../../utils/fixed-labels.js';
import { ContentLabelLanguageContext } from '../../utils/content-label-language.js';
import { cultureHeaderInks, footerChromeReservePx, footerGuardApplies, footerPillBottomPx, footerPillColors, photoBehindHeaderChrome, photoBehindChromeRect, textZonesAboveFooter, STORIES_FOOTER_LIFT, socialFreeChromeGeometry } from '../../utils/card-chrome.js';
import { titleLetterSpacingEm } from '../../utils/title-tracking.js';
import { photoPlaceholderRect } from '../../utils/photo-placeholder.js';
import { cultureAccentRenderablePieces } from '../../utils/text-spans.js';
import { elementOffsetStyle, hasElementOffset, getElementOffset, clampPct0a100 } from '../../utils/card-elements.js';
import { normalizeOverlays, overlayMoveKey } from '../../utils/card-overlays.js';
import { isElementLocked, storedLayerZ } from '../../utils/card-layers.js';
import { getTextFont, normalizeTextFont, resolveSlideTextFonts } from '../../utils/card-text-fonts.js';
import { splitLeadingUppercaseLabel } from '../../utils/subtitle-label.js';
import { readTypedText } from '../../utils/inline-edit-text.js';
import { headerCenterText, dedupeHeaderColumns } from '../../utils/card-header.js';
import { useElementDrag } from './useElementDrag.js';
import { textNudgePosition } from '../../utils/text-nudge-position.js';
import { nudgeZoneWidth } from '../../utils/zone-drag.js';
import { slideHasPendingPhotoIntent, inferCanvasDefaults, sandwichPhotoZoneImgStyle, fallbackEvidenceZone } from '../../utils/canvas-zones.js';
import { cardPhotoZoneHasMedia, centerTextZonesWithoutPhoto, compositionReservesPhoto } from '../../utils/card-photo-zone.js';
import { DEFAULT_SLIDE_TEXT_INSET, SANDWICH_PHOTO_ZONE_MIN_H_PCT, clampRect, DEFAULT_CANVAS_ZONES_CLASSIC, CANVAS_AUTO_EDGE_PCT } from '../../utils/canvas-layout.js';
import { sideScrimGradient } from '../../utils/image-composition.js';
import { easedScrimGradient, scrimFadeLength } from '../../utils/scrim-ease.js';

/** O Livre social mantém o piso de leitura também na assinatura da marca. */
function socialReadingPx(slide, frame, pixels) {
  return slide.socialFreeDesign ? Math.max(frame.w * 28 / 1080, pixels) : pixels;
}

/** A redução cabe no menor texto da zona sem atravessar28px a1080. */
function socialReadingScaleFloor(slide, frame, sizes, fallback) {
  if (!slide.socialFreeDesign) return fallback;
  return readingScaleFloor(frame, sizes);
}

function readingScaleFloor(frame, sizes) {
  const valid = sizes.filter(size => Number.isFinite(size) && size > 0);
  return valid.length ? Math.min(1, (frame.w * 28 / 1080) / Math.min(...valid)) : 1;
}

/**
 * Apoio de apresentação vista em Feed, Quadrado ou Stories: a adaptação
 * (`familyCarouselAdaptation`) só marca `presentationReadingFloor` quando a
 * zona comporta o texto a 28 px. Sem esse piso, qualquer transbordo medido
 * levava o apoio ao piso absoluto (0,28): uma linha de ~6 px no iPhone.
 */
function presentationReadingScaleFloor(slide, frame, sizes, fallback) {
  if (slide.socialFreeDesign) return readingScaleFloor(frame, sizes);
  if (slide.presentationReadingFloor === true && slide.formatAdaptedFrom === 'apresentacao') {
    return readingScaleFloor(frame, sizes);
  }
  return fallback;
}

/**
 * Texto com os trechos de "Marcar destaque" pintados na cor de acento.
 * Só os layouts culture usavam `destaqueSpans`; os restantes desenhavam o texto
 * simples e o destaque aplicado pela barra lateral nunca aparecia no card.
 * Sem trechos marcados devolve o texto original, sem tocar em nada.
 */
function textoComDestaque(text, spans, accentColor, accentWeight) {
  const t = displayListMarkers(text);
  if (!t) return t;
  const pieces = cultureAccentRenderablePieces(t, spans);
  if (!pieces.some((p) => p.type === 'accent' || p.type === 'italic')) return t;
  return pieces.map((p, i) => {
    if (p.type === 'accent') {
      return <span key={i} data-vc-destaque style={{ color: accentColor || 'inherit', fontWeight: accentWeight }}>{p.v}</span>;
    }
    if (p.type === 'italic') {
      return <span key={i} data-vc-italic style={{ fontStyle: 'italic', color: accentColor || 'inherit' }}>{p.v}</span>;
    }
    return <React.Fragment key={i}>{p.v}</React.Fragment>;
  });
}

/**
 * Nos slides Cultura/Tendência, a superfície «dark» alternada usava sempre #272729, ignorando
 * paletas tipo Coral/Carbon onde `brand.bg` já é escuro. Se o utilizador define fundo escuro na marca,
 * essa cor passa ao card em modo «dark». Fundos claros mantêm uma telha fixa institucional.
 */
function cultureDarkBackdropFromBrand(brandBg) {
  const fb = vcNormalizeHex('#272729');
  const n = vcNormalizeHex(brandBg || fb || '#272729');
  const rgb = n ? vcHexToRgb(n) : null;
  if (!rgb) return fb || '#272729';
  const L = vcRelLuminance01(rgb);
  if (L <= 0.2) return n;
  const tile = vcHexToRgb('#272729');
  if (!tile) return fb || '#272729';
  const out = ['r', 'g', 'b'].map((k) => Math.round(rgb[k] * 0.32 + tile[k] * 0.68));
  return `#${out.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

/** Face CSS única por perfil de marca pro corpo de texto (evita colisão entre perfis e Google Fonts). */
const vcCustomBodyFace = (brandId) => `VCBrandBody-${brandId || 'default'}`;

function effectiveBodyFontFamily(brand) {
  if (!brand) return '"Inter Tight", sans-serif';
  return brand.customBodyFont?.dataUrl
    ? `${vcCustomBodyFace(brand.id)}, ${brand.bodyFont}`
    : brand.bodyFont;
}

function effectiveSubtitleFontFamily(brand) {
  if (!brand?.subtitleFont) return effectiveBodyFontFamily(brand);
  return brand.subtitleFont;
}

function subtitleTextTransform(brand) {
  if (brand?.subtitleCase === 'upper') return 'uppercase';
  if (brand?.subtitleCase === 'lower') return 'lowercase';
  return 'none';
}

/**
 * Degradê da composição social v4 sobre foto: cobre do pé do card até o topo
 * real do texto (`socialScrimTop`, em % de cima). O título que sobe para a
 * parte clara da foto continua sobre fundo escuro; acima dele a foto fica limpa.
 * Cor-assinatura escura (vermelho, coral) pede proteção mais densa.
 */
function socialScrimGradient(slide) {
  const ov = Math.max(0, Math.min(100, Number(slide.overlay) || 0)) / 100;
  const t = Math.max(24, Math.min(100, 100 - slide.socialScrimTop));
  // Piso gravado pela composição (socialScrimMin) para o texto ler 4,5:1 no pior pixel da foto.
  const { strong, base } = socialScrimAlphas(slide);
  const top = Math.round(strong * 0.9 * 100) / 100;
  // Sumiço em curva acima do texto: sem linha de corte na foto.
  const fadeEnd = Math.min(100, t + scrimFadeLength(t));
  // Pé do card não precisa ser mais escuro que o corpo do texto: meio-termo, sem bloco preto.
  const foot = Math.round(((base + strong) / 2) * 100) / 100;
  return `${easedScrimGradient('to top', [[0, foot], [t * 0.55, strong], [t, top], [fadeEnd, 0]])}, ${easedScrimGradient('to bottom', [[0, ov * 0.6], [17, 0]])}`;
}

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Sombra só existe para separar texto de uma foto (ou placa escura) atrás
 * dele. Sem foto carregada, a sombra preta só borrava o texto sobre o fundo
 * liso, inclusive no PNG exportado (MF-01): a composição pode ter pedido
 * sombra esperando uma foto que não chegou.
 */
export function textShadowFor(slide, photoBehindText) {
  if (slide?.textShadow === false) return 'none';
  return photoBehindText || slide?.textBg ? '0 2px 24px rgba(0,0,0,0.85), 0 1px 6px rgba(0,0,0,0.95)' : 'none';
}

const zonesOverlap = (a, b) => !!(a && b && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5
  && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5);

function finiteNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function presentationTypographyToken(slide, field) {
  const composition = String(slide?.presentationComposition || '').trim();
  const token = slide?.presentationTypographyByComposition?.[composition]?.[field];
  return token && typeof token === 'object' ? token : null;
}

function presentationTitleMetric(slide, mapField, fallbackField, fallback) {
  const composition = String(slide?.presentationComposition || '').trim();
  const mapped = finiteNumber(slide?.[mapField]?.[composition]);
  if (mapped != null && mapped > 0) return mapped;
  const direct = finiteNumber(slide?.[fallbackField]);
  return direct != null && direct > 0 ? direct : fallback;
}

function presentationTitleSizePercent(slide) {
  const mapped = finiteNumber(presentationTypographyToken(slide, 'title')?.sizePercent);
  if (mapped != null && mapped > 0) return mapped;
  return presentationTitleMetric(
    slide,
    'presentationTitleSizeByComposition',
    'titleSize',
    100,
  );
}

function presentationTitleLeadingPercent(slide) {
  const mapped = finiteNumber(presentationTypographyToken(slide, 'title')?.leadingPercent);
  if (mapped != null && mapped > 0) return mapped;
  return presentationTitleMetric(
    slide,
    'presentationTitleLeadingByComposition',
    'titleLeading',
    105,
  );
}

function presentationSubtitleMetric(slide, field, fallback) {
  const mapped = finiteNumber(presentationTypographyToken(slide, 'subtitle')?.[field]);
  return mapped != null ? mapped : fallback;
}

function presentationCaseTransform(value, fallback = 'none') {
  if (value === 'upper') return 'uppercase';
  if (value === 'lower') return 'lowercase';
  return value === 'normal' ? 'none' : fallback;
}

function bodyAfterSizePercent(slide, brand) {
  return finiteNumber(slide?.bodyAfterSize)
    ?? finiteNumber(brand?.textBodyAfterSize)
    ?? finiteNumber(slide?.subSize)
    ?? 100;
}

function bodyAfterLeading(slide, brand, fallback) {
  const value = finiteNumber(slide?.bodyLeading) ?? finiteNumber(brand?.textBodyLeading);
  return value != null ? value / 100 : fallback;
}

function bodyAfterWeight(slide, brand, fallback) {
  return finiteNumber(slide?.bodyWeight) ?? finiteNumber(brand?.bodyWeight) ?? fallback;
}

function bodyAfterLetterSpacing(slide, brand, fallback) {
  const control = finiteNumber(slide?.bodyTracking) ?? finiteNumber(brand?.textBodyTracking);
  return control == null ? fallback : `${(-0.4 + control) / 100}em`;
}

/** Tokens glass importados pertencem à superfície de evidência do padrão
 * Premium. Eles não reutilizam `textBg`, que é uma preferência do usuário
 * para subtítulo/corpo e nunca deve transformar o título em painel. */
function vcPresentationEvidenceGlassStyle(slide, f) {
  const glass = slide?.presentationGlass;
  if (!glass?.enabled) return {};
  const composition = String(slide?.presentationComposition || '').trim();
  if (!Array.isArray(glass.applyTo) || !glass.applyTo.includes(composition)) return {};
  const blur = Math.max(0, Math.min(80, finiteNumber(glass.backdropBlur) ?? 0));
  const radius = Math.max(0, Math.min(96, finiteNumber(glass.radius) ?? 0));
  const shadows = [glass.boxShadow, glass.innerShadow].filter(Boolean).join(', ');
  return {
    background: glass.background || 'rgba(255,255,255,0.05)',
    backdropFilter: `blur(${blur}px)`,
    WebkitBackdropFilter: `blur(${blur}px)`,
    border: glass.border || '1px solid rgba(255,255,255,0.12)',
    borderRadius: radius * (f.w / 1920),
    ...(shadows ? { boxShadow: shadows } : {}),
  };
}

function presentationEvidenceGlassActive(slide) {
  const composition = String(slide?.presentationComposition || '').trim();
  return slide?.presentationGlass?.enabled === true
    && Array.isArray(slide.presentationGlass.applyTo)
    && slide.presentationGlass.applyTo.includes(composition);
}

/**
 * O design system de apresentação fornece um piso editorial (normalmente
 * 0.70–0.90). O renderer o trata como limite rígido; conteúdo maior precisa ser
 * sintetizado na revisão editorial em vez de virar texto ilegível.
 */
function presentationAutofitSoftFloor(slide, fallback) {
  if (slide?.presentationAutofit?.enabled === false) return fallback;
  const value = Number(slide?.presentationAutofit?.minScale);
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0.28, Math.min(1, value));
}

function strictPresentationAutofit(slide) {
  return slide?.presentationAutofit?.enabled === true
    && String(slide?.presentationPatternId || '').startsWith('pds.')
    && String(slide?.presentationCompositionId || '').startsWith('presentation_')
    && slide?.canvas?.source === 'presentation-preset';
}

const LAYOUT_POS_LAB_ROWS = [
  ['SUP.', 'ESQ.'], ['SUP.', 'CENTRO'], ['SUP.', 'DIR.'],
  ['MEIO', 'ESQ.'], ['MEIO', 'CENTRO'], ['MEIO', 'DIR.'],
  ['INF.', 'ESQ.'], ['INF.', 'CENTRO'], ['INF.', 'DIR.'],
];

const LAYOUTS = [
  { id:'tl', jc:'flex-start', ai:'flex-start', label:'↖', posLab: LAYOUT_POS_LAB_ROWS[0] },
  { id:'tc', jc:'flex-start', ai:'center',     label:'↑', posLab: LAYOUT_POS_LAB_ROWS[1] },
  { id:'tr', jc:'flex-start', ai:'flex-end',   label:'↗', posLab: LAYOUT_POS_LAB_ROWS[2] },
  { id:'ml', jc:'center',     ai:'flex-start', label:'←', posLab: LAYOUT_POS_LAB_ROWS[3] },
  { id:'mc', jc:'center',     ai:'center',     label:'⊕', posLab: LAYOUT_POS_LAB_ROWS[4] },
  { id:'mr', jc:'center',     ai:'flex-end',   label:'→', posLab: LAYOUT_POS_LAB_ROWS[5] },
  { id:'bl', jc:'flex-end',   ai:'flex-start', label:'↙', posLab: LAYOUT_POS_LAB_ROWS[6] },
  { id:'bc', jc:'flex-end',   ai:'center',     label:'↓', posLab: LAYOUT_POS_LAB_ROWS[7] },
  { id:'br', jc:'flex-end',   ai:'flex-end',   label:'↘', posLab: LAYOUT_POS_LAB_ROWS[8] },
];
/** Fallback de layout quando o slide tem id inválido / legacy — middle-center é o mais neutro. */
const DEFAULT_LAYOUT = LAYOUTS.find(l => l.id === 'mc') || LAYOUTS[4];

/** Região da foto no layout clássico (sem canvas / sem sanduíche cultura). */
const PHOTO_REGION_IDS = new Set(['full', 'inset_h_top', 'inset_h_middle', 'inset_h_bottom', 'inset_h_narrow_mid']);

function normalizePhotoRegion(slide) {
  const r = slide?.photoRegion ?? 'full';
  return PHOTO_REGION_IDS.has(r) ? r : 'full';
}

/**
 * Cobre a zona foto para o toque cair direto no `<input>` (WebKit/iOS).
 * A opacidade tem de ser > 0 (alguns motores ignoram camada invisível), mas a 0.03
 * o controlo nativo aparecia no card: o texto "Nenhum arquivo escolhido" e a linha
 * do botão ficavam por cima do título. Agora fica quase zero, com texto
 * transparente e o botão nativo escondido pela classe `vc-photo-hit`.
 */
const VC_PHOTO_ZONE_HIT_LAYER_STYLE = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  margin: 0,
  padding: 0,
  border: 'none',
  opacity: 0.002,
  color: 'transparent',
  cursor: 'pointer',
  fontSize: 0,
  zIndex: 4,
  display: 'block',
  boxSizing: 'border-box',
};

/** Superfície glass compartilhada por todos os renderizadores de card.
 * A cor semitransparente continua visível no PNG mesmo quando o motor de
 * captura não suporta backdrop-filter. */
function vcTextGlassSurfaceStyle(slide, f) {
  if (!slide?.textBg) return {};
  const opacity = Math.max(10, Math.min(90, Number(slide.textBgOpacity) || 55));
  const alpha = 0.18 + (opacity / 100) * 0.72;
  return {
    background: `rgba(7,8,13,${alpha.toFixed(3)})`,
    backdropFilter: 'blur(18px) saturate(135%)',
    WebkitBackdropFilter: 'blur(18px) saturate(135%)',
    border: `${Math.max(1, f.w * 0.0015)}px solid rgba(255,255,255,0.22)`,
    boxShadow: '0 14px 36px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.08)',
    borderRadius: f.w * 0.025,
  };
}

/**
 * Caixa de texto que acompanha o texto: mesma largura e ponto de apoio da
 * zona, altura do conteúdo. Âncora embaixo cresce para cima; as demais
 * crescem para baixo. O teto é a borda do card; acima dele o ajuste automático
 * volta a encolher a fonte. Âncora no centro mantém a altura da zona como
 * mínimo, para o texto não pular de lugar ao diminuir.
 */
function textHugBox(rect, f, anchor) {
  const box = pctBox(rect, f);
  const topPx = box.top;
  const bottomPx = box.top + box.height;
  if (anchor === 'flex-end') {
    return { ...box, top: 'auto', bottom: f.h - bottomPx, height: 'auto', maxHeight: bottomPx };
  }
  return {
    ...box,
    height: 'auto',
    ...(anchor === 'center' ? { minHeight: box.height } : {}),
    maxHeight: Math.max(box.height, f.h - topPx),
  };
}

/**
 * Fundo translúcido desenhado atrás do texto, fora do fluxo. Antes o vidro era
 * padding da própria caixa do texto: ele roubava espaço da zona, o ajuste
 * automático parava no piso de leitura e a última linha era cortada, com a
 * caixa sem a borda de baixo (João, 08/12). Agora o texto mede e quebra igual
 * com ou sem vidro; a camada se estende em volta dele. `data-vc-text-glass`
 * fica fora da medição do OverflowScaler.
 */
function TextGlassLayer({ slide, f }) {
  const py = f.h * 0.018;
  const px = f.w * 0.026;
  return (
    <span
      aria-hidden
      data-vc-text-glass="1"
      style={{
        position: 'absolute',
        top: -py, bottom: -py, left: -px, right: -px,
        zIndex: -1,
        pointerEvents: 'none',
        boxSizing: 'border-box',
        ...vcTextGlassSurfaceStyle(slide, f),
      }}
    />
  );
}

/** O centro usa margem em vez de `transform`, preservando o translate do arraste livre. */
function readLogoInk(img) {
  const naturalW = img?.naturalWidth || 0;
  const naturalH = img?.naturalHeight || 0;
  if (!naturalW || !naturalH) return null;
  try {
    const sample = 180;
    const scale = Math.min(1, sample / Math.max(naturalW, naturalH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(naturalW * scale));
    canvas.height = Math.max(1, Math.round(naturalH * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < canvas.height; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        if (data[(y * canvas.width + x) * 4 + 3] < 16) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < minX) return null;
    return {
      x: minX / canvas.width,
      y: minY / canvas.height,
      w: (maxX - minX + 1) / canvas.width,
      h: (maxY - minY + 1) / canvas.height,
    };
  } catch {
    return null;
  }
}

function readLogoSample(img) {
  const naturalW = img?.naturalWidth || 0;
  const naturalH = img?.naturalHeight || 0;
  if (!naturalW || !naturalH) return null;
  try {
    const sample = 180;
    const scale = Math.min(1, sample / Math.max(naturalW, naturalH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(naturalW * scale));
    canvas.height = Math.max(1, Math.round(naturalH * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch {
    return null;
  }
}

/** Tira o retângulo branco e deixa o desenho. Sem caixa por trás. */
function logoWithoutWhitePlate(img) {
  try {
    const max = 1200;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] >= 245 && d[i + 1] >= 245 && d[i + 2] >= 245) d[i + 3] = 0;
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

/**
 * Cor média da foto embaixo da logo (defeitos 09/12, item 12). A região segue
 * o recorte "cobrir" da moldura. Sem leitura possível (foto de outro domínio
 * sem CORS, ou ainda carregando), devolve '' e a logo usa o tom claro.
 */
function usePhotoSurfaceSample(src, logoBox, photoRect, f, bgPos) {
  const [sample, setSample] = useState({ key: '', color: '' });
  // A caixa da logo é quadrada; a marca (quase sempre mais larga que alta)
  // ocupa a faixa do meio. Amostrar o quadrado inteiro misturava o que fica
  // acima e abaixo dela (ex.: mesa branca + calça preta = tom médio).
  const logoRect = logoBox ? { ...logoBox, y: logoBox.y + logoBox.h * 0.3, h: logoBox.h * 0.4 } : null;
  const rel = logoRect && photoRect ? (() => {
    const x0 = Math.max(logoRect.x, photoRect.x);
    const y0 = Math.max(logoRect.y, photoRect.y);
    const x1 = Math.min(logoRect.x + logoRect.w, photoRect.x + photoRect.w);
    const y1 = Math.min(logoRect.y + logoRect.h, photoRect.y + photoRect.h);
    if (x1 <= x0 || y1 <= y0) return null;
    return { x: (x0 - photoRect.x) / photoRect.w, y: (y0 - photoRect.y) / photoRect.h, w: (x1 - x0) / photoRect.w, h: (y1 - y0) / photoRect.h };
  })() : null;
  const pos = String(bgPos || '').match(/-?\d+(\.\d+)?%/g) || [];
  const posX = pos[0] ? parseFloat(pos[0]) : 50;
  const posY = pos[1] ? parseFloat(pos[1]) : 50;
  const frameW = photoRect ? photoRect.w * f.w / 100 : 0;
  const frameH = photoRect ? photoRect.h * f.h / 100 : 0;
  const key = src && rel && typeof window !== 'undefined'
    ? [src.length, src.slice(0, 48), src.slice(-48), ...Object.values(rel).map(v => v.toFixed(3)), Math.round(frameW), Math.round(frameH), posX, posY].join('|')
    : '';
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    const img = new Image();
    if (!/^(data|blob):/i.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!alive) return;
      let color = '';
      try {
        const region = photoRegionForCover({ imageW: img.naturalWidth, imageH: img.naturalHeight, frameW, frameH, posX, posY }, rel);
        const canvas = document.createElement('canvas');
        canvas.width = 16; canvas.height = 16;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, region.x, region.y, region.w, region.h, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0; let g = 0; let b = 0; const n = data.length / 4;
        for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
        const hex = v => Math.round(v / n).toString(16).padStart(2, '0');
        color = `#${hex(r)}${hex(g)}${hex(b)}`;
      } catch { color = ''; }
      setSample({ key, color });
    };
    img.onerror = () => { if (alive) setSample({ key, color: '' }); };
    img.src = src;
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return sample.key === key ? sample.color : '';
}

function vcApplyLogoPosition(style, pos, margin, sizePx, topOffset = margin, verticalMargin = margin) {
  if (pos === 'tl') Object.assign(style, { top: verticalMargin, left: margin });
  else if (pos === 'tr') Object.assign(style, { top: topOffset, right: margin });
  else if (pos === 'bl') Object.assign(style, { bottom: verticalMargin, left: margin });
  else if (pos === 'br') Object.assign(style, { bottom: verticalMargin, right: margin });
  else if (pos === 'c') Object.assign(style, {
    top: '50%', left: '50%', marginTop: -sizePx / 2, marginLeft: -sizePx / 2,
  });
}

/**
 * Logo como <img> (não background-image): html2canvas e o preview ficam mais
 * nítidos; PNG com transparência não passa por reamostragem CSS estranha.
 */
function BrandLogoLayer({
  src,
  fallbackSrc = '',
  sizePx,
  opacity = 1,
  tone = 'original',
  surface = '',
  pos = 'tr',
  margin,
  topOffset,
  verticalMargin,
  zIndex = 23,
  elementProps = null,
  movable = false,
}) {
  const [useFallback, setUseFallback] = React.useState(false);
  const [punched, setPunched] = React.useState('');
  const [hidden, setHidden] = React.useState(false);
  const [autoTone, setAutoTone] = React.useState('original');
  const [hit, setHit] = React.useState(null);
  const imgRef = React.useRef(null);
  const box = Math.max(1, Math.round(sizePx));
  const measureLogo = React.useCallback((img) => {
    if (!img?.naturalWidth || !img?.naturalHeight) return;
    const sample = readLogoSample(img);
    const decision = sample ? classifyLogoPixels(sample) : { hide: false, punchWhite: false, inkLuminance: 0.2, chroma: 0 };
    if (decision.hide) {
      // Algumas cópias legadas são PNGs/JPEGs válidos, mas só contêm uma
      // placa branca. Elas não disparam onError: recuperar a marca também
      // neste caso, antes de desistir da camada (inclusive na exportação).
      if (fallbackSrc && img.getAttribute('src') !== fallbackSrc) {
        setPunched('');
        setUseFallback(true);
      } else {
        setHidden(true);
      }
      return;
    }
    setAutoTone(logoToneForSurface(decision.inkLuminance, decision.chroma, surface, tone, decision.inkRgb));
    if (decision.punchWhite && img.getAttribute('data-vc-logo-punched') !== '1') {
      const url = logoWithoutWhitePlate(img);
      if (url) {
        setPunched(url);
        return;
      }
    }
    setHit(logoContainHitRect(box, img.naturalWidth, img.naturalHeight, readLogoInk(img)));
  }, [box, surface, tone, fallbackSrc]);
  React.useLayoutEffect(() => {
    setUseFallback(false);
    setPunched('');
    setHidden(false);
    setAutoTone('original');
  }, [src, fallbackSrc]);
  React.useLayoutEffect(() => {
    const img = imgRef.current;
    if (img?.complete) measureLogo(img);
  }, [measureLogo]);
  const base = useFallback ? fallbackSrc : src;
  const active = punched || base;
  if (!active || typeof active !== 'string' || hidden) return null;
  const giveUp = () => {
    if (punched) {
      setPunched('');
      return;
    }
    if (!useFallback && fallbackSrc && fallbackSrc !== src) setUseFallback(true);
    else setHidden(true);
  };
  const drawnTone = tone === 'dark' || tone === 'light' ? tone : autoTone;
  const incoming = elementProps?.style || {};
  const style = {
    position: 'absolute',
    width: box,
    height: box,
    opacity,
    zIndex,
    pointerEvents: 'none',
    transform: incoming.transform,
  };
  vcApplyLogoPosition(style, pos, margin, box, topOffset ?? margin, verticalMargin ?? margin);
  const { style: _ignored, ...handlers } = elementProps || {};
  const hitBox = hit || { left: 0, top: 0, width: box, height: box };
  return (
    <div style={style} aria-hidden={movable ? undefined : true}
      data-vc-logo-visible-rect={`${hitBox.left},${hitBox.top},${hitBox.width},${hitBox.height}`}>
      <img
        src={active}
        data-vc-brand-logo=""
        data-vc-logo-punched={punched ? '1' : undefined}
        data-vc-logo-tone={drawnTone === 'original' ? undefined : drawnTone}
        alt=""
        draggable={false}
        decoding="async"
        ref={imgRef}
        onError={giveUp}
        onLoad={(event) => measureLogo(event.currentTarget)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          objectPosition: 'center',
          display: 'block',
          filter: drawnTone === 'dark'
            ? 'brightness(0)'
            : drawnTone === 'light'
              ? 'brightness(0) invert(1)'
              : undefined,
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      />
      {movable ? (
        <div
          {...handlers}
          data-vc-logo-hit=""
          style={{
            position: 'absolute',
            left: hitBox.left,
            top: hitBox.top,
            width: hitBox.width,
            height: hitBox.height,
            pointerEvents: hit ? 'auto' : 'none',
            cursor: incoming.cursor,
            touchAction: incoming.touchAction,
            outline: hit ? incoming.outline : undefined,
            outlineOffset: hit ? incoming.outlineOffset : undefined,
          }}
        />
      ) : null}
    </div>
  );
}

/** Texto editável no próprio card. Um clique continua selecionando/arrastando;
 * o segundo clique entra na edição e grava no histórico ao sair. */
function InlineEditableText({ as: Tag = 'span', value, onCommit, elementProps = {}, autoEdit = false, onEditEnd, preserveWhitespace = false, children }) {
  const [editing, setEditing] = React.useState(autoEdit);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!editing || !ref.current) return;
    ref.current.focus();
    const selection = window.getSelection?.();
    const range = document.createRange?.();
    if (selection && range) {
      range.selectNodeContents(ref.current);
      const replaceStarterTitle = String(value ?? '').trim() === 'Seu título aqui';
      if (!autoEdit && !replaceStarterTitle) range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }, [editing, autoEdit]);
  const commit = React.useCallback(() => {
    const raw = readTypedText(ref.current);
    const next = preserveWhitespace ? raw : raw.trim();
    const previous = preserveWhitespace ? String(value ?? '') : String(value ?? '').trim();
    setEditing(false);
    if (next !== previous) onCommit?.(next);
    onEditEnd?.();
  }, [onCommit, onEditEnd, preserveWhitespace, value]);
  return (
    <Tag
      {...elementProps}
      ref={ref}
      contentEditable={editing}
      suppressContentEditableWarning={editing}
      data-vc-inline-editable="true"
      data-vc-editing={editing ? 'true' : 'false'}
      onDoubleClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (onCommit) setEditing(true);
      }}
      onPointerDown={editing ? (event) => event.stopPropagation() : elementProps.onPointerDown}
      onBlur={editing ? commit : undefined}
      onKeyDown={editing ? (event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          if (ref.current) ref.current.textContent = String(value ?? '');
          setEditing(false);
          onEditEnd?.();
        }
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); commit(); }
      } : (event) => {
        if (event.key === 'Enter' && onCommit) {
          event.preventDefault();
          event.stopPropagation();
          setEditing(true);
          return;
        }
        elementProps.onKeyDown?.(event);
      }}
      title={editing ? 'Edite o texto e clique fora para salvar' : `${elementProps.title || ''}${elementProps.title ? ' · ' : ''}Duplo clique para editar`}
      style={{
        ...(elementProps.style || {}),
        ...(editing ? { outline: '2px solid var(--accent)', outlineOffset: 4, cursor: 'text', userSelect: 'text' } : null),
      }}
    >
      {editing ? String(value ?? '') : children}
    </Tag>
  );
}

/** Migra modos antigos e `web_trend` (desativado na UI) → GPT Image. */
const normalizeSlideImgMode = (m) => {
  void m;
  return 'dalle';
};

/** Filtro CSS dos ajustes gravados (`presentationImgAdjust`), ou undefined se neutro ou sem imagem. */
/**
 * Vídeo importado no lugar da foto (bug de 02/12: "ao importar vídeo fica
 * tela preta"). O <video> só existia no layout sanduíche do Cultura; nos
 * outros layouts a importação apagava a foto e nada era desenhado. Mesmo
 * enquadramento da foto: cobrir/inteira, posição, zoom, espelho e filtro.
 */
function CardVideo({ slide, bgPos, bgFit, bgScale, filter }) {
  const url = slide?.videoId ? getVideoUrl(slide.videoId) : null;
  if (!url) return null;
  const scale = bgFit === 'custom' ? (Number(slide.bgZoom) || 100) / 100 : bgScale;
  return <video
    src={url}
    autoPlay loop muted playsInline
    data-vc-card-video="1"
    style={{
      position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block',
      objectFit: bgFit === 'contain' ? 'contain' : 'cover',
      objectPosition: bgPos,
      opacity: (slide.bgOpacity ?? 100) / 100,
      transform: `${slide.bgMirror ? 'scaleX(-1) ' : ''}scale(${scale})`,
      transformOrigin: bgPos,
      pointerEvents: 'none',
      ...(filter ? { filter } : {}),
    }}
  />;
}

function slideStoredPresentationCssFilter(slide) {
  if (!slide?.bgImage) return undefined;
  const n = normalizePresentationImgAdjust(slide.presentationImgAdjust);
  // Ajuste manual da foto sempre vence; sem ajuste, vale o tratamento da
  // família (ex.: P&B de alto contraste no Suíço). Mesmo filtro na exportação.
  if (presentationAdjustIsNeutral(n)) return presentationFamilyPhotoFilter(slide);
  return buildPresentationImageFilter(n);
}

/** Tratamento fotográfico da família: só uma lista fechada de funções CSS. */
function presentationFamilyPhotoFilter(slide) {
  // Carrosséis da biblioteca v4 também têm tratamento por família; a mesma
  // lista fechada vale para o editor e para o filtro aplicado na exportação.
  const social = slide?.socialCompositionVersion >= 4;
  const value = String((social ? slide?.socialPhotoTreatment : slide?.presentationPhotoTreatment) || '').trim();
  if (!value || (!social && slide?.presentationArtDirectionVersion !== 2)) return undefined;
  return /^((grayscale|sepia|saturate|contrast|brightness)\(\d*\.?\d+\)\s*)+$/.test(value) ? value : undefined;
}

function cultureResolveSurface(slide, num) {
  const t = (slide.cultureTone || '').trim();
  if (t === 'light' || t === 'dark' || t === 'accent') return t;
  return num % 2 === 0 ? 'light' : 'dark';
}

/** Quebra de linha segura em zonas estreitas (mobile / canvas).
 *
 *  NÃO hifenizar e NÃO quebrar palavra em ponto arbitrário: título de carrossel
 *  é a peça mais visível do produto e "VOCÊ ESTÁ FA-ZENDO ERRADO" destrói a
 *  credibilidade da peça. `overflowWrap: break-word` ainda protege do estouro —
 *  só quebra quando a palavra sozinha não cabe na linha — e o auto-fit reduz a
 *  fonte antes disso. */
const VC_TEXT_ZONE_STYLE = {
  // O editor grava Enter como \n. Preserve a quebra também fora do
  // contentEditable, inclusive na árvore usada pela exportação.
  whiteSpace: 'pre-wrap',
  wordBreak: 'normal',
  overflowWrap: 'break-word',
  hyphens: 'manual',
  boxSizing: 'border-box',
};

/**
 * Zonas automáticas continuam a recortar e a reduzir texto enquanto agrupadas.
 * Depois de separar os elementos, o limite visual passa a ser a borda do card:
 * título/subtítulo podem atravessar a antiga zona sem desaparecer atrás dela.
 */
export function overflowDosElementosSeparados(elementsUnlocked, hasMovedChild) {
  return elementsUnlocked && hasMovedChild ? 'visible' : 'hidden';
}

/**
 * Deslocamento visual para o "overshoot" das fontes display.
 *
 * Archivo Black, Anton e Big Shoulders desenham glyphs mais altos que a caixa de
 * linha; `getBoundingClientRect` mede a caixa, não a tinta. Com o leading apertado
 * dos presets (~1.0, que é o que dá o visual denso) a primeira linha sangra acima
 * do line box e a zona `overflow:hidden` corta o topo das letras.
 *
 * A correção é `position:relative; top:N` — desloca a TINTA para dentro da zona
 * sem mudar a altura de layout do bloco. Padding no bloco não serve: em layouts
 * `flex-end` (bl/bc/br) engordar o bloco empurra o topo para cima e piora o corte.
 * Há folga na base (medida: ~12px) para absorver o deslocamento.
 */
function vcTitleOvershootShift(fontSizePx, leadingPct) {
  const lh = (leadingPct ?? 105) / 100;
  if (lh >= 1.18) return 0;
  // Mais folga: display fonts + textBg + export html2canvas.
  return Math.round(fontSizePx * (lh <= 1.05 ? 0.22 : 0.16));
}

// A reserva do rodapé (selo e barra de 3 colunas) vive em `utils/card-chrome.js`:
// o renderer legado, as zonas do canvas e a composição social usam o mesmo cálculo.

/** Reforço de padding lateral em zonas texto canvas — tracking negativo + fontes grandes “comem” a margem antes do padding nominal. */
function usesImportedPresentationGeometry(slide) {
  return slide?.canvas?.source === 'presentation-preset'
    && slide?.canvas?.preserveZones !== false;
}

function canvasClassicTitlePaddingXPx(f, slide) {
  // As caixas importadas do PDS já são caixas de conteúdo, com margens e
  // safe-area embutidas nas coordenadas. Reaplicar o `textInset` do editor
  // dentro delas removia até 208 px da largura e transformava títulos de duas
  // linhas em três ou quatro linhas.
  if (usesImportedPresentationGeometry(slide) || slide?.canvas?.source === 'presentation-format') return f.w * 0.006;
  const insetZn = slide.textInset ?? DEFAULT_SLIDE_TEXT_INSET;
  const base = f.w * (0.012 + insetZn * 0.004);
  const gutter = (f.w * CANVAS_AUTO_EDGE_PCT) / 100 * 0.34;
  const lsEm = ((-3 + (slide.titleTracking ?? 0)) / 100);
  const fsPx = f.w * 0.084 * (presentationTitleSizePercent(slide) / 100);
  const bleed = lsEm < 0 ? (-lsEm) * fsPx * 1.75 : fsPx * 0.048;
  return Math.max(base, gutter + base * 0.12, base + bleed, f.w * 0.024);
}

function canvasClassicSubtitlePaddingXPx(f, slide) {
  if (usesImportedPresentationGeometry(slide) || slide?.canvas?.source === 'presentation-format') return f.w * 0.006;
  const insetZn = slide.textInset ?? DEFAULT_SLIDE_TEXT_INSET;
  const base = f.w * (0.012 + insetZn * 0.004);
  const gutter = (f.w * CANVAS_AUTO_EDGE_PCT) / 100 * 0.3;
  const lsEm = ((-1 + (slide.subTracking ?? 0)) / 100);
  const fsPx = f.w * 0.028 * ((slide.subSize ?? 100) / 100);
  const bleed = lsEm < 0 ? (-lsEm) * fsPx * 1.6 : fsPx * 0.058;
  return Math.max(base, gutter + base * 0.1, base + bleed, f.w * 0.021);
}

function canvasClassicTextPaddingYPx(f, slide) {
  if (usesImportedPresentationGeometry(slide)) return f.h * 0.006;
  const insetZn = slide.textInset ?? DEFAULT_SLIDE_TEXT_INSET;
  return f.h * (0.006 + insetZn * 0.002);
}

function canvasCultureSandwichPaddingXPx(f, slide) {
  const insetZn = slide.textInset ?? DEFAULT_SLIDE_TEXT_INSET;
  const base = f.w * (0.012 + insetZn * 0.004);
  const tLs = ((-2.4 + (slide.titleTracking ?? 0)) / 100);
  const tFs = f.w * 0.036 * (presentationTitleSizePercent(slide) / 100);
  const sLs = ((-1 + (slide.subTracking ?? 0)) / 100);
  const sFs = f.w * 0.031 * ((slide.subSize ?? 100) / 100);
  const bT = tLs < 0 ? (-tLs) * tFs * 1.55 + tFs * 0.05 : tFs * 0.048;
  const bS = sLs < 0 ? (-sLs) * sFs * 1.35 + sFs * 0.052 : sFs * 0.048;
  return Math.max(base, (f.w * CANVAS_AUTO_EDGE_PCT) / 100 * 0.32, base + Math.max(bT, bS * 0.75), f.w * 0.022);
}

function canvasCultureSandwichBottomPaddingXPx(f, slide) {
  const insetZn = slide.textInset ?? DEFAULT_SLIDE_TEXT_INSET;
  const base = f.w * (0.012 + insetZn * 0.004);
  const ls = ((-1 + (slide.subTracking ?? 0)) / 100);
  const fsPx = f.w * 0.029 * (bodyAfterSizePercent(slide) / 100);
  const bleed = ls < 0 ? (-ls) * fsPx * 1.45 : fsPx * 0.055;
  return Math.max(base, (f.w * CANVAS_AUTO_EDGE_PCT) / 100 * 0.28, base + bleed, f.w * 0.021);
}

/** Layout canvas (variant classic): zonas foto + título + subtítulo em %. */
const ClassicCanvasInner = React.forwardRef(({
  forExport = false,
  /** Assinatura da marca (barra/contador/rodapé/selo) montada pelo componente pai. */
  brandHeaderChrome = null,
  brandFooterChrome = null,
  f,
  fmt = 'carrossel',
  slide,
  brand,
  bg,
  /** Fundo que a pessoa vê atrás da logo (o chão escuro do estilo, quando há). */
  logoSurfaceBg = null,
  titleFF,
  bodyFF,
  subtitleFF,
  isBebas,
  culture,
  cultureAccentCol,
  cultureCoverOnly,
  showCultureIdx,
  num,
  total,
  hideInstaBadge,
  /** Cor do campo título (1.º / último vs meio já resolvida no pai). */
  titleInk,
  /** Corpo: subtítulo «texto», parágrafos, etc. */
  bodyInk,
  subtitleInk = bodyInk,
  imgModeNorm,
  effectivePresentationFilter,
  bgFit,
  bgPos,
  bgScale,
  imgReady,
  imgErr,
  imgLoading,
  generateImageBusy = false,
  showCanvasChrome,
  onCanvasPatch,
  onPhotoZoneClick,
  onPhotoZoneFileChange = null,
  swapSlideIdx = null,
  swapZoneKeys,
  interactionScale = 1,
  onInlineTextChange = null,
  showSupportingText = false,
  /** Deck 16:9: aceita reduzir mais o texto para caber. Carrossel não — ver pisos abaixo. */
  presentationMode = false,
  /** Arrasto livre; vem do SlideCardInner. Ausente quando o chrome de zonas
   *  esta ligado — aí quem posiciona e o overlay de zonas. */
  mov = null,
  fallbackLogo = '',
  /** Foto selecionada e editável: `{ onPatch, scale }` liga moldura e recorte. */
  photoFrameEditor = null,
}, ref) => {
  // Gráficos nativos: idioma do conteúdo decide o separador decimal na leitura dos números.
  const chartLang = React.useContext(ContentLabelLanguageContext);
  void imgModeNorm;
  const logoFallback = fallbackLogo && fallbackLogo !== brand?.logo ? fallbackLogo : '';
  const freeChromeGeometry = slide.socialFreeDesign ? socialFreeChromeGeometry(brand, f, fmt, slide) : null;
  const movOu = React.useCallback(
    (chave, estilo) => (mov ? mov(chave, estilo) : { style: estilo }),
    [mov],
  );
  const zcv = slide.canvas.zones;
  const Lzn = LAYOUTS.find((l) => l.id === slide.layout) || DEFAULT_LAYOUT;
  // Composição social v3: cada caixa tem sua âncora (título embaixo, apoio em
  // cima) para os dois formarem um bloco. Sem o campo, vale a âncora do layout.
  const ANCORA_FLEX = { start: 'flex-start', center: 'center', end: 'flex-end' };
  const jcTitulo = ANCORA_FLEX[slide.socialZoneAnchors?.title] || Lzn.jc;
  const jcApoio = ANCORA_FLEX[slide.socialZoneAnchors?.subtitle] || Lzn.jc;
  const padTitleXp = canvasClassicTitlePaddingXPx(f, slide);
  const padSubtitleXp = canvasClassicSubtitlePaddingXPx(f, slide);
  const padYZn = canvasClassicTextPaddingYPx(f, slide);
  const titleTypography = presentationTypographyToken(slide, 'title');
  const subtitleTypography = presentationTypographyToken(slide, 'subtitle');
  // A fonte do projeto vence a gravada na composição (defeitos 09/12, item 4):
  // ao aplicar um estilo a marca já recebe a fonte dele; trocar a fonte do
  // projeto depois precisa chegar ao título e ao apoio de todos os slides.
  const resolvedTitleFF = getTextFont(slide, 'title', titleFF || titleTypography?.fontFamily);
  const resolvedSubtitleFF = getTextFont(slide, 'subtitle', subtitleFF || subtitleTypography?.fontFamily);
  const bodyAfterFF = getTextFont(slide, 'bodyAfterImage', bodyFF);
  const resolvedTitleWeight = finiteNumber(titleTypography?.weight) ?? slide.titleWeight ?? 800;
  const resolvedSubtitleWeight = finiteNumber(subtitleTypography?.weight) ?? finiteNumber(slide.subtitleWeight) ?? brand.subtitleWeight ?? 400;
  const resolvedTitleTracking = finiteNumber(titleTypography?.tracking) ?? slide.titleTracking ?? 0;
  const resolvedSubtitleTracking = finiteNumber(subtitleTypography?.tracking) ?? slide.subTracking ?? 0;
  const resolvedSubtitleSize = presentationSubtitleMetric(slide, 'sizePercent', slide.subSize ?? 100);
  const resolvedSubtitleLeading = presentationSubtitleMetric(slide, 'leadingPercent', slide.subLeading ?? 150);
  const resolvedTitleTransform = presentationCaseTransform(
    titleTypography?.case,
    slide.titleCase === 'upper' ? 'uppercase' : slide.titleCase === 'lower' ? 'lowercase' : 'none',
  );
  // Composição de carrossel v4 pode fixar a caixa do apoio por card (ex.:
  // parágrafo longo deixa de ser MAIÚSCULAS mesmo em estilo de apoio em caixa alta).
  const slideSubtitleCase = slide.socialCompositionVersion >= 4 && slide.subtitleCase
    ? (slide.subtitleCase === 'upper' ? 'uppercase' : slide.subtitleCase === 'lower' ? 'lowercase' : 'none')
    : null;
  const resolvedSubtitleTransform = presentationCaseTransform(
    subtitleTypography?.case,
    slideSubtitleCase || subtitleTextTransform(brand),
  );
  // Afirmação tipográfica das famílias de carrossel com itálico verdadeiro.
  const resolvedTitleItalic = titleTypography ? titleTypography.italic === true : slide.titleItalic === true;
  const resolvedSubtitleItalic = subtitleTypography
    ? subtitleTypography.italic === true
    : (slide.socialCompositionVersion >= 4 && typeof slide.subtitleItalic === 'boolean'
      ? slide.subtitleItalic
      : brand.subtitleItalic === true);
  const pr = clampRect(zcv.photo || DEFAULT_CANVAS_ZONES_CLASSIC.photo);
  let tr = clampRect(zcv.title || DEFAULT_CANVAS_ZONES_CLASSIC.title);
  let sr = clampRect(zcv.subtitle || DEFAULT_CANVAS_ZONES_CLASSIC.subtitle);
  // Selo e barra do rodapé são absolutos e não empurram nada. Se as zonas
  // gravadas (projeto antigo, ou assinatura acrescentada depois) entram na
  // faixa deles, o texto sobe aqui. Zona ou elemento que a pessoa moveu fica.
  if (footerGuardApplies(slide, hasElementOffset)) {
    const reservaPx = freeChromeGeometry?.bottomReservePx || footerChromeReservePx(brand, f);
    if (reservaPx > 0) ({ title: tr, subtitle: sr } = textZonesAboveFooter({ title: tr, subtitle: sr }, 100 - (reservaPx / f.h) * 100));
  }
  // Sem foto (nem a caminho), a zona dela não guarda espaço: título e apoio
  // vão juntos para o meio do card (aceite 16/12). O primeiro desenho usa a
  // estimativa pelas caixas; depois o texto desenhado é medido e o bloco
  // inteiro é centralizado. No editor, com pedido de foto pendente ou com as
  // molduras abertas, a zona continua à vista para receber a imagem.
  const semFotoParaCentro = (() => {
    const semFoto = compositionReservesPhoto(slide)
      && (!cardPhotoZoneHasMedia(slide, { loadFailed: !!(slide.bgImage && imgReady && imgErr), arriving: !!(imgLoading || generateImageBusy), video: true })
        && !(slide.bgImageId && !slide.bgImageFailed));
    const aguardandoFotoNoEditor = !forExport && (showCanvasChrome
      || (slideHasPendingPhotoIntent(slide) && !slide.bgImage && !slide.bgImageId));
    const textoMovido = hasElementOffset(slide, 'title') || hasElementOffset(slide, 'subtitle') || hasElementOffset(slide, 'text');
    return !!(semFoto && !aguardandoFotoNoEditor && !textoMovido);
  })();
  const limiteRodapeTexto = Math.min(94, 100 - (footerGuardApplies(slide, hasElementOffset)
    ? ((freeChromeGeometry?.bottomReservePx || footerChromeReservePx(brand, f)) / f.h) * 100 : 0));
  const [ajusteCentroTexto, setAjusteCentroTexto] = React.useState(0);
  const trAntesCentro = tr; const srAntesCentro = sr;
  if (semFotoParaCentro) {
    ({ title: tr, subtitle: sr } = centerTextZonesWithoutPhoto({ title: tr, subtitle: sr }, { maxBottom: limiteRodapeTexto }));
    if (ajusteCentroTexto) {
      tr = { ...tr, y: tr.y + ajusteCentroTexto };
      if (sr) sr = { ...sr, y: sr.y + ajusteCentroTexto };
    }
  }
  const rootCentroRef = React.useRef(null);
  const setRootRef = React.useCallback((node) => {
    rootCentroRef.current = node;
    if (typeof ref === 'function') ref(node); else if (ref) ref.current = node;
  }, [ref]);
  React.useLayoutEffect(() => {
    if (!semFotoParaCentro) { if (ajusteCentroTexto) setAjusteCentroTexto(0); return undefined; }
    const medir = () => {
      const root = rootCentroRef.current;
      if (!root) return;
      const R = root.getBoundingClientRect();
      if (!R.height) return;
      let top = Infinity; let bottom = -Infinity;
      root.querySelectorAll('[data-vc-zone="title"], [data-vc-zone="subtitle"]').forEach((zone) => {
        if (!zone.textContent?.trim()) return;
        const range = document.createRange();
        range.selectNodeContents(zone);
        for (const r of range.getClientRects()) {
          if (!r.height) continue;
          top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom);
        }
      });
      if (!Number.isFinite(top)) return;
      const topPct = ((top - R.top) / R.height) * 100;
      const bottomPct = ((bottom - R.top) / R.height) * 100;
      let delta = ((100 - bottomPct) - topPct) / 2;
      delta = Math.min(delta, limiteRodapeTexto - bottomPct);
      delta = Math.max(delta, 6 - topPct);
      if (Math.abs(delta) > 0.3) setAjusteCentroTexto((atual) => atual + delta);
    };
    medir();
    let vivo = true;
    document.fonts?.ready?.then(() => { if (vivo) medir(); });
    return () => { vivo = false; };
  });
  // Texto com tamanho escolhido pela pessoa: a caixa acompanha o texto
  // (cresce e diminui com a fonte) até a borda do card (João, 08/12).
  const titleZoneBox = slide.presentationTextHug?.title ? textHugBox(tr, f, jcTitulo) : pctBox(tr, f);
  const subtitleZoneBox = slide.presentationTextHug?.subtitle ? textHugBox(sr, f, jcApoio) : pctBox(sr, f);
  // Perna em cima de acento e perna cortada na última linha: o título que tem
  // esse encontro ganha só a entrelinha/reserva que o separa (title-stacking.js).
  const titleWrapRef = React.useRef(null);
  const titleStack = useTitleStackingGuard(titleWrapRef, [
    slide.title, resolvedTitleFF, resolvedTitleWeight, resolvedTitleTransform, resolvedTitleItalic,
    resolvedTitleTracking, presentationTitleLeadingPercent(slide), tr.w, f.w,
  ].join('|'));
  const titleLineHeight = Math.max(presentationTitleLeadingPercent(slide) / 100, titleStack.leading);
  const photoLoaded = !!(slide.bgImage && imgReady && !imgErr);
  // Logo: canto, margem e caixa (a margem própria da página vem da composição,
  // defeitos 09/12 item 11) e o tom medido contra o que está embaixo dela,
  // foto ou fundo (item 12).
  const logoGeometry = (() => {
    if (!brand.logo) return null;
    const pos = visibleLogoPosition(brand, slide);
    const margin = f.w * 0.045;
    const sizePx = logoRenderPx(fmt, f.w, brand.logoSize ?? LOGO_SIZE_DEFAULT);
    const automatic = freeChromeGeometry && !hasElementOffset(slide, 'logo');
    const inset = slide.presentationLogoInset;
    const insetPx = inset && inset.corner === pos && Number.isFinite(Number(inset.y)) ? Number(inset.y) * f.h / 100 : null;
    const topOffset = insetPx ?? (automatic ? freeChromeGeometry.logoTopPx : brand.showHandle && pos.startsWith('t') && pos.endsWith('r') ? margin + f.h * 0.05 : margin);
    const verticalMargin = insetPx ?? (automatic ? pos.startsWith('b') ? freeChromeGeometry.logoBottomPx : freeChromeGeometry.logoTopPx : undefined);
    return { pos, margin, sizePx, topOffset, verticalMargin,
      rect: logoRectPct({ pos, sizePx, margin, topOffset, verticalMargin, f, offset: getElementOffset(slide, 'logo') }) };
  })();
  const logoOverPhoto = !!(logoGeometry && (photoLoaded || slide.videoId) && !slide.presentationSuppressPhoto
    && logoSurfaceOverPhoto({ logoRect: logoGeometry.rect, photoRect: pr, photoVisible: true, bg: '' }));
  const logoPhotoSample = usePhotoSurfaceSample(logoOverPhoto && !slide.videoId ? slide.bgImage : '', logoGeometry?.rect, pr, f, bgPos);
  const logoSurface = logoSurfaceOverPhoto({ logoRect: logoGeometry?.rect, photoRect: pr, photoVisible: logoOverPhoto, bg: logoSurfaceBg || bg, photoSurface: logoPhotoSample });
  const photoZone = zcv.photo;
  const photoBehindText = photoLoaded && (!photoZone || zonesOverlap(photoZone, tr) || zonesOverlap(photoZone, sr));
  const shadow = textShadowFor(slide, photoBehindText);
  const textBgColor = slide.textBg
    ? `rgba(0,0,0,${(slide.textBgOpacity ?? 55) / 100 * 0.75})`
    : 'transparent';
  const alignInner =
    slide.align === 'center' ? 'center' :
    slide.align === 'right' ? 'flex-end' :
    slide.align === 'justify' ? 'stretch' : 'flex-start';
  const pendingPhotoZone = slideHasPendingPhotoIntent(slide) && !slide.bgImage && !slide.bgImageId && !slide.videoId;
  const photoFailed = slide.bgImageFailed === true || (!!slide.bgImage && imgReady && imgErr);
  const supportingText = showSupportingText ? String(slide.bodyAfterImage || '').trim() : '';
  const nativeEvidence = showSupportingText && normalizePresentationBlocks(slide.presentationBlocks).length > 0;
  // Texto acima do quadro de evidência (zIndex 5). Se a pessoa (ou a troca de
  // proporção) põe o subtítulo dentro da tabela, ele continua visível e
  // clicável para ser movido; antes sumia sob o fundo opaco do quadro e
  // travava a exportação sem que se achasse o porquê (Apoteose 10, 27/11).
  const textZoneZ = nativeEvidence ? 6 : 4;
  const photoZoneInteractive = !!(onPhotoZoneClick && (showCanvasChrome || pendingPhotoZone || photoFailed));
  const photoZoneNativeHit = !!(photoZoneInteractive && onPhotoZoneFileChange);
  // A moldura da foto não se desloca (o arrasto reenquadra a imagem).
  const placeholderRect = photoPlaceholderRect(
    pr,
    [[tr, 'title', slide.title], [sr, 'subtitle', slide.subtitle || supportingText || nativeEvidence]]
      .filter(([, , content]) => !!content)
      .map(([rect, key]) => {
        const offset = getElementOffset(slide, key);
        return { ...rect, x: rect.x + offset.x, y: rect.y + offset.y };
      }),
  );
  const evidenceGlassActive = presentationEvidenceGlassActive(slide);
  const photoZoneBoxStyle = {
    ...pctBox(pr, f),
    // Foto importada numa página sem lugar de foto vem por cima do texto e
    // dos blocos (zIndex 4–6), para ser editada (08/12).
    zIndex: slide.presentationPhotoOnTop ? 7 : 2,
    overflow: 'hidden',
    position: 'relative',
    ...(slide.presentationArtDirectionVersion === 2 && Number(slide.presentationPhotoRadius) > 0
      ? { borderRadius: Math.min(64, Number(slide.presentationPhotoRadius)) * f.w / (f.h > f.w ? 1080 : 1920) } : {}),
    ...vcPresentationEvidenceGlassStyle(slide, f),
  };
  const photoMovProps = movOu('photo', photoZoneBoxStyle);
  const photoZoneChildren = (
    <>
        {slide.videoId ? <CardVideo slide={slide} bgPos={bgPos} bgFit={bgFit} bgScale={bgScale} filter={effectivePresentationFilter} /> : null}
        {!slide.videoId && slide.bgImage && imgReady && !imgErr && (
          <div style={{ position:'absolute', inset:0, overflow:'hidden' }}>
            <div style={{
              position:'absolute', inset:0,
              backgroundImage:`url(${slide.bgImage})`,
              backgroundPosition:bgPos,
              backgroundRepeat:'no-repeat',
              opacity:(slide.bgOpacity ?? 100) / 100,
              ...(bgFit === 'custom'
                ? {
                    backgroundSize:`${slide.bgZoom}%`,
                    transform: slide.bgMirror ? 'scaleX(-1)' : 'none',
                  }
                : {
                    backgroundSize: bgFit === 'contain' ? 'contain' : 'cover',
                    transform: `${slide.bgMirror ? 'scaleX(-1) ' : ''}scale(${bgScale})`,
                    transformOrigin: bgPos,
                  }),
              ...(effectivePresentationFilter ? { filter: effectivePresentationFilter } : {}),
            }}/>
          </div>
        )}
        {(slide.videoId ? !!getVideoUrl(slide.videoId) : slide.bgImage && imgReady && !imgErr) && slide.overlay > 0 && (
          <div style={{
            position:'absolute', inset:0, pointerEvents:'none',
            // Foto cheia com texto num lado (direção de arte, parte 3): proteção lateral.
            background: slide.overlayMode === 'side'
              ? sideScrimGradient(slide)
              : slide.overlayMode === 'scrim' && Number.isFinite(slide.socialScrimTop)
              ? socialScrimGradient(slide)
              : slide.overlayMode === 'scrim'
              // Capa social: escuro só onde o texto está; o resto da foto fica limpo.
              ? `${easedScrimGradient('to top', [[0, Math.min(0.9, slide.overlay/100 * 1.4)], [30, Math.min(0.72, slide.overlay/100 * 1.1)], [56, slide.overlay/100*0.3], [80, 0]])}, ${easedScrimGradient('to bottom', [[0, slide.overlay/100*0.6], [17, 0]])}`
              : slide.overlayMode === 'top'
                // Foto no topo: só a faixa do cabeçalho escurece.
                ? `linear-gradient(to bottom, rgba(0,0,0,${slide.overlay/100}) 0%, rgba(0,0,0,${slide.overlay/100*0.4}) 14%, transparent 30%)`
                : cultureCoverOnly
                  ? easedScrimGradient('to top', [[0, Math.min(0.92, slide.overlay/100 * 1.05)], [45, slide.overlay/100*0.35], [76, 0]])
                  : `linear-gradient(175deg, rgba(0,0,0,${slide.overlay/100*0.4}) 0%, rgba(0,0,0,${slide.overlay/100}) 100%)`,
          }}/>
        )}
        <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 2 }} />
        {(imgLoading || generateImageBusy) && (
          <div style={{
            position:'absolute', inset:0, zIndex:5,
            background:'rgba(10,9,8,0.92)',
            display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:f.h*0.018,
            pointerEvents: generateImageBusy ? 'auto' : 'none',
          }}>
            <div style={{
              width:f.w*0.07, height:f.w*0.07,
              borderRadius:'50%',
              border:`${f.w*0.006}px solid rgba(255,255,255,0.1)`,
              borderTopColor:'var(--accent)',
              animation:'spin 0.9s linear infinite',
            }}/>
            <span role="status" style={{ color:'rgba(255,255,255,0.55)', fontSize:f.w*0.026, fontWeight:600, letterSpacing:'-0.011em' }}>
              {generateImageBusy ? 'Gerando com GPT Image 2…' : 'Carregando a foto…'}
            </span>
          </div>
        )}
        {placeholderRect && !slide.videoId && (showCanvasChrome || pendingPhotoZone || photoFailed) && (!slide.bgImage || imgErr) && !imgLoading && !generateImageBusy && !forExport && (
          <div data-vc-photo-placeholder="1" style={{
            position:'absolute',
            left:`${(placeholderRect.x - pr.x) / pr.w * 100}%`,
            top:`${(placeholderRect.y - pr.y) / pr.h * 100}%`,
            width:`${placeholderRect.w / pr.w * 100}%`, height:`${placeholderRect.h / pr.h * 100}%`,
            display:'flex', alignItems:'center', justifyContent:'center',
            background:'rgba(0,0,0,0.45)',
            color:'#fff', fontSize:f.w*0.026, fontWeight:600, textAlign:'center', padding:f.w*0.018,
            boxSizing:'border-box', overflow:'hidden',
          }}>
            {photoFailed
              ? 'Imagem indisponível — toque para substituir'
              : pendingPhotoZone ? 'Toque para inserir foto' : 'Clique para inserir foto'}
          </div>
        )}
    </>
  );

  return (
    <div
      ref={setRootRef}
      style={{ width:f.w, height:f.h, background:bg, position:'relative', overflow:'hidden', fontFamily: bodyFF }}
    >
      <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 1 }} />
      <PresentationArtChrome slide={slide} frame={f} accent={brand.accent} ink={titleInk} index={num - 1} total={total}
        paletteOverrides={slidePaletteOverrides(slide, slide.presentationChrome?.family || slide.presentationDesignFamily, brand)} />
      <SocialArtChrome slide={slide} brand={brand} frame={f} titleFont={titleFF} bodyFont={bodyFF} index={num - 1} total={total} titleInsetPx={padTitleXp}
        textShiftPct={semFotoParaCentro ? tr.y - trAntesCentro.y : 0}
        textBandPct={[Math.min(trAntesCentro.y, srAntesCentro ? srAntesCentro.y : trAntesCentro.y), Math.max(trAntesCentro.y + trAntesCentro.h, srAntesCentro ? srAntesCentro.y + srAntesCentro.h : 0)]} />
      {!slide.presentationSuppressPhoto && <div
        {...photoMovProps}
        data-vc-photo-zone="1"
        data-vc-presentation-glass={evidenceGlassActive ? 'evidence' : undefined}
        // Importar tem prioridade; sem ele, o clique seleciona a foto (antes o
        // `onClick` daqui apagava o da seleção, que vinha do `mov`).
        onClick={photoZoneInteractive && !photoZoneNativeHit ? (e) => { e.stopPropagation(); onPhotoZoneClick(); } : photoMovProps?.onClick}
        role={photoZoneInteractive && !photoZoneNativeHit ? 'button' : undefined}
      >
        {photoZoneChildren}
        {photoZoneNativeHit ? (
          <input
            type="file"
            accept="image/*"
            onChange={onPhotoZoneFileChange}
            onTouchStart={(e) => e.stopPropagation()}
            className="vc-photo-hit"
            style={VC_PHOTO_ZONE_HIT_LAYER_STYLE}
            aria-label="Importar imagem na zona da foto"
          />
        ) : null}
      </div>}
      {photoFrameEditor && !slide.presentationSuppressPhoto && slide.bgImage ? <PhotoFrameEditor
        rect={pr}
        frame={f}
        slide={slide}
        imageSrc={slide.bgImage}
        onPatch={photoFrameEditor.onPatch}
        interactionScale={photoFrameEditor.scale}
      /> : null}

      <OverflowScaler
        containerProps={{ ...movOu('title'), 'data-vc-zone': 'title', 'data-vc-quality-zone': showSupportingText ? 'title' : undefined }}
        containerStyle={{
          ...titleZoneBox,
          ...VC_TEXT_ZONE_STYLE,
          zIndex: textZoneZ,
          // Item 24 (09/12): com vidro, o título também fica sobre a camada,
          // que passa da borda da zona como no apoio.
          overflow: slide.textBg ? 'visible' : 'hidden',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: jcTitulo,
          alignItems: Lzn.ai,
          textAlign: slide.align,
          background: 'transparent',
          padding: `${padYZn}px ${padTitleXp}px`,
        }}
        deps={[
          slide.title, presentationTitleSizePercent(slide), tr.w, tr.h, f.w, f.h,
          presentationTitleLeadingPercent(slide), resolvedTitleFF, resolvedTitleWeight,
          resolvedTitleTracking, resolvedTitleTransform, resolvedTitleItalic,
          slide.presentationAutofit?.minScale,
        ]}
        minScale={socialReadingScaleFloor(slide, f, [f.w * 0.084 * presentationTitleSizePercent(slide) / 100], presentationAutofitSoftFloor(slide, 0.45))}
        strictMinScale={!!slide.socialFreeDesign || strictPresentationAutofit(slide)}
        // Piso frouxo só no deck. O carrossel gerado também tem texto de apoio,
        // mas num card de 1080 um título a 32% some: fica no piso social.
        hardMinScale={presentationMode ? 0.32 : 0.45}
        // Carrossel: no menor tamanho e ainda cortado, a zona avisa a exportação.
        flagOverflowAtLowestFloor={!presentationMode}
      >
        {(titleScale) => (
        <div
          ref={titleWrapRef}
          style={{
            width: slide.textBg ? 'fit-content' : '100%',
            minWidth: 0,
            maxWidth: '100%',
            alignSelf: slide.textBg ? (alignInner === 'center' ? 'center' : alignInner === 'flex-end' ? 'flex-end' : 'flex-start') : 'stretch',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            alignItems: alignInner,
            ...(slide.textBg ? { position: 'relative', zIndex: 0 } : {}),
          }}
        >
        {slide.textBg ? <TextGlassLayer slide={slide} f={f} /> : null}
        <InlineEditableText as="h1" value={slide.title} onCommit={(text) => onInlineTextChange?.('title', text)} elementProps={{ style: {
          color: titleInk,
          fontFamily: resolvedTitleFF,
          fontSize: f.w * 0.084 * (presentationTitleSizePercent(slide) / 100) * titleScale,
          lineHeight: titleLineHeight,
          position: 'relative',
          paddingTop: vcTitleOvershootShift(
            f.w * 0.084 * (presentationTitleSizePercent(slide) / 100) * titleScale,
            presentationTitleLeadingPercent(slide),
          ),
          // Nas fontes novas, descendentes também ultrapassam o line box.
          // Sem reserva inferior, flex-end cria overflow constante mesmo com
          // uma linha curta, e o autofit reduz o título até o piso à toa.
          // A reserva vale sempre (0,15 em no mínimo): sem ela o título ancorado
          // embaixo em fonte alta era reduzido à toa e a perna ficava na borda.
          paddingBottom: titleBottomReservePx(
            f.w * 0.084 * (presentationTitleSizePercent(slide) / 100) * titleScale,
            (slide.presentationArtDirectionVersion === 2 || slide.socialCompositionVersion >= 4) ? vcTitleOvershootShift(
              f.w * 0.084 * (presentationTitleSizePercent(slide) / 100) * titleScale,
              presentationTitleLeadingPercent(slide),
            ) : 0,
            titleStack.reserve,
          ),
          boxSizing: 'content-box',
          fontWeight: resolvedTitleWeight,
          letterSpacing: `${titleLetterSpacingEm(resolvedTitleFF, resolvedTitleTracking)}em`,
          margin: 0,
          // Biblioteca (apresentação e estilos sociais v4): palavra nunca se
          // parte no meio ("Camponê / s", MF-07). Sem a quebra forçada, a
          // palavra longa transborda na horizontal e o OverflowScaler reduz o
          // título até ela caber inteira.
          overflowWrap: (slide.presentationArtDirectionVersion === 2 || slide.socialCompositionVersion >= 4) ? 'normal' : 'break-word',
          wordBreak: 'normal',
          whiteSpace: 'pre-line',
          textWrap: 'balance',
          maxWidth: '100%',
          width: '100%',
          textTransform: titleTypography ? resolvedTitleTransform : (isBebas ? 'uppercase' : resolvedTitleTransform),
          fontStyle: resolvedTitleItalic ? 'italic' : 'normal',
          // Fonte de peso único (Anton, Bebas): sem negrito sintético, que
          // engrossa o traço e faz as letras se atropelarem.
          fontSynthesisWeight: 'none',
          textShadow: shadow,
        } }}>{culture ? (
          <CultureInlineRich
            text={slide.title || ''}
            destaqueSpans={slide.destaqueSpans?.title}
            baseColor={titleInk}
            accentColor={cultureAccentCol}
            fontFamily={resolvedTitleFF}
            fontSize={f.w * 0.084 * (presentationTitleSizePercent(slide) / 100) * titleScale}
            lineHeight={titleLineHeight}
            fontWeight={resolvedTitleWeight}
            letterSpacing={`${titleLetterSpacingEm(resolvedTitleFF, resolvedTitleTracking)}em`}
          />
        ) : textoComDestaque(slide.title, slide.destaqueSpans?.title, cultureAccentCol)}</InlineEditableText>
        </div>
        )}
      </OverflowScaler>

      <OverflowScaler
        containerProps={{ ...movOu('subtitle'), 'data-vc-zone': 'subtitle', 'data-vc-quality-zone': showSupportingText ? 'subtitle' : undefined }}
        containerStyle={{
          ...subtitleZoneBox,
          ...VC_TEXT_ZONE_STYLE,
          zIndex: textZoneZ,
          // O vidro passa da borda da zona em volta do texto; cortar aqui
          // apagava a borda da caixa.
          overflow: slide.textBg ? 'visible' : 'hidden',
          background: 'transparent',
          padding: `${padYZn}px ${padSubtitleXp}px`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: jcApoio,
          alignItems: Lzn.ai,
          textAlign: slide.align,
        }}
        deps={[
          slide.subtitle,
          supportingText,
          slide.subSize,
          slide.bodyAfterSize,
          sr.w,
          sr.h,
          f.w,
          f.h,
          slide.subLeading,
          resolvedSubtitleFF,
          bodyAfterFF,
          resolvedSubtitleSize,
          resolvedSubtitleLeading,
          resolvedSubtitleWeight,
          resolvedSubtitleTracking,
          resolvedSubtitleTransform,
          resolvedSubtitleItalic,
          slide.presentationAutofit?.minScale,
        ]}
        minScale={presentationReadingScaleFloor(slide, f, [
          slide.subtitle && brand.subtitleVisible !== false ? f.w * 0.028 * resolvedSubtitleSize / 100 : null,
          supportingText ? f.w * 0.018 * bodyAfterSizePercent(slide, brand) / 100 : null,
        ], presentationAutofitSoftFloor(slide, 0.62))}
        strictMinScale={!!slide.socialFreeDesign || (slide.presentationReadingFloor === true && slide.formatAdaptedFrom === 'apresentacao')
          || strictPresentationAutofit(slide)}
        hardMinScale={presentationMode ? 0.45 : 0.62}
        flagOverflowAtLowestFloor={!presentationMode}
      >
        {(subScale) => (
        <div
          style={{
            width: slide.textBg ? 'fit-content' : '100%',
            minWidth: 0,
            maxWidth: '100%',
            alignSelf: alignInner === 'center' ? 'center' : alignInner === 'flex-end' ? 'flex-end' : 'flex-start',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            alignItems: alignInner,
            // O vidro é uma camada atrás do texto, fora do fluxo: o texto
            // ocupa o mesmo espaço que sem o fundo e a caixa o abraça inteiro.
            ...(slide.textBg ? { position: 'relative', zIndex: 0 } : {}),
            padding: 0,
          }}
        >
        {slide.textBg ? <TextGlassLayer slide={slide} f={f} /> : null}
        {slide.subtitle && brand.subtitleVisible !== false && (
          culture ? (
            <div style={{
              letterSpacing: `${(-1 + resolvedSubtitleTracking) / 100}em`,
              textShadow: shadow,
              textTransform: resolvedSubtitleTransform,
              fontStyle: resolvedSubtitleItalic ? 'italic' : 'normal',
              width: '100%', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box',
            }}>
              <CultureRichParagraphs
                text={slide.subtitle}
                destaqueSpans={slide.destaqueSpans?.subtitle}
                ink={subtitleInk}
                accentColor={cultureAccentCol}
                fontFamily={resolvedSubtitleFF}
                fontSize={f.w * 0.028 * (resolvedSubtitleSize / 100) * subScale}
                lineHeight={resolvedSubtitleLeading / 100}
                fontWeight={resolvedSubtitleWeight}
                letterSpacing={`${(-1 + resolvedSubtitleTracking) / 100}em`}
                paraGap={f.h * 0.010 * subScale}
              />
            </div>
          ) : (
            <InlineEditableText as="p" value={slide.subtitle} onCommit={(text) => onInlineTextChange?.('subtitle', text)} elementProps={{ style: {
              color: subtitleInk,
              fontFamily: resolvedSubtitleFF,
              fontSize: f.w * 0.028 * (resolvedSubtitleSize / 100) * subScale,
              lineHeight: resolvedSubtitleLeading / 100,
              fontWeight: resolvedSubtitleWeight,
              margin: 0,
              overflowWrap: 'break-word',
              wordBreak: 'normal',
              maxWidth: '100%',
              width: '100%',
              boxSizing: 'border-box',
              letterSpacing: `${(-1 + resolvedSubtitleTracking) / 100}em`,
              textShadow: shadow,
              textTransform: resolvedSubtitleTransform,
              fontStyle: resolvedSubtitleItalic ? 'italic' : 'normal',
            } }}>{textoComDestaque(slide.subtitle, slide.destaqueSpans?.subtitle, cultureAccentCol, 700)}</InlineEditableText>
          )
        )}
        {supportingText && (
          <InlineEditableText
            as="p"
            value={supportingText}
            onCommit={(text) => onInlineTextChange?.('bodyAfterImage', text)}
            elementProps={{ 'data-vc-support-text': 'true', ...movOu('bodyAfterImage', {
              color: bodyInk,
              fontFamily: bodyAfterFF,
              fontSize: f.w * 0.018 * (bodyAfterSizePercent(slide, brand) / 100) * subScale,
              lineHeight: bodyAfterLeading(slide, brand, 1.35),
              fontWeight: bodyAfterWeight(slide, brand, 500),
              margin: slide.subtitle && brand.subtitleVisible !== false
                ? `${f.h * 0.018 * subScale}px 0 0`
                : 0,
              overflowWrap: 'break-word',
              wordBreak: 'normal',
              maxWidth: '100%',
              width: '100%',
              boxSizing: 'border-box',
              letterSpacing: bodyAfterLetterSpacing(
                slide,
                brand,
                `${(-0.4 + (slide.subTracking ?? 0)) / 100}em`,
              ),
              opacity: presentationMode || slide.socialFreeDesign ? 1 : 0.82,
              textShadow: shadow,
            }) }}
          >
            {textoComDestaque(
              supportingText,
              slide.destaqueSpans?.bodyAfterImage,
              cultureAccentCol,
              700,
            )}
          </InlineEditableText>
        )}
        </div>
        )}
      </OverflowScaler>

      {nativeEvidence && <PresentationBlocks
        layerZ={storedLayerZ(slide, 'blocks')}
        artDirectionVersion={slide.presentationArtDirectionVersion || 1}
        blocks={slide.presentationBlocks}
        // Sem zona do quadro guardada (composição antiga ou de outro estilo),
        // o quadro ganha um lugar de reserva em vez de sumir (09/12, item 19).
        rect={zcv.evidence || fallbackEvidenceZone(zcv)}
        frame={f}
        ink={bodyInk}
        // Modo livre: números, citação e títulos dos blocos na tinta do título.
        strongInk={slide.presentationFreeDesign || slide.socialFreeDesign ? titleInk : undefined}
        minFontPx={slide.socialFreeDesign ? 28 : 0}
        fitSteps={!slide.presentationFreeDesign && !slide.socialFreeDesign}
        minimumTextContrast={slide.socialFreeDesign ? 4.5 : 3}
        background={bg}
        fontFamily={bodyAfterFF}
        family={slide.presentationDesignFamily}
        accent={brand.accent}
        paletteOverrides={slidePaletteOverrides(slide, slide.presentationDesignFamily, brand)}
        numericTypography={slide.presentationNumericTypography}
        anchor={slide.presentationBlockAnchor}
        // Gráficos nativos: no formato de apresentação e, desde 03/12, nos
        // cards do Livre social (Feed, Quadrado e Stories). O carrossel
        // adaptado de uma apresentação continua desenhando a tabela.
        allowChart={fmt === 'apresentacao' ? !slide.socialFreeDesign : !!slide.socialFreeDesign}
        lang={chartLang}
        forExport={forExport}
        onChange={(blocks) => onInlineTextChange?.('presentationBlocks', blocks)}
      />}

      {culture && (() => {
        const hasHdr = !!(brand.cultureHeaderLeft || '').trim() || !!(brand.cultureHeaderYear || '').trim();
        const onPhoto = !!(slide.bgImage && imgReady && !imgErr);
        const hdrInks = cultureHeaderInks(onPhoto, bg);
        const barMuted = hdrInks.bar;
        return (
          <>
            {hasHdr && (
              <div style={{
                position:'absolute', top:f.h*0.028, left:f.w*0.05, right:f.w*0.16, zIndex:24,
                display:'flex', justifyContent:'space-between', alignItems:'center', gap:f.w*0.02,
              }}>
                <span style={{
                  fontSize:f.w*0.022, color:barMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), fontWeight:400, letterSpacing:'-0.011em',
                  maxWidth:'34%', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
                }}>{(brand.cultureHeaderLeft || '').trim()}</span>
                <span style={{
                  flex:1, textAlign:'center', fontSize:f.w*0.022, color:barMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), fontWeight:600,
                  overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
                }}>{headerCenterText(brand, slide, hideInstaBadge)}</span>
                <span style={{ fontSize:f.w*0.022, color:barMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF) }}>
                  {(brand.cultureHeaderYear || '').trim()}{(brand.cultureHeaderYear || '').trim() ? ' //' : ''}
                </span>
              </div>
            )}
            {showCultureIdx && (
              <div style={{
                position:'absolute', top:f.h*0.032, right:f.w*0.05, zIndex:26,
                background: hdrInks.badgeBg,
                color: hdrInks.badgeFg,
                padding:`${f.h*0.006}px ${f.w*0.022}px`, borderRadius:999,
                fontSize:f.w*0.026, fontWeight:600, fontFamily:getTextFont(slide, 'pageBadge', bodyFF), letterSpacing:'-0.02em',
              }}>{num}/{total}</div>
            )}
          </>
        );
      })()}

      {brand.showHandle && slide.showHandle && !hideInstaBadge && !(forExport && !String(brand.handle || '').trim()) && (
        <div data-vc-chrome={slide.socialFreeDesign ? 'handleBadge' : undefined} style={{
          ...vcHandleBadgeBoxPositionStyle(brand),
          ...(freeChromeGeometry && !hasElementOffset(slide, 'handleBadge') ? {
            top: freeChromeGeometry.handleTopPx, left: freeChromeGeometry.handleLeftPx,
            maxWidth: f.w - freeChromeGeometry.handleLeftPx - freeChromeGeometry.handleRightPx,
          } : {}),
          display:'flex', alignItems:'center', gap:f.w*0.012,
          background:slide.socialFreeDesign ? bg : 'rgba(255,255,255,0.08)',
          backdropFilter:'blur(12px)',
          padding:`${f.h*0.01}px ${f.w*0.022}px`,
          borderRadius:999,
          border:'1px solid rgba(255,255,255,0.12)',
        }}>
          <div style={{
            width:f.w*0.034, height:f.w*0.034, borderRadius:'50%',
            background:'conic-gradient(from 45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)',
            display:'flex', alignItems:'center', justifyContent:'center',
            flexShrink: 0,
          }}>
            <div style={{
              width:'76%', height:'76%', borderRadius:'50%',
              overflow:'hidden',
              background: brand.handleAvatar ? '#0a0a0a' : bg,
              display:'flex', alignItems:'center', justifyContent:'center',
            }}>
              {brand.handleAvatar ? (
                <img
                  src={brand.handleAvatar}
                  alt=""
                  draggable={false}
                  style={vcHandleAvatarImgStyle(brand)}
                />
              ) : (
                <VcHandleAvatarFallback f={f} bg={bg} forExport={forExport} />
              )}
            </div>
          </div>
          <span style={{ color:slide.socialFreeDesign ? readableInk(bg, [titleInk, bodyInk]) : brand.titleColor, fontSize:socialReadingPx(slide, f, f.w*0.022), fontWeight:600, fontFamily: getTextFont(slide, 'handleBadge', bodyFF), letterSpacing:'-0.01em' }}>
            {vcHandleLabel(brand)}
          </span>
        </div>
      )}

      {brand.logo && logoGeometry && (() => {
        const { pos, margin, sizePx, topOffset, verticalMargin } = logoGeometry;
        return (
          <BrandLogoLayer
            src={brand.logo}
            fallbackSrc={logoFallback}
            tone={slide.logoTone}
            surface={logoSurface}
            sizePx={sizePx}
            opacity={(brand.logoOpacity ?? 90) / 100}
            pos={pos}
            margin={margin}
            topOffset={topOffset}
            verticalMargin={verticalMargin}
            zIndex={23}
            movable={!forExport && !showCanvasChrome}
            elementProps={movOu('logo', {})}
          />
        );
      })()}

      {/* Assinatura da marca por cima do layout composto (zIndex próprio). */}
      {brandHeaderChrome}
      {brandFooterChrome}

      {showCanvasChrome && onCanvasPatch && (
        <CanvasZonesOverlay
          f={f}
          zones={slide.canvas.zones}
          keys={['photo', 'title', 'subtitle']}
          onPatch={onCanvasPatch}
          swapSlideIdx={swapSlideIdx}
          swapZoneKeys={swapZoneKeys}
          photoZoneTap={onPhotoZoneFileChange ? null : (onPhotoZoneClick || null)}
          photoZoneFileChange={onPhotoZoneFileChange}
          interactionScale={interactionScale}
        />
      )}
    </div>
  );
});

/** Clássico: foto em faixa horizontal com margens (sem canvas / sem sanduíche cultura no card). */
const ClassicLegadoInsetPhotoColumn = React.forwardRef(({
  forExport = false,
  f,
  fmt = 'carrossel',
  slide,
  brand,
  bg,
  L,
  isBebas,
  titleFF,
  bodyFF,
  subtitleFF,
  displayTitleInk,
  displayBodyInk,
  displaySubtitleInk = displayBodyInk,
  cultureRichText,
  cultureAccentCol,
  sandwichSkin,
  showCultureIdx,
  num,
  total,
  hideInstaBadge,
  imgReady,
  imgErr,
  imgLoading,
  generateImageBusy = false,
  imgModeNorm,
  effectivePresentationFilter,
  bgFit,
  bgPos,
  bgScale,
  photoRegionId,
  onPhotoZoneClick,
  brandFooterChrome = null,
  showCanvasChrome,
  showSupportingText = false,
  onInlineTextChange = null,
  /** `(chave, estiloBase) => props` do arrasto livre; vem do SlideCardInner. */
  mov = null,
  fallbackLogo = '',
  presentationMode = false,
  /** Há foto (ou foto a caminho) para a faixa; sem ela o card é só de texto. */
  photoZoneHasMedia = true,
}, ref) => {
  void imgModeNorm;
  const logoFallback = fallbackLogo && fallbackLogo !== brand?.logo ? fallbackLogo : '';
  const movOu = React.useCallback(
    (chave, estilo) => (mov ? mov(chave, estilo) : { style: estilo }),
    [mov],
  );
  const pr = photoRegionId;
  const bandFrac = pr === 'inset_h_narrow_mid' ? 0.28 : 0.36;
  const sideM = f.w * 0.06;
  const rad = f.w * 0.022;
  const bandH = f.h * bandFrac;
  const inset = slide.textInset ?? DEFAULT_SLIDE_TEXT_INSET;
  const padH = f.w * (0.04 + inset * 0.004);
  // A foto fica numa faixa própria; o texto não está sobre ela.
  const shadow = textShadowFor(slide, false);
  const textBgColor = slide.textBg
    ? `rgba(0,0,0,${(slide.textBgOpacity ?? 55) / 100 * 0.75})`
    : 'transparent';
  const alignItemsBox =
    slide.align === 'center' ? 'center' :
    slide.align === 'right' ? 'flex-end' :
    slide.align === 'justify' ? 'stretch' : 'flex-start';

  const textGlass = (children) => (
    <div style={{
      background: textBgColor,
      backdropFilter: slide.textBg ? 'blur(8px)' : 'none',
      WebkitBackdropFilter: slide.textBg ? 'blur(8px)' : 'none',
      borderRadius: slide.textBg ? f.w * 0.025 : 0,
      ...vcTextGlassSurfaceStyle(slide, f),
      padding: slide.textBg ? `${f.h * 0.028}px ${f.w * 0.04}px` : 0,
      display: 'inline-flex',
      flexDirection: 'column',
      alignItems: alignItemsBox,
      gap: f.h * 0.018,
      maxWidth: '100%',
    }}>{children}</div>
  );

  const titleEl = (
    <h1 style={{
      color: displayTitleInk, fontFamily: titleFF,
      fontSize: f.w * 0.084 * (presentationTitleSizePercent(slide) / 100),
      lineHeight: presentationTitleLeadingPercent(slide) / 100,
      position: 'relative',
      paddingTop: vcTitleOvershootShift(
        f.w * 0.084 * (presentationTitleSizePercent(slide) / 100),
        presentationTitleLeadingPercent(slide),
      ),
      boxSizing: 'content-box',
      fontWeight: slide.titleWeight ?? 800,
      letterSpacing: `${(-3 + (slide.titleTracking ?? 0)) / 100}em`,
      margin: 0,
      textTransform:
        slide.titleCase === 'upper' ? 'uppercase' :
        slide.titleCase === 'lower' ? 'lowercase' :
        isBebas ? 'uppercase' : 'none',
      textShadow: shadow,
    }}>{cultureRichText ? (
      <CultureInlineRich
        text={slide.title || ''}
        destaqueSpans={slide.destaqueSpans?.title}
        baseColor={displayTitleInk}
        accentColor={cultureAccentCol}
        fontFamily={titleFF}
        fontSize={f.w * 0.084 * (presentationTitleSizePercent(slide) / 100)}
        lineHeight={presentationTitleLeadingPercent(slide) / 100}
        fontWeight={slide.titleWeight ?? 800}
        letterSpacing={`${(-3 + (slide.titleTracking ?? 0)) / 100}em`}
      />
    ) : textoComDestaque(slide.title, slide.destaqueSpans?.title, cultureAccentCol)}</h1>
  );

  // `brand.subtitleVisible === false` é assinatura de preset (ex.: Sports
  // Editorial e Case Study Neon escondem o subtítulo para o título dominar).
  // Este caminho ignorava a flag, então o mesmo preset mostrava subtítulo fora
  // do modo composição e escondia dentro dele.
  const subtitleEl = slide.subtitle && brand.subtitleVisible !== false ? (
    cultureRichText ? (
      <div style={{
        margin: 0,
        maxWidth: '100%',
        letterSpacing: `${(-1 + (slide.subTracking ?? 0)) / 100}em`,
        textShadow: shadow,
        textTransform: subtitleTextTransform(brand),
        fontStyle: brand.subtitleItalic ? 'italic' : 'normal',
      }}>
        <CultureRichParagraphs
          text={slide.subtitle}
          destaqueSpans={slide.destaqueSpans?.subtitle}
          ink={displaySubtitleInk}
          accentColor={cultureAccentCol}
          fontFamily={subtitleFF}
          fontSize={f.w * 0.028 * ((slide.subSize ?? 100) / 100)}
          lineHeight={(slide.subLeading ?? 150) / 100}
          fontWeight={brand.subtitleWeight ?? 400}
          letterSpacing={`${(-1 + (slide.subTracking ?? 0)) / 100}em`}
          paraGap={f.h * 0.010}
        />
      </div>
    ) : (
      <p style={{
        color: displaySubtitleInk, fontFamily: subtitleFF,
        fontSize: f.w * 0.028 * ((slide.subSize ?? 100) / 100),
        lineHeight: (slide.subLeading ?? 150) / 100,
        fontWeight: brand.subtitleWeight ?? 400, margin: 0,
        letterSpacing: `${(-1 + (slide.subTracking ?? 0)) / 100}em`,
        textShadow: shadow,
        textTransform: subtitleTextTransform(brand),
        fontStyle: brand.subtitleItalic ? 'italic' : 'normal',
      }}>{textoComDestaque(slide.subtitle, slide.destaqueSpans?.subtitle, cultureAccentCol, 700)}</p>
    )
  ) : null;

  const supportingText = showSupportingText ? String(slide.bodyAfterImage || '').trim() : '';
  const supportingEl = supportingText ? (
    <InlineEditableText
      as="p"
      value={supportingText}
      onCommit={(text) => onInlineTextChange?.('bodyAfterImage', text)}
      elementProps={movOu('bodyAfterImage', {
        color: displayBodyInk,
        fontFamily: getTextFont(slide, 'bodyAfterImage', bodyFF),
        fontSize: f.w * 0.018 * (bodyAfterSizePercent(slide, brand) / 100),
        lineHeight: bodyAfterLeading(slide, brand, 1.35),
        fontWeight: bodyAfterWeight(slide, brand, 500),
        margin: 0,
        letterSpacing: bodyAfterLetterSpacing(
          slide,
          brand,
          `${(-0.4 + (slide.subTracking ?? 0)) / 100}em`,
        ),
        opacity: 0.82,
        textShadow: shadow,
        maxWidth: '100%',
        overflowWrap: 'break-word',
      })}
    >
      {textoComDestaque(
        supportingText,
        slide.destaqueSpans?.bodyAfterImage,
        cultureAccentCol,
        700,
      )}
    </InlineEditableText>
  ) : null;

  const bothText = <>{titleEl}{textGlass(<>{subtitleEl}{supportingEl}</>)}</>;
  const titleOnlyWrapped = titleEl;
  const subOnlyWrapped = textGlass(<>{subtitleEl}{supportingEl}</>);

  const bandClickable = !!(onPhotoZoneClick && (showCanvasChrome || slideHasPendingPhotoIntent(slide)) && !slide.bgImage);

  // Faixa sem foto é convite do editor: no arquivo ela guarda o espaço (o texto
  // fica onde a pessoa viu), mas não pinta fundo nem sombra.
  const bandEmptyInExport = forExport && (!slide.bgImage || imgErr);

  const photoBand = (
    <div
      role={bandClickable ? 'button' : undefined}
      onClick={bandClickable ? (e) => { e.stopPropagation(); onPhotoZoneClick(); } : undefined}
      {...movOu('photo', {
        flex: '0 0 auto',
        height: bandH,
        marginLeft: sideM,
        marginRight: sideM,
        borderRadius: rad,
        overflow: 'hidden',
        position: 'relative',
        background: bandEmptyInExport ? 'transparent' : bg,
        zIndex: 2,
        boxShadow: bandEmptyInExport ? 'none' : 'var(--shadow-product)',
        cursor: bandClickable ? 'pointer' : undefined,
      })}
    >
      {slide.videoId && getVideoUrl(slide.videoId) ? (
        <>
          <CardVideo slide={slide} bgPos={bgPos} bgFit={bgFit} bgScale={bgScale} filter={effectivePresentationFilter} />
          {slide.overlay > 0 ? (
            <div style={{
              position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1,
              background: `linear-gradient(175deg, rgba(0,0,0,${slide.overlay / 100 * 0.35}) 0%, rgba(0,0,0,${slide.overlay / 100 * 0.88}) 100%)`,
            }}/>
          ) : null}
        </>
      ) : slide.bgImage && imgReady && !imgErr ? (
        <>
          <div style={{
            position: 'absolute', inset: 0,
            backgroundImage: `url(${slide.bgImage})`,
            backgroundPosition: bgPos,
            backgroundRepeat: 'no-repeat',
            opacity: (slide.bgOpacity ?? 100) / 100,
            ...(bgFit === 'custom'
              ? {
                  backgroundSize: `${slide.bgZoom}%`,
                  transform: slide.bgMirror ? 'scaleX(-1)' : 'none',
                }
              : {
                  backgroundSize: bgFit === 'contain' ? 'contain' : 'cover',
                  transform: `${slide.bgMirror ? 'scaleX(-1) ' : ''}scale(${bgScale})`,
                  transformOrigin: bgPos,
                }),
            ...(effectivePresentationFilter ? { filter: effectivePresentationFilter } : {}),
          }}/>
          {slide.overlay > 0 ? (
            <div style={{
              position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1,
              background: `linear-gradient(175deg, rgba(0,0,0,${slide.overlay / 100 * 0.35}) 0%, rgba(0,0,0,${slide.overlay / 100 * 0.88}) 100%)`,
            }}/>
          ) : null}
        </>
      ) : slideHasPendingPhotoIntent(slide) && !forExport ? (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'var(--text-muted)', fontSize: f.w * 0.024, fontWeight: 600, textAlign: 'center', padding: f.w * 0.04,
        }}>Toque para inserir foto</div>
      ) : null}
    </div>
  );

  const textColBase = {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: L.jc,
    alignItems: L.ai,
    // Deslocado, quem recorta passa a ser a borda do card — senão arrastar o
    // texto para fora da coluna só o cortava.
    overflow: (hasElementOffset(slide, 'text') || hasElementOffset(slide, 'subtitle'))
      ? 'visible' : 'hidden',
    textAlign: slide.align,
    ...VC_TEXT_ZONE_STYLE,
  };
  // A letra aqui tem tamanho fixo: a coluna só mede e avisa quando recorta.
  // Só no carrossel; a exportação dos decks antigos continua como era.
  const textColClips = !presentationMode && textColBase.overflow === 'hidden';

  let mainColumn = null;
  if (!photoZoneHasMedia) {
    // Sem foto, a faixa não guarda espaço: título e apoio formam um bloco só
    // no centro do card, igual no editor e no arquivo.
    mainColumn = (
      <OverflowFlagZone active={textColClips} {...movOu('text', {
        ...textColBase,
        justifyContent: 'safe center',
        padding: `${f.h * 0.04}px ${padH}px`,
        gap: f.h * 0.014,
      })}>
        {bothText}
      </OverflowFlagZone>
    );
  } else if (pr === 'inset_h_top') {
    mainColumn = (
      <>
        {photoBand}
        <OverflowFlagZone active={textColClips} {...movOu('text', { ...textColBase, padding: `${f.h * 0.014}px ${padH}px ${f.h * 0.02}px`, gap: f.h * 0.01 })}>
          {bothText}
        </OverflowFlagZone>
      </>
    );
  } else if (pr === 'inset_h_bottom') {
    mainColumn = (
      <>
        <OverflowFlagZone active={textColClips} {...movOu('text', { ...textColBase, padding: `${f.h * 0.04}px ${padH}px ${f.h * 0.012}px` })}>
          {bothText}
        </OverflowFlagZone>
        {photoBand}
      </>
    );
  } else {
    mainColumn = (
      <>
        <OverflowFlagZone active={textColClips} {...movOu('text', {
          ...textColBase,
          flex: '1 1 0',
          justifyContent: 'center',
          padding: `${f.h * 0.02}px ${padH}px ${f.h * 0.01}px`,
        })}>
          {titleOnlyWrapped}
        </OverflowFlagZone>
        {photoBand}
        <OverflowFlagZone active={textColClips} {...movOu('subtitle', {
          ...textColBase,
          flex: '1 1 0',
          justifyContent: 'center',
          padding: `${f.h * 0.01}px ${padH}px ${f.h * 0.02}px`,
        })}>
          {subOnlyWrapped}
        </OverflowFlagZone>
      </>
    );
  }

  return (
    <div
      ref={ref}
      style={{
        width: f.w,
        height: f.h,
        background: bg,
        position: 'relative',
        overflow: 'hidden',
        fontFamily: bodyFF,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 1 }} />

      {(generateImageBusy || imgLoading) && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 5,
          background: 'rgba(10,9,8,0.92)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: f.h * 0.018,
          pointerEvents: generateImageBusy ? 'auto' : 'none',
        }}>
          <div style={{
            width: f.w * 0.07, height: f.w * 0.07,
            borderRadius: '50%',
            border: `${f.w * 0.006}px solid rgba(255,255,255,0.1)`,
            borderTopColor: 'var(--accent)',
            animation: 'spin 0.9s linear infinite',
          }}/>
          <span style={{
            color: 'rgba(255,255,255,0.55)',
            fontSize: f.w * 0.026,
            fontWeight: 600,
            letterSpacing: '-0.011em',
          }}>
            {generateImageBusy ? 'Gerando com GPT Image 2…' : 'Carregando a foto…'}
          </span>
          {generateImageBusy && (
            <span style={{
              color: 'rgba(255,255,255,0.32)',
              fontSize: f.w * 0.02,
              letterSpacing: '-0.011em',
            }}>GPT Image 2 · OpenAI · ~30s por slide</span>
          )}
        </div>
      )}

      {sandwichSkin && (() => {
        const hasHdr = !!(brand.cultureHeaderLeft || '').trim() || !!(brand.cultureHeaderYear || '').trim();
        const onPhoto = !!(slide.bgImage && imgReady && !imgErr);
        const hdrInks = cultureHeaderInks(onPhoto, bg);
        const barMuted = hdrInks.bar;
        return (
          <>
            {hasHdr && (
              <div style={{
                position: 'absolute', top: f.h * 0.028, left: f.w * 0.05, right: f.w * 0.16, zIndex: 24,
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: f.w * 0.02,
              }}>
                <span style={{
                  fontSize: f.w * 0.022, color: barMuted, fontFamily: getTextFont(slide, 'headerBar', bodyFF), fontWeight: 400, letterSpacing: '-0.011em',
                  maxWidth: '34%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{(brand.cultureHeaderLeft || '').trim()}</span>
                <span style={{
                  flex: 1, textAlign: 'center', fontSize: f.w * 0.022, color: barMuted, fontFamily: getTextFont(slide, 'headerBar', bodyFF), fontWeight: 600,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{headerCenterText(brand, slide, hideInstaBadge)}</span>
                <span style={{ fontSize: f.w * 0.022, color: barMuted, fontFamily: getTextFont(slide, 'headerBar', bodyFF) }}>
                  {(brand.cultureHeaderYear || '').trim()}{(brand.cultureHeaderYear || '').trim() ? ' //' : ''}
                </span>
              </div>
            )}
            {showCultureIdx && (
              <div style={{
                position: 'absolute', top: f.h * 0.032, right: f.w * 0.05, zIndex: 26,
                background: hdrInks.badgeBg,
                color: hdrInks.badgeFg,
                padding: `${f.h * 0.006}px ${f.w * 0.022}px`, borderRadius: 999,
                fontSize: f.w * 0.026, fontWeight: 600, fontFamily: getTextFont(slide, 'pageBadge', bodyFF), letterSpacing: '-0.02em',
              }}>{num}/{total}</div>
            )}
          </>
        );
      })()}

      <div style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        zIndex: 3,
        paddingTop: sandwichSkin ? f.h * 0.052 : f.h * 0.02,
        gap: f.h * 0.012,
      }}>
        {mainColumn}
      </div>

      {brandFooterChrome}

      {brand.showHandle && slide.showHandle && !hideInstaBadge && !(forExport && !String(brand.handle || '').trim()) && (
        <div style={{
          ...vcHandleBadgeBoxPositionStyle(brand),
          display: 'flex', alignItems: 'center', gap: f.w * 0.012,
          background: 'rgba(255,255,255,0.08)',
          backdropFilter: 'blur(12px)',
          padding: `${f.h * 0.01}px ${f.w * 0.022}px`,
          borderRadius: 999,
          border: '1px solid rgba(255,255,255,0.12)',
        }}>
          <div style={{
            width: f.w * 0.034, height: f.w * 0.034, borderRadius: '50%',
            background: 'conic-gradient(from 45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0,
          }}>
            <div style={{
              width: '76%', height: '76%', borderRadius: '50%',
              overflow: 'hidden',
              background: brand.handleAvatar ? '#0a0a0a' : bg,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {brand.handleAvatar ? (
                <img
                  src={brand.handleAvatar}
                  alt=""
                  draggable={false}
                  style={vcHandleAvatarImgStyle(brand)}
                />
              ) : (
                <VcHandleAvatarFallback f={f} bg={bg} forExport={forExport} />
              )}
            </div>
          </div>
          <span style={{ color: brand.titleColor, fontSize: f.w * 0.022, fontWeight: 600, fontFamily: getTextFont(slide, 'handleBadge', bodyFF), letterSpacing: '-0.01em' }}>
            {vcHandleLabel(brand)}
          </span>
        </div>
      )}

      {brand.logo && (() => {
        const handleAtTop = brand.showHandle;
        const pos = visibleLogoPosition(brand, slide);
        const margin = f.w * 0.045;
        const sizePx = logoRenderPx(fmt, f.w, brand.logoSize ?? LOGO_SIZE_DEFAULT);
        const topOffset = handleAtTop && pos.startsWith('t') && pos.endsWith('r') ? margin + f.h * 0.05 : margin;
        return (
          <BrandLogoLayer
            src={brand.logo}
            fallbackSrc={logoFallback}
            tone={slide.logoTone}
            surface={bg}
            sizePx={sizePx}
            opacity={(brand.logoOpacity ?? 90) / 100}
            pos={pos}
            margin={margin}
            topOffset={topOffset}
            zIndex={23}
            movable={!forExport && !showCanvasChrome && !!mov}
            elementProps={mov ? mov('logo', {}) : null}
          />
        );
      })()}
    </div>
  );
});

const SlideCardInner = React.forwardRef(({
  /** Árvore offscreen do export (html2canvas): nada de texto de interface no PNG. */
  forExport = false,
  slide, fmt, brand, num, total, scale = 1, presentationImgFilter, creativePreset = 'livre',
  slideIndex: slideIndexProp,
  showCanvasChrome = false,
  onCanvasZonePatch = null,
  onPhotoZoneRequest = null,
  /** `(slideIdx, ev) => void` — `<input type=file>` sobre a zona (WebKit/iOS). */
  onPhotoZoneNativeFile = null,
  /** Job GPT Image a correr neste slide (não confundir com decode/hidratação). */
  generateImageBusy = false,
  enableZoneSwapDrag = false,
  /** Arrastar elementos soltos (texto, ornamentos) com o ponteiro. */
  movableElements = false,
  /** `(chave, {x, y}) => void` — novo deslocamento, em % do card. */
  onElementOffsetChange = null,
  /** `(campo, texto) => void` — edição direta por duplo clique. */
  onInlineTextChange = null,
  /** Texto livre: criação no ponto do Control + clique e edição inicial. */
  onCreateText = null,
  autoEditOverlayId = null,
  onOverlayEditEnd = null,
  /** Seleção do elemento para a ação de excluir da barra rápida. */
  onElementSelect = null,
  selectedElement = null,
  /** `(slideIdx, percent) => void` — largura do bloco de texto, em % da área útil. */
  onTextBlockWidthChange = null,
  /** Mostra o botão Expandir neste card (o card ativo do quadro). */
  showTextResize = false,
  /** `(slideIdx, patch) => void` — moldura (`{ zone }`) ou recorte (bgX/bgY/bgZoom) da foto. */
  onPhotoFrameChange = null,
}, ref) => {
  // Textos de preset trazem tokens ({handle}, {marca}, {ano}) em vez de nomes
  // de marca de terceiros. Resolve UMA vez aqui — assim o card acompanha o
  // handle mesmo que o usuário configure depois de aplicar o padrão visual.
  brand = React.useMemo(() => slide.visualBrand ? { ...brand, ...sanitizeCustomVisualPresetBrand(slide.visualBrand) } : brand, [brand, slide.visualBrand]);
  creativePreset = slide.visualCreativePreset || creativePreset;
  const profileLogo = typeof brand?.logo === 'string' ? brand.logo : '';
  slide = React.useMemo(() => resolveSlideTextFonts(slide, brand), [slide, brand]);
  const brandRaw = React.useMemo(() => brandWithSlideLogo(brand, slide), [brand, slide.logoImageId, slide.logoImage, slide.logoHidden, slide.logoPosition, slide.logoSize, slide.logoOpacity]);
  // `resolvePresetChrome` resolve os tokens e aplica as regras de visibilidade
  // (selo, cabeçalho, barra atômica). Token sem valor some do card: nenhum
  // "SUA MARCA" ou "@seuperfil" chega ao resultado de quem não tem marca.
  brand = React.useMemo(() => resolvePresetChrome(brandRaw), [brandRaw]);
  // QA 24/11: o selo "ARRASTA PRO LADO" do padrão segue o idioma do conteúdo.
  const labelLang = React.useContext(ContentLabelLanguageContext);
  const logoFallback = profileLogo && profileLogo !== brand?.logo ? profileLogo : '';

  const f = FORMATS[fmt] || FORMATS.carrossel;
  const presentationMode = fmt === 'apresentacao'
    || slide.formatAdaptedFrom === 'apresentacao'
    || !!slide.presentationPresetId
    || !!slide.presentationCompositionId;
  const slideIdx = slideIndexProp != null ? slideIndexProp : num - 1;
  const zonePatchRef = React.useRef(onCanvasZonePatch);
  const brandPal = hydrateBrandTextColors(brand);
  const carouselEdgeSlide = total >= 1 && (slideIdx === 0 || slideIdx === total - 1);
  // Biblioteca 2.0: a família define a tinta do título em todas as páginas.
  // A regra legada (cards do meio com a cor do apoio) deixava títulos de
  // conteúdo e evidência na cor secundária, diferente da referência.
  // Carrossel composto (v4: famílias e os 12 estilos) também mantém a cor de
  // título em todos os cards: é a cor-assinatura do estilo.
  const carouselTitleInk = carouselEdgeSlide || slide.presentationArtDirectionVersion === 2 || slide.socialCompositionVersion >= 4
    ? brandPal.titleColor : brandPal.subtitleColor;
  const carouselBodyInk = brandPal.textColor;
  zonePatchRef.current = onCanvasZonePatch;
  const photoReqRef = React.useRef(onPhotoZoneRequest);
  photoReqRef.current = onPhotoZoneRequest;
  const photoNativeRef = React.useRef(onPhotoZoneNativeFile);
  photoNativeRef.current = onPhotoZoneNativeFile;
  const onCanvasPatch = React.useCallback((p) => {
    zonePatchRef.current?.(slideIdx, p);
  }, [slideIdx]);

  // Arrastar elemento solto. `mov(chave)` devolve as props do elemento (ou null
  // quando o modo está desligado, e aí espalhar `{...null}` é inofensivo).
  const offsetRef = React.useRef(onElementOffsetChange);
  offsetRef.current = onElementOffsetChange;
  const aoMover = React.useCallback((chave, off) => {
    offsetRef.current?.(slideIdx, chave, off);
  }, [slideIdx]);
  const inlineTextRef = React.useRef(onInlineTextChange);
  inlineTextRef.current = onInlineTextChange;
  const commitInlineText = React.useCallback((campo, texto) => {
    inlineTextRef.current?.(campo, texto);
  }, []);
  const bindDrag = useElementDrag({
    f, slide, onOffsetChange: aoMover,
    enabled: !!(movableElements && onElementOffsetChange),
    interactionScale: scale,
  });
  const textBlockRef = React.useRef(null);
  const cardSurfaceRef = React.useRef(null);
  const onTextWidthRef = React.useRef(onTextBlockWidthChange);
  onTextWidthRef.current = onTextBlockWidthChange;
  const [textNudgeBox, setTextNudgeBox] = React.useState(null);
  const nudgeTextWidth = React.useCallback((delta) => {
    const block = textBlockRef.current;
    const parent = block?.parentElement;
    const parentW = parent?.clientWidth || 1;
    const measured = ((block?.offsetWidth || parentW) / parentW) * 100;
    const base = Number.isFinite(slide.textBlockWidth) ? slide.textBlockWidth : measured;
    onTextWidthRef.current?.(slideIdx, Math.round(Math.min(92, Math.max(24, base + delta))));
  }, [slide.textBlockWidth, slideIdx]);
  useLayoutEffect(() => {
    if (forExport || !showTextResize || !movableElements) {
      setTextNudgeBox(null);
      return undefined;
    }
    const measure = () => {
      const block = textBlockRef.current;
      const card = cardSurfaceRef.current;
      if (!block || !card) return;
      const blockBox = block.getBoundingClientRect();
      const cardBox = card.getBoundingClientRect();
      if (!cardBox.width || !blockBox.height) return;
      const { left, top } = textNudgePosition({
        block: {
          left: blockBox.left - cardBox.left, right: blockBox.right - cardBox.left,
          top: blockBox.top - cardBox.top, bottom: blockBox.bottom - cardBox.top,
        },
        card: { width: cardBox.width, height: cardBox.height },
      });
      setTextNudgeBox((prev) => (
        prev && Math.abs(prev.left - left) < 0.5 && Math.abs(prev.top - top) < 0.5 ? prev : { left, top }
      ));
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    if (textBlockRef.current) observer?.observe(textBlockRef.current);
    if (cardSurfaceRef.current) observer?.observe(cardSurfaceRef.current);
    return () => observer?.disconnect();
  }, [forExport, showTextResize, movableElements, slide, scale]);
  // Relatório 09/12 (item 22): no card com zonas (apresentação e carrossel
  // composto) a caixa do apoio ganha o mesmo par −/+ do card sem zonas. Grava
  // canvas.zones.subtitle.w; a composição continua desligada.
  const zonedSubtitleRect = !forExport && showTextResize && movableElements && !showCanvasChrome && onCanvasZonePatch
    && slide.canvas?.variant === 'classic' && (slide.canvas.enabled || slide.canvas.applied)
    && slide.canvas.zones?.subtitle && (slide.subtitle || slide.bodyAfterImage)
    ? slide.canvas.zones.subtitle : null;
  const subtitleNudgeBox = zonedSubtitleRect ? textNudgePosition({
    block: {
      left: (zonedSubtitleRect.x / 100) * f.w * scale, right: ((zonedSubtitleRect.x + zonedSubtitleRect.w) / 100) * f.w * scale,
      top: (zonedSubtitleRect.y / 100) * f.h * scale, bottom: ((zonedSubtitleRect.y + zonedSubtitleRect.h) / 100) * f.h * scale,
    },
    card: { width: f.w * scale, height: f.h * scale },
  }) : null;
  const nudgeSubtitleZone = React.useCallback((delta) => {
    const rect = slide.canvas?.zones?.subtitle;
    if (rect) zonePatchRef.current?.(slideIdx, { subtitle: nudgeZoneWidth(rect, delta) });
  }, [slide.canvas?.zones?.subtitle, slideIdx]);
  /** Props de arrasto + deslocamento gravado, prontas para espalhar. */
  const mov = React.useCallback((chave, estiloBase) => {
    const hidden = Array.isArray(slide.hiddenElements) && slide.hiddenElements.includes(chave);
    const off = elementOffsetStyle(slide, chave, f);
    // Elemento travado (menu do botão direito) continua selecionável, mas não anda.
    const dragAvailable = bindDrag(chave);
    const drag = isElementLocked(slide, chave) ? null : dragAvailable;
    const layerZ = storedLayerZ(slide, chave);
    if (!off && !dragAvailable && !hidden && layerZ === undefined) return estiloBase ? { style: estiloBase } : null;
    // O selo do rodapé já usa translateX(-50%) para centrar; sobrescrever o
    // transform mandava-o para a esquerda no primeiro pixel de arrasto.
    const transformBase = estiloBase?.transform;
    const style = { ...(estiloBase || {}), ...(drag?.style || {}), ...(off || {}) };
    if (hidden) Object.assign(style, { display: 'none', pointerEvents: 'none' });
    if (transformBase && off) style.transform = `${transformBase} ${off.transform}`;
    if (layerZ !== undefined) style.zIndex = layerZ;
    if (selectedElement === chave) {
      style.outline = '2px solid var(--accent)';
      style.outlineOffset = 4;
    }
    return {
      ...(drag || {}),
      onClick: (event) => {
        event.stopPropagation();
        onElementSelect?.(chave);
      },
      'data-vc-movable': chave,
      'data-vc-selected': selectedElement === chave ? 'true' : undefined,
      style,
    };
  }, [slide, f, bindDrag, onElementSelect, selectedElement]);

  /**
   * Só os handlers, sem aplicar `translate`. É o caso da foto em tela cheia:
   * ela cobre o card, e empurrá-la deixaria faixa vazia na borda — o
   * deslocamento dela entra no `background-position` (reenquadra).
   */
  /** Só o deslocamento gravado, sem handlers: usado com o chrome das zonas ligado
   *  para o texto não «saltar» ao ligar/desligar «Mostrar zonas» (bug 2026-09-15). */
  const movOffsetOnly = React.useCallback((chave, estiloBase) => {
    const off = elementOffsetStyle(slide, chave, f);
    if (!off) return estiloBase ? { style: estiloBase } : null;
    const style = { ...(estiloBase || {}), ...off };
    if (estiloBase?.transform) style.transform = `${estiloBase.transform} ${off.transform}`;
    return { style };
  }, [slide, f]);

  const movArrasto = React.useCallback((chave, estiloBase) => {
    const drag = isElementLocked(slide, chave) ? null : bindDrag(chave);
    const onClick = (event) => {
      event.stopPropagation();
      onElementSelect?.(chave);
    };
    const layerZ = storedLayerZ(slide, chave);
    const base = layerZ === undefined ? estiloBase : { ...(estiloBase || {}), zIndex: layerZ };
    if (!drag) return { onClick, 'data-vc-movable': chave, style: base };
    return { ...drag, onClick, 'data-vc-movable': chave, style: { ...base, ...drag.style } };
  }, [bindDrag, onElementSelect, slide]);
  /**
   * Canvas clássico (apresentação): arrastar a foto reenquadra a imagem dentro
   * da moldura (o deslocamento entra no background-position) e não empurra a
   * moldura. Empurrar levava junto a máscara escura e abria faixa vazia na
   * borda (vídeo do João, 27/11, capa da Apoteose).
   */
  const photoFrameEnabled = !!(onPhotoFrameChange && movableElements && !forExport);
  const movPhotoReframe = React.useCallback((chave, estiloBase) => {
    if (chave !== 'photo') return mov(chave, estiloBase);
    const hidden = Array.isArray(slide.hiddenElements) && slide.hiddenElements.includes(chave);
    // Com a edição da moldura ligada, tocar seleciona; mover, redimensionar e
    // recortar acontecem na moldura que aparece por cima (PhotoFrameEditor).
    const props = photoFrameEnabled
      ? { onClick: (event) => { event.stopPropagation(); onElementSelect?.(chave); }, 'data-vc-movable': chave, style: estiloBase }
      : movArrasto(chave, estiloBase);
    const style = { ...(props.style || {}) };
    const layerZ = storedLayerZ(slide, chave);
    if (layerZ !== undefined) style.zIndex = layerZ;
    if (hidden) Object.assign(style, { display: 'none', pointerEvents: 'none' });
    if (selectedElement === chave) {
      style.outline = '2px solid var(--accent)';
      style.outlineOffset = 4;
    }
    return { ...props, 'data-vc-selected': selectedElement === chave ? 'true' : undefined, style };
  }, [mov, movArrasto, slide, selectedElement, photoFrameEnabled, onElementSelect]);
  const photoFrameRef = React.useRef(onPhotoFrameChange);
  photoFrameRef.current = onPhotoFrameChange;
  const photoFramePatch = React.useCallback((patch) => photoFrameRef.current?.(slideIdx, patch), [slideIdx]);
  const photoFrameEditor = React.useMemo(() => (
    photoFrameEnabled && selectedElement === 'photo' && !isElementLocked(slide, 'photo')
      ? { onPatch: photoFramePatch, scale } : null
  ), [photoFrameEnabled, selectedElement, photoFramePatch, scale, slide]);
  const movOffsetOnlyPhotoFixed = React.useCallback((chave, estiloBase) => (
    chave === 'photo' ? (estiloBase ? { style: estiloBase } : null) : movOffsetOnly(chave, estiloBase)
  ), [movOffsetOnly]);
  const elementsUnlocked = slide.elementsUnlocked === true;
  /** Cultura/sanduíche nasce como composição automática. Depois de desbloquear,
   *  cada parte recebe o próprio arrasto sem mudar a geometria do layout. */
  const movSeparate = React.useCallback((chave, estiloBase) => {
    if (elementsUnlocked) return mov(chave, estiloBase);
    return {
      ...(estiloBase ? { style: estiloBase } : {}),
      onClick: (event) => {
        event.stopPropagation();
        onElementSelect?.(chave);
      },
    };
  }, [elementsUnlocked, mov, onElementSelect]);
  const onPhotoZoneClick = React.useCallback(() => {
    photoReqRef.current?.(slideIdx);
  }, [slideIdx]);
  const onPhotoZoneFileInputChange = React.useCallback((e) => {
    photoNativeRef.current?.(slideIdx, e);
  }, [slideIdx]);
  const L = LAYOUTS.find(l=>l.id===slide.layout) || DEFAULT_LAYOUT;
  const bg = resolveSlideBrandBg(brand, slideIdx, slide);
  const fmtSurface = presentationReadingSurface(
    fmt,
    bg,
    slide.titleColor || brand.titleColor,
    !!(slide.bgImage || slide.bgImageAssetId),
  );
  const titleFF = getTextFont(slide, 'title', effectiveTitleFontFamily(brand));
  const bodyFF = effectiveBodyFontFamily(brand);
  const subtitleFF = getTextFont(slide, 'subtitle', effectiveSubtitleFontFamily(brand));
  const bodyAfterFF = getTextFont(slide, 'bodyAfterImage', bodyFF);
  const isBebas = titleFF?.includes('Bebas');
  const imgModeNorm = normalizeSlideImgMode(slide.imgMode);
  const bgFit = slide.bgFit ?? 'custom';
  // Arrastar a foto reenquadra em vez de deslocar a camada: um fundo `inset:0`
  // empurrado para o lado deixaria faixa vazia na borda. O offset de `photo`
  // entra no background-position, que é o mesmo que os sliders de enquadramento
  // mexem — e o sinal é invertido porque puxar a imagem para a direita mostra
  // o lado esquerdo dela.
  const photoOff = getElementOffset(slide, 'photo');
  const bgPos = `${clampPct0a100((slide.bgX ?? 50) - photoOff.x)}% ${clampPct0a100((slide.bgY ?? 50) - photoOff.y)}%`;
  const bgScale = (slide.bgZoom ?? 100) / 100;

  const [imgReady, setImgReady] = React.useState(false);
  const [imgErr, setImgErr] = React.useState(false);

  React.useEffect(() => {
    if (!slide.bgImage) { setImgReady(false); setImgErr(false); return; }
    setImgReady(false); setImgErr(false);
    const img = new window.Image();
    img.onload  = () => setImgReady(true);
    img.onerror = () => { setImgErr(true); setImgReady(true); };
    img.src = slide.bgImage;
    return () => { img.onload = null; img.onerror = null; };
  }, [slide.bgImage]);

  // Só há bgImageId (bytes no IndexedDB) — blob ainda a hidratar. Não mostrar
  // «Toque para inserir foto» como se o import tivesse falhado.
  // NÃO misturar isto com imgLoading: senão todos os cards com ID pendente
  // mostram «Gerando com GPT Image 2» (normalizeSlideImgMode força dalle) e o
  // overlay bloqueia o input de import.
  const photoAwaitingHydrate = !!(slide.bgImageId && !slide.bgImage && !slide.bgImageFailed);
  const imgLoading = !!(slide.bgImage && !imgReady);
  // Teto local: se a hidratação do pai falhar em silêncio, não girar forever.
  const [hydrateStale, setHydrateStale] = React.useState(false);
  React.useEffect(() => {
    if (!photoAwaitingHydrate) {
      setHydrateStale(false);
      return undefined;
    }
    const t = setTimeout(() => setHydrateStale(true), 10_000);
    return () => clearTimeout(t);
  }, [photoAwaitingHydrate, slide.bgImageId]);
  const showPhotoSpinner = (imgLoading || photoAwaitingHydrate) && !hydrateStale;
  const hasRuntimePhoto = !!(
    slide.bgImage
    || (slide.bgImageId && !slide.bgImageFailed && !hydrateStale)
  );
  const showAiGeneratingOverlay = !!generateImageBusy;
  // Faixa de foto e texto + foto + texto: sem mídia para a zona, o card é
  // recomposto como card só de texto (ver card-photo-zone.js).
  const photoArriving = showPhotoSpinner || showAiGeneratingOverlay;
  const photoZoneHasMedia = cardPhotoZoneHasMedia(slide, { loadFailed: imgErr, arriving: photoArriving });

  const derivedStoredPresentationFilter = slideStoredPresentationCssFilter(slide);

  let effectivePresentationFilter;
  if (presentationImgFilter === undefined) {
    effectivePresentationFilter = derivedStoredPresentationFilter;
  } else if (presentationImgFilter == null || presentationImgFilter === '') {
    effectivePresentationFilter = undefined;
  } else {
    effectivePresentationFilter = presentationImgFilter;
  }

  // A narrativa não deve substituir a composição escolhida pelo preset visual.
  const culturePack = creativePreset === 'tendencia_cultura' && slide.canvas?.source !== 'social-preset';
  const sandwichSkin = culturePack || !!slide.useCultureLayout;
  const cultureRichText = culturePack || !!slide.useCultureLayout;
  const bodyAfterCulture = (slide.bodyAfterImage || '').trim();
  const sandwich =
    sandwichSkin &&
    !!bodyAfterCulture &&
    (!!slide.bgImage || slideHasPendingPhotoIntent(slide));
  const sandwichTextOnly = sandwich
    && !cardPhotoZoneHasMedia(slide, { loadFailed: imgErr, arriving: photoArriving, video: true });
  const cultureStatFlat =
    sandwichSkin &&
    !slide.bgImage &&
    !slideHasPendingPhotoIntent(slide) &&
    !!bodyAfterCulture &&
    !!(slide.subtitle || '').trim();
  const cultureCoverOnly =
    culturePack &&
    num === 1 &&
    (!!slide.bgImage || slideHasPendingPhotoIntent(slide)) &&
    !sandwich &&
    !cultureStatFlat;
  // Badge classic (com avatar circular + handle) deve aparecer em TODOS os modos —
  // o usuário controla via toggle "Mostrar @ nos slides" e posição via sliders handleBadgeX/Y.
  // (Antes era escondido em culturePack assumindo que o handle iria na editorial bar,
  // mas isso ignorava os sliders de posição.)
  const hideInstaBadge = false;
  // Desligado: contador "N/M" no canto superior direito do card foi removido a pedido.
  // (UI já mostra o número do card via tabs/navegação fora do canvas.)
  // Badge "N/M" canto sup direito — ativado por brand.showPageBadge
  // (era hardcoded false; agora opt-in via preset visual Sports Editorial etc).
  const showCultureIdx = !!brand.showPageBadge;
  // Modo livre: o destaque é o do deck, gravado na página, não o da marca.
  const brandAccent = ((slide.presentationFreeDesign || slide.socialFreeDesign) && slide.presentationPaletteOverrides?.accent) || brand.accent || '#000000';

  // Página da família com fundo próprio (inverso, acento, superfície): o fundo
  // é pintado pela camada de chrome, não pela marca. A tinta do texto precisa
  // ser medida contra esse fundo real (MF-08: apoio cinza da marca sobre o
  // marinho do fechamento do Executivo).
  const familyGround = slide.presentationArtDirectionVersion === 2 && slide.presentationChrome?.family
    && slide.presentationChrome.ground && slide.presentationChrome.ground !== 'bg'
    ? groundInks(slide.presentationChrome.family, slide.presentationChrome.ground, slidePaletteOverrides(slide, slide.presentationChrome.family, brand)) : null;
  const slideCardBg = familyGround?.bg || resolveSlideBrandBg(brand, slideIdx, slide) || '#fafafc';
  const photoInk = needsLightPhotoText(slide);
  const inkSurface = (slide.socialFreeDesign && slide.socialFreeTextSurfaces?.title) || (photoInk ? '#111111' : slideCardBg);
  const readableInks = cultureReadableInks(inkSurface, carouselTitleInk, carouselBodyInk, brandAccent);
  let cultureAccentCol = photoInk ? accentInkOnSurface(brandAccent, '#111111') : readableInks.accentInk;
  // Reteste 21/11 (A01): no fundo próprio da família (marinho, acento) o
  // destaque aparece dentro do apoio, que é texto de corpo: 4,5:1, não 3:1.
  if (familyGround && !photoInk) cultureAccentCol = accentInkOnSurface(brandAccent, familyGround.bg, 4.5);
  if (slide.socialFreeDesign) cultureAccentCol = accentInkOnSurface(brandAccent, inkSurface, 4.5);
  let displayTitleInk = carouselTitleInk;
  let displayBodyInk = familyGround ? (slide.textColor || familyGround.muted || carouselBodyInk)
    : ((slide.presentationFreeDesign || slide.socialFreeDesign) && slide.textColor) || carouselBodyInk;
  if (culturePack || sandwichSkin) {
    displayTitleInk = readableInks.titleInk;
    displayBodyInk = readableInks.bodyInk;
    if (
      cultureCoverOnly &&
      (slide.bgImage || slideHasPendingPhotoIntent(slide)) &&
      (slide.overlay ?? 0) >= 38
    ) {
      const rgbBg = vcHexToRgb(vcNormalizeHex(slideCardBg) || '#fafafc');
      const Lbg = rgbBg ? vcRelLuminance01(rgbBg) : 0.96;
      if (Lbg >= 0.55) {
        displayTitleInk = DARK_CREAM.title;
        displayBodyInk = 'rgba(245,245,247,0.92)';
      }
    }
  }

  if (photoInk) {
    // Sobre foto com proteção localizada (degradê atrás do texto) a cor-assinatura
    // do título fica quando lê contra o escuro da proteção; senão, branco.
    displayTitleInk = slide.socialCompositionVersion >= 4
      ? inkIfReadable(carouselTitleInk, '#111111', '#ffffff', 3)
      : '#ffffff';
    displayBodyInk = '#f5f5f7';
  }

  // Tinta automática acompanha o fundo. Cor marcada neste card continua a escolha da pessoa.
  const titleFallback = photoInk ? '#ffffff' : readableInks.titleInk;
  const bodyFallback = photoInk ? '#f5f5f7' : readableInks.bodyInk;
  // Composição da biblioteca que pôs texto claro esperando uma foto atrás: sem
  // a foto (texto primeiro, imagem falhou ou removida), o título claro sumia no
  // fundo creme (MF-15). Sem foto à vista, a cor gravada só vale se ler bem.
  const composedForPhoto = (slide.presentationArtDirectionVersion === 2 || slide.socialCompositionVersion >= 4)
    && (!slide.bgImage || imgErr) && !photoInk;
  const surfaceRgb = vcHexToRgb(vcNormalizeHex(inkSurface) || '#fafafc');
  // Preto ou branco, o que tiver mais contraste com o fundo real.
  const plainInk = surfaceRgb && vcRelLuminance01(surfaceRgb) > 0.179 ? '#000000' : '#ffffff';
  const savedInk = (color, fallback) => (color && composedForPhoto
    ? inkIfReadable(color, inkSurface, inkIfReadable(fallback, inkSurface, plainInk, 4.5), 4.5)
    : color);
  displayTitleInk = savedInk(slide.titleColor, readableInks.titleInk) || inkIfReadable(displayTitleInk, inkSurface, titleFallback, 3);
  const displaySubtitleInk = savedInk(slide.subtitleColor, readableInks.subtitleInk) || inkIfReadable(
    displayBodyInk,
    inkSurface,
    photoInk ? '#f5f5f7' : readableInks.subtitleInk,
    3,
  );
  // O corpo também pode ter sido composto em branco para uma foto pendente.
  // O fallback da marca não basta quando ele é igualmente claro no fundo real.
  displayBodyInk = composedForPhoto
    ? savedInk(displayBodyInk, readableInks.bodyInk)
    : inkIfReadable(displayBodyInk, inkSurface, bodyFallback, 3);

  /**
   * Assinatura da marca (barra editorial no topo, contador N/M, barra do rodapé
   * e selo pill). Vivia só no ramo legado full-bleed: com composição ativa ou
   * layout sanduíche, o utilizador preenchia estes campos em Marca e nada
   * aparecia no card. Agora é um nó partilhado, montado em todos os ramos.
   */
  /**
   * Escalas por item da assinatura (barra editorial, contador, barra do rodapé,
   * selo). São percentagens com default 100 — o utilizador ajusta em Marca porque
   * o tamanho certo depende da fonte da marca e do comprimento do texto dele.
   */
  const escalaDe = (valor) => Math.min(2, Math.max(0.5, (Number(valor) || 100) / 100));
  const escHeader = escalaDe(brand.cultureHeaderScale);
  const escBadge = escalaDe(brand.pageBadgeScale);
  const escFooterBar = escalaDe(brand.footerBarScale);
  const escPill = escalaDe(brand.footerPillScale);
  const freeChrome = !!slide.socialFreeDesign;
  const freeChromeInk = freeChrome ? readableInk(slideCardBg, [displayBodyInk, displayTitleInk]) : null;
  const freeChromeGeometry = freeChrome ? socialFreeChromeGeometry(brand, f, fmt, slide) : null;

  const brandHeaderChrome = (
    <>
        {/* Header bar 3-col + badge "N/M" — usado por presets visuais editoriais
            (Sports Editorial etc) em modo full-bleed (não-Cultura). Já existe
            variante no renderer Cultura; aqui é versão simplificada pra classic. */}
        {(() => {
          // Colunas sem repetir o @username: o chip já o mostra; e '{handle}' à esquerda
          // + fallback do centro davam o mesmo nome três vezes (bug 2026-09-15).
          const { left: hLeft, center: hCenter, right: hRight } = dedupeHeaderColumns({
            left: brand.cultureHeaderLeft,
            center: headerCenterText(brand, slide, hideInstaBadge),
            right: brand.cultureHeaderYear,
          }, brand, slide, hideInstaBadge);
          const hasHeaderBar = !!(hLeft || hRight) || (!!hCenter && !!(brand.cultureHeaderLeft || '').trim());
          const hasPageBadge = !!brand.showPageBadge;
          const quietFolio = presentationMode && [1, 2].includes(slide.presentationArtDirectionVersion) && footerChromeReservePx(brand, f) === 0;
          const folioOnRight = (slide.canvas?.zones?.title?.x || 0) > 40;
          if (!hasHeaderBar && !hasPageBadge) return null;
          // Cor branca translúcida só quando a foto está de fato atrás do topo;
          // com a foto numa caixa mais abaixo (ou sem carregar), tom da marca.
          const safeHeader = freeChromeGeometry && !hasElementOffset(slide, 'headerBar');
          const headerPosition = safeHeader ? {
            top: freeChromeGeometry.headerTopPx, left: freeChromeGeometry.headerLeftPx, right: freeChromeGeometry.headerRightPx,
          } : { top: f.h * 0.028, left: f.w * 0.05, right: hasPageBadge ? f.w * 0.16 : f.w * 0.05 };
          const fotoAtrasDoTopo = freeChromeGeometry ? photoBehindChromeRect(slide, {
            x: headerPosition.left / f.w * 100, y: headerPosition.top / f.h * 100,
            w: (f.w - headerPosition.left - headerPosition.right) / f.w * 100, h: freeChromeGeometry.headerHeightPx / f.h * 100,
          }, { imgErr, element: 'headerBar' }) : photoBehindHeaderChrome(slide, { imgErr });
          const headerColor = freeChrome ? freeChromeInk : fotoAtrasDoTopo ? 'rgba(255,255,255,0.85)' : (displayBodyInk || '#555');
          const badgeBg = freeChrome ? slideCardBg : fotoAtrasDoTopo ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.12)';
          const badgeColor = freeChrome ? freeChromeInk : fotoAtrasDoTopo ? '#fff' : (displayBodyInk || '#222');
          return (
            <>
              {hasHeaderBar && (
                <div data-vc-chrome="headerBar" {...mov('headerBar', {
                  position:'absolute', ...headerPosition,
                  ...(safeHeader ? { lineHeight: 1.3 } : {}),
                  zIndex:25,
                  display:'flex', justifyContent:'space-between', alignItems:'center',
                  gap:f.w*0.02,
                  ...(freeChrome && fotoAtrasDoTopo ? { background: slideCardBg } : {}),
                  pointerEvents: movableElements ? 'auto' : 'none',
                })}>
                  <span style={{
                    fontSize:socialReadingPx(slide, f, f.w*0.020*escHeader), color:headerColor, fontFamily:getTextFont(slide, 'headerBar', bodyFF),
                    fontWeight:600, letterSpacing:'0.04em', textTransform:'uppercase',
                    maxWidth:'32%', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
                  }}>{hLeft}</span>
                  <span style={{
                    flex:1, textAlign:'center',
                    fontSize:socialReadingPx(slide, f, f.w*0.020*escHeader), color:headerColor, fontFamily:getTextFont(slide, 'headerBar', bodyFF),
                    fontWeight:600, letterSpacing:'0.04em', textTransform:'uppercase',
                    overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
                  }}>{hCenter}</span>
                  <span style={{
                    fontSize:socialReadingPx(slide, f, f.w*0.020*escHeader), color:headerColor, fontFamily:getTextFont(slide, 'headerBar', bodyFF),
                    fontWeight:600, letterSpacing:'0.04em', textTransform:'uppercase',
                    maxWidth:'32%', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', textAlign:'right',
                  }}>{hRight}</span>
                </div>
              )}
              {hasPageBadge && (
                <div data-vc-chrome="pageBadge" data-vc-presentation-folio={quietFolio ? '1' : undefined} {...mov('pageBadge', {
                  position:'absolute', top:f.h*0.024, right:f.w*0.05, zIndex:30,
                  ...(freeChromeGeometry && !hasElementOffset(slide, 'pageBadge') ? {
                    top: freeChromeGeometry.badgeTopPx, right: freeChromeGeometry.badgeRightPx, lineHeight: 1.3,
                  } : {}),
                  background: badgeBg, color: badgeColor,
                  padding:`${f.h*0.006*escBadge}px ${f.w*0.022*escBadge}px`, borderRadius:9999,
                  fontSize:socialReadingPx(slide, f, f.w*0.024*escBadge), fontWeight:600, fontFamily:getTextFont(slide, 'pageBadge', bodyFF),
                  letterSpacing:'-0.011em',
                  backdropFilter:'blur(6px)', WebkitBackdropFilter:'blur(6px)',
                  ...(quietFolio ? {
                    // Quadrado: altura menor; 2,6% encostava o fólio em cartões que vão até 95%.
                    top:'auto', bottom:f.h*(fmt === 'stories' ? 0.18 : fmt === 'quadrado' ? 0.013 : 0.026),
                    left:folioOnRight ? 'auto' : f.w*0.06, right:folioOnRight ? f.w*0.06 : 'auto',
                    // Biblioteca 2.0: fundo invertido ou de cor grava a tinta própria em
                    // textColor; a cor da marca ficava ilegível nessas páginas.
                    background:'transparent', padding:0, borderRadius:0,
                    color:(slide.presentationArtDirectionVersion === 2 && slide.presentationGround && slide.presentationGround !== 'bg' && slide.textColor)
                      || displayBodyInk || '#555',
                    fontSize:f.w*(slide.presentationArtDirectionVersion === 2 && fmt !== 'apresentacao' ? 0.020 : 0.011)*escBadge, fontWeight:500, letterSpacing:'0.04em',
                    backdropFilter:'none', WebkitBackdropFilter:'none',
                  } : {}),
                  pointerEvents: movableElements ? 'auto' : 'none',
                })}>{num}/{total}</div>
              )}
            </>
          );
        })()}
    </>
  );
  const brandFooterChrome = (
    <>
        {/* Footer bar 3 colunas (Authority Black REF 11): Topic / Brought by / Save.
            Texto pequeno MAIÚSCULAS distribuído no rodapé, similar ao header
            mas em baixo. Cada coluna tem label cinza + valor branco em 2 linhas. */}
        {(() => {
          const fLeft = brand.footerBarLeft;
          const fCenter = brand.footerBarCenter;
          const fRight = brand.footerBarRight;
          const hasFooter = !!(fLeft || fCenter || fRight);
          // Stories composto na v4: selo e barra sobem para fora da faixa da
          // interface do app (18% de baixo). Projeto v3 fica onde estava.
          const liftStories = slide.socialCompositionVersion >= 4 && fmt === 'stories' ? f.h * STORIES_FOOTER_LIFT : 0;
          const safeFooter = freeChromeGeometry && !hasElementOffset(slide, 'pill') && !hasElementOffset(slide, 'footerBar') ? freeChromeGeometry : null;
          // O selo tem papel na sequência (arrastar, CTA, etiqueta): a composição
          // pode desligá-lo por card. A reserva do rodapé continua a mesma.
          const hasPill = !!brand.footerPillText && slide.hideFooterPill !== true;
          if (!hasFooter && !hasPill) return null;
          // Com a foto em coluna lateral, o meio do card é a divisa entre foto e
          // painel: selo e barra ficam na coluna de texto.
          const colunaTexto = slide.socialComposition === 'portrait-editorial' ? slide.canvas?.zones?.title : null;
          const naColuna = !!(colunaTexto && Number.isFinite(colunaTexto.x) && Number.isFinite(colunaTexto.w));
          const barLeft = naColuna ? f.w * colunaTexto.x / 100 : f.w * 0.05;
          const barRight = naColuna ? f.w * (100 - colunaTexto.x - colunaTexto.w) / 100 : f.w * 0.05;
          // Selo e barra juntos formam uma pilha de verdade (selo em cima). A
          // posição do selo era calculada pela altura esperada da barra; quando
          // um valor quebrava linha (coluna estreita, fonte mais larga), a barra
          // crescia e encostava no selo.
          const empilhado = hasFooter && hasPill;

          let barra = null;
          if (hasFooter) {
            // Texto branco só quando a foto está de fato atrás da barra. Com a
            // foto numa caixa (topo ou coluna), a barra fica sobre o papel do
            // card e branco some em padrão claro.
            const zonaFoto = (slide.canvas?.applied || slide.canvas?.enabled) ? slide.canvas?.zones?.photo : null;
            const fotoAtrasDaBarra = freeChromeGeometry ? photoBehindChromeRect(slide, {
              x: barLeft / f.w * 100,
              y: (f.h - (safeFooter?.barBottomPx ?? f.h * 0.038 + liftStories) - freeChromeGeometry.barHeight) / f.h * 100,
              w: (f.w - barLeft - barRight) / f.w * 100, h: freeChromeGeometry.barHeight / f.h * 100,
            }, { imgErr, element: 'footerBar' }) : !!slide.bgImage && (!zonaFoto
              || (zonaFoto.y + zonaFoto.h >= 95 && zonaFoto.x <= 5 && zonaFoto.x + zonaFoto.w >= 95));
            const labelColor = freeChrome ? freeChromeInk : fotoAtrasDaBarra ? 'rgba(255,255,255,0.55)' : (displayBodyInk || '#888');
            const valueColor = freeChrome ? readableInk(slideCardBg, [displayTitleInk, freeChromeInk]) : fotoAtrasDaBarra ? '#ffffff' : (displayTitleInk || '#000');
            const Col = ({ data }) => {
              if (!data) return <div style={{ flex:1 }}/>;
              const [label, value] = String(data).split('|');
              return (
                <div style={{ flex:1, minWidth:0, display:'flex', flexDirection:'column', alignItems:'center', textAlign:'center', gap:f.h*0.004 }}>
                  <span style={{ fontSize: socialReadingPx(slide, f, f.w*0.020*escFooterBar), fontFamily: getTextFont(slide, 'footerBar', bodyFF), color: labelColor,
                    letterSpacing:'0.04em', textTransform:'uppercase' }}>{label || ''}</span>
                  {value && (
                    <span style={{ fontSize: socialReadingPx(slide, f, f.w*0.022*escFooterBar), fontFamily: getTextFont(slide, 'footerBar', bodyFF), color: valueColor,
                      fontWeight: 700 }}>{value}</span>
                  )}
                </div>
              );
            };
            barra = (
              <div data-vc-chrome="footerBar" {...mov('footerBar', {
                ...(empilhado
                  ? { position:'relative', alignSelf:'stretch' }
                  : { position:'absolute', bottom: safeFooter?.barBottomPx ?? f.h*0.038 + liftStories, left: barLeft, right: barRight, zIndex: 25 }),
                display:'flex', justifyContent:'space-between', alignItems:'flex-start',
                gap: f.w*0.02, pointerEvents: movableElements ? 'auto' : 'none',
                ...(freeChrome ? { lineHeight: 1.3 } : {}),
                ...(freeChrome && fotoAtrasDaBarra ? { background: slideCardBg } : {}),
              })}>
                <Col data={fLeft}/>
                <Col data={fCenter}/>
                <Col data={fRight}/>
              </div>
            );
          }

          let selo = null;
          if (hasPill) {
            // Texto do selo pelo contraste com o fundo: o escuro fixo sumia em
            // padrões de destaque escuro.
            const { bg: pillBg, fg: pillFg, arrow: pillArrow } = footerPillColors(brand);
            // Seta opcional — REF 2/5 mostram, REF 3 (Mood Sépia hashtag) não.
            // Default true se undefined; só esconde quando explicitamente false.
            const showArrow = brand.footerPillArrow !== false;
            // Padding-right encolhe quando não tem seta (visual mais compacto).
            const padRight = (showArrow ? f.w*0.014 : f.w*0.028) * escPill;
            const pillCenterPct = naColuna ? colunaTexto.x + colunaTexto.w / 2 : 50;
            selo = (
              <div data-vc-chrome="pill" {...mov('pill', {
                ...(empilhado
                  ? { position:'relative' }
                  : { position:'absolute', bottom: safeFooter?.pillBottomPx ?? footerPillBottomPx(brand, f, escFooterBar) + liftStories,
                      left:`${pillCenterPct}%`, transform:'translateX(-50%)', zIndex:25 }),
                pointerEvents: movableElements ? 'auto' : 'none',
              })}>
                <div style={{
                  background: pillBg, color: pillFg,
                  padding: `${f.h*0.012*escPill}px ${padRight}px ${f.h*0.012*escPill}px ${f.w*0.028*escPill}px`,
                  borderRadius: 9999,
                  display:freeChrome ? 'flex' : 'inline-flex', alignItems:'center', gap: f.w*0.018,
                  ...(freeChrome ? { lineHeight: 1.25 } : {}),
                  fontSize: socialReadingPx(slide, f, f.w*0.026*escPill), fontWeight:700, fontFamily: getTextFont(slide, 'pill', bodyFF),
                  letterSpacing:'-0.011em', whiteSpace:'nowrap',
                  textTransform: 'uppercase',
                }}>
                  {localizeFixedLabel(brand.footerPillText, labelLang)}
                  {showArrow && (
                    <span style={{
                      width: f.w*0.05*escPill, height: f.w*0.05*escPill, borderRadius:'50%',
                      background: pillFg, color: pillArrow,
                      display:'inline-flex', alignItems:'center', justifyContent:'center',
                      fontSize: socialReadingPx(slide, f, f.w*0.030*escPill), fontWeight:700, lineHeight:1,
                      flexShrink:0,
                    }}>→</span>
                  )}
                </div>
              </div>
            );
          }

          if (!empilhado) return <>{barra}{selo}</>;
          return (
            <div data-vc-chrome-stack="footer" style={{
              position:'absolute', bottom: safeFooter?.barBottomPx ?? f.h*0.038 + liftStories, left: barLeft, right: barRight, zIndex: 25,
              display:'flex', flexDirection:'column', alignItems:'center', gap: f.h*0.022,
              pointerEvents:'none',
            }}>
              {selo}
              {barra}
            </div>
          );
        })()}
        {normalizeOverlays(slide.overlays).map((ov) => {
          const chave = overlayMoveKey(ov.id);
          if (ov.type === 'cta') {
            const ctaScale = Math.min(2.4, Math.max(0.5, (Number(ov.size) || 100) / 100));
            const padY = Math.round(f.h * 0.012 * ctaScale);
            const padX = Math.round(f.w * 0.028 * ctaScale);
            const fontPx = Math.max(14, Math.round(f.w * 0.024 * ctaScale));
            const isOutline = ov.variant === 'outline';
            const isGlass = ov.variant === 'glass' || ov.blur;
            return (
              <div
                key={ov.id}
                {...mov(chave, {
                  position: 'absolute',
                  left: `${ov.x}%`,
                  top: `${ov.y}%`,
                  transform: 'translate(-50%, -50%)',
                  zIndex: 28,
                  pointerEvents: movableElements ? 'auto' : 'none',
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                })}
              >
                <div style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: Math.round(f.w * 0.014 * ctaScale),
                  padding: `${padY}px ${padX}px`,
                  borderRadius: 9999,
                  background: isGlass ? 'transparent' : ov.bg,
                  color: ov.fg,
                  border: `2px solid ${ov.border}`,
                  overflow: 'hidden',
                  isolation: 'isolate',
                }}>
                  {isGlass ? (
                    <span
                      aria-hidden
                      style={{
                        position: 'absolute',
                        inset: 0,
                        borderRadius: 9999,
                        background: ov.bg,
                        backdropFilter: 'blur(12px)',
                        WebkitBackdropFilter: 'blur(12px)',
                        zIndex: 0,
                      }}
                    />
                  ) : null}
                  <span style={{
                    position: 'relative',
                    zIndex: 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: Math.round(f.w * 0.014 * ctaScale),
                    fontFamily: normalizeTextFont(ov.fontFamily) || bodyFF,
                    fontSize: fontPx,
                    fontWeight: isOutline ? 600 : 700,
                    letterSpacing: ov.uppercase ? '0.08em' : '0.02em',
                    textTransform: ov.uppercase ? 'uppercase' : 'none',
                    whiteSpace: 'nowrap',
                    lineHeight: 1.1,
                    WebkitFontSmoothing: 'antialiased',
                    MozOsxFontSmoothing: 'grayscale',
                    textRendering: 'geometricPrecision',
                  }}>
                    {ov.text}
                    {ov.arrow ? (
                      <span style={{
                        fontSize: Math.round(fontPx * 1.1),
                        fontWeight: 500,
                        lineHeight: 1,
                      }} aria-hidden>›</span>
                    ) : null}
                  </span>
                </div>
              </div>
            );
          }
          if (ov.type === 'rule') {
            const hit = Math.round(Math.max(36, Math.min(f.h * 0.05, 64)));
            return (
              <div
                key={ov.id}
                {...mov(chave, {
                  position: 'absolute',
                  left: `${ov.x}%`,
                  top: `${ov.y}%`,
                  width: `${ov.w}%`,
                  height: ov.thickness,
                  zIndex: 32,
                  pointerEvents: movableElements ? 'auto' : 'none',
                })}
                title="Traço — arraste para mover"
                aria-label="Traço. Arraste para mover."
              >
                <div
                  aria-hidden
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: '50%',
                    height: hit,
                    transform: 'translateY(-50%)',
                    pointerEvents: 'auto',
                  }}
                />
                <div
                  aria-hidden
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: 0,
                    height: ov.thickness,
                    background: ov.color,
                    borderRadius: 2,
                    pointerEvents: 'none',
                  }}
                />
              </div>
            );
          }
          return (
            <InlineEditableText
              key={ov.id}
              as="div"
              value={ov.text}
              preserveWhitespace
              onCommit={(text) => commitInlineText(chave, text)}
              autoEdit={autoEditOverlayId === ov.id}
              onEditEnd={onOverlayEditEnd}
              elementProps={mov(chave, {
                position: 'absolute',
                left: `${ov.x}%`,
                top: `${ov.y}%`,
                width: `${ov.w}%`,
                zIndex: 27,
                pointerEvents: movableElements ? 'auto' : 'none',
                color: ov.color,
                fontFamily: normalizeTextFont(ov.fontFamily) || bodyFF,
                fontSize: f.w * (ov.size / 100),
                fontWeight: ov.weight,
                letterSpacing: `${ov.tracking}em`,
                lineHeight: ov.leading,
                textAlign: ov.align,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'break-word',
                minHeight: '1em',
              })}
            >
              {ov.text}
            </InlineEditableText>
          );
        })}
    </>
  );

  let inner;
  // Zonas guardadas são o layout persistido. `enabled` controla apenas a edição
  // das molduras; desligar a edição nunca pode desmontar o card já ajustado.
  const cvEnabled = !!(slide.canvas && slide.canvas.enabled && slide.canvas.zones);
  // `enabled` abre a edição; `applied` mantém o layout depois de concluir.
  // Zonas apenas sugeridas pela geração não limitam o texto na primeira visita.
  const cvHasZones = !!(slide.canvas && slide.canvas.zones && (slide.canvas.enabled || slide.canvas.applied));
  const cvVar = slide.canvas?.variant;
  const cultureLayoutInferred = inferCanvasDefaults(slide, creativePreset);
  const cultureVariantForLayout = slide.canvas?.variant ?? cultureLayoutInferred.variant;
  const cultureZonesForLayout =
    slide.canvas?.zones && typeof slide.canvas.zones === 'object'
      ? slide.canvas.zones
      : cultureLayoutInferred.zones;
  // Idem para os layouts sanduíche: sem composição ligada usa-se a variante
  // fluida (mais abaixo), que cresce com o texto em vez de o cortar.
  const useCultureCanvasZones =
    cvHasZones &&
    (sandwich || cultureStatFlat) &&
    (cultureVariantForLayout === 'sandwich' || cultureVariantForLayout === 'stat') &&
    // Sem foto, a zona vazia não vai para o card: vale a variante fluida, só
    // de texto. Com as molduras abertas para edição, as zonas continuam à vista.
    !(sandwichTextOnly && cultureVariantForLayout === 'sandwich' && !showCanvasChrome);

  if (useCultureCanvasZones) {
    const z = cultureZonesForLayout;
    const surface = cultureResolveSurface(slide, num);
    const lightCultureBg = resolveSlideBrandBg(brand, slideIdx, slide) || '#fafafc';
    const bgSolid = surface === 'dark' ? cultureDarkBackdropFromBrand(brand.bg) : surface === 'accent' ? (brand.accent || '#000000') : lightCultureBg;
    const cr = cultureReadableInks(bgSolid, carouselTitleInk, carouselBodyInk, cultureAccentCol);
    const hasBar = !!(brand.cultureHeaderLeft || '').trim() || !!(brand.cultureHeaderYear || '').trim();
    const Lzn = LAYOUTS.find((l) => l.id === slide.layout) || DEFAULT_LAYOUT;
    const alignInner =
      slide.align === 'center' ? 'center' :
      slide.align === 'right' ? 'flex-end' :
      slide.align === 'justify' ? 'stretch' : 'flex-start';
    const insetZn = slide.textInset ?? DEFAULT_SLIDE_TEXT_INSET;
    const padXCvTop = canvasCultureSandwichPaddingXPx(f, slide);
    const padXCvBottom = canvasCultureSandwichBottomPaddingXPx(f, slide);
    const padYCv = f.h * (0.004 + insetZn * 0.002);
    const topR = z.top ? clampRect(z.top) : { x: 6, y: 8, w: 88, h: 28 };
    const photoR = z.photo ? clampRect(z.photo) : { x: 0, y: 30, w: 100, h: 42 };
    const botR = z.bottom ? clampRect(z.bottom) : { x: 6, y: 74, w: 88, h: 23 };
    const sandwichPhotoInteractive = !!((showCanvasChrome || (sandwich && slideHasPendingPhotoIntent(slide))) && onPhotoZoneClick);
    const sandwichPhotoNativeHit = !!(sandwichPhotoInteractive && onPhotoZoneNativeFile);
    const sandwichPhotoBoxStyle = {
      ...pctBox(photoR, f),
      zIndex: 2,
      overflow: 'hidden',
      borderRadius: f.w * 0.017,
      background: cr.solidBgIsLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
      boxShadow: 'var(--shadow-product)',
    };
    inner = (
      <div
        ref={ref}
        style={{ width:f.w, height:f.h, background:bgSolid, position:'relative', overflow:'hidden', fontFamily: bodyFF }}
      >
        <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 1 }} />
        {hasBar && (
          <div data-vc-chrome="headerBar" {...mov('headerBar', {
            position:'absolute', top:f.h*0.028, left:f.w*0.05, right:f.w*0.16, zIndex:25,
            display:'flex', justifyContent:'space-between', alignItems:'center', gap:f.w*0.02,
          })}>
            <span style={{
              fontSize:f.w*0.022, color:cr.inkMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), fontWeight:400, letterSpacing:'-0.011em',
              maxWidth:'32%', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
            }}>{(brand.cultureHeaderLeft || '').trim()}</span>
            <span style={{
              flex:1, textAlign:'center', fontSize:f.w*0.022, color:cr.inkMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), fontWeight:600,
              letterSpacing:'-0.011em', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
            }}>{headerCenterText(brand, slide, hideInstaBadge)}</span>
            <span style={{ fontSize:f.w*0.022, color:cr.inkMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), letterSpacing:'-0.011em' }}>
              {(brand.cultureHeaderYear || '').trim()}{(brand.cultureHeaderYear || '').trim() ? ' //' : ''}
            </span>
          </div>
        )}
        {showCultureIdx && (
          <div data-vc-chrome="pageBadge" {...mov('pageBadge', {
            position:'absolute', top:f.h*0.032, right:f.w*0.05, zIndex:30,
            background: cr.solidBgIsLight ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.28)',
            color: cr.solidBgIsLight ? '#1d1d1f' : '#ffffff',
            padding:`${f.h*0.006}px ${f.w*0.022}px`, borderRadius:999,
            fontSize:f.w*0.026, fontWeight:600, fontFamily:getTextFont(slide, 'pageBadge', bodyFF), letterSpacing:'-0.02em',
          })}>{num}/{total}</div>
        )}

        <OverflowScaler
          containerProps={elementsUnlocked ? movOffsetOnly('text') : mov('text')}
          containerStyle={{
            ...pctBox(topR, f),
            ...VC_TEXT_ZONE_STYLE,
            zIndex: 4,
            overflow: overflowDosElementosSeparados(
              elementsUnlocked,
              hasElementOffset(slide, 'title') || hasElementOffset(slide, 'subtitle'),
            ),
            padding: `${padYCv}px ${padXCvTop}px`,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
            alignItems: Lzn.ai,
            textAlign: slide.align === 'justify' ? 'left' : slide.align,
          }}
          deps={[
            slide.title, slide.subtitle, presentationTitleSizePercent(slide), slide.subSize,
            topR.w, topR.h, f.w, f.h, elementsUnlocked, titleFF, subtitleFF,
            slide.presentationAutofit?.minScale,
          ]}
          minScale={presentationAutofitSoftFloor(slide, AUTOFIT_MIN_SCALE)}
          strictMinScale={strictPresentationAutofit(slide)}
          hardMinScale={AUTOFIT_MIN_SCALE}
        >
          {(topScale) => (
          <div
            style={{
              width: '100%',
              minWidth: 0,
              alignSelf: 'stretch',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              alignItems: alignInner,
              gap: f.h * 0.012 * topScale,
            }}
          >
          {(slide.title || '').trim() ? (
            <InlineEditableText as="h2" value={slide.title} onCommit={(text) => commitInlineText('title', text)} elementProps={movSeparate('title', {
              margin: 0,
              fontFamily: titleFF,
              overflowWrap: 'break-word',
              wordBreak: 'normal',
              maxWidth: '100%',
              width: '100%',
              boxSizing: 'border-box',
              textTransform:
                slide.titleCase === 'upper' ? 'uppercase' :
                slide.titleCase === 'lower' ? 'lowercase' : 'none',
            })}>
              <CultureInlineRich
                text={slide.title || ''}
                destaqueSpans={slide.destaqueSpans?.title}
                baseColor={slide.titleColor || inkIfReadable(cr.titleInk, bgSolid, cr.titleInk, 3)}
                accentColor={cr.accentInk}
                fontFamily={titleFF}
                fontSize={f.w * 0.036 * (presentationTitleSizePercent(slide) / 100) * topScale}
                lineHeight={presentationTitleLeadingPercent(slide) / 100}
                fontWeight={slide.titleWeight ?? 600}
                letterSpacing={`${(-2.4 + (slide.titleTracking ?? 0)) / 100}em`}
              />
            </InlineEditableText>
          ) : null}
          <CultureRichParagraphs
            text={slide.subtitle}
            destaqueSpans={slide.destaqueSpans?.subtitle}
            ink={slide.subtitleColor || inkIfReadable(cr.subtitleInk, bgSolid, cr.subtitleInk, 3)}
            accentColor={cr.accentInk}
            fontFamily={subtitleFF}
            fontSize={f.w * 0.031 * ((slide.subSize ?? 100) / 100) * topScale}
            lineHeight={(slide.subLeading ?? 150) / 100}
            fontWeight={brand.subtitleWeight ?? 600}
            letterSpacing={`${(-1 + (slide.subTracking ?? 0)) / 100}em`}
            paraGap={f.h * 0.012 * topScale}
            paragraphProps={movSeparate('subtitle', {
              textTransform: subtitleTextTransform(brand),
              fontStyle: brand.subtitleItalic ? 'italic' : 'normal',
            })}
          />
          </div>
          )}
        </OverflowScaler>

        {cultureVariantForLayout === 'sandwich' && (
          <div
            {...mov('photo', {
              ...sandwichPhotoBoxStyle,
              cursor: sandwichPhotoInteractive ? 'pointer' : undefined,
            })}
            onClick={sandwichPhotoInteractive && !sandwichPhotoNativeHit ? (e) => { e.stopPropagation(); onPhotoZoneClick(); } : undefined}
            role={sandwichPhotoInteractive && !sandwichPhotoNativeHit ? 'button' : undefined}
          >
            {sandwich && (showPhotoSpinner || showAiGeneratingOverlay) && (
              <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(0,0,0,0.2)', pointerEvents:'none', zIndex:3 }}>
                <div style={{
                  width:f.w*0.065, height:f.w*0.065, borderRadius:'50%',
                  border:`${f.w*0.005}px solid rgba(255,255,255,0.2)`,
                  borderTopColor: cr.accentInk, animation:'spin 0.9s linear infinite',
                }}/>
              </div>
            )}
            {sandwich && slide.videoId && getVideoUrl(slide.videoId) && (
              <>
                <video
                  src={getVideoUrl(slide.videoId)}
                  autoPlay loop muted playsInline
                  style={sandwichPhotoZoneImgStyle(slide, effectivePresentationFilter)}
                />
                {slide.overlay > 0 ? (
                  <div
                    style={{
                      position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1,
                      background: `linear-gradient(175deg, rgba(0,0,0,${slide.overlay / 100 * 0.4}) 0%, rgba(0,0,0,${slide.overlay / 100}) 100%)`,
                    }}
                  />
                ) : null}
                <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 2 }} />
              </>
            )}
            {sandwich && !slide.videoId && imgReady && !imgErr && slide.bgImage && (
              <>
                <img
                  src={slide.bgImage}
                  alt=""
                  draggable={false}
                  style={sandwichPhotoZoneImgStyle(slide, effectivePresentationFilter)}
                />
                {slide.overlay > 0 ? (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      pointerEvents: 'none',
                      zIndex: 1,
                      background: `linear-gradient(175deg, rgba(0,0,0,${slide.overlay / 100 * 0.4}) 0%, rgba(0,0,0,${slide.overlay / 100}) 100%)`,
                    }}
                  />
                ) : null}
                <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 2 }} />
              </>
            )}
            {sandwich && !slide.videoId && !hasRuntimePhoto && !forExport && (
              <div style={{
                position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center',
                color:cr.inkMuted, fontSize:f.w*0.024, fontWeight:600, textAlign:'center', padding:f.w*0.04,
              }}>
                {slide.bgImageFailed
                  ? 'Imagem indisponível — toque para substituir'
                  : (slideHasPendingPhotoIntent(slide) ? 'Toque para inserir foto' : 'Área da imagem')}
              </div>
            )}
            {sandwichPhotoNativeHit ? (
              <input
                type="file"
                accept="image/*"
                onChange={onPhotoZoneFileInputChange}
                onTouchStart={(e) => e.stopPropagation()}
                className="vc-photo-hit"
                style={VC_PHOTO_ZONE_HIT_LAYER_STYLE}
                aria-label="Importar imagem na zona da foto"
              />
            ) : null}
          </div>
        )}

        <OverflowScaler
          containerProps={elementsUnlocked ? mov('bodyAfterImage') : mov('subtitle')}
          containerStyle={{
            ...pctBox(botR, f),
            ...VC_TEXT_ZONE_STYLE,
            zIndex: 4,
            ...vcTextGlassSurfaceStyle(slide, f),
            overflow: 'hidden',
            padding: `${padYCv}px ${padXCvBottom}px`,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
            alignItems: Lzn.ai,
            textAlign: slide.align === 'justify' ? 'left' : slide.align,
          }}
          deps={[
            bodyAfterCulture, slide.bodyAfterSize, slide.subSize,
            botR.w, botR.h, f.w, f.h, bodyAfterFF, slide.presentationAutofit?.minScale,
          ]}
          minScale={presentationAutofitSoftFloor(slide, AUTOFIT_MIN_SCALE)}
          strictMinScale={strictPresentationAutofit(slide)}
          hardMinScale={AUTOFIT_MIN_SCALE}
        >
          {(botScale) => (
          <CultureRichParagraphs
            text={bodyAfterCulture}
            destaqueSpans={slide.destaqueSpans?.bodyAfterImage}
            ink={cr.bodyInk}
            accentColor={cr.accentInk}
            fontFamily={bodyAfterFF}
            fontSize={f.w * 0.029 * (bodyAfterSizePercent(slide, brand) / 100) * botScale}
            lineHeight={bodyAfterLeading(slide, brand, (slide.subLeading ?? 145) / 100)}
            fontWeight={bodyAfterWeight(slide, brand, 600)}
            letterSpacing={bodyAfterLetterSpacing(
              slide,
              brand,
              `${(-1 + (slide.subTracking ?? 0)) / 100}em`,
            )}
            paraGap={f.h * 0.01 * botScale}
          />
          )}
        </OverflowScaler>

        {showCanvasChrome && onCanvasPatch && cvEnabled && (
          <CanvasZonesOverlay
            f={f}
            zones={slide.canvas.zones}
            keys={cultureVariantForLayout === 'stat' ? ['top', 'bottom'] : ['top', 'photo', 'bottom']}
            onPatch={onCanvasPatch}
            swapSlideIdx={enableZoneSwapDrag && showCanvasChrome ? slideIdx : null}
            swapZoneKeys={cultureVariantForLayout === 'stat' ? ['top', 'bottom'] : ['top', 'photo', 'bottom']}
            photoZoneTap={onPhotoZoneNativeFile ? null : (onPhotoZoneClick || null)}
            photoZoneFileChange={onPhotoZoneNativeFile ? onPhotoZoneFileInputChange : null}
            interactionScale={scale}
          />
        )}

        {brandFooterChrome}
        {brand.logo && (() => {
          const pos = visibleLogoPosition(brand, slide);
          const margin = f.w * 0.045;
          const sizePx = logoRenderPx(fmt, f.w, brand.logoSize ?? LOGO_SIZE_DEFAULT);
          const topOffset = hasBar && pos.startsWith('t') && pos.endsWith('r') ? margin + f.h * 0.072 : margin;
          return (
            <BrandLogoLayer
              src={brand.logo}
              fallbackSrc={logoFallback}
              tone={slide.logoTone}
              surface={bgSolid}
              sizePx={sizePx}
              opacity={(brand.logoOpacity ?? 90) / 100}
              pos={pos}
              margin={margin}
              topOffset={topOffset}
              zIndex={20}
              movable={!!movableElements}
              elementProps={mov('logo', {})}
            />
          );
        })()}
      </div>
    );
  } else if (sandwich || cultureStatFlat) {
    const surface = cultureResolveSurface(slide, num);
    const lightCultureBg = resolveSlideBrandBg(brand, slideIdx, slide) || '#fafafc';
    const bgSolid = surface === 'dark' ? cultureDarkBackdropFromBrand(brand.bg) : surface === 'accent' ? (brand.accent || '#000000') : lightCultureBg;
    const cr = cultureReadableInks(bgSolid, carouselTitleInk, carouselBodyInk, cultureAccentCol);
    const hasBar = !!(brand.cultureHeaderLeft || '').trim() || !!(brand.cultureHeaderYear || '').trim();
    const flatPhotoNativeHit = !!(
      sandwich &&
      !hasRuntimePhoto &&
      slideHasPendingPhotoIntent(slide) &&
      onPhotoZoneClick &&
      onPhotoZoneNativeFile
    );
    const flatPhotoPlaceholderStyle = {
      width: '100%',
      borderRadius: f.w * 0.017,
      height: f.h * (SANDWICH_PHOTO_ZONE_MIN_H_PCT / 100),
      minHeight: f.h * 0.22,
      maxHeight: f.h * 0.32,
      flex: '0 1 auto',
      flexShrink: 1,
      background: cr.solidBgIsLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.07)',
      border: cr.solidBgIsLight ? `1px dashed ${cr.inkMuted}` : '1px dashed rgba(255,255,255,0.25)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: cr.inkMuted,
      fontWeight: 600,
      fontSize: f.w * 0.024,
      textAlign: 'center',
      padding: f.w * 0.04,
    };
    inner = (
      <div
        ref={ref}
        style={{ width:f.w, height:f.h, background:bgSolid, position:'relative', overflow:'hidden', fontFamily: bodyFF }}
      >
        <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 1 }} />
        {hasBar && (
          <div data-vc-chrome="headerBar" {...mov('headerBar', {
            position:'absolute', top:f.h*0.028, left:f.w*0.05, right:f.w*0.16, zIndex:25,
            display:'flex', justifyContent:'space-between', alignItems:'center', gap:f.w*0.02,
          })}>
            <span style={{
              fontSize:f.w*0.022, color:cr.inkMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), fontWeight:400, letterSpacing:'-0.011em',
              maxWidth:'32%', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
            }}>{(brand.cultureHeaderLeft || '').trim()}</span>
            <span style={{
              flex:1, textAlign:'center', fontSize:f.w*0.022, color:cr.inkMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), fontWeight:600,
              letterSpacing:'-0.011em', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
            }}>{headerCenterText(brand, slide, hideInstaBadge)}</span>
            <span style={{ fontSize:f.w*0.022, color:cr.inkMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), letterSpacing:'-0.011em' }}>
              {(brand.cultureHeaderYear || '').trim()}{(brand.cultureHeaderYear || '').trim() ? ' //' : ''}
            </span>
          </div>
        )}
        {showCultureIdx && (
          <div data-vc-chrome="pageBadge" {...mov('pageBadge', {
            position:'absolute', top:f.h*0.032, right:f.w*0.05, zIndex:30,
            background: cr.solidBgIsLight ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.28)',
            color: cr.solidBgIsLight ? '#1d1d1f' : '#ffffff',
            padding:`${f.h*0.006}px ${f.w*0.022}px`, borderRadius:999,
            fontSize:f.w*0.026, fontWeight:600, fontFamily:getTextFont(slide, 'pageBadge', bodyFF), letterSpacing:'-0.02em',
          })}>{num}/{total}</div>
        )}
        {sandwich && (showPhotoSpinner || showAiGeneratingOverlay) && (
          <div
            aria-busy="true"
            aria-label={showAiGeneratingOverlay ? 'Gerando imagem' : 'Carregando a foto'}
            style={{
            position:'absolute', inset:0, zIndex:6, display:'flex', alignItems:'center', justifyContent:'center',
            background: cr.solidBgIsLight ? 'rgba(250,250,252,0.72)' : 'rgba(10,10,12,0.72)',
            pointerEvents: 'none',
          }}>
            <div style={{
              width:f.w*0.065, height:f.w*0.065, borderRadius:'50%',
              border:`${f.w*0.005}px solid ${cr.solidBgIsLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)'}`,
              borderTopColor: cr.accentInk, animation:'spin 0.9s linear infinite',
            }}/>
          </div>
        )}
        <OverflowScaler
          containerProps={elementsUnlocked ? movOffsetOnly('text') : mov('text')}
          containerStyle={{
            position:'absolute',
            top: f.h * (hasBar ? 0.09 : 0.065),
            left: f.w * 0.05,
            right: f.w * 0.05,
            bottom: f.h * 0.05,
            display:'flex',
            flexDirection:'column',
            gap: f.h * 0.024,
            // Sempre flex-start: space-between empurrava o primeiro item PRA CIMA quando havia
            // overflow. Agrupado, o scaler reduz e a zona recorta o excesso; separado, filhos
            // deslocados podem atravessar a antiga zona e só a borda do card os limita.
            // Sem foto entre os textos, o bloco fica no centro do card (`safe`:
            // se não couber, volta a começar do topo).
            justifyContent: sandwichTextOnly ? 'safe center' : 'flex-start',
            ...VC_TEXT_ZONE_STYLE,
            overflow: overflowDosElementosSeparados(
              elementsUnlocked,
              ['title', 'subtitle', 'bodyAfterImage', 'photo']
                .some((key) => hasElementOffset(slide, key)),
            ),
            minWidth: 0,
            minHeight: 0,
          }}
          deps={[
            slide.title, slide.subtitle, bodyAfterCulture,
            f.w, f.h, presentationTitleSizePercent(slide), slide.subSize, slide.bodyAfterSize,
            sandwich, !!slide.bgImage, elementsUnlocked, titleFF, subtitleFF, bodyAfterFF,
            slide.presentationAutofit?.minScale,
          ]}
          minScale={presentationAutofitSoftFloor(slide, 0.78)}
          strictMinScale={strictPresentationAutofit(slide)}
          hardMinScale={0.78}
        >
          {(scale) => (<>
          {(slide.title || '').trim() ? (
            <InlineEditableText as="h2" value={slide.title} onCommit={(text) => commitInlineText('title', text)} elementProps={movSeparate('title', {
              margin: 0,
              fontFamily: titleFF,
              overflowWrap: 'break-word',
              wordBreak: 'normal',
              width: '100%',
              maxWidth: '100%',
              minWidth: 0,
              boxSizing: 'border-box',
            })}>
              <CultureInlineRich
                text={slide.title || ''}
                destaqueSpans={slide.destaqueSpans?.title}
                baseColor={slide.titleColor || inkIfReadable(cr.titleInk, bgSolid, cr.titleInk, 3)}
                accentColor={cr.accentInk}
                fontFamily={titleFF}
                fontSize={f.w * 0.036 * (presentationTitleSizePercent(slide) / 100) * scale}
                lineHeight={presentationTitleLeadingPercent(slide) / 100}
                fontWeight={slide.titleWeight ?? 600}
                letterSpacing={`${(-3 + (slide.titleTracking ?? 0)) / 100}em`}
              />
            </InlineEditableText>
          ) : null}
          <div style={{
            ...vcTextGlassSurfaceStyle(slide, f),
            padding: slide.textBg ? `${f.h*0.018}px ${f.w*0.026}px` : 0,
            width: 'fit-content', maxWidth: '100%', boxSizing: 'border-box',
            textTransform: subtitleTextTransform(brand),
            fontStyle: brand.subtitleItalic ? 'italic' : 'normal',
          }}>
            <CultureRichParagraphs
              text={slide.subtitle}
              destaqueSpans={slide.destaqueSpans?.subtitle}
              ink={slide.subtitleColor || inkIfReadable(cr.subtitleInk, bgSolid, cr.subtitleInk, 3)}
              accentColor={cr.accentInk}
              fontFamily={subtitleFF}
              fontSize={f.w * 0.031 * ((slide.subSize ?? 100) / 100) * scale}
              lineHeight={(slide.subLeading ?? 150) / 100}
              fontWeight={brand.subtitleWeight ?? 600}
              letterSpacing={`${(-1 + (slide.subTracking ?? 0)) / 100}em`}
              paraGap={f.h*0.012}
              paragraphProps={elementsUnlocked ? mov('subtitle') : null}
            />
          </div>
          {sandwich && showPhotoSpinner && !slide.videoId && (
            <div
              data-vc-photo-zone="1"
              {...movSeparate('photo', {
                ...flatPhotoPlaceholderStyle,
                position: 'relative',
                borderStyle: 'solid',
              })}
              aria-busy="true"
              aria-label="Carregando a foto"
            >
              {!forExport ? (
                <div style={{
                  width: f.w * 0.065, height: f.w * 0.065, borderRadius: '50%',
                  border: `${f.w * 0.005}px solid rgba(0,0,0,0.12)`,
                  borderTopColor: cr.accentInk, animation: 'spin 0.9s linear infinite',
                }}/>
              ) : null}
            </div>
          )}
          {/* Moldura de convite: só no editor e só quando há mídia na zona (vídeo).
              Sem foto o card é só de texto, igual no editor e no arquivo. */}
          {sandwich && !sandwichTextOnly && !hasRuntimePhoto && !showPhotoSpinner && slideHasPendingPhotoIntent(slide) && !forExport && (
            <div
              data-vc-photo-zone="1"
              {...movSeparate('photo', {
                ...flatPhotoPlaceholderStyle,
                position: 'relative',
                cursor: onPhotoZoneClick ? 'pointer' : undefined,
                ...(slide.bgImageFailed ? {
                  borderColor: cr.accentInk,
                  color: cr.accentInk,
                } : null),
              })}
              role={onPhotoZoneClick && !flatPhotoNativeHit ? 'button' : undefined}
              onClick={
                onPhotoZoneClick && !flatPhotoNativeHit
                  ? (ev) => {
                    ev.stopPropagation();
                    onPhotoZoneClick();
                  }
                  : undefined
              }
            >
              {forExport ? '' : (slide.bgImageFailed ? 'Imagem indisponível — toque para substituir' : 'Toque para inserir foto')}
              {flatPhotoNativeHit ? (
                <input
                  type="file"
                  accept="image/*"
                  onChange={onPhotoZoneFileInputChange}
                  onTouchStart={(e) => e.stopPropagation()}
                  className="vc-photo-hit"
                  style={{
                    ...VC_PHOTO_ZONE_HIT_LAYER_STYLE,
                    borderRadius: f.w * 0.017,
                  }}
                  aria-label="Importar imagem na zona da foto"
                />
              ) : null}
            </div>
          )}
          {sandwich && slide.videoId && getVideoUrl(slide.videoId) && (
            <div data-vc-photo-zone="1" {...movSeparate('photo', {
              width:'100%', flex: '0 1 auto',
              height: f.h * (SANDWICH_PHOTO_ZONE_MIN_H_PCT / 100),
              minHeight: f.h * 0.22, maxHeight: f.h * 0.32,
              borderRadius: f.w * 0.017, overflow:'hidden', flexShrink:1, position:'relative',
              background: cr.solidBgIsLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)',
              boxShadow: 'var(--shadow-product)',
            })}>
              <video
                src={getVideoUrl(slide.videoId)}
                autoPlay loop muted playsInline
                style={sandwichPhotoZoneImgStyle(slide, effectivePresentationFilter)}
              />
              {slide.overlay > 0 ? (
                <div style={{
                  position:'absolute', inset:0, pointerEvents:'none', zIndex:1,
                  background: `linear-gradient(175deg, rgba(0,0,0,${slide.overlay/100*0.4}) 0%, rgba(0,0,0,${slide.overlay/100}) 100%)`,
                }}/>
              ) : null}
              <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 2 }} />
              {forExport ? null : <span
                title="Vídeo importado"
                style={{
                  position: 'absolute', top: f.h * 0.012, right: f.w * 0.018, zIndex: 3,
                  fontSize: f.w * 0.018, fontWeight: 700, fontFamily: 'var(--font-mono)',
                  letterSpacing: '0.04em', color: '#ffffff', background: 'rgba(0,0,0,0.48)',
                  padding: `${f.h * 0.004}px ${f.w * 0.012}px`, borderRadius: 9999,
                  backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', pointerEvents: 'none',
                  display:'inline-flex', alignItems:'center', gap:4,
                }}
              ><Video size={Math.max(8, f.w * 0.018)} aria-hidden/> VÍDEO</span>}
            </div>
          )}
          {sandwich && !slide.videoId && imgReady && !imgErr && slide.bgImage && (
            <div data-vc-photo-zone="1" {...movSeparate('photo', {
              width:'100%',
              flex: '0 1 auto',
              height: f.h * (SANDWICH_PHOTO_ZONE_MIN_H_PCT / 100),
              minHeight: f.h * 0.22,
              maxHeight: f.h * 0.32,
              borderRadius: f.w * 0.017,
              overflow:'hidden',
              flexShrink:1,
              position:'relative',
              background: cr.solidBgIsLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)',
              boxShadow: 'var(--shadow-product)',
            })}>
              <img
                src={slide.bgImage}
                alt=""
                draggable={false}
                style={sandwichPhotoZoneImgStyle(slide, effectivePresentationFilter)}
              />
              {slide.overlay > 0 ? (
                <div style={{
                  position:'absolute', inset:0, pointerEvents:'none', zIndex:1,
                  background: `linear-gradient(175deg, rgba(0,0,0,${slide.overlay/100*0.4}) 0%, rgba(0,0,0,${slide.overlay/100}) 100%)`,
                }}/>
              ) : null}
              <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 2 }} />
              {slide.bgImageSource === 'ai' && !forExport ? (
                <span
                  title="Imagem gerada por IA"
                  style={{
                    position: 'absolute',
                    top: f.h * 0.012,
                    right: f.w * 0.018,
                    zIndex: 3,
                    fontSize: f.w * 0.018,
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                    letterSpacing: '0.04em',
                    color: '#ffffff',
                    background: 'rgba(0,0,0,0.48)',
                    padding: `${f.h * 0.004}px ${f.w * 0.012}px`,
                    borderRadius: 9999,
                    backdropFilter: 'blur(6px)',
                    WebkitBackdropFilter: 'blur(6px)',
                    pointerEvents: 'none',
                  }}
                >✨ IA</span>
              ) : null}
            </div>
          )}
          {/* Body sem AutoFitText: deixa OverflowScaler medir a altura real e escalar
              uniformemente. Wrapper com width 100% pro CultureRichParagraphs ocupar a largura. */}
          <div {...movSeparate('bodyAfterImage', { width: '100%' })}>
            <CultureRichParagraphs
              text={bodyAfterCulture}
              destaqueSpans={slide.destaqueSpans?.bodyAfterImage}
              ink={cr.bodyInk}
              accentColor={cr.accentInk}
              fontFamily={bodyAfterFF}
              fontSize={f.w * 0.029 * (bodyAfterSizePercent(slide, brand) / 100) * scale}
              lineHeight={bodyAfterLeading(slide, brand, 1.45)}
              fontWeight={bodyAfterWeight(slide, brand, 600)}
              letterSpacing={bodyAfterLetterSpacing(slide, brand, '-0.016em')}
              paraGap={f.h*0.01}
            />
          </div>
          </>)}
        </OverflowScaler>
        {brandFooterChrome}
        {brand.logo && (() => {
          const pos = visibleLogoPosition(brand, slide);
          const margin = f.w * 0.045;
          const sizePx = logoRenderPx(fmt, f.w, brand.logoSize ?? LOGO_SIZE_DEFAULT);
          const topOffset = hasBar && pos.startsWith('t') && pos.endsWith('r') ? margin + f.h * 0.072 : margin;
          return (
            <BrandLogoLayer
              src={brand.logo}
              fallbackSrc={logoFallback}
              tone={slide.logoTone}
              surface={bgSolid}
              sizePx={sizePx}
              opacity={(brand.logoOpacity ?? 90) / 100}
              pos={pos}
              margin={margin}
              topOffset={topOffset}
              zIndex={20}
              movable={!!movableElements}
              elementProps={mov('logo', {})}
            />
          );
        })()}
        {brand.showHandle && slide.showHandle && !hideInstaBadge && (brand.handle || '').trim() && (
          <div {...mov('handleBadge', {
            ...vcHandleBadgeBoxPositionStyle(brand),
            display:'flex', alignItems:'center', gap:f.w*0.012,
            background: cr.solidBgIsLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)',
            backdropFilter:'blur(12px)',
            padding:`${f.h*0.01}px ${f.w*0.022}px`,
            borderRadius:999,
            border: cr.solidBgIsLight ? '1px solid rgba(0,0,0,0.12)' : '1px solid rgba(255,255,255,0.12)',
          })}>
            <div style={{
              width:f.w*0.034, height:f.w*0.034, borderRadius:'50%',
              background:'conic-gradient(from 45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)',
              display:'flex', alignItems:'center', justifyContent:'center',
              flexShrink: 0,
            }}>
              <div style={{
                width:'76%', height:'76%', borderRadius:'50%',
                overflow:'hidden',
                background: brand.handleAvatar ? '#0a0a0a' : bgSolid,
                display:'flex', alignItems:'center', justifyContent:'center',
              }}>
                {brand.handleAvatar ? (
                  <img
                    src={brand.handleAvatar}
                    alt=""
                    draggable={false}
                    style={vcHandleAvatarImgStyle(brand)}
                  />
                ) : (
                  <VcHandleAvatarFallback f={f} bg={bgSolid} forExport={forExport} />
                )}
              </div>
            </div>
            <span style={{ color: cr.titleInk, fontSize:f.w*0.022, fontWeight:600, fontFamily: getTextFont(slide, 'handleBadge', bodyFF), letterSpacing:'-0.01em' }}>
              {vcHandleLabel(brand)}
            </span>
          </div>
        )}
      </div>
    );
  } else if (cvHasZones && cvVar === 'classic') {
    inner = (
      <ClassicCanvasInner
        ref={ref}
        f={f}
        fmt={fmt}
        slide={slide}
        brand={brand}
        fallbackLogo={profileLogo}
        bg={bg}
        logoSurfaceBg={slideCardBg}
        titleFF={titleFF}
        bodyFF={bodyFF}
        subtitleFF={subtitleFF}
        isBebas={isBebas}
        culture={cultureRichText}
        cultureAccentCol={cultureAccentCol}
        cultureCoverOnly={cultureCoverOnly}
        showCultureIdx={showCultureIdx}
        num={num}
        total={total}
        hideInstaBadge={hideInstaBadge}
        titleInk={displayTitleInk}
        bodyInk={displayBodyInk}
        subtitleInk={displaySubtitleInk}
        imgModeNorm={imgModeNorm}
        effectivePresentationFilter={effectivePresentationFilter}
        bgFit={bgFit}
        bgPos={bgPos}
        bgScale={bgScale}
        imgReady={imgReady}
        imgErr={imgErr}
        imgLoading={imgLoading || showPhotoSpinner}
        generateImageBusy={showAiGeneratingOverlay}
        showCanvasChrome={showCanvasChrome}
        forExport={forExport}
        brandHeaderChrome={cultureRichText ? null : brandHeaderChrome}
        brandFooterChrome={brandFooterChrome}
        onCanvasPatch={onCanvasPatch}
        onPhotoZoneClick={onPhotoZoneClick}
        onPhotoZoneFileChange={onPhotoZoneNativeFile ? onPhotoZoneFileInputChange : undefined}
        swapSlideIdx={enableZoneSwapDrag && showCanvasChrome ? slideIdx : null}
        swapZoneKeys={undefined}
        interactionScale={scale}
        mov={showCanvasChrome ? movOffsetOnlyPhotoFixed : movPhotoReframe}
        photoFrameEditor={showCanvasChrome ? null : photoFrameEditor}
        onInlineTextChange={commitInlineText}
        presentationMode={presentationMode}
        showSupportingText={presentationMode || slide.canvas?.source === 'social-preset'}
      />
    );
  } else if (normalizePhotoRegion(slide) !== 'full' && !cvHasZones && !(sandwich || cultureStatFlat)) {
    inner = (
      <ClassicLegadoInsetPhotoColumn
        ref={ref}
        f={f}
        fmt={fmt}
        forExport={forExport}
        slide={slide}
        brand={brand}
        fallbackLogo={profileLogo}
        bg={bg}
        logoSurfaceBg={slideCardBg}
        L={L}
        isBebas={isBebas}
        titleFF={titleFF}
        bodyFF={bodyFF}
        subtitleFF={subtitleFF}
        displayTitleInk={displayTitleInk}
        displayBodyInk={displayBodyInk}
        displaySubtitleInk={displaySubtitleInk}
        cultureRichText={cultureRichText}
        cultureAccentCol={cultureAccentCol}
        sandwichSkin={sandwichSkin}
        showCultureIdx={showCultureIdx}
        num={num}
        total={total}
        hideInstaBadge={hideInstaBadge}
        imgReady={imgReady}
        imgErr={imgErr}
        imgLoading={imgLoading}
        generateImageBusy={showAiGeneratingOverlay}
        imgModeNorm={imgModeNorm}
        effectivePresentationFilter={effectivePresentationFilter}
        bgFit={bgFit}
        bgPos={bgPos}
        bgScale={bgScale}
        photoRegionId={normalizePhotoRegion(slide)}
        photoZoneHasMedia={photoZoneHasMedia}
        brandFooterChrome={brandFooterChrome}
        onPhotoZoneClick={onPhotoZoneClick}
        showCanvasChrome={showCanvasChrome}
        mov={mov}
        showSupportingText={presentationMode || slide.canvas?.source === 'social-preset'}
        presentationMode={presentationMode}
        onInlineTextChange={commitInlineText}
      />
    );
  } else {
    const fullBleedNativeHit = !!(
      !hasRuntimePhoto
      && slideHasPendingPhotoIntent(slide)
      && onPhotoZoneClick
      && onPhotoZoneNativeFile
    );
    inner = (
    <div
      ref={ref}
      style={{ width:f.w, height:f.h, background:bg, position:'relative', overflow:'hidden', fontFamily: bodyFF }}
    >
      {/* Vídeo importado ocupa o fundo como a foto (bug 02/12, tela preta). */}
      {slide.videoId && getVideoUrl(slide.videoId) ? (
        <div {...movArrasto('photo', { position:'absolute', inset:0, overflow:'hidden' })}>
          <CardVideo slide={slide} bgPos={bgPos} bgFit={bgFit} bgScale={bgScale} filter={effectivePresentationFilter} />
        </div>
      ) : null}
      {/* BG Image — bgFit: cover (preenche) | contain (inteira) | custom (zoom % legado) */}
      {!slide.videoId && slide.bgImage && imgReady && !imgErr && (
        <div {...movArrasto('photo', { position:'absolute', inset:0, overflow:'hidden' })}>
          <div style={{
            position:'absolute', inset:0,
            backgroundImage:`url(${slide.bgImage})`,
            backgroundPosition:bgPos,
            backgroundRepeat:'no-repeat',
            opacity:(slide.bgOpacity ?? 100) / 100,
            ...(bgFit === 'custom'
              ? {
                  backgroundSize:`${slide.bgZoom}%`,
                  transform: slide.bgMirror ? 'scaleX(-1)' : 'none',
                }
              : {
                  backgroundSize: bgFit === 'contain' ? 'contain' : 'cover',
                  transform: `${slide.bgMirror ? 'scaleX(-1) ' : ''}scale(${bgScale})`,
                  transformOrigin: bgPos,
                }),
            ...(effectivePresentationFilter ? { filter: effectivePresentationFilter } : {}),
          }}/>
        </div>
      )}
      {/* Sem foto ainda: convite ao toque numa MOLDURA delimitada, acima do bloco
          de texto. Ocupar o card inteiro roubava o ponteiro — clicar em qualquer
          sítio abria o seletor de ficheiros e não se conseguia arrastar o texto. */}
      {(showPhotoSpinner || showAiGeneratingOverlay) && !slide.videoId && !forExport && (
        <div
          aria-busy="true"
          aria-label={showAiGeneratingOverlay ? 'Gerando imagem' : 'Carregando a foto'}
          style={{
            position: 'absolute',
            left: '8%',
            right: '8%',
            top: '18%',
            height: '38%',
            zIndex: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: f.w * 0.02,
            background: 'rgba(0,0,0,0.12)',
            pointerEvents: 'none',
          }}
        >
          <div style={{
            width: f.w * 0.065, height: f.w * 0.065, borderRadius: '50%',
            border: `${f.w * 0.005}px solid rgba(255,255,255,0.25)`,
            borderTopColor: '#fff', animation: 'spin 0.9s linear infinite',
          }}/>
        </div>
      )}
      {!hasRuntimePhoto && !slide.videoId && slideHasPendingPhotoIntent(slide) && !forExport && (
        <div
          role={onPhotoZoneClick && !fullBleedNativeHit ? 'button' : undefined}
          tabIndex={onPhotoZoneClick && !fullBleedNativeHit ? 0 : undefined}
          onClick={onPhotoZoneClick && !fullBleedNativeHit ? (e) => { e.stopPropagation(); onPhotoZoneClick(); } : undefined}
          style={{
            position:'absolute', zIndex:3,
            left: f.w*0.2, width: f.w*0.6,
            top: f.h*0.1, height: f.h*0.24,
            display:'flex', alignItems:'center', justifyContent:'center',
            padding: f.w*0.03, textAlign:'center',
            border:`${Math.max(1, f.w*0.002)}px dashed rgba(255,255,255,0.85)`,
            borderRadius: f.w*0.02,
            background:'rgba(0,0,0,0.55)',
            color:'#fff', fontSize:f.w*0.024, fontWeight:600, fontFamily:bodyFF,
            cursor: onPhotoZoneClick ? 'pointer' : undefined,
          }}
        >
          {slide.bgImageFailed ? 'Imagem indisponível — toque para substituir' : 'Toque para inserir foto'}
          {fullBleedNativeHit ? (
            <input
              type="file"
              accept="image/*"
              onChange={onPhotoZoneFileInputChange}
              onTouchStart={(e) => e.stopPropagation()}
              className="vc-photo-hit"
              style={VC_PHOTO_ZONE_HIT_LAYER_STYLE}
              aria-label="Importar imagem na zona da foto"
            />
          ) : null}
        </div>
      )}
      {(slide.videoId ? !!getVideoUrl(slide.videoId) : slide.bgImage && imgReady && !imgErr) && slide.overlay > 0 && (
        <div style={{
          // Decorativo: sem `pointer-events:none` este gradiente cobre o card
          // inteiro e engole o ponteiro — era o motivo de o arrasto "so
          // funcionar em alguns cards" (os sem foto, ou nos ornamentos, que
          // ficam num zIndex acima dele).
          position:'absolute', inset:0, pointerEvents:'none',
          background: slide.overlayMode === 'side'
            ? sideScrimGradient(slide)
            : cultureCoverOnly
            ? easedScrimGradient('to top', [[0, Math.min(0.92, slide.overlay/100 * 1.05)], [45, slide.overlay/100*0.35], [76, 0]])
            : `linear-gradient(175deg, rgba(0,0,0,${slide.overlay/100*0.4}) 0%, rgba(0,0,0,${slide.overlay/100}) 100%)`,
        }}/>
      )}
      <VcBgPatternLayer pattern={slide.bgPattern} style={{ zIndex: 1 }} />

      {/* No Cultura a barra e o contador são os do bloco mais abaixo; os dois
          juntos saíam sobrepostos no mesmo ponto. */}
      {sandwichSkin ? null : brandHeaderChrome}

      {/* Só overlay «GPT» com job real; decode de foto não bloqueia o import. */}
      {(showAiGeneratingOverlay || imgLoading) && (
        <div style={{
          position:'absolute', inset:0, zIndex:5,
          background:'rgba(10,9,8,0.92)',
          display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:f.h*0.018,
          pointerEvents: showAiGeneratingOverlay ? 'auto' : 'none',
        }}>
          <div style={{
            width:f.w*0.07, height:f.w*0.07,
            borderRadius:'50%',
            border:`${f.w*0.006}px solid rgba(255,255,255,0.1)`,
            borderTopColor:'var(--accent)',
            animation:'spin 0.9s linear infinite',
          }}/>
          <span style={{
            color:'rgba(255,255,255,0.55)',
            fontSize:f.w*0.026,
            fontWeight:600,
            letterSpacing:'-0.011em',
          }}>
            {showAiGeneratingOverlay ? 'Gerando com GPT Image 2…' : 'Carregando a foto…'}
          </span>
          {showAiGeneratingOverlay && (
          <span style={{
            color:'rgba(255,255,255,0.32)',
            fontSize:f.w*0.02,
            letterSpacing:'-0.011em',
          }}>GPT Image 2 · OpenAI · ~30s por slide</span>
          )}
        </div>
      )}

      {sandwichSkin && (() => {
        const hasHdr = !!(brand.cultureHeaderLeft || '').trim() || !!(brand.cultureHeaderYear || '').trim();
        const onPhoto = !!(slide.bgImage && imgReady && !imgErr);
        const hdrInks = cultureHeaderInks(onPhoto, bg);
        const barMuted = hdrInks.bar;
        return (
          <>
            {hasHdr && (
              <div data-vc-chrome="headerBar" style={{
                position:'absolute', top:f.h*0.028, left:f.w*0.05, right:f.w*0.16, zIndex:24,
                display:'flex', justifyContent:'space-between', alignItems:'center', gap:f.w*0.02,
              }}>
                <span style={{
                  fontSize:f.w*0.022, color:barMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), fontWeight:400, letterSpacing:'-0.011em',
                  maxWidth:'34%', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
                }}>{(brand.cultureHeaderLeft || '').trim()}</span>
                <span style={{
                  flex:1, textAlign:'center', fontSize:f.w*0.022, color:barMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF), fontWeight:600,
                  overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
                }}>{headerCenterText(brand, slide, hideInstaBadge)}</span>
                <span style={{ fontSize:f.w*0.022, color:barMuted, fontFamily:getTextFont(slide, 'headerBar', bodyFF) }}>
                  {(brand.cultureHeaderYear || '').trim()}{(brand.cultureHeaderYear || '').trim() ? ' //' : ''}
                </span>
              </div>
            )}
            {showCultureIdx && (
              <div data-vc-chrome="pageBadge" style={{
                position:'absolute', top:f.h*0.032, right:f.w*0.05, zIndex:26,
                background: hdrInks.badgeBg,
                color: hdrInks.badgeFg,
                padding:`${f.h*0.006}px ${f.w*0.022}px`, borderRadius:999,
                fontSize:f.w*0.026, fontWeight:600, fontFamily:getTextFont(slide, 'pageBadge', bodyFF), letterSpacing:'-0.02em',
              }}>{num}/{total}</div>
            )}
          </>
        );
      })()}

      {/* Handle badge */}
      {brand.showHandle && slide.showHandle && !hideInstaBadge && !(forExport && !String(brand.handle || '').trim()) && (
        <div {...mov('handleBadge', {
          ...vcHandleBadgeBoxPositionStyle(brand),
          display:'flex', alignItems:'center', gap:f.w*0.012,
          background:'rgba(255,255,255,0.08)',
          backdropFilter:'blur(12px)',
          padding:`${f.h*0.01}px ${f.w*0.022}px`,
          borderRadius:999,
          border:'1px solid rgba(255,255,255,0.12)',
        })}>
          <div style={{
            width:f.w*0.034, height:f.w*0.034, borderRadius:'50%',
            background:'conic-gradient(from 45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)',
            display:'flex', alignItems:'center', justifyContent:'center',
            flexShrink: 0,
          }}>
            <div style={{
              width:'76%', height:'76%', borderRadius:'50%',
              overflow:'hidden',
              background: brand.handleAvatar ? '#0a0a0a' : bg,
              display:'flex', alignItems:'center', justifyContent:'center',
            }}>
              {brand.handleAvatar ? (
                <img
                  src={brand.handleAvatar}
                  alt=""
                  draggable={false}
                  style={vcHandleAvatarImgStyle(brand)}
                />
              ) : (
                <VcHandleAvatarFallback f={f} bg={bg} forExport={forExport} />
              )}
            </div>
          </div>
          <span style={{ color:brand.titleColor, fontSize:f.w*0.022, fontWeight:600, fontFamily: getTextFont(slide, 'handleBadge', bodyFF), letterSpacing:'-0.01em' }}>
            {vcHandleLabel(brand)}
          </span>
        </div>
      )}

      {/* Main content */}
      {(() => {
        const inset = (slide.textInset ?? DEFAULT_SLIDE_TEXT_INSET);
        const padH = f.w * (0.04 + inset * 0.004);
        const padVTop = f.h * (0.09 + inset * 0.003);
        const padVBot = Math.max(
          f.h * (0.06 + inset * 0.003),
          footerChromeReservePx(brand, f),
        );
        // Foto de fundo do card inteiro; no sanduíche a foto fica numa faixa.
        const shadow = textShadowFor(slide, !!(slide.bgImage && imgReady && !imgErr && !sandwich));
        const textBgColor = slide.textBg
          ? `rgba(0,0,0,${(slide.textBgOpacity ?? 55) / 100 * 0.75})`
          : 'transparent';
        // Com o bloco deslocado, a moldura não pode recortar: quem limita passa
        // a ser a borda do card. Vale no editor e na exportação — senão o que
        // se vê ao arrastar não é o que sai no PNG.
        const textoDeslocado = ['text', 'title', 'subtitle']
          .some((key) => hasElementOffset(slide, key));
        // Com glass (textBg) ou arrasto: não clipar ascenders do título.
        // O card root já tem overflow:hidden para a foto.
        const textoSemClip = textoDeslocado || !!slide.textBg;
        const textBlockWidth = Number.isFinite(slide.textBlockWidth)
          ? Math.max(24, Math.min(92, slide.textBlockWidth))
          : null;
        return (
          // Letra de tamanho fixo: a moldura só mede. Bloco que passa da borda
          // do card sai cortado no editor e no arquivo, e a exportação avisa.
          // Arrastado pela pessoa, não mede: ela escolheu onde o texto fica.
          // Só no carrossel; a exportação dos decks antigos continua como era.
          <OverflowFlagZone zone="frame" active={!presentationMode && !textoDeslocado} style={{
            position:'absolute', inset:0,
            padding:`${padVTop}px ${padH}px ${padVBot}px`,
            display:'flex', flexDirection:'column',
            justifyContent:L.jc, alignItems:L.ai,
            textAlign:slide.align,
            overflow: textoSemClip ? 'visible' : 'hidden',
            // A moldura cobre o card inteiro (inset:0). Deixá-la clicável
            // engolia o clique da zona da foto — só o bloco de texto por dentro
            // é que recebe ponteiro.
            pointerEvents: 'none',
            ...VC_TEXT_ZONE_STYLE,
          }}>
            <div
              ref={textBlockRef}
              data-vc-text-block="main"
              {...mov('text', {
              pointerEvents: movableElements ? 'auto' : 'none',
              background:'transparent',
              padding: 0,
              position: 'relative',
              display:'inline-flex', flexDirection:'column',
              width: textBlockWidth == null ? undefined : `${textBlockWidth}%`,
              alignItems:
                slide.align==='center'  ? 'center'   :
                slide.align==='right'   ? 'flex-end' :
                slide.align==='justify' ? 'stretch'  :
                                          'flex-start',
              gap: f.h*0.018,
              maxWidth: textBlockWidth == null ? '92%' : '100%',
            })}
              {...(selectedElement === 'text' && !forExport ? {
                title: 'Arraste a alça da direita para aumentar a área do texto',
              } : {})}
            >
              {/* Star ornament (8-pontas) — usado em presets como Case Study Neon.
                  Centrado independente do align do título. */}
              {brand.showStarOrnament && (
                <svg
                  viewBox="0 0 24 24"
                  width={f.w*0.045}
                  height={f.w*0.045}
                  style={{ alignSelf:'center', flexShrink:0 }}
                  aria-hidden
                >
                  <g fill={brand.accent || displayTitleInk}>
                    <polygon points="12,1 13,11 23,12 13,13 12,23 11,13 1,12 11,11"/>
                    <g transform="rotate(45 12 12)">
                      <polygon points="12,3 13,11 21,12 13,13 12,21 11,13 3,12 11,11"/>
                    </g>
                  </g>
                </svg>
              )}
              {/* Eyebrow — texto MAIÚSCULAS pequeno acima do título.
                  Usado em refs editoriais (NBA, NMLSS, Cadore). */}
              {slide.eyebrowText && (
                <span {...mov('eyebrow', {
                  fontSize: f.w*0.024,
                  fontFamily: getTextFont(slide, 'eyebrow', bodyFF),
                  fontWeight: 600,
                  color: displayBodyInk,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  lineHeight: 1.3,
                  margin: 0,
                  alignSelf: brand.showStarOrnament ? 'center' : 'auto',
                  textShadow: shadow,
                  display: 'inline-block',
                  cursor: movableElements ? 'grab' : undefined,
                  pointerEvents: movableElements ? 'auto' : 'none',
                })}>{slide.eyebrowText}</span>
              )}
              <InlineEditableText as="h1" value={slide.title} onCommit={(text) => commitInlineText('title', text)} elementProps={mov('title', {
                color: displayTitleInk, fontFamily: titleFF,
                fontSize:f.w*0.084*(presentationTitleSizePercent(slide)/100),
                lineHeight:presentationTitleLeadingPercent(slide)/100,
                position: 'relative',
                // Preferir padding (html2canvas respeita) em vez de só `top`.
                paddingTop: vcTitleOvershootShift(
                  f.w*0.084*(presentationTitleSizePercent(slide)/100),
                  presentationTitleLeadingPercent(slide),
                ),
                boxSizing: 'content-box',
                ...(textBlockWidth == null ? {} : {
                  width: '100%', maxWidth: '100%', overflowWrap: 'break-word',
                }),
                // Item 24 (09/12): com vidro, o título também fica sobre ele,
                // com a mesma folga do subtítulo.
                ...(slide.textBg ? {
                  ...vcTextGlassSurfaceStyle(slide, f),
                  paddingTop: vcTitleOvershootShift(
                    f.w*0.084*(presentationTitleSizePercent(slide)/100),
                    presentationTitleLeadingPercent(slide),
                  ) + f.h*0.018,
                  paddingBottom: f.h*0.018, paddingLeft: f.w*0.026, paddingRight: f.w*0.026,
                  boxSizing: 'border-box', maxWidth: '100%',
                } : {}),
                fontWeight:slide.titleWeight ?? 800,
                // tracking em centi-em: default -3 (-0.03em). User pode ir de -10 a +30 → -0.13em a +0.27em
                letterSpacing:`${(-3 + (slide.titleTracking ?? 0)) / 100}em`,
                margin:0,
                textTransform:
                  slide.titleCase === 'upper' ? 'uppercase' :
                  slide.titleCase === 'lower' ? 'lowercase' :
                  isBebas ? 'uppercase' : 'none',
                textShadow: shadow,
              })}>{cultureRichText ? (
                <CultureInlineRich
                  text={slide.title || ''}
                  destaqueSpans={slide.destaqueSpans?.title}
                  baseColor={displayTitleInk}
                  accentColor={cultureAccentCol}
                  fontFamily={titleFF}
                  fontSize={f.w*0.084*(presentationTitleSizePercent(slide)/100)}
                  lineHeight={presentationTitleLeadingPercent(slide)/100}
                  fontWeight={slide.titleWeight ?? 800}
                  letterSpacing={`${(-3 + (slide.titleTracking ?? 0)) / 100}em`}
                />
              ) : textoComDestaque(slide.title, slide.destaqueSpans?.title, cultureAccentCol)}</InlineEditableText>
              {/* Subtítulo — preset controla via brand.subtitleVisible/Weight/Case
                  (presets editoriais como Sports/NMLSS escondem subtítulo pra
                  não competir com eyebrow+título). */}
              {slide.subtitle && brand.subtitleVisible !== false && (
                cultureRichText ? (
                  <InlineEditableText as="div" value={slide.subtitle} onCommit={(text) => commitInlineText('subtitle', text)} elementProps={mov('subtitle', {
                    margin:0,
                    maxWidth:'100%',
                    letterSpacing:`${(-1 + (slide.subTracking ?? 0)) / 100}em`,
                    textShadow: shadow,
                    textTransform: subtitleTextTransform(brand),
                    fontStyle: brand.subtitleItalic ? 'italic' : 'normal',
                    ...vcTextGlassSurfaceStyle(slide, f),
                    padding: slide.textBg ? `${f.h*0.018}px ${f.w*0.026}px` : 0,
                    width: 'fit-content',
                  })}>
                    <CultureRichParagraphs
                      text={slide.subtitle}
                      destaqueSpans={slide.destaqueSpans?.subtitle}
                      ink={displaySubtitleInk}
                      accentColor={cultureAccentCol}
                      fontFamily={subtitleFF}
                      fontSize={f.w*0.028*((slide.subSize ?? 100)/100)}
                      lineHeight={(slide.subLeading ?? 150)/100}
                      fontWeight={brand.subtitleWeight ?? 400}
                      letterSpacing={`${(-1 + (slide.subTracking ?? 0)) / 100}em`}
                      paraGap={f.h*0.010}
                    />
                  </InlineEditableText>
                ) : (
                <InlineEditableText as="p" value={slide.subtitle} onCommit={(text) => commitInlineText('subtitle', text)} elementProps={mov('subtitle', {
                  color: displaySubtitleInk, fontFamily: subtitleFF,
                  fontSize:f.w*0.028*((slide.subSize ?? 100)/100),
                  lineHeight:(slide.subLeading ?? 150)/100,
                  fontWeight: brand.subtitleWeight ?? 400,
                  margin:0,
                  letterSpacing:`${(-1 + (slide.subTracking ?? 0)) / 100}em`,
                  textShadow: shadow,
                  textTransform: subtitleTextTransform(brand),
                  fontStyle: brand.subtitleItalic ? 'italic' : 'normal',
                  ...vcTextGlassSurfaceStyle(slide, f),
                  padding: slide.textBg ? `${f.h*0.018}px ${f.w*0.026}px` : 0,
                  borderRadius: slide.textBg ? f.w*0.025 : 0,
                  width: 'fit-content', maxWidth: '100%',
                })}>{(() => {
                  // A hierarquia é só visual: a edição inline recebe sempre o
                  // subtítulo original, inclusive quebras e espaços digitados.
                  // Destaques manuais continuam com prioridade sobre o automático.
                  const parts = slide.procedureLabelEmphasis !== true || slide.destaqueSpans?.subtitle?.length
                    ? null
                    : splitLeadingUppercaseLabel(slide.subtitle);
                  if (!parts) return textoComDestaque(slide.subtitle, slide.destaqueSpans?.subtitle, cultureAccentCol, 700);
                  const hasTitle = !!String(slide.title || '').trim();
                  return (
                    <>
                      <span data-vc-subtitle-label style={{
                        display: 'block',
                        fontFamily: hasTitle ? subtitleFF : titleFF,
                        fontSize: hasTitle ? '1.28em' : '1.7em',
                        fontWeight: hasTitle ? 600 : 400,
                        lineHeight: hasTitle ? 1.15 : 1.05,
                        letterSpacing: hasTitle ? '0.06em' : '-0.025em',
                        textTransform: 'none',
                      }}>{textoComDestaque(parts.label, null, cultureAccentCol, 700)}</span>
                      {parts.support && (
                        <span data-vc-subtitle-support style={{
                          display: 'block',
                          marginTop: f.h * 0.009,
                          fontFamily: subtitleFF,
                          fontSize: '1em',
                          fontWeight: 400,
                          lineHeight: 1.35,
                          letterSpacing: '0.005em',
                          textTransform: 'none',
                          opacity: 0.86,
                        }}>{textoComDestaque(parts.support, null, cultureAccentCol, 700)}</span>
                      )}
                    </>
                  );
                })()}</InlineEditableText>
              ))}
              {presentationMode && bodyAfterCulture && (
                <InlineEditableText
                  as="p"
                  value={bodyAfterCulture}
                  onCommit={(text) => commitInlineText('bodyAfterImage', text)}
                  elementProps={mov('bodyAfterImage', {
                    color: displayBodyInk,
                    fontFamily: bodyAfterFF,
                    fontSize: f.w * 0.018 * (bodyAfterSizePercent(slide, brand) / 100),
                    lineHeight: bodyAfterLeading(slide, brand, 1.35),
                    fontWeight: bodyAfterWeight(slide, brand, 500),
                    margin: 0,
                    letterSpacing: bodyAfterLetterSpacing(
                      slide,
                      brand,
                      `${(-0.4 + (slide.subTracking ?? 0)) / 100}em`,
                    ),
                    opacity: 0.82,
                    textShadow: shadow,
                    maxWidth: '100%',
                    overflowWrap: 'break-word',
                  })}
                >
                  {textoComDestaque(
                    bodyAfterCulture,
                    slide.destaqueSpans?.bodyAfterImage,
                    cultureAccentCol,
                    700,
                  )}
                </InlineEditableText>
              )}
              {/* After-title text (Bold Promo Pink REF 4): linha curta abaixo
                  do título. Suporta strikethroughText pra preço antigo riscado:
                  "DE R$99" riscado + "POR R$0,00 (100% GRATUITO)" intacto. */}
              {slide.afterTitleText && (
                <div {...mov('offer', {
                  color: displayTitleInk, fontFamily: getTextFont(slide, 'offer', effectiveTitleFontFamily(brand)),
                  fontSize: f.w*0.034,
                  fontWeight: slide.titleWeight ?? 800,
                  letterSpacing: `${(-3 + (slide.titleTracking ?? 0)) / 100}em`,
                  margin: 0,
                  textTransform: slide.titleCase === 'upper' ? 'uppercase' : 'none',
                  textShadow: shadow,
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: f.w*0.014,
                  alignItems: 'baseline',
                })}>
                  {slide.strikethroughText && (
                    <InlineEditableText as="span" value={slide.strikethroughText} onCommit={(text) => commitInlineText('strikethroughText', text)} elementProps={{ style: {
                      textDecoration: 'line-through',
                      textDecorationColor: brand.accent || '#dc2626',
                      textDecorationThickness: f.w*0.004,
                      opacity: 0.85,
                    } }}>{slide.strikethroughText}</InlineEditableText>
                  )}
                  <InlineEditableText as="span" value={slide.afterTitleText} onCommit={(text) => commitInlineText('afterTitleText', text)}>
                    {slide.afterTitleText}
                  </InlineEditableText>
                </div>
              )}
            </div>
          </OverflowFlagZone>
        );
      })()}


      {/* Footer pill com seta — usado em presets como Case Study Neon
          (CTA verde-neon) e Reflexivo Cream (handle pill). Texto + seta
          circular contrastante. Cor de fundo = brand.accent. */}
      {brandFooterChrome}

      {/* Logo da marca — renderiza em qualquer canto, baseado no brand.logoPosition */}
      {brand.logo && (() => {
        // Se o handle está no topo, evita conflito com a logo (desloca pra mais longe)
        const handleAtTop = brand.showHandle;
        const pos = visibleLogoPosition(brand, slide);
        const margin = f.w * 0.045;
        const sizePx = logoRenderPx(fmt, f.w, brand.logoSize ?? LOGO_SIZE_DEFAULT);
        const topOffset = handleAtTop && pos.startsWith('t') && pos.endsWith('r') ? margin + f.h * 0.05 : margin;
        return (
          <BrandLogoLayer
            src={brand.logo}
            fallbackSrc={logoFallback}
            tone={slide.logoTone}
            surface={slideCardBg}
            sizePx={sizePx}
            opacity={(brand.logoOpacity ?? 90) / 100}
            pos={pos}
            margin={margin}
            topOffset={topOffset}
            zIndex={23}
            movable={!!movableElements}
            elementProps={mov('logo', {})}
          />
        );
      })()}
    </div>
  );
  }

  const surfaceQuick = (sandwich || cultureStatFlat) ? cultureResolveSurface(slide, num) : null;
  const lightCultureOuter = resolveSlideBrandBg(brand, slideIdx, slide) || '#fafafc';
  const outerBg = surfaceQuick
    ? (surfaceQuick === 'dark' ? cultureDarkBackdropFromBrand(brand.bg) : surfaceQuick === 'accent' ? (brand.accent || '#000000') : lightCultureOuter)
    : (fmtSurface || bg);

  const showSwipe = slide.showSwipeCue !== false
    && brand.showSwipeCue !== false
    && total > 1
    && slideIdx < total - 1
    && getComposition(slide.composition)?.showSwipeCue !== false;
  const showEdgePeek = !!(slide.edgePeek || getComposition(slide.composition)?.edgePeek);

  // `zoom` mantém logos/PNG nítidos na miniatura; no iPhone/iPad e no Firefox o
  // card usa `transform` (ver `src/utils/preview-scale.js`).
  const previewUsesZoom = currentPreviewScaleUsesZoom();

  return (
    <div
      ref={cardSurfaceRef}
      data-vc-card-surface={slide.id}
      data-vc-presentation={presentationMode ? 'true' : undefined}
      data-vc-framing-pending={slide.autoPhotoPending ? 'true' : undefined}
      onPointerDownCapture={onCreateText && !forExport ? (event) => {
        if (!event.ctrlKey || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        // Finaliza a edição anterior antes de inserir outro elemento.
        if (document.activeElement?.isContentEditable) document.activeElement.blur();
        const rect = event.currentTarget.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        onCreateText({
          x: ((event.clientX - rect.left) / rect.width) * 100,
          y: ((event.clientY - rect.top) / rect.height) * 100,
        });
      } : undefined}
      onClickCapture={onCreateText && !forExport ? (event) => {
        if (event.ctrlKey) { event.preventDefault(); event.stopPropagation(); }
      } : undefined}
      onContextMenuCapture={onCreateText && !forExport ? (event) => {
        // No macOS, Control + clique também emite contextmenu.
        if (event.ctrlKey) { event.preventDefault(); event.stopPropagation(); }
      } : undefined}
      style={{
      width:f.w*scale, height:f.h*scale,
      position:'relative', overflow:'hidden',
      borderRadius: scale < 0.9 ? 10 : 0,
      flexShrink:0, background: outerBg,
      // QA livre-f2 ("cida de", "9/1 0"): o body da interface liga as variantes
      // cv11 e ss01 da Inter, e o texto do slide as herdava. Space Grotesk, Inter
      // e IBM Plex trocam o "a" e o "1" por glifos de outra largura; o
      // html2canvas mede a letra com a variante e desenha o glifo padrão, o que
      // abria um vão depois de cada "a" no arquivo. O slide usa os glifos padrão,
      // os mesmos na tela e no arquivo.
      fontFeatureSettings: 'normal',
    }}>
      <div style={previewUsesZoom ? {
        zoom: scale,
        width: f.w,
        height: f.h,
        position: 'relative',
      } : {
        transform: `scale(${scale})`,
        transformOrigin: 'top left',
        width: f.w,
        height: f.h,
        position: 'relative',
      }}>
        {inner}
        {showEdgePeek && (
          <div
            aria-hidden
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              width: f.w * 0.028,
              height: '100%',
              background: 'linear-gradient(90deg, transparent, rgba(0,0,0,0.18))',
              pointerEvents: 'none',
              zIndex: 40,
            }}
          />
        )}
        {showSwipe && (
          <div
            aria-hidden
            style={{
              position: 'absolute',
              right: f.w * 0.028,
              top: '50%',
              transform: 'translateY(-50%)',
              width: f.w * 0.055,
              height: f.w * 0.055,
              borderRadius: '50%',
              background: 'rgba(0,0,0,0.35)',
              color: '#F2EDE4',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
              zIndex: 41,
              backdropFilter: 'blur(4px)',
              WebkitBackdropFilter: 'blur(4px)',
            }}
          >
            {/* Seta desenhada (duas bordas), não um glifo: a fonte de UI não
                existe na exportação e o "→" caía em Times. */}
            <span style={{
              display: 'block', width: f.w * 0.014, height: f.w * 0.014,
              borderTop: `${Math.max(1, f.w * 0.0035)}px solid currentColor`,
              borderRight: `${Math.max(1, f.w * 0.0035)}px solid currentColor`,
              transform: 'translateX(-18%) rotate(45deg)',
            }}/>
          </div>
        )}
      </div>
      {subtitleNudgeBox && !textNudgeBox ? (
        <div
          data-vc-subtitle-width
          style={{ position: 'absolute', left: subtitleNudgeBox.left, top: subtitleNudgeBox.top, zIndex: 50, display: 'flex', flexDirection: 'row', gap: 4 }}
        >
          {[
            { delta: -8, label: 'Estreitar a caixa do apoio', Icon: Minus },
            { delta: 8, label: 'Alargar a caixa do apoio', Icon: Plus },
          ].map(({ delta, label, Icon }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              data-touch-compact=""
              onPointerDown={(ev) => { ev.stopPropagation(); }}
              onClick={(ev) => { ev.stopPropagation(); ev.preventDefault(); nudgeSubtitleZone(delta); }}
              style={{ width: 26, height: 26, padding: 0, borderRadius: 999, border: '1px solid #000', background: '#fff', color: '#000',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 1px 4px rgba(0,0,0,0.28)' }}
            >
              <Icon size={14} strokeWidth={2.4} aria-hidden />
            </button>
          ))}
        </div>
      ) : null}
      {!forExport && showTextResize && movableElements && textNudgeBox ? (
        <div
          style={{
            position: 'absolute',
            left: textNudgeBox.left,
            top: textNudgeBox.top,
            zIndex: 50,
            display: 'flex',
            flexDirection: 'row',
            gap: 4,
          }}
        >
          {[
            { delta: -8, label: 'Diminuir a caixa de texto', Icon: Minus },
            { delta: 8, label: 'Aumentar a caixa de texto', Icon: Plus },
          ].map(({ delta, label, Icon }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              data-touch-compact=""
              onPointerDown={(ev) => { ev.stopPropagation(); }}
              onClick={(ev) => {
                ev.stopPropagation();
                ev.preventDefault();
                nudgeTextWidth(delta);
              }}
              style={{
                width: 26,
                height: 26,
                padding: 0,
                borderRadius: 999,
                border: '1px solid #000',
                background: '#fff',
                color: '#000',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 1px 4px rgba(0,0,0,0.28)',
              }}
            >
              <Icon size={14} strokeWidth={2.4} aria-hidden />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
});

/** Posição absoluta da pílula @ no card — % do cartão (canto superior esquerdo do badge). */
function vcHandleBadgeBoxPositionStyle(brand) {
  const x = typeof brand?.handleBadgeX === 'number' ? Math.min(100, Math.max(0, brand.handleBadgeX)) : 5;
  const y = typeof brand?.handleBadgeY === 'number' ? Math.min(100, Math.max(0, brand.handleBadgeY)) : 4;
  return {
    position: 'absolute',
    left: `${x}%`,
    top: `${y}%`,
    zIndex: 22,
  };
}

/**
 * Badge do @ sem foto carregada. Era um anel vazio, que lido em miniatura
 * parece defeito de render; um emoji de foto diz "põe a tua aqui".
 * O emoji é convite do editor: no arquivo exportado o anel sai sem ele.
 */
const VC_HANDLE_AVATAR_EMOJI = '📷';

/** Texto do badge do @. Sem handle configurado mostra o placeholder, senão o
 *  badge saía como um anel solto sem nada ao lado. */
function vcHandleLabel(brand) {
  const h = String(brand?.handle || '').trim();
  if (!h) return PLACEHOLDER_HANDLE;
  return h.startsWith('@') ? h : `@${h}`;
}

function VcHandleAvatarFallback({ f, bg, forExport = false }) {
  return (
    <div style={{
      width: '100%', height: '100%', borderRadius: '50%', background: bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: f.w * 0.017, lineHeight: 1, userSelect: 'none',
    }}>
      {forExport ? null : <span aria-hidden>{VC_HANDLE_AVATAR_EMOJI}</span>}
    </div>
  );
}

/** Foto do @ no badge: posição, rotação completa e zoom dentro do círculo (object-fit + transform). */
function vcHandleAvatarImgStyle(brand) {
  const x = typeof brand?.handleAvatarPosX === 'number' ? Math.min(100, Math.max(0, brand.handleAvatarPosX)) : 50;
  const y = typeof brand?.handleAvatarPosY === 'number' ? Math.min(100, Math.max(0, brand.handleAvatarPosY)) : 50;
  const rotRaw = typeof brand?.handleAvatarRotate === 'number' ? brand.handleAvatarRotate : 0;
  const rot = ((rotRaw % 360) + 360) % 360;
  const zoomPct = typeof brand?.handleAvatarZoom === 'number' ? Math.min(220, Math.max(85, brand.handleAvatarZoom)) : 100;
  const sc = zoomPct / 100;
  return {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    objectPosition: `${x}% ${y}%`,
    display: 'block',
    transform: `rotate(${rot}deg) scale(${sc})`,
    transformOrigin: `${x}% ${y}%`,
  };
}

export {
  cultureDarkBackdropFromBrand,
  vcCustomBodyFace,
  effectiveBodyFontFamily,
  effectiveSubtitleFontFamily,
  presentationTypographyToken,
  presentationAutofitSoftFloor,
  socialReadingScaleFloor,
  presentationReadingScaleFloor,
  strictPresentationAutofit,
  presentationTitleSizePercent,
  presentationTitleLeadingPercent,
  bodyAfterSizePercent,
  bodyAfterLeading,
  bodyAfterWeight,
  bodyAfterLetterSpacing,
  vcPresentationEvidenceGlassStyle,
  LAYOUT_POS_LAB_ROWS,
  LAYOUTS,
  DEFAULT_LAYOUT,
  PHOTO_REGION_IDS,
  normalizePhotoRegion,
  VC_PHOTO_ZONE_HIT_LAYER_STYLE,
  normalizeSlideImgMode,
  slideStoredPresentationCssFilter,
  cultureResolveSurface,
  VC_TEXT_ZONE_STYLE,
  canvasClassicTitlePaddingXPx,
  canvasClassicSubtitlePaddingXPx,
  canvasClassicTextPaddingYPx,
  canvasCultureSandwichPaddingXPx,
  canvasCultureSandwichBottomPaddingXPx,
  ClassicCanvasInner,
  ClassicLegadoInsetPhotoColumn,
  SlideCardInner,
  vcHandleBadgeBoxPositionStyle,
  vcHandleAvatarImgStyle,
};
