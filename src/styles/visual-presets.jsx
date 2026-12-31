/**
 * 12 padrões visuais para carrosséis virais.
 *
 * REGRA: copiamos o LAYOUT das referências, nunca o texto — e isso vale também
 * para os comentários deste ficheiro. Nenhum preset pode conter nome de marca,
 * handle, frase de terceiro ou nome inventado de publicação: tudo isso vaza
 * para o carrossel do usuário. Use os tokens de `src/utils/preset-tokens.js`
 * (`{handle}`, `{marca}`, `{ano}`).
 *
 * REGRA DO TEXTO PROVISÓRIO: amostra de editoria, categoria, hashtag ou
 * chamada entra SEMPRE como `{exemplo:TEXTO}` — aparece na miniatura do
 * seletor e nunca no card. Um literal como "SUA EDITORIA" ou "TENDÊNCIAS" sai
 * impresso no carrossel de quem ainda não cadastrou marca e afirma uma
 * categoria que o Moont não classificou. Literal só para chamada funcional
 * que vale em qualquer conteúdo ("ARRASTA PRO LADO").
 * `tests/unit/visual-presets.test.js` reprova texto provisório literal.
 *
 * REGRA DE CONTRASTE: título, subtítulo e texto ≥ 4.5:1 contra o fundo; o
 * accent ≥ 3:1, porque é usado em traço de riscado e em palavras destacadas.
 * `tests/unit/visual-presets.test.js` reprova quem baixar disso.
 *
 * Cada preset define overrides de marca (cores, fontes, tipografia) e, opcionalmente,
 * `creativePreset` sugerido para alinhar pele + arco narrativo. O utilizador pode
 * mudar o pacote depois. Aplicação: merge no brand (+ creativePreset) antes da geração.
 *
 * Cada preset traz `previewSvg(size)` que renderiza uma mini-card 60×75
 * representando a "assinatura visual" do estilo (cores + tipografia + accent).
 */

import React from 'react';
import { clampTitleWeight } from '../utils/slide-design-system.js';
import { accentInkOnSurface } from '../utils/brand-visuals.js';
import { slideDefaultsForAllCards } from '../utils/custom-visual-presets.js';
import { STYLE_THUMBNAILS } from './style-thumbnails.generated.js';
import { SOCIAL_FAMILIES, SOCIAL_FAMILY_KEYS, LEGACY_SOCIAL_STYLE_FAMILY, socialCardLayout } from '../utils/social-families.js';

// Índices em TITLE_FONTS e BODY_FONTS (referência rápida — ver ViralCarrossel.jsx)
//
// TITLE_FONTS:
//   0 Outfit · 1 Inter Tight · 2 Inter · 3 Space Grotesk · 4 DM Sans
//   5 Manrope · 6 Sora · 7 Plus Jakarta · 8 Familjen · 9 Bricolage
//   10 Funnel · 11 Bebas Neue · 12 Anton · 13 Oswald · 14 Archivo Black
//   15 Big Shoulders · 16 Syne · 17 Unbounded · 18 Playfair · 19 Fraunces
//   20 Cormorant · 21 EB Garamond · 22 Spectral · 23 Yeseva · 24 Italiana
//   25 Caslon · 26 Instrument · 27 Major Mono
//
// BODY_FONTS:
//   0 Inter Tight · 1 Inter · 2 DM Sans · ...

/** Cartão base do preview — bg color + clip. Children desenham por cima. */
function PreviewCard({ bg, children, style, gradId = 'vcPreviewWash' }) {
  const instanceId = React.useId().replace(/:/g, '');
  const washId = `${gradId}-${instanceId}-dark`;
  const washLightId = `${gradId}-${instanceId}-light`;
  return (
    <svg
      viewBox="0 0 80 100"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      style={{ display: 'block', borderRadius: 8, overflow: 'hidden', ...style }}
    >
      <defs>
        <linearGradient id={washId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(0,0,0,0.05)" />
          <stop offset="55%" stopColor="rgba(0,0,0,0.15)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.55)" />
        </linearGradient>
        <linearGradient id={washLightId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.15)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.12)" />
        </linearGradient>
      </defs>
      <rect width="80" height="100" fill={bg} />
      {typeof children === 'function' ? children({ washId, washLightId }) : children}
    </svg>
  );
}

/**
 * Gerador único de preview a partir dos campos do preset.
 * Mini-card 4:5 com assinatura visual (header, badge, título, pill…).
 */
/**
 * Miniatura fotografada do renderer real (scripts/build-style-thumbnails.mjs).
 * Só para os estilos do catálogo: padrão personalizado tem cores próprias e
 * continua com o desenho vetorial.
 */
export function renderStyleThumbnail(preset, style = {}) {
  const src = preset && !preset.isCustom ? STYLE_THUMBNAILS[preset.id] : null;
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      draggable={false}
      data-style-thumb={preset.id}
      style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', ...style }}
    />
  );
}

export function renderPresetPreview(preset, svgStyle = {}) {
  const thumb = renderStyleThumbnail(preset, svgStyle);
  if (thumb) return thumb;
  if (preset?.socialFamily && SOCIAL_FAMILIES[preset.socialFamily] && preset.id === SOCIAL_FAMILIES[preset.socialFamily].presetId) {
    return renderSocialFamilyPreview(preset, svgStyle);
  }
  const b = preset.brand || {};
  const d = preset.slideDefaults || {};
  const gradId = `vcPrev-${preset.id || 'x'}`;

  const layout = d.layout || 'mc';
  const vPos = layout.charAt(0);
  const align = d.align || 'left';

  const noPhoto = preset.id === 'minimal_clean';
  const titleC = b.titleColor || '#fff';
  const subC = b.subtitleColor || titleC;
  const accent = b.accent || titleC;
  const isLightBg = (b.bg || '').match(/^#([fF][a-fA-F0-9]|[eE][a-fA-F0-9])/);
  const mutedC = noPhoto
    ? 'rgba(0,0,0,0.28)'
    : isLightBg
      ? 'rgba(0,0,0,0.40)'
      : 'rgba(255,255,255,0.55)';

  const hasHeader = !!(b.cultureHeaderLeft || b.cultureHeaderYear || b.cultureHeaderCenter);
  const hasBadge = !!b.showPageBadge;
  const hasStar = !!b.showStarOrnament;
  const hasEyebrow = !!d.eyebrowText;
  const subVisible = b.subtitleVisible !== false;
  const hasStrike = !!d.strikethroughText;
  const hasFooterPill = !!b.footerPillText;
  const hasFooterBar = !!(b.footerBarLeft || b.footerBarCenter || b.footerBarRight);

  const stackBaseY = vPos === 't' ? 16 : vPos === 'm' ? 38 : 58;
  const xAlign = align === 'center' ? 'center' : align === 'right' ? 'end' : 'start';
  const xLineX = (w) => (xAlign === 'center' ? 40 - w / 2 : xAlign === 'end' ? 74 - w : 6);
  const footerY = 88;

  let y = stackBaseY;

  return (
    <PreviewCard bg={b.bg || '#222'} style={svgStyle} gradId={gradId}>
      {({ washId, washLightId }) => (
        <>
      {!noPhoto && (
        <>
          <ellipse cx="40" cy="28" rx="22" ry="20" fill="rgba(255,255,255,0.06)" />
          <ellipse cx="40" cy="28" rx="14" ry="13" fill="rgba(0,0,0,0.18)" />
          <rect
            x="0"
            y="0"
            width="80"
            height="100"
            fill={isLightBg ? `url(#${washLightId})` : `url(#${washId})`}
          />
        </>
      )}

      {hasHeader && (
        <g opacity="0.85">
          {b.cultureHeaderLeft && <rect x="6" y="5" width="16" height="1.8" fill={mutedC} rx="0.6" />}
          {(b.cultureHeaderCenter || '').trim() && (
            <rect x="32" y="5" width="16" height="1.8" fill={mutedC} rx="0.6" />
          )}
          {b.cultureHeaderYear && (
            <rect x={hasBadge ? 54 : 58} y="5" width={hasBadge ? 10 : 16} height="1.8" fill={mutedC} rx="0.6" />
          )}
        </g>
      )}

      {hasBadge && (
        <g>
          <rect x="64" y="4" width="12" height="6.5" rx="3.25" fill="rgba(0,0,0,0.55)" />
          <text x="70" y="8.6" fontSize="3.2" fill="#fff" fontWeight="700" textAnchor="middle" fontFamily="system-ui,sans-serif">
            1/7
          </text>
        </g>
      )}

      {hasStar && (() => {
        const sx = 40;
        const sy = y + 2;
        y += 9;
        return (
          <g fill={accent} transform={`translate(${sx} ${sy})`}>
            <polygon points="0,-4 0.9,-0.6 4,0 0.9,0.6 0,4 -0.9,0.6 -4,0 -0.9,-0.6" />
            <g transform="rotate(45)">
              <polygon points="0,-3.4 0.8,-0.5 3.4,0 0.8,0.5 0,3.4 -0.8,0.5 -3.4,0 -0.8,-0.5" />
            </g>
          </g>
        );
      })()}

      {hasEyebrow && (() => {
        const w = 36;
        const x = hasStar || align === 'center' ? 40 - w / 2 : xLineX(w);
        const row = <rect key="eb" x={x} y={y} width={w} height={1.8} fill={subC} opacity="0.85" rx="0.5" />;
        y += 5;
        return row;
      })()}

      {(() => {
        const lines = [
          { w: align === 'center' ? 56 : 64, h: 5.2 },
          { w: align === 'center' ? 48 : 56, h: 5.2 },
          { w: align === 'center' ? 38 : 46, h: 5.2 },
        ];
        return lines.map((ln, i) => {
          const x = xLineX(ln.w);
          const rect = (
            <rect key={`t${i}`} x={x} y={y} width={ln.w} height={ln.h} fill={titleC} rx="1" />
          );
          y += ln.h + 1.6;
          return rect;
        });
      })()}

      {subVisible && (() => {
        y += 2;
        const w = align === 'center' ? 36 : 42;
        const x = xLineX(w);
        const r1 = <rect key="s1" x={x} y={y} width={w} height={2} fill={subC} opacity="0.65" rx="0.5" />;
        y += 3.2;
        const r2 = <rect key="s2" x={x} y={y} width={w - 8} height={2} fill={subC} opacity="0.55" rx="0.5" />;
        return [r1, r2];
      })()}

      {hasStrike && (() => {
        y += 4;
        const xStrike = xLineX(52);
        return (
          <g key="strike">
            <rect x={xStrike} y={y} width="14" height="3.5" fill={titleC} opacity="0.9" rx="0.6" />
            <line
              x1={xStrike - 0.5}
              y1={y + 1.75}
              x2={xStrike + 14.5}
              y2={y + 1.75}
              stroke={accent}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <rect x={xStrike + 17} y={y} width="30" height="3.5" fill={titleC} rx="0.6" />
          </g>
        );
      })()}

      {hasFooterPill && (
        <g>
          <rect
            x={b.footerPillArrow === false ? 22 : 16}
            y={footerY}
            width={b.footerPillArrow === false ? 36 : 48}
            height="6.5"
            rx="3.25"
            fill={b.footerPillBg || accent}
          />
          <rect
            x={b.footerPillArrow === false ? 28 : 22}
            y={footerY + 2}
            width={b.footerPillArrow === false ? 24 : 28}
            height="2.4"
            fill={b.footerPillFg || (b.footerPillBg ? '#fff' : '#0a0a0a')}
            rx="0.5"
          />
          {b.footerPillArrow !== false && (
            <circle cx={58} cy={footerY + 3.25} r="2.2" fill={b.footerPillFg || '#0a0a0a'} />
          )}
        </g>
      )}

      {hasFooterBar && (
        <g>
          {[8, 30, 52].map((x, i) => (
            <g key={`fb${i}`}>
              <rect x={x} y={footerY} width="16" height="1.6" fill={mutedC} rx="0.4" />
              <rect x={x} y={footerY + 2.8} width="14" height="1.6" fill={titleC} opacity="0.85" rx="0.4" />
            </g>
          ))}
        </g>
      )}
        </>
      )}
    </PreviewCard>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// 12 PRESETS
// ───────────────────────────────────────────────────────────────────────────

// Atalhos pra os font-families mais usados — strings completas que
// brand.titleFont/bodyFont esperam (não índices!). Cada string bate
// com TITLE_FONTS[n].val / BODY_FONTS[n].val do ViralCarrossel.jsx.
const FF = {
  // Sans
  outfit:       '"Outfit", sans-serif',
  interTight:   '"Inter Tight", sans-serif',
  inter:        '"Inter", sans-serif',
  spaceGrotesk: '"Space Grotesk", sans-serif',
  dmSans:       '"DM Sans", sans-serif',
  // Display (impacto)
  bebas:        '"Bebas Neue", sans-serif',
  anton:        '"Anton", sans-serif',
  archivoBlack: '"Archivo Black", sans-serif',
  bigShoulders: '"Big Shoulders Display", sans-serif',
  // Serif
  playfair:     '"Playfair Display", serif',
  yeseva:       '"Yeseva One", serif',
  italiana:     '"Italiana", serif',
};

const LEGACY_SOCIAL_PRESETS = [
  // 1. Sports Editorial — foto de fundo + título rosa pastel bold, barra
  //    editorial de 3 colunas em maiúsculas e contador N/M no canto superior.
  {
    id: 'sports_editorial',
    label: 'Sports Editorial',
    desc: 'Fundo preto, título rosa claro em caixa alta, alinhado à esquerda',
    creativePreset: 'quick_erro_comum',
    brand: {
      bg: '#0a0a0a',
      titleColor: '#f7d8e0',  // ROSA PASTEL — assinatura do estilo (era branco)
      subtitleColor: '#ffffff',
      textColor: '#e8e8e8',
      accent: '#ff5736',
      titleFont: FF.archivoBlack,
      bodyFont: FF.interTight,
      textTitleWeight: 800,
      textTitleCase: 'upper',
      textTitleTracking: 1,
      textTitleLeading: 116,
      textSubLeading: 140,
      // Header bar 3 colunas — placeholder editorial
      cultureHeaderLeft: '{exemplo:DESTAQUE}',
      cultureHeaderCenter: '{marca}',
      cultureHeaderYear: '{ano}',
      // Badge "N/M" canto sup direito (pill cinza-escuro com blur)
      showPageBadge: true,
      // Subtítulo preservado — o padrão muda hierarquia sem apagar conteúdo
      subtitleVisible: true,
    },
    // Slide overrides — alinhamento esquerda + texto bottom-left forçados
    slideDefaults: {
      layout: 'bl',       // bottom-left
      align: 'left',      // texto alinhado à esquerda
    },
  },

  // 2. Case Study Neon — pill de CTA verde-neon, estrela de 8 pontas e foto
  //    de fundo. Serve prova social: resultado de um caso concreto.
  {
    id: 'case_study_neon',
    creativePreset: 'quick_decodificacao',
    label: 'Case Study Neon',
    desc: 'Fundo escuro, título branco em caixa alta e botão verde-neon',
    brand: {
      bg: '#0c0c10',
      titleColor: '#ffffff',
      subtitleColor: '#ffffff',
      textColor: '#e8e8e8',
      accent: '#c0ff32',  // verde-neon — assinatura
      titleFont: FF.bigShoulders,  // Big Shoulders Display — condensado bold
      bodyFont: FF.interTight,
      textTitleWeight: 800,
      textTitleCase: 'upper',
      textTitleTracking: 1,
      textTitleLeading: 118,
      textSubLeading: 145,
      // Header bar 3-col fininho no topo (placeholder editorial)
      cultureHeaderLeft: '{exemplo:ESTUDO DE CASO}',
      cultureHeaderCenter: '{marca}',
      cultureHeaderYear: '©{ano}',
      showPageBadge: true,
      // Star ornament 8-pontas centralizado acima do eyebrow
      showStarOrnament: true,
      // Pill do rodapé é CTA — não repete o rótulo que já está no header.
      footerPillText: '{exemplo:VEJA O CASO COMPLETO}',
      // Subtítulo preservado — pode ser editado ou ocultado manualmente
      subtitleVisible: true,
    },
    slideDefaults: {
      layout: 'bl',
      align: 'left',
      eyebrowText: 'O RESULTADO EM UMA LINHA',
    },
  },

  // 3. Mood Sépia — frase centralizada em creme sobre marrom quente, com pill
  //    de hashtag sem seta. Sem barra editorial nem contador: é um cartão de
  //    citação. Par cromático com o Reflexivo Serif, que usa cinza frio.
  {
    id: 'mood_sepia',
    creativePreset: 'quick_comportamento',
    label: 'Mood Sépia',
    desc: 'Fundo marrom escuro, título creme centralizado e etiqueta com hashtag',
    brand: {
      bg: '#1a1612',
      titleColor: '#fff5d1',  // CREAM mais claro (luminância alta)
      subtitleColor: '#fff5d1',
      textColor: '#d4c290',
      accent: '#fbbf24',
      titleFont: FF.archivoBlack,
      bodyFont: FF.interTight,
      textTitleWeight: 800,
      textTitleCase: 'upper',
      textTitleTracking: 1,
      textTitleLeading: 116,
      textSubLeading: 145,
      // SEM header bar (limpo, estilo quote/poema)
      cultureHeaderLeft: '',
      cultureHeaderCenter: '',
      cultureHeaderYear: '',
      showPageBadge: false,
      showStarOrnament: false,
      // Pill hashtag SEM seta (variante minimal)
      footerPillText: '{exemplo:#SUAHASHTAG}',
      footerPillBg: 'rgba(0,0,0,0.55)',
      footerPillFg: '#fff5d1',
      footerPillArrow: false,  // sem seta — visual mais compacto
      // Subtítulo preservado ao trocar de padrão
      subtitleVisible: true,
    },
    slideDefaults: {
      layout: 'bc',
      align: 'center',
    },
  },

  // 4. Bold Promo Pink — oferta com preço riscado.
  //
  //    O rosa era #ec4899: o título branco ficava em 3.53:1 e o traço vermelho
  //    do riscado em 1.37:1 — ou seja, o elemento que dá nome ao padrão era
  //    invisível. Rosa aprofundado para #be185d (branco sobe a 6.04) e o traço
  //    passou a âmbar, que contrasta com o fundo e se distingue do texto claro
  //    que ele cruza — vermelho sobre rosa nunca ia funcionar.
  {
    id: 'bold_promo_rosa',
    creativePreset: 'quick_erro_comum',
    label: 'Bold Promo Pink',
    desc: 'Fundo rosa forte, título branco em caixa alta e preço riscado em âmbar',
    brand: {
      bg: '#be185d',
      titleColor: '#ffffff',
      subtitleColor: '#ffe4ef',
      textColor: '#fce7f3',
      accent: '#fbbf24',  // âmbar — traço do riscado
      titleFont: FF.archivoBlack,
      bodyFont: FF.interTight,
      textTitleWeight: 800,
      textTitleCase: 'upper',
      textTitleTracking: 1,
      textTitleLeading: 116,
      textSubLeading: 140,
      // Header 3-col sutil (placeholder editorial @copyright)
      cultureHeaderLeft: '{handle}',
      cultureHeaderCenter: '{exemplo:SUA CATEGORIA}',
      cultureHeaderYear: '©{ano}',
      showPageBadge: false,  // promo não usa contador
      showStarOrnament: false,
      // Subtítulo preservado junto do strikethrough/after-title
      subtitleVisible: true,
    },
    slideDefaults: {
      layout: 'bl',
      align: 'left',
      // After-title text com strikethrough — assinatura visual da promo
      strikethroughText: 'DE R$00',
      afterTitleText: 'POR R$00 (SUA OFERTA)',
    },
  },

  // 5. Reflexivo Serif — título creme centralizado sobre cinza frio, com pill
  //    de handle no rodapé.
  //
  //    Era um clone do Mood Sépia: mesmo fundo #1a1612, mesmo accent #fbbf24,
  //    mesma Archivo Black, título quase da mesma cor. Duas entradas na grade
  //    para o mesmo cartão. Ficou com identidade própria — serifa alta em
  //    caixa normal sobre grafite frio, contra o display em maiúsculas sobre
  //    marrom quente do Mood Sépia.
  {
    id: 'reflexivo_cream',
    creativePreset: 'quick_decodificacao',
    label: 'Reflexivo Serif',
    desc: 'Fundo grafite, título creme com serifa, centralizado, e @ no rodapé',
    brand: {
      bg: '#16171c',
      titleColor: '#f0ead6',
      subtitleColor: '#f0ead6',
      textColor: '#bdb8a8',
      accent: '#c9a227',
      titleFont: FF.playfair,  // serifa alta — contraponto ao display do Sépia
      bodyFont: FF.inter,
      textTitleWeight: 700,
      textTitleCase: 'normal',
      textTitleTracking: 1,
      textTitleLeading: 112,
      textSubLeading: 145,
      // Header 2-col (centro vazio)
      cultureHeaderLeft: '{exemplo:SUA EDITORIA}',
      cultureHeaderCenter: '',  // vazio — só 2 colunas visíveis
      cultureHeaderYear: '{handle}',
      showPageBadge: true,
      // Footer pill cinza-escuro (não accent)
      footerPillText: '{handle}',
      footerPillBg: 'rgba(255,255,255,0.12)',  // cinza translúcido
      footerPillFg: '#f0ead6',
      // Subtítulo preservado junto da hierarquia editorial
      subtitleVisible: true,
    },
    slideDefaults: {
      layout: 'bc',  // bottom-center
      align: 'center',  // título centralizado
      // Vazio de propósito: o placeholder antigo agarrava-se ao bloco de texto
      // e não seleccionava sozinho. O utilizador preenche em Cards → apoio.
      eyebrowText: '',
    },
  },

  // 6. Tabloid Keywords — display branco sobre preto com accent verde-menta.
  //    O usuário marca palavras com "Destaque" para elas saírem na cor accent,
  //    como manchete de plantão.
  {
    id: 'tabloid_keywords',
    creativePreset: 'quick_tendencia',
    label: 'Tabloid Keywords',
    desc: 'Fundo preto, título branco e palavras-chave em verde-menta, marcadas com Destaque',
    brand: {
      bg: '#0a0a0a',
      titleColor: '#ffffff',
      subtitleColor: '#ffffff',
      textColor: '#e8e8e8',
      accent: '#34d399',  // verde-menta pras palavras destacadas
      titleFont: FF.anton,
      bodyFont: FF.interTight,
      textTitleWeight: 800,
      textTitleCase: 'upper',
      textTitleTracking: 1,
      textTitleLeading: 124,
      textSubLeading: 140,
      cultureHeaderLeft: '{marca}',
      cultureHeaderCenter: '{exemplo:SUA EDITORIA}',
      cultureHeaderYear: '',
      showPageBadge: true,
      showStarOrnament: false,
      // Pill verde-menta no rodapé
      footerPillText: '{exemplo:#SUAHASHTAG}',
      footerPillBg: '#34d399',
      footerPillFg: '#0a0a0a',
      footerPillArrow: false,
      // Subtítulo pequeno em peso médio acima do pill (estilo legenda noticiário)
      subtitleVisible: true,
      subtitleWeight: 500,
    },
    slideDefaults: {
      layout: 'bl',
      align: 'left',
    },
  },

  // 7. Editorial Magazine — serifa elegante centrada no TOPO da foto, não no
  //    rodapé, como capa de lookbook.
  {
    id: 'editorial_magazine',
    creativePreset: 'tendencia_cultura',
    label: 'Editorial Magazine',
    desc: 'Fundo azul-marinho, título branco com serifa, como capa de revista',
    brand: {
      bg: '#1e3a5f',
      titleColor: '#ffffff',
      subtitleColor: '#ffffff',
      textColor: '#e8e8e8',
      // Era #dc2626: 2.38:1 contra o azul-marinho, ou seja, palavra destacada
      // ficava menos legível que o texto normal. Ouro resolve e combina melhor
      // com o marinho da capa.
      accent: '#fbbf24',
      titleFont: FF.playfair,  // serif elegante
      bodyFont: FF.dmSans,
      textTitleWeight: 700,
      textTitleCase: 'normal',  // Title Case (não maiúsculas)
      textTitleTracking: 1,
      textTitleLeading: 112,
      textSubLeading: 145,
      cultureHeaderLeft: '',
      cultureHeaderCenter: '',
      cultureHeaderYear: '',
      showPageBadge: false,
      showStarOrnament: false,
      // Subtítulo MAIÚSCULAS pequeno bold — estilo capa de revista
      subtitleVisible: true,
      subtitleWeight: 600,
      subtitleCase: 'upper',
    },
    slideDefaults: {
      layout: 'tc',  // top-center — título no TOPO da foto
      align: 'center',
    },
  },

  // 8. Luxury Hybrid — display branco sobre marrom premium com accent dourado.
  //    Sem mistura tipográfica: o luxo vem da paleta, não de duas fontes.
  {
    id: 'luxury_hybrid',
    creativePreset: 'quick_decodificacao',
    label: 'Luxury Hybrid',
    desc: 'Fundo marrom, título branco em caixa alta e detalhes dourados',
    brand: {
      bg: '#3e2418',
      titleColor: '#ffffff',
      subtitleColor: '#f5e8d0',
      textColor: '#d4c19a',
      accent: '#d4af37',  // dourado luxury
      titleFont: FF.archivoBlack,
      bodyFont: FF.interTight,
      textTitleWeight: 800,
      textTitleCase: 'upper',
      textTitleTracking: 1,
      textTitleLeading: 116,
      textSubLeading: 145,
      cultureHeaderLeft: '{exemplo:TENDÊNCIAS}',
      cultureHeaderCenter: '{marca}',
      cultureHeaderYear: '{ano}',
      showPageBadge: true,
      showStarOrnament: false,
      // Subtítulo em italic dourado claro — descrição editorial fashion
      subtitleVisible: true,
      subtitleWeight: 500,
      subtitleItalic: true,
    },
    slideDefaults: {
      layout: 'tl',  // top-left — título alto na foto
      align: 'left',
    },
  },

  // 9. Viral Hype Dark — preto e vermelho de alta tensão, com pill branco
  //    "ARRASTA PRO LADO" convidando ao swipe.
  {
    id: 'viral_hype_dark',
    creativePreset: 'quick_erro_comum',
    label: 'Viral Hype Dark',
    desc: 'Fundo preto, título branco, detalhes vermelhos e a chamada "ARRASTA PRO LADO →"',
    brand: {
      bg: '#0a0a0a',
      titleColor: '#ffffff',
      subtitleColor: '#ffffff',
      textColor: '#e8e8e8',
      accent: '#ef4444',  // vermelho fogo
      titleFont: FF.archivoBlack,
      bodyFont: FF.interTight,
      textTitleWeight: 800,
      textTitleCase: 'upper',
      textTitleTracking: 1,
      textTitleLeading: 116,
      textSubLeading: 140,
      cultureHeaderLeft: '',
      cultureHeaderCenter: '',
      cultureHeaderYear: '',
      showPageBadge: true,
      // Pill "ARRASTA PRO LADO" com seta — assinatura do estilo
      footerPillText: 'ARRASTA PRO LADO',
      footerPillBg: 'rgba(255,255,255,0.95)',
      footerPillFg: '#0a0a0a',
      // Subtítulo preservado mesmo com título dominante e pill
      subtitleVisible: true,
    },
    slideDefaults: {
      layout: 'bl',
      align: 'left',
    },
  },

  // 10. Cinematic Hybrid — serifa vermelha em caixa normal, vibe noir. Uma
  //     fonte só para o título inteiro, sem mistura sans+serif.
  {
    id: 'cinematic_hybrid',
    creativePreset: 'tendencia_cultura',
    label: 'Cinematic Hybrid',
    desc: 'Fundo azul-noite, título vermelho com serifa, clima de cinema',
    brand: {
      bg: '#0c1018',
      // #dc2626 dava 3.94:1 numa serifa de traço fino — passava raspando no
      // mínimo de texto grande e sumia quando o título encolhia. #ef4444 sobe
      // para 5.06:1 sem perder o vermelho.
      titleColor: '#ef4444',
      subtitleColor: '#ffffff',
      textColor: '#cfcfcf',
      accent: '#ef4444',
      titleFont: FF.yeseva,  // Yeseva One — serif elegante cursive-like
      bodyFont: FF.inter,
      textTitleWeight: 400,  // serif natural
      textTitleCase: 'normal',  // Title Case
      textTitleTracking: 1,
      textTitleLeading: 112,
      textSubLeading: 145,
      cultureHeaderLeft: '',
      cultureHeaderCenter: '',
      cultureHeaderYear: '',
      showPageBadge: false,
      // Subtítulo italic branco — vibe legenda de filme
      subtitleVisible: true,
      subtitleItalic: true,
      subtitleWeight: 400,
    },
    slideDefaults: {
      layout: 'bl',
      align: 'left',
    },
  },

  // 11. Authority Black — display gigante e rodapé de ficha técnica em 3
  //     colunas ("rótulo|valor" em cada uma). Tom documentário.
  {
    id: 'authority_black',
    creativePreset: 'quick_erro_comum',
    label: 'Authority Black',
    desc: 'Fundo preto, título branco bem grande e rodapé em três colunas',
    brand: {
      bg: '#0a0a0a',
      titleColor: '#ffffff',
      subtitleColor: '#ffffff',
      textColor: '#e8e8e8',
      // Era #dc2626 (4.10:1). Âmbar sobe para 11.86:1 e ainda separa este
      // padrão do Viral Hype Dark, que também é display branco sobre preto —
      // com o mesmo vermelho os dois viravam o mesmo cartão na grade.
      accent: '#fbbf24',
      titleFont: FF.archivoBlack,
      bodyFont: FF.interTight,
      textTitleWeight: 800,
      textTitleCase: 'upper',
      textTitleTracking: 1,
      textTitleLeading: 116,
      textSubLeading: 145,
      cultureHeaderLeft: '',
      cultureHeaderCenter: '{marca}',
      cultureHeaderYear: '',
      showPageBadge: false,
      // Footer 3 colunas: "RÓTULO|VALOR" em cada uma
      footerBarLeft: 'Tema|{exemplo:Sua editoria}',
      footerBarCenter: 'Conteúdo por|{marca}',
      footerBarRight: 'Não esqueça|de salvar',
      // Subtítulo sutil branco regular abaixo do título grande
      subtitleVisible: true,
      subtitleWeight: 400,
    },
    slideDefaults: {
      layout: 'mc',  // mid-center pra dar espaço pro footer
      align: 'center',
    },
  },

  // 12. Minimal Clean — sem foto, fundo creme, tipografia centrada.
  //     Padrão "Apple"/Swiss modernism: contraste alto, hierarquia clara,
  //     muito whitespace. Bom contraste pra texto/quotes sem foto.
  {
    id: 'minimal_clean',
    creativePreset: 'livre',
    label: 'Minimal Clean',
    desc: 'Fundo creme, título preto centralizado, visual limpo',
    brand: {
      bg: '#fafaf6',
      titleColor: '#0a0a0a',
      subtitleColor: '#3a3a3a',
      textColor: '#5a5a5a',
      accent: '#1a1a1a',
      titleFont: FF.interTight,
      bodyFont: FF.interTight,
      textTitleWeight: 700,
      textTitleCase: 'normal',
      textTitleTracking: 1,
      textTitleLeading: 116,
      textSubLeading: 150,
      cultureHeaderLeft: '',
      cultureHeaderCenter: '',
      cultureHeaderYear: '',
      showPageBadge: false,
      showStarOrnament: false,
      // Subtítulo regular peso 400 — vibe Apple/Swiss minimal limpo
      subtitleVisible: true,
      subtitleWeight: 400,
    },
    slideDefaults: {
      layout: 'mc',  // mid-center
      align: 'center',
    },
  },

  // 13. Caso de Marca: foto como assunto, título na base em caixa normal com
  //     um trecho laranja e cabeçalho de 3 colunas (pedido do João, 28/12/2026).
  {
    id: 'caso_de_marca',
    label: 'Caso de Marca',
    desc: 'Fundo de foto inteira, título branco grande na base e um trecho em laranja',
    // Sem creativePreset: trocar o desenho não muda pacote nem narrativa.
    brand: {
      bg: '#0b0a10',
      titleColor: '#ffffff',
      subtitleColor: '#ffffff',
      textColor: '#e8e6ec',
      accent: '#ff5a1f',
      titleFont: FF.interTight,
      bodyFont: FF.interTight,
      textTitleWeight: 700,
      textTitleCase: 'normal',
      textTitleTracking: 0,
      textTitleLeading: 104,
      textSubLeading: 140,
      cultureHeaderLeft: '{marca}',
      cultureHeaderCenter: '{handle}',
      cultureHeaderYear: '{ano}',
      showPageBadge: false,
      showStarOrnament: false,
      footerPillText: '',
      subtitleVisible: true,
      subtitleWeight: 500,
    },
    slideDefaults: { layout: 'bl', align: 'left' },
  },
];

/**
 * Biblioteca de carrosséis v4: nove famílias com sequência própria
 * (src/utils/social-families.js). Cores e fontes abaixo são o ponto de
 * partida; a composição reconstrói a página com a identidade do usuário
 * quando ele mantém a marca própria.
 */
function socialFamilyPreset(key) {
  const f = SOCIAL_FAMILIES[key];
  const t = f.type;
  return {
    id: f.presetId,
    socialFamily: key,
    label: f.label,
    desc: f.intent,
    // Sem creativePreset: trocar de família não muda pacote nem narrativa.
    brand: {
      ...f.brand,
      titleFont: t.title,
      bodyFont: t.body,
      textTitleWeight: t.titleWeight,
      textTitleCase: t.titleCase,
      textTitleTracking: t.titleTracking,
      textTitleLeading: t.titleLeading,
      textSubLeading: 140,
      cultureHeaderLeft: '', cultureHeaderCenter: '', cultureHeaderYear: '',
      showPageBadge: false,
      showStarOrnament: false,
      subtitleVisible: true,
      subtitleWeight: t.bodyWeight,
      subtitleCase: 'normal',
      subtitleItalic: false,
    },
    slideDefaults: { layout: 'tl', align: 'left' },
  };
}

export const SOCIAL_FAMILY_PRESETS = SOCIAL_FAMILY_KEYS.map(socialFamilyPreset);

/**
 * Os 12 estilos de carrossel viral continuam no seletor, primeiro, e agora
 * compõem com a linguagem própria (social-viral-styles.js). As 9 famílias
 * editoriais da biblioteca v4 entram depois, como grupo próprio.
 */
export const VISUAL_PRESETS = [
  ...LEGACY_SOCIAL_PRESETS,
  ...SOCIAL_FAMILY_PRESETS.map((p) => ({ ...p, presetGroup: 'familias-editoriais' })),
];

/** Desenho de base do carrossel: nenhum card nasce sem composição (João, 28/12/2026). */
export const BASE_CAROUSEL_VISUAL_PRESET_ID = 'caso_de_marca';

/**
 * Card que sai no preset base sem ninguém ter escolhido estilo: cores e fontes
 * são da identidade, e o cabeçalho do preset entra só quando ela não tem
 * nenhum. Sem ele o card saía anônimo (João, 28/12/2026).
 */
export function withBaseCarouselHeader(brand) {
  const fields = ['cultureHeaderLeft', 'cultureHeaderCenter', 'cultureHeaderYear'];
  if (!brand || fields.some(key => String(brand[key] || '').trim())) return brand;
  const base = VISUAL_PRESETS.find(p => p.id === BASE_CAROUSEL_VISUAL_PRESET_ID).brand;
  return { ...brand, ...Object.fromEntries(fields.map(key => [key, base[key]])) };
}

/** Opção de geração: a identidade vem do projeto e o diretor compõe cada card. */
export const FREE_SOCIAL_VISUAL_PRESET = Object.freeze({
  id: 'social_free', productKind: 'carrossel', isFree: true,
  hidden: true, generationOnly: true,
  label: 'Livre: o Moont decide',
  desc: 'Cada card com a sua composição, seguindo a identidade do projeto.',
  brand: Object.freeze({}), slideDefaults: Object.freeze({}),
});

// O catálogo dos 21 estilos permanece igual, inclusive para o Criar rápido.
export const SOCIAL_VISUAL_PRESET_CATALOG = Object.freeze([...VISUAL_PRESETS, FREE_SOCIAL_VISUAL_PRESET]);
export const VISUAL_PRESET_BY_ID = Object.fromEntries(SOCIAL_VISUAL_PRESET_CATALOG.map(p => [p.id, p]));

/** Mini-card desenhado a partir da geometria real da capa da família. */
function renderSocialFamilyPreview(preset, svgStyle = {}) {
  const b = preset.brand || {};
  const L = socialCardLayout(preset.socialFamily, 'cover', { formato: 'carrossel', photo: true });
  const X = (v) => (v / 100) * 80; const Y = (v) => (v / 100) * 100;
  const T = L.title; const S = L.subtitle; const P = L.photo;
  const lines = [0.92, 0.7];
  const lh = Math.min(7, Y(T.h) / 3.2);
  const tx = L.align === 'center' ? (w) => X(T.x) + (X(T.w) - X(T.w) * w) / 2 : () => X(T.x);
  return (
    <PreviewCard bg={b.bg || '#222'} style={svgStyle} gradId={`vcFam-${preset.socialFamily}`}>
      {({ washId }) => (
        <>
          {P && <rect x={X(P.x)} y={Y(P.y)} width={X(P.w)} height={Y(P.h)} fill={L.onPhoto ? '#6b6258' : '#9a8f83'} opacity={L.onPhoto ? 1 : 0.55} />}
          {P && L.onPhoto && <rect x="0" y="40" width="80" height="60" fill={`url(#${washId})`} />}
          {L.chrome.filter((d) => d.t === 'block' || d.t === 'rule').map((d, i) => (
            <rect key={i} x={X(d.x)} y={Y(d.y)} width={Math.max(0.6, X(d.w))} height={Math.max(0.5, Y(d.h))}
              fill={d.color === 'accent' ? b.accent : d.color === 'ground' ? b.bg : b.titleColor} opacity={d.color === 'rule' ? 0.3 : 1} />
          ))}
          {L.chrome.filter((d) => d.t === 'circle' && d.opacity !== 0).map((d, i) => (
            <circle key={`c${i}`} cx={X(d.x + d.d / 2)} cy={Y(d.y) + X(d.d) / 2} r={X(d.d) / 2} fill={b.accent} />
          ))}
          {lines.map((w, i) => (
            <rect key={`t${i}`} x={tx(w)} y={Y(T.y + T.h) - lh * (lines.length - i) - 0.5} width={X(T.w) * w} height={lh * 0.72}
              fill={L.onPhoto ? '#ffffff' : b.titleColor} rx="0.4" />
          ))}
          {[0.8, 0.55].map((w, i) => (
            <rect key={`s${i}`} x={L.align === 'center' ? X(S.x) + (X(S.w) - X(S.w) * w) / 2 : X(S.x)} y={Y(S.y) + 1 + i * 3} width={X(S.w) * w} height="1.4"
              fill={L.onPhoto ? 'rgba(255,255,255,0.75)' : (b.textColor || b.subtitleColor)} rx="0.4" />
          ))}
        </>
      )}
    </PreviewCard>
  );
}

/**
 * Aplica overrides de marca de um preset visual. Retorna NOVO brand (não muta).
 * Campos não definidos no preset preservam valores atuais do brand.
 */
/**
 * Campos de "assinatura visual" do preset (ornamentos e microcopy).
 * Precisam ser LIMPOS antes de aplicar outro padrão: como cada preset define
 * só os que usa, um merge simples acumulava o header de um, o pill de outro e
 * a footer bar de um terceiro — o "Minimal Clean" acabava entulhado com os
 * ornamentos de todos os padrões visitados antes.
 */
export const PRESET_BRAND_SIGNATURE_KEYS = [
  'cultureHeaderLeft', 'cultureHeaderCenter', 'cultureHeaderYear',
  'footerPillText', 'footerPillBg', 'footerPillFg', 'footerPillArrow',
  'footerBarLeft', 'footerBarCenter', 'footerBarRight',
  'showPageBadge', 'showStarOrnament',
  // Estilo do subtítulo também é assinatura: sem isto o itálico do Cinematic e
  // o MAIÚSCULAS do Editorial sobreviviam ao trocar para o Minimal Clean.
  'subtitleVisible', 'subtitleWeight', 'subtitleCase', 'subtitleItalic',
  'subtitleFont',
  // Escala e ritmo também pertencem ao padrão. Sem limpar estes campos, sair
  // de uma apresentação mantinha tamanhos 16:9 nos carrosséis seguintes.
  'textTitleSize', 'textSubSize', 'textBodyAfterSize',
  'textTitleWeight', 'textTitleCase',
  'textTitleTracking', 'textSubTracking',
  'textTitleLeading', 'textSubLeading',
  // Tipografia de corpo existe nos padrões de apresentação. Deve sair
  // junto com eles para não contaminar um carrossel ou o próximo preset.
  'bodyWeight', 'textBodyTracking', 'textBodyLeading',
];

/** Mesma lógica, nos campos que vivem no slide. */
export const PRESET_SLIDE_SIGNATURE_KEYS = [
  'eyebrowText', 'strikethroughText', 'afterTitleText',
  'bodyTracking', 'bodyLeading', 'bodyWeight',
  'presentationGlass',
  'presentationTitleSizeByComposition',
  'presentationTitleLeadingByComposition',
  'presentationTypographyByComposition',
  'presentationAutofit',
];

function resolveVisualPreset(presetId, presets = VISUAL_PRESETS) {
  if (presets === VISUAL_PRESETS) return VISUAL_PRESET_BY_ID[presetId];
  return (presets || []).find((item) => item?.id === presetId) || VISUAL_PRESET_BY_ID[presetId];
}

/**
 * Identidade da marca (defeitos 09/12, itens 2 e 3): com "Cores da marca",
 * destaque, fontes e logo são da marca; o estilo traz geometria e tratamento
 * (fundo, tintas, escala, caixa, ornamentos).
 */
export const BRAND_FONT_KEYS = Object.freeze(['titleFont', 'subtitleFont', 'bodyFont', 'customTitleFont', 'customBodyFont']);
export const BRAND_IDENTITY_KEYS = Object.freeze(['accent', ...BRAND_FONT_KEYS, 'logoPosition', 'logoSize', 'logoOpacity']);

/** Tokens de um estilo sem os campos que pertencem à marca. */
export function withoutBrandIdentity(tokens = {}) {
  const next = { ...(tokens || {}) };
  for (const key of BRAND_IDENTITY_KEYS) delete next[key];
  return next;
}

/**
 * Devolve `styled` com a identidade de `identity`. As fontes andam juntas:
 * marca sem fonte de apoio própria deixa o apoio seguir a fonte do texto.
 */
export function keepBrandIdentity(styled, identity) {
  if (!styled || !identity) return styled;
  const next = { ...styled };
  // Mesmo matiz da marca, no tom que lê 4,5:1 sobre o fundo do estilo: o
  // destaque vira texto (palavra marcada no título e no apoio).
  if (identity.accent) {
    const readable = next.bg ? accentInkOnSurface(identity.accent, next.bg, 4.5) : identity.accent;
    next.accent = readable.toLowerCase() === String(identity.accent).toLowerCase() ? identity.accent : readable;
  }
  if (identity.titleFont || identity.bodyFont) {
    for (const key of BRAND_FONT_KEYS) {
      if (identity[key] != null && identity[key] !== '') next[key] = identity[key];
      else if (key.startsWith('custom')) next[key] = null;
      else delete next[key];
    }
  }
  for (const key of ['logoPosition', 'logoSize', 'logoOpacity']) {
    if (identity[key] != null) next[key] = identity[key];
  }
  if (next.textTitleWeight != null) next.textTitleWeight = clampTitleWeight(next.titleFont, next.textTitleWeight);
  return next;
}

export function applyVisualPreset(brand, presetId, presets = VISUAL_PRESETS, { keepBrandIdentity: keepIdentity = false } = {}) {
  const preset = resolveVisualPreset(presetId, presets);
  if (!preset) return brand;
  if (keepIdentity && preset.id !== 'social_free') {
    return keepBrandIdentity(applyVisualPreset(brand, presetId, presets), brand);
  }
  // Livre usa a identidade do projeto como entrada; não troca a assinatura
  // da marca pelos ornamentos de um estilo fixo.
  if (preset.id === 'social_free') return { ...brand, subtitleVisible: true, visualIdentityLocked: true };
  const limpo = { ...brand };
  for (const k of PRESET_BRAND_SIGNATURE_KEYS) delete limpo[k];
  const next = {
    ...limpo,
    ...preset.brand,
    // Um padrão muda a forma, nunca apaga conteúdo já escrito.
    subtitleVisible: true,
    visualIdentityLocked: true,
  };
  // Mesma regra anti-faux-bold dos pickers: fontes Google capadas a 700
  // não podem receber peso 800/900 vindo do preset.
  if (next.textTitleWeight != null) {
    next.textTitleWeight = clampTitleWeight(next.titleFont, next.textTitleWeight);
  }
  return next;
}

/**
 * Devolve overrides aplicáveis a CADA slide (layout, align, etc).
 * Presets visuais editoriais (Sports Editorial, etc) precisam forçar
 * alinhamento esquerda + layout bottom-left pro título ficar onde a ref mostra.
 *
 * Uso: `setSlides(slides.map(s => ({ ...s, ...getSlideOverrides(presetId) })))`
 */
export function getSlideOverridesForPreset(presetId, presets = VISUAL_PRESETS, { scope = 'all' } = {}) {
  const preset = resolveVisualPreset(presetId, presets);
  // Recorte da foto salvo num padrão personalizado só acompanha a aplicação
  // num card; em vários cards cada foto mantém o seu.
  const defaults = scope === 'card' ? (preset?.slideDefaults || {}) : slideDefaultsForAllCards(preset?.slideDefaults);
  // Zera a assinatura anterior antes de aplicar a nova: sem isto o eyebrow de
  // um preset e o preço riscado de outro sobreviviam ao troca-troca.
  const reset = {};
  for (const k of PRESET_SLIDE_SIGNATURE_KEYS) {
    if (!(k in defaults)) reset[k] = undefined;
  }
  return {
    // O preset escolhido passa a ser a fonte de verdade visual. Resíduos do
    // padrão anterior (cinza por card, Cultura, molduras e offsets) eram a
    // causa de previews que não correspondiam ao resultado aplicado.
    customBg: null,
    cultureTone: '',
    bgPattern: 'none',
    textBg: false,
    useCultureLayout: false,
    composition: '',
    canvas: null,
    elementOffsets: {},
    // Base tipográfica determinística antes dos defaults do preset. Garante
    // que trocar de produto/padrão não herde a escala do slide anterior.
    titleSize: preset?.brand?.textTitleSize ?? 100,
    subSize: preset?.brand?.textSubSize ?? 100,
    bodyAfterSize: preset?.brand?.textBodyAfterSize ?? 100,
    titleTracking: preset?.brand?.textTitleTracking ?? 0,
    subTracking: preset?.brand?.textSubTracking ?? 0,
    titleLeading: preset?.brand?.textTitleLeading ?? 105,
    subLeading: preset?.brand?.textSubLeading ?? 150,
    titleWeight: clampTitleWeight(
      preset?.brand?.titleFont,
      preset?.brand?.textTitleWeight ?? 700,
    ),
    titleCase: preset?.brand?.textTitleCase ?? 'normal',
    ...reset,
    ...defaults,
  };
}
