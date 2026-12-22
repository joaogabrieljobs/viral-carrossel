// CSS global do app — extraído do monólito (design system Figma, tokens, componentes base).
// ─── GLOBAL STYLES ────────────────────────────────────────────────────────────

export const GLOBAL_STYLE = `
  /* Moont Design System — midnight editorial + orbit blue + aurora. */

  :root {
    /* — MOONT Narrative Studio: Foundation Dark + Lunar Glass — */

    /* Orbit blue conduz ações; aurora distingue apresentações. */
    --accent-primary: #5b53e8;
    --accent-hover: #4d46d4;
    --accent-rgb: 91, 83, 232;
    --accent-gradient-start: #5b53e8;
    --accent-gradient-end: #9a94ff;
    --accent-blue: #86b6ff;
    --accent-violet: #9a94ff;
    --accent-amber: #ffc56f;
    --aurora: #d7ff5a;
    --aurora-hover: #c5ed45;
    --aurora-surface: rgba(215, 255, 90, 0.11);
    --aurora-surface-strong: rgba(215, 255, 90, 0.18);
    /* As cores do símbolo não mudam quando o produto ativo muda. */
    --moont-orbit: #5b53e8;
    --moont-aurora: var(--aurora);
    --moont-wordmark: #f3f0e7;

    /* Spec Narrative OS: bg light, mas mock é dark — interpolação:
       app fica DARK por default, surfaces com glass; texto on-dark.
       Tons charcoal/midnight em vez de preto puro. */
    --bg-primary: #090a0f;
    --bg-secondary: #11131b;
    --bg-tertiary: #181b25;

    /* Surfaces compat (mapeia tokens legacy do app pra equivalentes dark) */
    --bg-base: var(--bg-primary);
    --bg-parchment: var(--bg-secondary);
    --bg-pearl: var(--bg-secondary);
    --bg-sidebar: var(--bg-secondary);
    --bg-elevated: var(--bg-tertiary);
    --bg-card: var(--bg-tertiary);

    --bg-tile-1: #181b25;
    --bg-tile-2: #202432;
    --bg-tile-3: #151821;
    --bg-black: #000000;

    /* Glass system — multi-layer com blur. White/dark variants. */
    --bg-glass:        rgba(255, 255, 255, 0.06);
    --bg-glass-strong: rgba(255, 255, 255, 0.10);
    --bg-glass-deep:   rgba(255, 255, 255, 0.14);
    --bg-dark-glass:   rgba(10, 10, 10, 0.42);
    --glass-border:    rgba(255, 255, 255, 0.16);
    --glass-border-strong: rgba(255, 255, 255, 0.26);
    --glass-highlight: rgba(255, 255, 255, 0.22);

    /* Blur tokens */
    --blur-xs: 6px;
    --blur-sm: 12px;
    --blur-md: 18px;
    --blur-lg: 24px;
    --blur-xl: 40px;

    /* Borders — contrastes legíveis no dark (UI/UX Pro Max a11y) */
    --border: rgba(255, 255, 255, 0.18);
    --border-muted: rgba(255, 255, 255, 0.10);
    --hairline: rgba(255, 255, 255, 0.16);
    --divider-soft: rgba(255, 255, 255, 0.08);
    --border-on-dark: rgba(255, 255, 255, 0.18);

    /* Text on dark */
    --text-primary: #f3f0e7;
    --text-secondary: #bbb9c7;
    --text-muted: rgba(243, 240, 231, 0.70);
    --text-on-dark: #ffffff;
    --text-on-dark-muted: rgba(255, 255, 255, 0.72);
    --text-on-accent: #ffffff;
    /* Limite visível dos campos contra o Graphite (WCAG 1.4.11). */
    --control-border: #736d7a;

    /* Accent system (legacy aliases pra compat) */
    --accent: var(--accent-primary);
    --accent-focus: var(--accent-primary);
    --accent-secondary: var(--accent-violet);
    --accent-on-dark: #ffffff;
    --accent-surface:        rgba(var(--accent-rgb), 0.12);
    --accent-surface-strong: rgba(var(--accent-rgb), 0.22);
    --accent-magenta-surface: var(--accent-surface);
    --accent-glow: rgba(var(--accent-rgb), 0.34);

    --logo-mark-bg: var(--accent-surface);
    --logo-mark-fg: var(--accent-primary);

    --success: #1ea64a;
    --success-surface: rgba(30, 166, 74, 0.12);
    --success-border: rgba(30, 166, 74, 0.28);
    --success-text: #5fd47e;
    --danger: #ff3b30;
    --danger-text: #ff8d86;
    --warning: #ff9500;

    /* Typography — stack de sistema primeiro (WWDC: optical sizing + legibilidade) */
    /* Interface em Manrope; títulos em Bricolage Grotesque (ambas OFL, Google Fonts).
       --font-mono virou a fonte dos rótulos pequenos (era JetBrains em caixa alta);
       código e texto colado de verdade usam --font-code. */
    --font-ui: 'Manrope', -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', system-ui, sans-serif;
    --font-display: 'Bricolage Grotesque', 'Manrope', -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
    --font-mono: var(--font-ui);
    --font-code: 'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace;
    --font-serif: -apple-system, 'Inter', system-ui, serif;

    /* Motion Apple — response curta no press; settle suave no resto */
    --ease-out-press: cubic-bezier(0.2, 0.9, 0.3, 1);
    --ease-out-settle: cubic-bezier(0.22, 1, 0.36, 1);
    --motion-press: 100ms;
    --motion-settle: 280ms;

    /* Radius scale Narrative OS */
    --radius-xs: 8px;
    --radius-sm: 12px;
    --radius-md: 18px;
    --radius-lg: 24px;
    --radius-xl: 32px;
    --radius-pill: 9999px;

    /* Spacing scale (8pt + accents) */
    --space-2: 2px;
    --space-4: 4px;
    --space-6: 6px;
    --space-8: 8px;
    --space-12: 12px;
    --space-16: 16px;
    --space-20: 20px;
    --space-24: 24px;
    --space-32: 32px;
    --space-40: 40px;
    --space-48: 48px;

    /* Motion — cinematic */
    --ease-smooth: cubic-bezier(0.22, 1, 0.36, 1);
    --ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1);
    --motion-fast: 120ms;
    --motion-base: 180ms;
    --motion-slow: 280ms;
    --motion-cinematic: 420ms;

    /* Soft depth shadows */
    --shadow-sm: 0 4px 12px rgba(0, 0, 0, 0.22);
    --shadow-md: 0 8px 24px rgba(0, 0, 0, 0.28);
    --shadow-lg: 0 16px 40px rgba(0, 0, 0, 0.36);
    --shadow-xl: 0 24px 64px rgba(0, 0, 0, 0.48);

    /* Ambient colored glows */
    --shadow-orbit:  0 0 44px rgba(var(--accent-rgb), 0.26);
    --shadow-pink:   var(--shadow-orbit);
    --shadow-blue:   0 0 48px rgba(123, 167, 255, 0.18);
    --shadow-violet: 0 0 56px rgba(143, 125, 255, 0.18);

    /* Legacy compat (já usado em vários lugares) */
    --shadow-product: var(--shadow-lg);
    --shadow-card-rest:
      0 4px 12px rgba(0, 0, 0, 0.18),
      0 1px 2px rgba(0, 0, 0, 0.12);
    --shadow-card-hover:
      0 16px 40px rgba(0, 0, 0, 0.36),
      0 0 40px rgba(var(--accent-rgb), 0.12);
    --shadow-elevated:
      0 8px 32px rgba(0, 0, 0, 0.32),
      inset 0 1px 0 rgba(255, 255, 255, 0.10);

    /* Surface gradients — dark glass */
    --gradient-surface: linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%);
    --gradient-accent: linear-gradient(135deg, var(--accent-gradient-start) 0%, var(--accent-gradient-end) 100%);
    --gradient-bg: linear-gradient(180deg, #090a0f 0%, #11131b 100%);

    --safe-top:    env(safe-area-inset-top, 0px);
    --safe-bottom: env(safe-area-inset-bottom, 0px);
    --safe-left:   env(safe-area-inset-left, 0px);
    --safe-right:  env(safe-area-inset-right, 0px);
  }

  * { box-sizing: border-box; }

  body {
    /* Night canvas com órbita azul e uma aurora discreta. */
    background:
      radial-gradient(ellipse at top right, rgba(var(--accent-rgb), 0.12) 0%, transparent 50%),
      radial-gradient(ellipse at bottom left, rgba(215, 255, 90, 0.045) 0%, transparent 60%),
      var(--gradient-bg);
    background-attachment: fixed;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: 17px;
    line-height: 1.47;
    letter-spacing: 0;
    font-weight: 500;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    font-feature-settings: 'kern' 1;
    font-optical-sizing: auto;
    text-rendering: optimizeLegibility;
    overscroll-behavior-x: none;
    padding-top: env(safe-area-inset-top, 0);
    touch-action: manipulation;
  }

  /* Headlines — tracking negativo cresce com o tamanho (UI Typography WWDC) */
  h1, h2, h3, h4 {
    font-family: var(--font-display);
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1.15;
    color: var(--text-primary);
    font-optical-sizing: auto;
  }
  h1 { letter-spacing: -0.028em; line-height: 1.08; }
  h2 { letter-spacing: -0.024em; }

  ::-webkit-scrollbar { width: 8px; height: 8px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.24); border-radius: 99px; }
  ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.40); }

  /* Dentro do editor a superfície é escura: um thumb preto a 18% ficava
     invisível — o quadro rolava e ninguém via que dava para rolar. */
  .vc-editor-shell ::-webkit-scrollbar { width: 10px; height: 10px; }
  .vc-editor-shell ::-webkit-scrollbar-thumb {
    background: rgba(255,255,255,0.20);
    border: 2px solid transparent;
    background-clip: padding-box;
    border-radius: 99px;
  }
  .vc-editor-shell ::-webkit-scrollbar-thumb:hover {
    background: rgba(255,255,255,0.38);
    background-clip: padding-box;
  }
  .vc-editor-shell, .vc-editor-shell * { scrollbar-color: rgba(255,255,255,0.24) transparent; }

  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(8px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes accentGlow {
    0%, 100% { box-shadow: 0 0 0 0 rgba(var(--accent-rgb), 0.40); }
    50%      { box-shadow: 0 0 0 8px rgba(var(--accent-rgb), 0); }
  }
  @keyframes shimmer {
    0%   { background-position: -200% 0; }
    100% { background-position: 200% 0; }
  }
  /* — Utility classes premium — */
  .vc-glass {
    background: rgba(255, 255, 255, 0.72);
    backdrop-filter: blur(20px) saturate(180%);
    -webkit-backdrop-filter: blur(20px) saturate(180%);
    border: 1px solid rgba(255, 255, 255, 0.5);
    box-shadow: var(--shadow-card-rest);
  }
  .vc-glass-dark {
    background: rgba(20, 20, 22, 0.72);
    backdrop-filter: blur(20px) saturate(180%);
    -webkit-backdrop-filter: blur(20px) saturate(180%);
    border: 1px solid rgba(255, 255, 255, 0.08);
    color: #fff;
  }
  .vc-card-elevated {
    background:
      linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 100%);
    border: 1px solid var(--glass-border);
    border-radius: 18px;
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
    box-shadow:
      0 16px 48px rgba(0, 0, 0, 0.32),
      inset 0 1px 0 rgba(255, 255, 255, 0.08);
    transition:
      transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 0.28s cubic-bezier(0.22, 1, 0.36, 1),
      border-color 0.18s;
  }
  .vc-card-elevated:hover {
    transform: translateY(-4px);
    border-color: var(--glass-border-strong);
    box-shadow:
      0 24px 64px rgba(0, 0, 0, 0.42),
      0 0 40px rgba(var(--accent-rgb), 0.16),
      inset 0 1px 0 rgba(255, 255, 255, 0.12);
  }
  .vc-glass-card {
    background:
      linear-gradient(180deg, rgba(255, 255, 255, 0.10) 0%, rgba(255, 255, 255, 0.04) 100%);
    border: 1px solid var(--glass-border-strong);
    border-radius: 16px;
    backdrop-filter: blur(24px) saturate(180%);
    -webkit-backdrop-filter: blur(24px) saturate(180%);
    box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.24),
      inset 0 1px 0 rgba(255, 255, 255, 0.10);
  }
  .vc-shimmer {
    background: linear-gradient(
      90deg,
      rgba(0,0,0,0.04) 0%,
      rgba(0,0,0,0.08) 40%,
      rgba(0,0,0,0.04) 80%
    );
    background-size: 200% 100%;
    animation: shimmer 1.6s linear infinite;
  }
  @keyframes fadeIn {
    from { opacity: 0; }
    to   { opacity: 1; }
  }
  @keyframes slideUp {
    from { opacity: 0; transform: translateY(16px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes modalIn {
    from { opacity: 0; transform: scale(0.97) translateY(6px); }
    to   { opacity: 1; transform: scale(1) translateY(0); }
  }
  @keyframes drawerIn {
    from { transform: translateY(100%); }
    to   { transform: translateY(0); }
  }
  @keyframes pulse-glow {
    0%, 100% { box-shadow: 0 0 0 0 var(--accent-glow); }
    50%       { box-shadow: 0 0 0 6px var(--accent-glow); }
  }
  @keyframes spin {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }

  /* A11Y — Focus rings globais. Pegando todos os elementos interativos que não
     tem ring explícito (botões inline com style={{ background:'none', border:'none' }}). */
  button:focus-visible,
  [role="button"]:focus-visible,
  a:focus-visible,
  [tabindex]:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
    border-radius: 6px;
  }
  /* Inputs/textareas — focus já manipulado via box-shadow, mas garantia */
  input:focus-visible:not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="range"]):not([type="file"]),
  textarea:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  /* A11Y — Reduced motion: cross-fade / settle curto, sem vestibular. */
  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
    button:not(:disabled):active,
    .vc-btn:active,
    .tab-bar-item:active,
    .vc-seg-item:active {
      transform: none !important;
    }
  }
  @media (prefers-reduced-transparency: reduce) {
    .vc-glass,
    .vc-glass-dark,
    .vc-glass-card,
    .vc-card-elevated,
    .modal-overlay,
    .modal-panel,
    .vc-sidebar-panel,
    .vc-sidebar-dock,
    .export-fab,
    .vc-btn-ghost,
    .vc-input {
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }
    .vc-sidebar-panel,
    .vc-sidebar-dock,
    .modal-panel {
      background: var(--bg-secondary) !important;
    }
    .modal-overlay {
      background: rgba(5, 4, 10, 0.88) !important;
    }
  }
  @media (prefers-contrast: more) {
    :root {
      --glass-border: rgba(255, 255, 255, 0.32);
      --glass-border-strong: rgba(255, 255, 255, 0.48);
      --hairline: rgba(255, 255, 255, 0.32);
      --border: rgba(255, 255, 255, 0.36);
      --text-muted: rgba(243, 240, 235, 0.72);
    }
  }
  @keyframes shimmer {
    0%   { background-position: -200% 0; }
    100% { background-position: 200% 0; }
  }

  input[type="range"] {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 14px;
    background: transparent;
    outline: none;
    cursor: pointer;
    margin: 4px 0;
    background-image: linear-gradient(to right, var(--accent) 0%, var(--accent) var(--pct, 50%), var(--hairline) var(--pct, 50%), var(--hairline) 100%);
    background-repeat: no-repeat;
    background-size: 100% 2px;
    background-position: 0 50%;
    border-radius: 99px;
  }
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--accent);
    cursor: pointer;
    transition: transform 0.15s var(--ease-smooth);
    box-shadow: 0 0 0 2px var(--bg-base);
    border: none;
  }
  input[type="range"]::-webkit-slider-thumb:active { transform: scale(0.95); }
  input[type="range"]::-moz-range-thumb {
    width: 16px; height: 16px; border-radius: 50%; background: var(--accent);
    border: 2px solid var(--bg-base);
  }
  @media (max-width: 767px) {
    input[type="range"] { height: 36px; touch-action: pan-x; min-height: 44px; }
    input[type="range"]::-webkit-slider-thumb { width: 22px; height: 22px; }
    input[type="range"]::-moz-range-thumb     { width: 22px; height: 22px; }
  }

  /* Sliders do painel escuro (tela cheia) — sky blue + anel legível */
  input[type="range"].vc-fs-pres-range::-webkit-slider-thumb {
    background: var(--accent-on-dark);
    box-shadow: 0 0 0 2px rgba(255,255,255,0.2);
  }
  input[type="range"].vc-fs-pres-range::-moz-range-thumb {
    background: var(--accent-on-dark);
    border: 2px solid rgba(255,255,255,0.22);
  }

  /* — GLOBAL BUTTON POLISH (atinge TODOS os botões, incluindo inline-styled) — */
  button {
    transition:
      transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 0.22s cubic-bezier(0.22, 1, 0.36, 1),
      background 0.20s cubic-bezier(0.22, 1, 0.36, 1),
      border-color 0.18s cubic-bezier(0.22, 1, 0.36, 1),
      color 0.18s cubic-bezier(0.22, 1, 0.36, 1);
    font-feature-settings: 'cv11', 'ss01', 'kern' 1;
  }
  button:not(:disabled):active { transform: scale(0.96); }

  /* Botão de ação Orbital Blue — gradiente, sombra e brilho no hover */
  button[style*="background:var(--accent)"]:not(:disabled),
  button[style*="background: var(--accent)"]:not(:disabled),
  button[style*="background:'var(--accent)'"]:not(:disabled) {
    background: var(--accent) !important;
    color: var(--text-on-accent) !important;
    border: 1px solid transparent !important;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 1px 2px rgba(0, 0, 0, 0.3) !important;
  }
  button[style*="background:var(--accent)"]:not(:disabled):hover,
  button[style*="background: var(--accent)"]:not(:disabled):hover,
  button[style*="background:'var(--accent)'"]:not(:disabled):hover {
    background: var(--accent-hover) !important;
  }

  /* Botão dark (.text-primary) → sombra colored neutra elegante */
  button[style*="background:var(--text-primary)"]:not(:disabled),
  button[style*="background: var(--text-primary)"]:not(:disabled) {
    box-shadow:
      0 8px 24px rgba(0, 0, 0, 0.42),
      inset 0 1px 0 rgba(255, 255, 255, 0.12) !important;
  }
  button[style*="background:var(--text-primary)"]:not(:disabled):hover,
  button[style*="background: var(--text-primary)"]:not(:disabled):hover {
    transform: translateY(-2px);
    box-shadow:
      0 16px 40px rgba(0, 0, 0, 0.52),
      inset 0 1px 0 rgba(255, 255, 255, 0.14) !important;
  }

  /* Inputs globais → focus glow halo accent (4px ring) */
  input:not([type="range"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):focus,
  textarea:focus,
  select:focus {
    outline: none;
    border-color: var(--accent-violet) !important;
    box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.28) !important;
  }
  /* UX-08: a regra acima vem depois e tem o mesmo peso de textarea:focus-visible,
     então apagava o contorno. Sobrava só o halo de 8% de opacidade. */
  textarea:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  /* — REGRESSION FIXES Sessão C — atinge inline-styled patterns globais
       que estavam usando bg-card/bg-pearl/text-primary (light theme).
       Converte pra glass dark coerente com Narrative OS. */

  /* Botões com bg=text-primary (eram pretos sólidos em light theme;
     ficariam BRANCOS em dark — visualmente errado). Viram accent gradient. */
  button[style*="background:var(--text-primary)"]:not(.vc-btn-primary):not(:disabled),
  button[style*="background: var(--text-primary)"]:not(.vc-btn-primary):not(:disabled) {
    background: var(--accent) !important;
    color: var(--text-on-accent) !important;
    border-color: transparent !important;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 1px 2px rgba(0, 0, 0, 0.3) !important;
  }

  /* Botões inativos com bg=bg-card → glass dark sutil */
  button[style*="background:var(--bg-card)"]:not(:disabled),
  button[style*="background: var(--bg-card)"]:not(:disabled),
  label[style*="background:var(--bg-card)"],
  label[style*="background: var(--bg-card)"] {
    background: rgba(255, 255, 255, 0.06) !important;
    border-color: var(--glass-border-strong) !important;
    color: var(--text-secondary) !important;
    backdrop-filter: blur(12px) !important;
    -webkit-backdrop-filter: blur(12px) !important;
  }

  /* Botões inativos com bg=bg-pearl → glass dark mais sutil ainda */
  button[style*="background:var(--bg-pearl)"]:not(:disabled),
  button[style*="background: var(--bg-pearl)"]:not(:disabled) {
    background: rgba(255, 255, 255, 0.05) !important;
    border-color: var(--glass-border-strong) !important;
    color: var(--text-secondary) !important;
  }

  /* Botões com bg=bg-elevated (modais internos) → glass deep */
  button[style*="background:var(--bg-elevated)"]:not(:disabled),
  button[style*="background: var(--bg-elevated)"]:not(:disabled) {
    background: rgba(255, 255, 255, 0.06) !important;
    border-color: var(--glass-border) !important;
  }

  /* Hover dos glass inativos → realça */
  button[style*="background:var(--bg-card)"]:not(:disabled):hover,
  button[style*="background: var(--bg-card)"]:not(:disabled):hover,
  button[style*="background:var(--bg-pearl)"]:not(:disabled):hover,
  button[style*="background: var(--bg-pearl)"]:not(:disabled):hover,
  label[style*="background:var(--bg-card)"]:hover,
  label[style*="background: var(--bg-card)"]:hover {
    background: rgba(255, 255, 255, 0.10) !important;
    border-color: var(--glass-border-strong) !important;
    color: var(--text-primary) !important;
  }

  /* Divs (cards/sections) com bg-card/bg-pearl/bg-elevated → glass dark */
  div[style*="background:var(--bg-card)"]:not(input):not(button),
  div[style*="background: var(--bg-card)"]:not(input):not(button),
  div[style*="background:var(--bg-pearl)"]:not(input):not(button),
  div[style*="background: var(--bg-pearl)"]:not(input):not(button) {
    background: rgba(255, 255, 255, 0.04) !important;
    border-color: var(--glass-border) !important;
  }

  /* Inputs inline com bg=bg-base ou white (raros) → glass */
  input[style*="background:'white'"],
  input[style*='background:"white"'],
  input[style*="background:#ffffff"],
  input[style*="background: #ffffff"] {
    background: rgba(255, 255, 255, 0.06) !important;
    border-color: var(--glass-border-strong) !important;
    color: var(--text-primary) !important;
  }

  /* — Buttons — micro-interactions, glass ghost e brilho Orbital Blue. — */
  .vc-btn {
    display: inline-flex; align-items: center; justify-content: center;
    gap: 8px; font-family: var(--font-ui); font-weight: 600;
    border-radius: 12px; cursor: pointer;
    transition:
      transform 0.18s var(--ease-smooth),
      box-shadow 0.22s var(--ease-smooth),
      background 0.22s var(--ease-smooth),
      color 0.22s var(--ease-smooth),
      border-color 0.18s var(--ease-smooth);
    /* Default = ghost legível — evita botão “sem linha” quando só tem .vc-btn */
    background: rgba(255, 255, 255, 0.06);
    color: var(--text-primary);
    border: 1px solid var(--control-border);
    outline: none; position: relative; overflow: hidden;
    letter-spacing: 0;
    -webkit-tap-highlight-color: transparent;
    min-height: 44px;
    padding: 0 16px;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 1px 2px rgba(0, 0, 0, 0.35);
  }
  .vc-btn:hover:not(:disabled):not(.vc-btn-primary) {
    background: rgba(255, 255, 255, 0.10);
    border-color: rgba(255, 255, 255, 0.34);
    color: var(--text-primary);
  }
  .vc-btn:active { transform: translateY(1px); }
  .vc-btn > svg, .vc-chip > svg, .vc-seg-item > svg { flex-shrink: 0; }
  .vc-btn:focus-visible { outline: 2px solid var(--accent-focus); outline-offset: 3px; }
  .vc-btn:disabled { opacity: 0.42; cursor: not-allowed; transform: none; }

  /* Primary pill — gradiente Orbital Blue e brilho no hover */
  .vc-btn-primary {
    color: var(--text-on-accent);
    padding: 6px 22px; min-height: 44px; font-size: 14px; font-weight: 600; line-height: 1.25;
    background: var(--accent);
    border: 1px solid transparent;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 1px 2px rgba(0, 0, 0, 0.3);
  }
  .vc-btn-primary:hover:not(:disabled) { background: var(--accent-hover); }
  .vc-btn-primary:active:not(:disabled) { transform: translateY(1px); }

  /* Ghost — glass-white sobre dark, border sutil branca */
  .vc-btn-ghost {
    background: var(--bg-tertiary);
    color: var(--text-primary);
    border: 1px solid var(--border);
    padding: 6px 16px; min-height: 44px; font-size: 13px; font-weight: 600; line-height: 1.25;
    border-radius: 12px;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 1px 2px rgba(0, 0, 0, 0.35);
  }
  .vc-btn-ghost:hover:not(:disabled) {
    color: var(--text-primary);
    background: var(--bg-tile-2);
    border-color: rgba(255, 255, 255, 0.26);
  }
  .vc-btn-ghost:active:not(:disabled) { transform: translateY(1px); }

  /* Botão de ícone — alvo de toque 44px, hover com glass branca sutil */
  .vc-icon-btn {
    background: none; border: none; cursor: pointer; color: var(--text-muted);
    min-width: 44px; min-height: 44px; padding: 10px; border-radius: 10px;
    display: inline-flex; align-items: center; justify-content: center;
    transition: background 0.18s var(--ease-smooth), color 0.18s var(--ease-smooth), transform 0.12s var(--ease-smooth);
    flex-shrink: 0;
  }
  .vc-icon-btn:hover {
    color: var(--text-primary);
    background: rgba(255, 255, 255, 0.08);
  }
  .vc-icon-btn:active { transform: scale(0.92); }
  .vc-icon-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

  /* Inputs glass — superfície translúcida e foco Orbital Blue */
  /* Camada de toque da zona da foto: o input tem de existir e ser clicável, mas o
     controlo nativo (botão + "Nenhum arquivo escolhido") não pode aparecer no card. */
  .vc-photo-hit { color: transparent !important; font-size: 0 !important; }
  .vc-photo-hit::-webkit-file-upload-button,
  .vc-batch-photo-input::-webkit-file-upload-button,
  .vc-single-photo-input::-webkit-file-upload-button { display: none !important; }
  .vc-photo-hit::file-selector-button,
  .vc-batch-photo-input::file-selector-button,
  .vc-single-photo-input::file-selector-button { display: none !important; }
  .vc-batch-photo-input,
  .vc-single-photo-input {
    color: transparent !important;
    /* font-size:0 + opacity~0 fazia o WebKit ignorar o input no clique */
  }

  .vc-input {
    width: 100%;
    background: rgba(255, 255, 255, 0.06);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border: 1px solid var(--control-border);
    border-radius: 12px; padding: 11px 14px; font-size: 14px; font-weight: 500;
    color: var(--text-primary); font-family: var(--font-ui);
    letter-spacing: 0;
    outline: none;
    transition: border-color 0.18s var(--ease-smooth), box-shadow 0.18s var(--ease-smooth), background 0.18s;
    -webkit-appearance: none; appearance: none;
    min-height: 44px;
  }
  .vc-input::placeholder { color: var(--text-muted); }
  .vc-input:hover:not(:focus) {
    border-color: rgba(255, 255, 255, 0.28);
    background: rgba(255, 255, 255, 0.08);
  }
  .vc-input:focus {
    border-color: var(--accent-violet);
    background: rgba(255, 255, 255, 0.07);
    box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.28);
  }

  /* O mesmo feedback tátil nos controles da conta e do editor. */
  .vc-pressable {
    transition: transform var(--motion-press) var(--ease-out-press),
      background-color var(--motion-fast) ease,
      border-color var(--motion-fast) ease,
      color var(--motion-fast) ease;
    -webkit-tap-highlight-color: transparent;
  }
  .vc-pressable:active:not(:disabled) { transform: scale(0.98); }

  .vc-type-inspector {
    display: grid;
    gap: 14px;
    padding: 16px;
    border-radius: var(--radius-md);
    border: 1px solid var(--glass-border-strong);
    background: var(--gradient-surface), var(--bg-card);
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.07);
  }
  .vc-type-inspector__heading {
    color: var(--text-primary);
    font: 650 15px/1.3 var(--font-ui);
    letter-spacing: -0.02em;
  }
  .vc-type-inspector__help {
    margin: 0;
    color: var(--text-muted);
    font-size: 12px;
    line-height: 1.5;
  }
  .vc-type-inspector__label,
  .vc-type-inspector > label {
    display: grid;
    gap: 7px;
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: 600;
  }
  .vc-type-inspector .vc-input {
    width: 100%;
    min-width: 0;
    font-size: 13px;
    background-color: rgba(255,255,255,0.075);
  }
  .vc-type-inspector__preview {
    padding: 12px 14px;
    border-radius: var(--radius-sm);
    background: rgba(0,0,0,0.21);
    border: 1px solid var(--border-muted);
  }
  .vc-type-inspector__caption {
    display: block;
    color: var(--text-muted);
    font: 600 10px/1.2 var(--font-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .vc-type-inspector__preview p {
    margin: 8px 0 0;
    color: var(--text-primary);
    font-size: 19px;
    line-height: 1.27;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
  .vc-type-inspector__scope { display: grid; gap: 8px; }
  .vc-type-inspector__scope button {
    width: 100%;
    min-height: 44px;
    color: var(--text-primary);
    font-weight: 650;
  }
  .vc-type-inspector__scope span {
    color: var(--text-muted);
    font-size: 11px;
    line-height: 1.4;
  }
  @media (max-width: 767px) {
    .vc-input { font-size: 16px; padding: 12px 14px; }
  }

  .vc-textarea {
    resize: vertical;
    appearance: auto;
    -webkit-appearance: textarea;
    line-height: 1.45;
    border-radius: 12px;
    padding: 12px 14px;
    min-height: 96px;
    overflow: auto;
  }
  .vc-text-box-size {
    min-height: 28px;
    padding: 0 10px;
    border-radius: 9999px;
    border: 1px solid var(--border);
    background: var(--bg-card);
    color: var(--text-primary);
    font: 600 12px/1 var(--font-ui);
    cursor: pointer;
  }
  .vc-text-box-size:active { transform: scale(0.95); }

  /* Section labels — taxonomy mono. Polish: peso 600 (era 400) + traço mais
     presente (2px largo, 18px comprimento) + cor de texto secondary em
     hover/active pra dar respiro. */
  .section-label {
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-secondary);
    font-weight: 700;
    font-family: var(--font-ui);
    display: flex; align-items: center; gap: 8px;
  }
  .section-label::before {
    content: ''; display: block; width: 12px; height: 2px;
    background: var(--accent); border-radius: 2px;
    flex-shrink: 0;
  }

  /* Tab bar — grelha 3 col. Linhas via gap (última linha incompleta não
     quebra bordas; o seletor nth-last-child(-n+3) removia a linha de
     Texto/Layout quando Marca era o 7.º item). */
  [data-vc-tour="sidebar-tabs"] {
    gap: 1px;
    background: var(--glass-border-strong);
    border-bottom: 1px solid var(--glass-border-strong);
  }
  .tab-bar-item {
    padding: 11px 6px; font-size: 12px; font-weight: 600;
    letter-spacing: 0; text-transform: none;
    font-family: var(--font-ui); cursor: pointer; border: none;
    background: var(--bg-sidebar); display: flex; align-items: center;
    justify-content: center; gap: 6px; position: relative;
    transition: color 0.22s cubic-bezier(0.22, 1, 0.36, 1),
      background 0.22s cubic-bezier(0.22, 1, 0.36, 1);
    outline: none; color: var(--text-muted);
    min-height: 48px;
  }
  .tab-bar-item.active {
    color: var(--text-primary); font-weight: 700;
    background: var(--bg-tertiary);
  }
  .tab-bar-item.active svg { color: var(--accent-violet); }
  .tab-bar-item.active::after {
    content: ''; position: absolute; bottom: 0; left: 14px; right: 14px;
    height: 2px; background: var(--accent); border-radius: 99px;
  }
  .tab-bar-item:hover:not(.active) {
    color: var(--text-primary);
    background: var(--bg-tertiary);
  }
  .tab-bar-item:focus-visible {
    outline: 2px solid var(--accent-focus, var(--accent));
    outline-offset: -2px;
    border-radius: 4px;
  }

  /* Segmented controls / chips de opção — alvo ≥40px, borda sempre visível */
  .vc-seg {
    display: grid;
    gap: 6px;
  }
  .vc-seg-item {
    min-height: 40px;
    padding: 8px 10px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: rgba(255, 255, 255, 0.03);
    color: var(--text-secondary);
    font-family: var(--font-ui);
    font-weight: 600;
    font-size: 12px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    transition: background 0.15s var(--ease-smooth), border-color 0.15s, color 0.15s, transform 0.1s;
  }
  .vc-seg-item:hover:not(:disabled):not([aria-pressed="true"]):not(.active) {
    background: rgba(255, 255, 255, 0.09);
    border-color: rgba(255, 255, 255, 0.32);
    color: var(--text-primary);
  }
  .vc-seg-item[aria-pressed="true"],
  .vc-seg-item.active {
    background: var(--accent-surface-strong);
    border-color: var(--accent);
    color: var(--text-primary);
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.06);
  }

  /* Nova página entre os cards do quadro: aparece ao passar o mouse no card */
  .vc-insert-page {
    position: absolute; top: 40%; z-index: 6;
    width: 26px; height: 26px; border-radius: 9999px;
    display: inline-flex; align-items: center; justify-content: center;
    border: 1px solid var(--accent); background: var(--bg-card); color: var(--accent);
    cursor: pointer; padding: 0; opacity: 0; pointer-events: none;
    transition: opacity 0.12s var(--ease-smooth), transform 0.12s var(--ease-smooth);
    box-shadow: 0 2px 8px rgba(0,0,0,0.25);
  }
  .vc-insert-page--before { left: -23px; }
  .vc-insert-page--after { right: -23px; }
  [data-canvas-card]:hover > .vc-insert-page,
  .vc-insert-page:focus-visible { opacity: 1; pointer-events: auto; }
  .vc-insert-page:hover { transform: scale(1.1); background: var(--accent); color: var(--bg-card); }

  /* Slide thumbs — foco com anel de primário (--accent-focus) */
  .slide-thumb {
    position: relative; overflow: hidden; border-radius: 8px;
    transition: opacity 0.15s var(--ease-smooth), box-shadow 0.15s var(--ease-smooth), transform 0.1s var(--ease-smooth);
    cursor: pointer; flex-shrink: 0;
  }
  .slide-thumb.active { box-shadow: 0 0 0 2px var(--accent); }
  .slide-thumb:not(.active) { opacity: 1; }
  .slide-thumb:not(.active):hover { transform: translateY(-1px); }
  .slide-thumb:active { transform: scale(0.95); }

  .palette-swatch { transition: transform 0.1s var(--ease-smooth); border-radius: 8px; }
  .palette-swatch:hover { transform: scale(1.04); }
  .palette-swatch:active { transform: scale(0.95); }

  /* Cards — utility chassis: hairline border, lg radius Design System Figma */
  .idea-card {
    background: var(--bg-base); border: 1px solid var(--hairline);
    border-radius: var(--radius-lg); padding: 16px; text-align: left; cursor: pointer;
    transition: border-color 0.15s, background-color 0.15s, transform 0.1s var(--ease-smooth);
    display: block; width: 100%;
    color: var(--text-primary);
  }
  .idea-card:hover { border-color: var(--accent-secondary); background: var(--bg-pearl); }
  .idea-card:active { transform: scale(0.98); }

  .hook-row {
    display: flex; align-items: flex-start; gap: 12px;
    background: var(--bg-pearl); border: 1px solid var(--hairline);
    border-radius: var(--radius-md); padding: 12px 14px;
  }

  .empty-grid {
    background-image:
      linear-gradient(var(--border-muted) 1px, transparent 1px),
      linear-gradient(90deg, var(--border-muted) 1px, transparent 1px);
    background-size: 40px 40px;
  }

  .shimmer-loading {
    background: linear-gradient(90deg, var(--bg-pearl) 25%, var(--bg-parchment) 50%, var(--bg-pearl) 75%);
    background-size: 200% 100%;
    animation: shimmer 1.5s infinite;
  }

  /* Floating sticky bar — pergamino + desfoque (token CSS --bg-parchment). */
  .export-fab {
    position: fixed; bottom: 24px; right: 20px; z-index: 50;
    background: rgba(245, 245, 247, 0.82);
    backdrop-filter: saturate(180%) blur(20px);
    -webkit-backdrop-filter: saturate(180%) blur(20px);
    border: 1px solid var(--divider-soft);
    border-radius: 9999px; padding: 8px 12px 8px 18px;
    display: flex; align-items: center; gap: 12px;
    animation: slideUp 0.25s var(--ease-bounce);
    color: var(--text-primary);
  }

  /* Modals — frosted-glass overlay, parchment panel, no heavy chrome */
  .modal-overlay {
    position: fixed; inset: 0; z-index: 50;
    /* Dark glass dim — quase preto translúcido + blur intenso */
    background: rgba(5, 4, 10, 0.62);
    backdrop-filter: saturate(170%) blur(32px);
    -webkit-backdrop-filter: saturate(170%) blur(32px);
    display: flex; align-items: flex-end; justify-content: center;
    animation: fadeIn 0.24s var(--ease-smooth);
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
  }
  @media (min-width: 640px) {
    .modal-overlay { align-items: center; padding: 16px; }
  }
  .modal-panel {
    /* Glass dark premium — surface translúcida sobre dark */
    background:
      linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 100%),
      var(--bg-secondary);
    backdrop-filter: blur(40px) saturate(180%);
    -webkit-backdrop-filter: blur(40px) saturate(180%);
    border-top: 1px solid var(--glass-border-strong);
    width: 100%;
    max-height: calc(100vh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 20px);
    overflow-y: auto; -webkit-overflow-scrolling: touch;
    animation: slideUp 0.32s var(--ease-smooth);
    border-top-left-radius: 24px; border-top-right-radius: 24px;
    padding-bottom: max(20px, calc(env(safe-area-inset-bottom, 0px) + 12px));
    color: var(--text-primary);
    /* Sombra em camadas com brilho Orbital Blue */
    box-shadow:
      0 -1px 0 rgba(255, 255, 255, 0.10) inset,
      0 -12px 40px rgba(0, 0, 0, 0.42),
      0 -32px 80px rgba(var(--accent-rgb), 0.12);
  }
  @supports (height: 100svh) {
    .modal-panel {
      max-height: calc(100svh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 16px);
    }
  }
  @media (min-width: 640px) {
    .modal-panel {
      border: 1px solid var(--glass-border-strong);
      border-radius: 24px;
      max-width: 480px; max-height: min(90vh, 900px);
      padding-bottom: 12px;
      animation: modalIn 0.28s var(--ease-smooth);
      /* Float escuro com brilho Orbital Blue em camadas */
      box-shadow:
        0 1px 0 rgba(255, 255, 255, 0.10) inset,
        0 24px 60px rgba(0, 0, 0, 0.48),
        0 48px 120px rgba(var(--accent-rgb), 0.14);
    }
  }
  /* Modal alto (ex.: Gerar): cabeçalho fixo + corpo com scroll — evita CTA escondido no mobile */
  .modal-panel.vc-modal-scroll {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding-bottom: 0;
  }
  .modal-panel.vc-modal-scroll .vc-modal-scroll-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
    touch-action: pan-y;
  }
  .modal-panel-wide { max-width: 640px; }
  @media (max-width: 639px) {
    .vc-library-header {
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) 44px;
      gap: 10px 8px !important;
      padding: 12px 14px !important;
      align-items: center !important;
    }
    .vc-library-header > .vc-icon-btn {
      grid-column: 2;
      grid-row: 1;
      min-width: 44px;
      min-height: 44px;
    }
    .vc-library-view-tabs {
      grid-column: 1 / -1;
      grid-row: 2;
      width: 100%;
      box-sizing: border-box;
    }
    .vc-library-view-tabs > button {
      flex: 1 1 0;
      min-width: 0;
      min-height: 44px !important;
      padding-inline: 6px !important;
      justify-content: center;
    }
    .vc-library-toolbar { padding: 12px 14px 0 !important; }
    .vc-library-actions {
      display: grid !important;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .vc-library-actions > .vc-library-product-picker {
      grid-column: 1 / -1;
      width: 100%;
      min-width: 0;
    }
    .vc-library-product-picker > button,
    .vc-library-product-picker > button > span {
      min-width: 0;
    }
    .vc-library-actions > button {
      min-width: 0;
      min-height: 44px;
      justify-content: center;
    }
    .vc-library-actions > .vc-library-new { grid-column: 1 / -1; }
  }
  @media (max-width: 639px) {
    .modal-panel::before {
      content: ''; display: block; width: 36px; height: 4px;
      background: var(--hairline); border-radius: 99px;
      margin: 8px auto 0; flex-shrink: 0;
      position: sticky; top: 0;
    }
  }

  .error-toast {
    position: absolute; top: 60px; left: 50%; transform: translateX(-50%);
    z-index: 50; background: rgba(255, 59, 48, 0.95);
    color: #ffffff; font-size: 13px; padding: 10px 16px; border-radius: 11px;
    max-width: 90vw; display: flex; align-items: flex-start; gap: 8px;
    animation: fadeUp 0.2s;
    letter-spacing: -0.011em;
  }

  /* Canto inferior direito: no topo-centro os toasts tapavam a tira de
     miniaturas e o topo do card 01 (ver docs/ux-audit-editor-2026-09-16.md). */
  .toast-stack {
    position: fixed; bottom: 76px; right: 16px; left: auto; top: auto;
    z-index: 60; display: flex; flex-direction: column; align-items: flex-end; gap: 8px;
    width: min(420px, calc(100vw - 32px));
    pointer-events: none;
  }
  @media (max-width: 767px) {
    .toast-stack {
      left: 12px; right: 12px; width: auto; align-items: stretch;
      /* Acima da barra inferior do editor, que mede a própria altura (com a
         linha de atalhos ela tem duas linhas). */
      bottom: var(--vc-mobile-bar-h, calc(76px + env(safe-area-inset-bottom, 0px)));
    }
  }
  .toast-item {
    display: flex; align-items: flex-start; gap: 10px;
    padding: 12px 16px; border-radius: 11px;
    font-size: 14px; font-family: var(--font-ui); font-weight: 400;
    letter-spacing: -0.016em;
    animation: fadeUp 0.18s var(--ease-smooth);
    /* O aviso pode permanecer visível sem bloquear o editor abaixo dele. */
    pointer-events: none;
    backdrop-filter: saturate(180%) blur(20px);
    -webkit-backdrop-filter: saturate(180%) blur(20px);
    border: 1px solid transparent;
    line-height: 1.4;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.34);
  }
  .toast-item.toast-error  { background: #b42318; color: #ffffff; border-color: #ef8a82; }
  .toast-item.toast-success{ background: #0c6b3a; color: #ffffff; border-color: #68c58f; }
  .toast-item.toast-info   { background: #f5f5f7; color: #17131e; border-color: #a8a5ad; }
  .toast-item.toast-warning{ background: #8a4b00; color: #ffffff; border-color: #e4a54d; }
  .toast-item button {
    background: rgba(255,255,255,0.14); border: 1px solid currentColor; cursor: pointer; color: inherit;
    opacity: 1; padding: 10px; flex-shrink: 0;
    min-width: 44px; min-height: 44px;
    display: inline-flex; align-items: center; justify-content: center;
    border-radius: 8px;
    pointer-events: auto;
  }
  .toast-item button.toast-action {
    padding: 10px 14px; font: inherit; font-weight: 600; white-space: nowrap;
  }
  .toast-item.toast-info button { background: rgba(23,19,30,0.08); }
  .toast-item button:hover { background: rgba(255,255,255,0.24); }
  .toast-item.toast-info button:hover { background: rgba(23,19,30,0.16); }

  .vc-sr-only {
    position: absolute !important;
    width: 1px !important; height: 1px !important;
    padding: 0 !important; margin: -1px !important;
    overflow: hidden !important; clip: rect(0, 0, 0, 0) !important;
    white-space: nowrap !important; border: 0 !important;
  }

  .kbd {
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 20px; height: 20px; padding: 0 6px;
    border-radius: 5px; background: var(--bg-pearl);
    border: 1px solid var(--hairline); color: var(--text-secondary);
    font-family: var(--font-mono); font-size: 11px; font-weight: 500;
  }

  /* Labels de formulário — Inter, sem caps forçadas — */
  .vc-label {
    display: block;
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    letter-spacing: -0.011em;
    line-height: 1.29;
    margin-bottom: 8px;
    font-family: var(--font-ui);
    text-transform: none;
  }
  .vc-label-sm {
    display: block;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-secondary);
    letter-spacing: -0.011em;
    line-height: 1.29;
    margin-bottom: 6px;
    font-family: var(--font-ui);
    text-transform: none;
  }
  /* Eyebrow: small subtitle under modal headers, near-muted, non-caps */
  .vc-eyebrow {
    font-size: 13px;
    font-weight: 400;
    color: var(--text-muted);
    letter-spacing: -0.011em;
    margin-top: 2px;
    font-family: var(--font-ui);
    text-transform: none;
  }
  /* Meta caption — for slim labels next to numeric values, etc. Tight SF Pro, no caps. */
  .vc-meta {
    font-size: 12px;
    font-weight: 400;
    color: var(--text-muted);
    letter-spacing: -0.011em;
    font-family: var(--font-ui);
    text-transform: none;
  }

  /* UX-11: aviso de gravação do plano grátis. Uma linha para o aviso; se o
     botão não couber ao lado, ele desce inteiro. No celular vale o texto curto. */
  .vc-save-device-only { display: inline-flex; flex-wrap: wrap; align-items: center; column-gap: 5px; max-width: 100%; min-width: 0; font-size: 11px; line-height: 1.35; color: var(--text-secondary); }
  .vc-save-device-only-text { display: inline-flex; align-items: center; gap: 5px; min-width: 0; max-width: 100%; overflow: hidden; white-space: nowrap; }
  .vc-save-device-only-short { display: none; }
  @media (max-width: 767px) {
    .vc-save-device-only-long { display: none; }
    .vc-save-device-only-short { display: inline; }
  }

  /* Focus-visible: anel --accent-focus nos controles interativos */
  button:focus-visible,
  [role="button"]:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--accent-focus);
    outline-offset: 2px;
    border-radius: inherit;
  }

  /* Respect users who request reduced motion */
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }

  .vc-adjust-details > summary {
    list-style: none;
  }
  .vc-adjust-details > summary::-webkit-details-marker {
    display: none;
  }

  /* Painéis do editor (02/12/2026): vocabulário único para o acabamento.
     Layout (flex, grid, gap, margem) continua no componente; aqui fica só a
     aparência: superfície, borda, raio, tipo e estados. Raio 12 em cartões e
     controles, 8 em peças pequenas, pílula em chips. */
  .vc-panel-card {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 12px;
    color: var(--text-primary);
    min-width: 0;
  }
  .vc-panel-card--quiet {
    background: var(--bg-pearl);
    border-color: var(--hairline);
  }
  .vc-panel-card--flush { padding: 0; }
  .vc-panel-card--accent {
    background: var(--accent-surface);
    border-color: rgba(var(--accent-rgb), 0.45);
  }
  button.vc-panel-card {
    font: inherit; text-align: left; cursor: pointer;
    transition: border-color 0.16s var(--ease-smooth), background 0.16s var(--ease-smooth), transform 0.1s var(--ease-smooth);
  }
  button.vc-panel-card:hover:not(:disabled):not([aria-pressed="true"]):not(.is-selected) {
    border-color: rgba(255, 255, 255, 0.32);
    background: var(--bg-tile-2);
  }
  button.vc-panel-card:active:not(:disabled) { transform: translateY(1px); }
  button.vc-panel-card:disabled { opacity: 0.45; cursor: not-allowed; }
  .vc-panel-card[aria-pressed="true"],
  .vc-panel-card[aria-checked="true"],
  .vc-panel-card.is-selected {
    background: var(--accent-surface);
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .vc-chip {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    min-height: 32px; padding: 0 12px;
    border-radius: 9999px;
    border: 1px solid var(--border);
    background: var(--bg-tertiary);
    color: var(--text-secondary);
    font-family: var(--font-ui); font-size: 12px; font-weight: 600; line-height: 1.2;
    cursor: pointer; white-space: nowrap;
    transition: background 0.15s var(--ease-smooth), border-color 0.15s, color 0.15s, transform 0.1s;
  }
  .vc-chip:hover:not(:disabled):not([aria-pressed="true"]):not(.is-active) {
    background: var(--bg-tile-2);
    border-color: rgba(255, 255, 255, 0.32);
    color: var(--text-primary);
  }
  .vc-chip:active:not(:disabled) { transform: translateY(1px); }
  .vc-chip:disabled { opacity: 0.45; cursor: not-allowed; }
  .vc-chip[aria-pressed="true"],
  .vc-chip[aria-checked="true"],
  .vc-chip.is-active {
    background: var(--accent-surface-strong);
    border-color: var(--accent);
    color: var(--text-primary);
  }
  span.vc-chip, div.vc-chip { cursor: default; }

  .vc-caps {
    font-family: var(--font-ui);
    font-size: 11px; font-weight: 700; line-height: 1.3;
    letter-spacing: 0.08em; text-transform: uppercase;
    color: var(--text-muted);
  }
  .vc-title-sm {
    font-family: var(--font-ui);
    font-size: 13px; font-weight: 600; line-height: 1.3;
    letter-spacing: -0.005em;
    color: var(--text-primary);
  }
  .vc-hint {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 12px; font-weight: 500; line-height: 1.45;
    color: var(--text-muted);
  }
  .vc-hint--sm { font-size: 11px; }
  .vc-hint--strong { color: var(--text-secondary); }
  .vc-link {
    display: inline-flex; align-items: center; gap: 6px;
    min-height: 32px; padding: 0 2px;
    background: none; border: none; cursor: pointer;
    font-family: var(--font-ui); font-size: 12px; font-weight: 600;
    color: var(--text-secondary);
    text-decoration: underline; text-decoration-color: rgba(255, 255, 255, 0.3);
    text-underline-offset: 3px;
    transition: color 0.15s, text-decoration-color 0.15s;
  }
  .vc-link:hover:not(:disabled) { color: var(--text-primary); text-decoration-color: currentColor; }
  .vc-link:disabled { opacity: 0.45; cursor: not-allowed; }
  .vc-link--danger { color: var(--danger-text); }
  .vc-link--danger:hover:not(:disabled) { color: var(--danger-text); }
  .vc-divider { border: 0; border-top: 1px solid var(--hairline); margin: 0; }
  .vc-dropzone {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
    min-height: 44px; padding: 12px;
    border: 1px dashed var(--control-border);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.03);
    color: var(--text-secondary);
    font-family: var(--font-ui); font-size: 12px; font-weight: 600;
    cursor: pointer; text-align: center;
    transition: border-color 0.15s, background 0.15s, color 0.15s;
  }
  .vc-dropzone:hover:not(:disabled), .vc-dropzone.is-dragging {
    border-color: var(--accent);
    background: var(--accent-surface);
    color: var(--text-primary);
  }
  .vc-btn[aria-pressed="true"], .vc-btn.is-active {
    background: var(--accent-surface-strong);
    border-color: var(--accent);
    color: var(--text-primary);
  }
  .vc-note {
    margin: 0;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--hairline);
    background: var(--bg-pearl);
    font-family: var(--font-ui);
    font-size: 12px; line-height: 1.45;
    color: var(--text-secondary);
  }
  .vc-note--accent {
    border-color: rgba(var(--accent-rgb), 0.45);
    background: var(--accent-surface);
    color: var(--text-primary);
  }
  .vc-note--danger {
    border-color: rgba(255, 59, 48, 0.5);
    background: rgba(255, 59, 48, 0.08);
    color: var(--text-primary);
  }
  .vc-btn-danger {
    background: transparent;
    color: var(--danger-text);
    border: 1px solid rgba(255, 59, 48, 0.5);
  }
  .vc-btn-danger:hover:not(:disabled) {
    background: rgba(255, 59, 48, 0.10) !important;
    border-color: rgba(255, 59, 48, 0.75) !important;
    color: var(--danger-text) !important;
  }
  .vc-btn-sm { min-height: 36px; height: auto; padding: 0 12px; font-size: 12px; border-radius: 10px; }
  .vc-spin { animation: spin 0.8s linear infinite; }

  /* Interruptor (Toggle) e linha do controle deslizante (Slider). */
  .vc-switch-row {
    width: 100%;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    min-height: 44px; padding: 8px 12px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    cursor: pointer; text-align: left;
    font-family: var(--font-ui); font-size: 13px; font-weight: 500;
    color: var(--text-secondary);
    transition: border-color 0.16s var(--ease-smooth), background 0.16s var(--ease-smooth);
  }
  .vc-switch-row:hover { border-color: rgba(255, 255, 255, 0.32); color: var(--text-primary); }
  .vc-switch-row__track {
    position: relative; flex-shrink: 0;
    width: 36px; height: 20px; border-radius: 9999px;
    background: var(--control-border);
    transition: background 0.2s var(--ease-smooth);
  }
  .vc-switch-row__thumb {
    position: absolute; top: 3px; left: 3px;
    width: 14px; height: 14px; border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
    transition: transform 0.2s var(--ease-smooth);
  }
  .vc-switch-row[aria-checked="true"] .vc-switch-row__track { background: var(--accent); }
  .vc-switch-row[aria-checked="true"] .vc-switch-row__thumb { transform: translateX(16px); }
  .vc-slider-head {
    display: flex; justify-content: space-between; align-items: center; gap: 8px;
    margin-bottom: 6px;
    font-family: var(--font-ui); font-size: 13px;
  }
  .vc-slider-head__label { color: var(--text-secondary); font-weight: 500; }
  .vc-slider-head__value { color: var(--text-primary); font-weight: 700; font-variant-numeric: tabular-nums; }
  .vc-swatch {
    position: relative; overflow: hidden; flex-shrink: 0;
    width: 28px; height: 28px; border-radius: 8px;
    border: 1px solid var(--border);
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
    cursor: pointer;
  }
  .vc-swatch > input[type="color"] {
    position: absolute; inset: 0; width: 100%; height: 100%;
    opacity: 0; cursor: pointer;
  }

  .vc-fold {
    border: 1px solid var(--hairline);
    border-radius: 12px;
    background: var(--bg-card);
  }
  .vc-fold > summary {
    list-style: none;
    cursor: pointer;
    padding: 12px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .vc-fold > summary::-webkit-details-marker {
    display: none;
  }
  .vc-fold-copy {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .vc-fold-hint {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 12px;
    line-height: 1.4;
    letter-spacing: -0.011em;
    color: var(--text-muted);
    font-family: var(--font-ui);
    font-weight: 500;
    text-transform: none;
  }
  .vc-fold-chevron {
    flex-shrink: 0;
    color: var(--text-muted);
    transition: transform 0.16s ease;
  }
  .vc-fold[open] > summary .vc-fold-chevron {
    transform: rotate(180deg);
  }
  .vc-fold:not([open]) > .vc-fold-body {
    display: none;
  }
  .vc-fold[open] > .vc-fold-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 0 14px 14px;
  }
  .vc-fold .vc-fold {
    background: var(--bg-pearl);
  }

  /* MOO-41 — alvo de toque mínimo de 44px em telas de toque. O :where() de fora
     zera a especificidade: classe ou estilo que já dimensiona o controle vence
     (ex.: abas da biblioteca com min-width: 0). Ficam de fora o link/botão no
     meio do texto e os controles de desenho fixo — pontos de navegação e
     [data-touch-compact] —, que ganham área de toque invisível no ::after. */
  @media (pointer: coarse) {
    :where(:is(button, a[href], [role="button"], [role="tab"]):not(:where(p, li, small, label, figcaption, blockquote, td) a):not(:where(p, small) button):not([data-touch-compact]):not([aria-label^="Ir para slide"])) {
      min-height: 44px;
      min-width: 44px;
    }
    [data-touch-compact],
    [aria-label^="Ir para slide"] {
      position: relative;
    }
    [data-touch-compact]::after {
      content: '';
      position: absolute;
      top: 50%;
      left: 50%;
      width: max(100%, 44px);
      height: max(100%, 44px);
      transform: translate(-50%, -50%);
    }
    /* Pontos ficam a ~6px um do outro: só cresce na vertical para o toque não
       cair no ponto vizinho. */
    [aria-label^="Ir para slide"]::after {
      content: '';
      position: absolute;
      top: 50%;
      left: -3px;
      right: -3px;
      height: 44px;
      transform: translateY(-50%);
    }
  }
`;
