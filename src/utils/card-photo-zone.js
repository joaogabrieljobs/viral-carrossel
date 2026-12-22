/**
 * Zona de foto dos layouts de carrossel que reservam lugar para a imagem
 * (foto em faixa e texto + foto + texto).
 *
 * Card sem foto num desses layouts é desenhado como card só de texto, igual no
 * editor e no arquivo: a zona vazia não guarda espaço. É o mesmo princípio das
 * apresentações (presentation-composition.js): a ausência de foto expande a
 * leitura, em vez de deixar um placeholder vazio.
 *
 * Há mídia para a zona quando:
 *  - a foto existe e não falhou ao carregar;
 *  - a foto está a caminho (`arriving`: lendo do aparelho ou sendo gerada),
 *    para o card não trocar de composição duas vezes enquanto ela chega;
 *  - há vídeo, só no layout que desenha vídeo (`video`).
 * Pedido de foto pendente (`imageQuery`) não é mídia.
 */
export function cardPhotoZoneHasMedia(slide, { loadFailed = false, arriving = false, video = false } = {}) {
  if (video && slide?.videoId) return true;
  if (slide?.bgImage) return !loadFailed;
  return !!arriving;
}

/**
 * A composição guardou lugar para uma foto que pode faltar? Só esses cards são
 * recentralizados sem foto. Apresentação e composição desenhada só com texto
 * (`presentationSuppressPhoto`) já distribuem o texto no card inteiro: mover o
 * bloco deixaria o fim do card vazio e reprovaria a conferência visual.
 */
export function compositionReservesPhoto(slide) {
  return !slide?.presentationSuppressPhoto
    && !slide?.presentationPresetId && !slide?.presentationCompositionId
    && !['presentation-preset', 'presentation-format'].includes(slide?.canvas?.source);
}

/**
 * Composição por zonas (estilos sociais) sem foto: a zona da foto não guarda
 * espaço. Título e apoio sobem/descem juntos para o meio do card, mantendo a
 * distância entre eles (aceite 16/12: cards só de texto saíam com a metade de
 * cima vazia). É a estimativa do primeiro desenho; o card mede o texto
 * desenhado e acerta o centro depois (ClassicCanvasInner).
 *
 * Zonas em % do card ({x,y,w,h}). `minTop`/`maxBottom` limitam o bloco
 * (rodapé, selo). Devolve as zonas novas, ou as mesmas se nada muda.
 */
export function centerTextZonesWithoutPhoto({ title, subtitle }, { minTop = 6, maxBottom = 94 } = {}) {
  if (!title) return { title, subtitle };
  const boxes = [title, subtitle].filter(Boolean);
  const top = Math.min(...boxes.map((r) => r.y));
  const bottom = Math.max(...boxes.map((r) => r.y + r.h));
  // O texto se encosta no encontro das duas caixas (título ancorado embaixo,
  // apoio em cima): é esse ponto que vai para o meio.
  const seam = subtitle && subtitle.y >= title.y + title.h - 0.5
    ? (title.y + title.h + subtitle.y) / 2
    : (top + bottom) / 2;
  let dy = 50 - seam;
  dy = Math.max(dy, minTop - top);
  dy = Math.min(dy, maxBottom - bottom);
  if (Math.abs(dy) < 0.5) return { title, subtitle };
  const shift = (r) => (r ? { ...r, y: r.y + dy } : r);
  return { title: shift(title), subtitle: shift(subtitle) };
}
