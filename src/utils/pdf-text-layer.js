/**
 * Camada de texto invisível do PDF (teste real 03/12: "o PDF é só imagem").
 *
 * Cada página continua sendo a imagem capturada pelo html2canvas, que é o que
 * garante o PDF igual ao editor (fontes da marca, efeitos, fotos). Por cima,
 * no mesmo lugar de cada linha, entra o texto real em modo invisível (PDF
 * "3 Tr", o mesmo recurso do OCR de documento escaneado): dá para buscar,
 * selecionar e copiar, e leitores de tela leem o conteúdo, sem mudar um pixel
 * do que se vê. Reescrever o export em texto vetorial exigiria embutir cada
 * fonte da marca e reimplementar o layout inteiro; esta é a forma segura.
 *
 * Limites conhecidos: a fonte da camada é a Helvetica padrão (só serve para
 * posicionar a seleção, que fica aproximada); caracteres fora do Latin-1 /
 * Windows-1252 (emoji, setas, alfabetos não latinos) saem da camada, porque a
 * fonte padrão do PDF não os codifica. A imagem da página não muda.
 */

// Windows-1252 além do Latin-1: a codificação das fontes padrão do PDF.
const CP1252_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const REPLACEMENTS = new Map([['→', '->'], ['←', '<-'], ['✓', 'v'], ['✔', 'v'], [' ', ' '], [' ', ' '], [' ', ' ']]);

/** Texto que a fonte padrão do PDF consegue codificar; o resto sai. */
export function pdfSafeText(text) {
  let out = '';
  for (const ch of String(text || '').normalize('NFC')) {
    if (REPLACEMENTS.has(ch)) { out += REPLACEMENTS.get(ch); continue; }
    const code = ch.codePointAt(0);
    if (code === 0x09 || code === 0x0a || code === 0x0d) { out += ' '; continue; }
    if ((code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff) || CP1252_EXTRA.has(ch)) out += ch;
  }
  return out.replace(/\s+/g, ' ').trim();
}

function visibleWithin(element, root, view) {
  if (element.closest?.('[data-html2canvas-ignore]')) return false;
  const own = view.getComputedStyle(element);
  if (own.display === 'none' || own.visibility === 'hidden') return false;
  // Opacidade não herda no estilo computado: sobe até a raiz do card. O
  // contêiner da árvore de export, acima da raiz, é transparente de propósito.
  for (let node = element; node; node = node.parentElement) {
    if (Number(view.getComputedStyle(node).opacity) === 0) return false;
    if (node === root) break;
  }
  return true;
}

function applyTextTransform(text, transform) {
  if (transform === 'uppercase') return text.toLocaleUpperCase('pt-BR');
  if (transform === 'lowercase') return text.toLocaleLowerCase('pt-BR');
  return text;
}

/**
 * Lê as linhas de texto do card já renderizado, em coordenadas da página do
 * PDF (`pageWidth` × `pageHeight`). Uma linha = palavras seguidas de um mesmo
 * nó de texto na mesma altura. Função sem efeito colateral.
 */
export function collectPdfTextRuns(root, { pageWidth, pageHeight, doc = root?.ownerDocument } = {}) {
  const view = doc?.defaultView;
  if (!root || !view?.getComputedStyle || typeof doc.createRange !== 'function') return [];
  const box = root.getBoundingClientRect();
  if (!box.width || !box.height) return [];
  const sx = pageWidth / box.width;
  const sy = pageHeight / box.height;
  const runs = [];
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const raw = node.nodeValue || '';
    if (!raw.trim()) continue;
    const parent = node.parentElement;
    if (!parent || !visibleWithin(parent, root, view)) continue;
    const style = view.getComputedStyle(parent);
    const fontPx = parseFloat(style.fontSize) || 0;
    const words = [];
    const re = /\S+/g;
    let match;
    while ((match = re.exec(raw))) {
      const range = doc.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rect = Array.from(range.getClientRects?.() || []).find(r => r.width > 0 && r.height > 0)
        || range.getBoundingClientRect?.();
      range.detach?.();
      if (!rect || !rect.width || !rect.height) continue;
      words.push({ text: match[0], rect });
    }
    // SVG (gráfico) sem retângulo por palavra: a caixa do elemento inteiro.
    if (!words.length) {
      const rect = parent.getBoundingClientRect?.();
      if (rect?.width && rect?.height) words.push({ text: raw.trim(), rect });
    }
    const lines = [];
    for (const word of words) {
      const line = lines.at(-1);
      const mid = word.rect.top + word.rect.height / 2;
      if (line && mid > line.top && mid < line.bottom && word.rect.left >= line.right - 1) {
        line.words.push(word.text);
        line.right = word.rect.right;
        line.top = Math.min(line.top, word.rect.top);
        line.bottom = Math.max(line.bottom, word.rect.bottom);
      } else {
        lines.push({ words: [word.text], left: word.rect.left, right: word.rect.right, top: word.rect.top, bottom: word.rect.bottom });
      }
    }
    for (const line of lines) {
      const text = pdfSafeText(applyTextTransform(line.words.join(' '), style.textTransform));
      if (!text) continue;
      const height = (line.bottom - line.top) * sy;
      // Fonte do card em px da página; SVG escalado usa a altura da caixa.
      const fontSize = Math.max(1, Math.min(fontPx ? fontPx * sy : height / 1.2, height));
      runs.push({
        text,
        x: (line.left - box.left) * sx,
        // Linha de base: a caixa da palavra vai da ascendente à descendente.
        y: (line.bottom - box.top) * sy - fontSize * 0.22,
        width: (line.right - line.left) * sx,
        fontSize,
      });
    }
  }
  return runs;
}

/**
 * Escreve as linhas na página atual do jsPDF em modo invisível. A largura de
 * cada linha é ajustada pela escala horizontal para a seleção cobrir a linha
 * da imagem. Devolve quantas linhas entraram.
 */
export function addInvisibleTextLayer(pdf, runs) {
  if (!pdf || !Array.isArray(runs) || !runs.length) return 0;
  const k = pdf.internal?.scaleFactor || 1;
  pdf.setFont('helvetica', 'normal');
  let added = 0;
  for (const run of runs) {
    const size = run.fontSize * k;
    pdf.setFontSize(size);
    const natural = pdf.getTextWidth(run.text);
    const horizontalScale = natural > 0 && run.width > 0 ? Math.max(0.2, Math.min(5, run.width / natural)) : 1;
    pdf.text(run.text, run.x, run.y, { renderingMode: 'invisible', baseline: 'alphabetic', horizontalScale });
    added += 1;
  }
  return added;
}
