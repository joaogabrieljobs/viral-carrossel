import { describe, expect, it, vi } from 'vitest';
import { vcExportImageGeometry, vcFixHtml2CanvasImages, vcFixHtml2CanvasBackgroundImages } from '../../src/utils/export-helpers.js';

describe('enquadramento das imagens no PNG', () => {
  it('calcula cover e posição percentual no espaço restante, incluindo crop negativo', () => {
    expect(vcExportImageGeometry(4000, 2000, 1000, 1000, 'cover', '25% 75%'))
      .toEqual({ x: -250, y: 0, width: 2000, height: 1000 });
  });

  it('calcula contain sem esticar a proporção e posiciona a faixa vazia', () => {
    expect(vcExportImageGeometry(4000, 2000, 1000, 1000, 'contain', '50% 75%'))
      .toEqual({ x: 0, y: 375, width: 1000, height: 500 });
  });

  it('mantém background-size percentual customizado com altura auto', () => {
    expect(vcExportImageGeometry(4000, 2000, 1000, 1000, '150%', 'right bottom'))
      .toEqual({ x: -500, y: 250, width: 1500, height: 750 });
  });

  it('preserva fill, tamanhos px e object-fit none/scale-down', () => {
    expect(vcExportImageGeometry(4000, 2000, 1000, 1000, 'fill'))
      .toEqual({ x: 0, y: 0, width: 1000, height: 1000 });
    expect(vcExportImageGeometry(4000, 2000, 1000, 1000, '500px auto', '10px 20px'))
      .toEqual({ x: 10, y: 20, width: 500, height: 250 });
    expect(vcExportImageGeometry(200, 100, 1000, 1000, 'scale-down'))
      .toEqual({ x: 400, y: 450, width: 200, height: 100 });
    expect(vcExportImageGeometry(200, 100, 1000, 1000, 'none'))
      .toEqual({ x: 400, y: 450, width: 200, height: 100 });
  });

  it('deixa sintaxes não suportadas para o renderizador em vez de alterar o recorte', () => {
    expect(vcExportImageGeometry(100, 100, 0, 100)).toBeNull();
    expect(vcExportImageGeometry(100, 100, 200, 200, 'calc(100% - 20px) auto')).toBeNull();
    expect(vcExportImageGeometry(100, 100, 200, 200, 'cover', 'right 20px bottom 10px')).toBeNull();
  });
});

// `imageLoad` simula quando o <img> inserido no clone termina de carregar:
// 'microtask' (Chromium resolve data:/blob: quase na hora), 'macrotask'
// (WebKit/Safari do iPhone carrega data: de forma assíncrona) ou 'error'.
function environment(styles = {}, { imageLoad = 'microtask' } = {}) {
  const loadable = (item) => {
    let src; const listeners = { load: [], error: [] };
    item.complete = false; item.naturalWidth = 0; item.naturalHeight = 0;
    item.addEventListener = (type, fn) => { listeners[type]?.push(fn); };
    item.removeEventListener = (type, fn) => { if (listeners[type]) listeners[type] = listeners[type].filter(other => other !== fn); };
    Object.defineProperty(item, 'src', { enumerable: true, get: () => src, set: (value) => {
      src = value;
      const settle = () => {
        item.complete = true;
        if (imageLoad !== 'error') { item.naturalWidth = 4000; item.naturalHeight = 2000; }
        [...listeners[imageLoad === 'error' ? 'error' : 'load']].forEach(fn => fn());
      };
      if (imageLoad === 'microtask') queueMicrotask(settle); else setTimeout(settle, 5);
    } });
    return item;
  };
  const node = (tag, style = {}) => {
    const item = {
      tagName: tag.toUpperCase(), style, children: [], textContent: '',
      setAttribute: vi.fn(), getAttribute: function (key) { return this[key]; },
      appendChild(child) { this.children.push(child); child.parentElement = this; },
    };
    return tag === 'img' ? loadable(item) : item;
  };
  const source = node('div', styles);
  const root = node('div');
  root.children = [source];
  root.querySelectorAll = vi.fn(selector => selector === 'img' ? [] : [source]);
  const Image = vi.fn(function () {
    this.naturalWidth = 4000; this.naturalHeight = 2000;
    Object.defineProperty(this, 'src', { set: () => queueMicrotask(() => this.onload?.()) });
  });
  const doc = { defaultView: { Image, getComputedStyle: item => item.style }, createElement: vi.fn(tag => node(tag)) };
  return { doc, root, source, node, Image };
}

describe('clone usa pixels originais, sem o resize CSS de html2canvas', () => {
  it('grava o filtro da foto no bitmap antes de entregar o clone ao html2canvas', async () => {
    const { doc, root, source } = environment({
      backgroundImage: 'url("blob:original")', backgroundSize: 'cover', backgroundPosition: '50% 50%',
      backgroundRepeat: 'no-repeat', width: '1000px', height: '1000px', position: 'absolute', filter: 'grayscale(1) contrast(1.12)',
    });
    const drawImage = vi.fn();
    const ctx = { filter: 'none', drawImage };
    const canvas = { getContext: () => ctx, toDataURL: () => 'data:image/png;base64,filtered' };
    const create = doc.createElement;
    doc.createElement = tag => tag === 'canvas' ? canvas : create(tag);
    await vcFixHtml2CanvasBackgroundImages(doc, root);
    expect(drawImage).toHaveBeenCalledOnce();
    expect(ctx.filter).toBe('grayscale(1) contrast(1.12)');
    expect(canvas).toMatchObject({ width: 4000, height: 2000 });
    expect(source.children[0].src).toBe('data:image/png;base64,filtered');
    expect(source.style.filter).toBe('none');
  });
  it('substitui background isolado por img explícita preservando posição, zoom e espelho', async () => {
    const { doc, root, source } = environment({
      backgroundImage: 'url("blob:original")', backgroundSize: 'cover', backgroundPosition: '25% 75%',
      backgroundRepeat: 'no-repeat', width: '1000px', height: '1000px', position: 'absolute',
      transform: 'matrix(-2, 0, 0, 2, 0, 0)', transformOrigin: '250px 750px', opacity: '0.75', borderRadius: '12px',
    });
    await vcFixHtml2CanvasBackgroundImages(doc, root);
    expect(source.style).toMatchObject({ backgroundImage: 'none', transform: 'matrix(-2, 0, 0, 2, 0, 0)',
      transformOrigin: '250px 750px', opacity: '0.75', borderRadius: '12px', overflow: 'hidden' });
    expect(source.children[0]).toMatchObject({ src: 'blob:original', style: {
      left: '-250px', top: '0px', width: '2000px', height: '1000px', objectFit: 'fill',
    } });
    expect(doc.createElement).toHaveBeenCalledExactlyOnceWith('img');
  });

  it.each([
    ['linear-gradient(#000, #fff)', 'no-repeat'],
    ['linear-gradient(#000, transparent), url("blob:original")', 'no-repeat'],
    ['url("blob:a"), url("blob:b")', 'no-repeat'],
    ['url("blob:pattern")', 'repeat'],
  ])('mantém intacto fundo composto/gradiente/textura %s', async (backgroundImage, backgroundRepeat) => {
    const { doc, root, source, Image } = environment({ backgroundImage, backgroundRepeat });
    await vcFixHtml2CanvasBackgroundImages(doc, root);
    expect(source.style.backgroundImage).toBe(backgroundImage);
    expect(source.children).toEqual([]);
    expect(Image).not.toHaveBeenCalled();
  });

  it('resolve object-fit da logo ou foto sem recomprimir, mantendo o transform do elemento', async () => {
    const { doc, root, node } = environment();
    const image = node('img', { width: '1000px', height: '1000px', objectFit: 'contain', objectPosition: '50% 75%',
      position: 'absolute', display: 'block', transform: 'matrix(-1, 0, 0, 1, 0, 0)', transformOrigin: '500px 750px' });
    image.src = 'blob:logo-original';
    const parent = { replaceChild: vi.fn() };
    image.parentElement = parent;
    root.querySelectorAll = () => [image];
    await vcFixHtml2CanvasImages(doc, root);
    const [wrapper, replaced] = parent.replaceChild.mock.calls[0];
    expect(replaced).toBe(image);
    expect(wrapper.style).toMatchObject({ transform: 'matrix(-1, 0, 0, 1, 0, 0)',
      transformOrigin: '500px 750px', overflow: 'hidden' });
    expect(wrapper.children[0]).toMatchObject({ src: 'blob:logo-original', style: {
      width: '1000px', height: '500px', top: '375px', left: '0px',
    } });
    expect(doc.createElement.mock.calls.map(([tag]) => tag)).toEqual(['div', 'img']);
  });
});

// No Safari do iPhone o PNG saía sem a foto: o <img> com a foto tratada
// (data: novo) ainda não tinha carregado quando o html2canvas lia
// naturalWidth, logo depois do onclone. Tamanho 0 = imagem não desenhada.
describe('clone só é entregue ao html2canvas com as imagens inseridas já carregadas', () => {
  // Função: o clone altera o estilo do nó, então cada caso recebe o seu.
  const photoStyles = () => ({
    backgroundImage: 'url("blob:original")', backgroundSize: 'cover', backgroundPosition: '50% 50%',
    backgroundRepeat: 'no-repeat', width: '1000px', height: '1000px', position: 'absolute', filter: 'grayscale(1)',
  });
  const withFilterCanvas = (doc) => {
    const canvas = { getContext: () => ({ filter: 'none', drawImage: vi.fn() }), toDataURL: () => 'data:image/png;base64,filtered' };
    const create = doc.createElement;
    doc.createElement = tag => tag === 'canvas' ? canvas : create(tag);
  };

  it('espera a foto tratada carregar quando o navegador carrega data: de forma assíncrona', async () => {
    const { doc, root, source } = environment(photoStyles(), { imageLoad: 'macrotask' });
    withFilterCanvas(doc);
    await vcFixHtml2CanvasBackgroundImages(doc, root);
    expect(source.children[0]).toMatchObject({ src: 'data:image/png;base64,filtered', complete: true, naturalWidth: 4000 });
  });

  it('espera a logo escura carregar antes de devolver o clone', async () => {
    const { doc, root, node } = environment({}, { imageLoad: 'macrotask' });
    const logo = node('img', { width: '200px', height: '100px', objectFit: 'contain', objectPosition: '50% 50%', position: 'absolute', display: 'block' });
    logo.src = 'blob:logo-original';
    logo['data-vc-logo-tone'] = 'dark';
    const parent = { replaceChild: vi.fn() };
    logo.parentElement = parent;
    root.querySelectorAll = () => [logo];
    const canvas = { getContext: () => ({ drawImage: vi.fn(), fillRect: vi.fn() }), toDataURL: () => 'data:image/png;base64,dark' };
    const create = doc.createElement;
    doc.createElement = tag => tag === 'canvas' ? canvas : create(tag);
    await vcFixHtml2CanvasImages(doc, root);
    const [wrapper] = parent.replaceChild.mock.calls[0];
    expect(wrapper.children[0]).toMatchObject({ src: 'data:image/png;base64,dark', complete: true, naturalWidth: 4000 });
  });

  // Teste real 03/12: logo escura que o editor clareia sobre fundo escuro saía
  // no PDF na cor original (html2canvas ignora o filter) e sumia no fundo.
  it('logo clara: troca o RGB por branco no clone, como o editor mostra', async () => {
    const { doc, root, node } = environment({}, { imageLoad: 'macrotask' });
    const logo = node('img', { width: '200px', height: '100px', objectFit: 'contain', objectPosition: '50% 50%', position: 'absolute', display: 'block' });
    logo.src = 'blob:logo-original';
    logo['data-vc-logo-tone'] = 'light';
    const parent = { replaceChild: vi.fn() };
    logo.parentElement = parent;
    root.querySelectorAll = () => [logo];
    const ctx = { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '', globalCompositeOperation: '' };
    const canvas = { getContext: () => ctx, toDataURL: () => 'data:image/png;base64,light' };
    const create = doc.createElement;
    doc.createElement = tag => tag === 'canvas' ? canvas : create(tag);
    await vcFixHtml2CanvasImages(doc, root);
    expect(ctx.globalCompositeOperation).toBe('source-in');
    expect(ctx.fillStyle).toBe('#ffffff');
    const [wrapper] = parent.replaceChild.mock.calls[0];
    expect(wrapper.children[0]).toMatchObject({ src: 'data:image/png;base64,light', complete: true });
  });

  it('falha com mensagem clara em vez de exportar o card sem a foto', async () => {
    const { doc, root } = environment(photoStyles(), { imageLoad: 'error' });
    withFilterCanvas(doc);
    await expect(vcFixHtml2CanvasBackgroundImages(doc, root)).rejects.toThrow('Não foi possível carregar a imagem para exportar.');
  });
});
