// Fontes da interface do app. Carregadas por JS para não bloquear a primeira
// pintura: um <link rel="stylesheet"> no <head> segura o DOMContentLoaded até
// o Google Fonts responder. font-display=swap cobre o intervalo com a fonte do sistema.
export const UI_FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..700&family=Manrope:wght@400..800&display=swap';

export function loadUiFonts(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc?.head) return null;
  const existing = doc.head.querySelector('link[data-moont-ui-fonts]');
  if (existing) return existing;
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = UI_FONTS_HREF;
  link.dataset.moontUiFonts = '';
  doc.head.appendChild(link);
  return link;
}
