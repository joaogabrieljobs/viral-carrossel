/**
 * Capture the real Moont editor with an original personal-style mentorship carousel.
 * Requires Chromium from Playwright and cwebp. No AI or backend calls.
 * Optional: MOONT_CAPTURE_BASE_URL=http://127.0.0.1:5173
 * Photos: public/landing/moont-v5/mentoria-source/variedade-{01,02,03,04,05}.webp.
 * All typography and layouts are native, editable Moont elements.
 * Only the two moont-v5/product hero assets are written to the repository.
 * The five native PNG exports are saved to /tmp/moont-mentoria-carousel.
 */
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(root, 'public/landing/moont-v5/product');
const exportDir = '/tmp/moont-mentoria-carousel';
const temporaryDir = await mkdtemp(path.join(tmpdir(), 'moont-hero-capture-'));

const session = {
  active: true, email: 'capture@local.test', status: 'active', tier: 'creator',
  imageQuota: { limit: 50, remaining: 50, used: 0 },
};
let server;
let browser;
let baseUrl = process.env.MOONT_CAPTURE_BASE_URL || '';

const seedProject = ({ doc, id }) => {
  const now = Date.now();
  localStorage.setItem('vc_library', JSON.stringify([{
    id, name: 'Mentoria de moda · seu estilo', status: 'draft', folderId: '',
    publicationDate: '', createdAt: now, updatedAt: now, doc,
  }]));
  localStorage.setItem('vc_active_doc_id', JSON.stringify(id));
  localStorage.setItem('vc_shell_view', JSON.stringify('project'));
  localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
  localStorage.setItem('vc_onboarding_done', '1');
  localStorage.setItem('vc_modes_intro_done', '1');
};

const installLocalRoutes = async (context) => {
  const localOrigin = new URL(baseUrl).origin;
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== localOrigin && !['data:', 'blob:'].includes(url.protocol)) return route.abort();
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: session });
    if (url.pathname === '/api/library-sync') return route.fulfill({ json: { ok: true, empty: true, manifest: null, meta: null } });
    if (url.pathname === '/api/status') return route.fulfill({ json: { anthropic: true, openai: true, dev: false } });
    if (url.pathname.startsWith('/api/')) return route.abort();
    return route.continue();
  });
};

const waitForArtwork = async (page) => {
  let timer;
  try { await Promise.race([page.evaluate(async () => {
    await document.fonts.ready;
    const visible = (element) => {
      const rect = element.getBoundingClientRect();
      return rect.bottom >= 0 && rect.top <= innerHeight && rect.right >= 0 && rect.left <= innerWidth;
    };
    const backgrounds = [...document.querySelectorAll('*')].filter(visible).flatMap((element) => (
      [...getComputedStyle(element).backgroundImage.matchAll(/url\(["']?(.*?)["']?\)/g)].map((match) => match[1])
    ));
    const photos = [...new Set(backgrounds)].map((src) => {
      const image = new Image();
      image.src = src;
      return image;
    });
    await Promise.all([...document.images].filter(visible).concat(photos).map(async (image) => {
      if (!image.complete) await new Promise((resolve, reject) => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', () => reject(new Error('Falha na imagem da captura.')), { once: true });
      });
      if (!image.naturalWidth) throw new Error('A imagem da captura não carregou.');
      await image.decode();
    }));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('A captura excedeu 20 segundos aguardando as imagens.')), 20_000); })]);
  } finally { clearTimeout(timer); }
};

try {
  await mkdir(outputDir, { recursive: true });
  if (!baseUrl) {
    server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0 } });
    await server.listen();
    const address = server.httpServer.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  }
  browser = await chromium.launch({ headless: true });
  const setupContext = await browser.newContext({ serviceWorkers: 'block' });
  await installLocalRoutes(setupContext);
  const setupPage = await setupContext.newPage();
  console.log('Abrindo o Studio local para preparar o documento.');
  await setupPage.goto(`${baseUrl}/?app=1`, { waitUntil: 'domcontentloaded' });
  const doc = await setupPage.evaluate(async () => {
    const { DEFAULT_DOC, DEFAULT_BRAND, mkSlide } = await import('/src/utils/doc-schema.js');
    const brand = {
      ...DEFAULT_BRAND, name: 'Mentoria de moda', bg: '#18161b', bgAlternate: '#18161b',
      interleaveBg: false, accent: '#bb84d6', titleColor: '#ffffff',
      textColor: '#ffffff', subtitleColor: '#ffffff', showHandle: false, showSwipeCue: false,
      titleFont: 'Arial, Helvetica, sans-serif', bodyFont: 'Arial, Helvetica, sans-serif',
      subtitleFont: 'Arial, Helvetica, sans-serif', textTitleWeight: 800, textTitleCase: 'normal',
      textTitleTracking: -2, textTitleLeading: 96,
      showFooterBar: false, showFooterPill: false, showStarOrnament: false,
    };
    const photo = (index) => `/landing/moont-v5/mentoria-source/variedade-${String(index).padStart(2, '0')}.webp`;
    const block = (x, y, w, h, color = '#ffffff', radius = 28) => ({ t: 'block', x, y, w, h, color, radius, z: 'over' });
    const text = (id, value, x, y, w, size = 4.2, color = '#17131b', weight = 600) => ({
      id, type: 'text', text: value, x, y, w, size, color, weight,
      fontFamily: 'Arial, Helvetica, sans-serif', tracking: -0.02, leading: 1.16,
    });
    const tail = (x, y) => ({ t: 'diamond', x, y, d: 4, color: '#ffffff', z: 'over' });
    const compositions = [
      {
        title: 'Estilo se\nconstrói.', image: photo(1), headline: { x: 7, y: 7, w: 58, size: 8 },
        bubble: { x: 6, y: 28, w: 47, h: 21 }, tail: { x: 18, y: 49 },
        body: 'Mentoria de moda\npara vestir\nquem você é.', bodyX: 10, bodyY: 32, bodyW: 39,
      },
      {
        title: 'Combine\ncom liberdade.', image: photo(2), headline: { x: 7, y: 7, w: 74, size: 8 },
        bubble: { x: 6, y: 37, w: 41, h: 23 }, tail: { x: 18, y: 60 },
        body: 'Novas\ncombinações\ncom o que você\njá tem.', bodyX: 10, bodyY: 40.5, bodyW: 33,
      },
      {
        title: 'Seu armário\npode render mais.', image: photo(3), headline: { x: 7, y: 5, w: 84, size: 7.2 },
        bubble: { x: 6, y: 75, w: 70, h: 16 }, tail: { x: 18, y: 91 },
        body: 'Descubra cores, proporções\ne peças que fazem sentido.', bodyX: 10, bodyY: 78.5, bodyW: 62,
      },
      {
        title: 'Compre com\nintenção.', image: photo(4), headline: { x: 53, y: 8, w: 42, size: 6.6 },
        bubble: { x: 56, y: 34, w: 38, h: 22 }, tail: { x: 81, y: 56 },
        body: 'Escolhas que\ncombinam com\na sua rotina.', bodyX: 60, bodyY: 38, bodyW: 30,
      },
      {
        title: 'Dê o próximo\npasso.', image: photo(5), headline: { x: 40, y: 8, w: 55, size: 7.3 },
        bubble: { x: 38, y: 74, w: 56, h: 16 }, tail: { x: 81, y: 90 },
        body: 'Escreva ESTILO\ne conheça a mentoria.', bodyX: 42, bodyY: 78, bodyW: 48,
      },
    ];
    const measure = document.createElement('canvas').getContext('2d');
    const lineWidth = (line, size, weight, tracking) => {
      const pixels = 1080 * size / 100;
      measure.font = `${weight} ${pixels}px Arial`;
      return (measure.measureText(line).width + Math.max(0, line.length - 1) * pixels * tracking) / 1080 * 100;
    };
    for (const composition of compositions) {
      const headline = composition.headline;
      const titleLines = composition.title.split('\n');
      for (const line of titleLines) {
        if (lineWidth(line, headline.size, 800, -0.04) > headline.w) throw new Error(`Título sem largura suficiente: ${line}`);
      }
      for (const line of composition.body.split('\n')) {
        if (lineWidth(line, 4.2, 600, -0.02) > composition.bodyW) throw new Error(`Balão sem largura suficiente: ${line}`);
      }
      // Opaque native strips follow each title line; the photo itself stays untouched.
      composition.chrome = titleLines.map((line, index) => block(
        headline.x - 2, headline.y - 0.5 + index * headline.size * 0.8,
        lineWidth(line, headline.size, 800, -0.04) + 4, headline.size * 0.8 + 1.1, '#432653', 5,
      ));
      composition.chrome.push(block(composition.bubble.x, composition.bubble.y, composition.bubble.w, composition.bubble.h));
      composition.chrome.push(tail(composition.tail.x, composition.tail.y));
      composition.text = [text('chat', composition.body, composition.bodyX, composition.bodyY, composition.bodyW)];
    }
    return {
      ...DEFAULT_DOC, fmt: 'carrossel', quickCardCount: '5', brand,
      caption: 'Estilo se constrói. Descubra novas combinações, aproveite seu armário e compre com intenção. Escreva ESTILO e conheça a mentoria de moda.',
      slides: compositions.map((composition, index) => ({
        ...mkSlide(index + 1, brand), id: `hero-mentoria-${index + 1}`,
        title: composition.title, subtitle: '', bodyAfterImage: '',
        titleSize: 100, titleWeight: 800, titleLeading: 96, titleTracking: -2,
        titleColor: '#ffffff',
        subSize: 125, subLeading: 140, subTracking: 0, align: 'left', layout: 'tl',
        imageQuery: `Blogueira de moda adulta brasileira em alfaiataria, fotografia espontânea em ruas históricas com fachadas antigas, mesma pessoa e série visual. ${composition.title.replace(/\n/g, ' ')}`,
        bgImage: composition.image, bgImageId: null, bgFit: 'cover', bgX: 50, bgY: 50,
        photoFraming: 'manual', bgZoom: 100, bgOpacity: 100, overlay: 0,
        overlayMode: 'top', photoRegion: 'full',
        showHandle: false, showSwipeCue: false, edgePeek: false,
        textShadow: false, textBg: false, hiddenElements: ['text', 'title', 'subtitle'],
        canvas: { enabled: false, applied: true, variant: 'classic', source: 'social-preset', preserveZones: true,
          zones: { title: { x: 6, y: 6, w: 88, h: 30 }, subtitle: { x: 6, y: 91, w: 88, h: 2 }, photo: { x: 0, y: 0, w: 100, h: 100 } } },
        socialZoneAnchors: { title: 'start', subtitle: 'start' },
        socialCompositionVersion: 4,
        socialArt: { family: 'mentoria_creator', fn: index === 0 ? 'cover' : index === 4 ? 'cta' : 'content', ground: 'bg', chrome: composition.chrome },
        overlays: [
          { ...text(`headline-${index}`, composition.title, composition.headline.x, composition.headline.y, composition.headline.w, composition.headline.size, '#ffffff', 800), leading: 1, tracking: -0.04 },
          ...composition.text,
        ],
        caption: `Mentoria de moda · seu estilo · página ${index + 1} de 5`,
      })),
    };
  });
  await setupContext.close();
  console.log('Editorial original com cinco cards e texto editável preparado.');

  for (const config of [
    {
      filename: '06-interface-hero-desktop', selectedIndex: 0,
      viewport: { width: 1600, height: 1000 },
      clip: { x: 318, y: 134, width: 1140, height: 610 },
    },
    { filename: '03-interface-mobile', selectedIndex: 2, viewport: { width: 390, height: 844 } },
  ]) {
    const context = await browser.newContext({ viewport: config.viewport, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await installLocalRoutes(context);
    await context.addInitScript(seedProject, { doc, id: `moont-${config.filename}-mentoria` });
    const page = await context.newPage();
    console.log(`Abrindo ${config.filename}.`);
    await page.goto(`${baseUrl}/?app=1`, { waitUntil: 'domcontentloaded' });
    // Every current app session starts at Home, regardless of vc_shell_view.
    await page.getByRole('button', { name: 'Abrir um projeto', exact: true }).click();
    await page.getByRole('button', { name: 'Abrir Mentoria de moda · seu estilo', exact: true }).click();
    const thumbnails = page.locator('[data-vc-tour="thumbnails"] .slide-thumb');
    try {
      await page.waitForFunction(() => document.querySelectorAll('[data-vc-tour="thumbnails"] .slide-thumb').length >= 5);
    } catch (error) {
      await page.screenshot({ path: path.join(tmpdir(), 'moont-hero-capture-debug.png') });
      console.log((await page.locator('body').innerText()).slice(0, 3000));
      throw error;
    }
    if (config.selectedIndex) await thumbnails.nth(config.selectedIndex).click();
    console.log(`Aguardando as imagens de ${config.filename}.`);
    await waitForArtwork(page);
    await page.keyboard.press('Escape');
    await page.mouse.move(5, 5);
    for (const button of await page.getByRole('button', { name: 'Fechar notificação', exact: true }).all()) await button.click();
    if (await page.locator('.toast-item').count()) throw new Error('Notificação visível na captura.');
    if (await page.getByRole('button', { name: 'Aumentar a caixa de texto', exact: true }).count()) throw new Error('Controles de texto sobre a arte.');
    if (await page.locator('[data-vc-photo-placeholder]').count()) throw new Error('Moldura de foto vazia na composição.');
    if (await page.locator('[data-vc-overflow-at-floor="true"]').count()) throw new Error('Texto excedendo a área da composição.');
    let clip;
    if (config.clip) {
      const bounds = await page.locator('[data-canvas-card]').evaluateAll((cards) => cards.slice(0, 3).map((card) => {
        const rect = card.getBoundingClientRect();
        return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom };
      }));
      const x = Math.floor(Math.min(...bounds.map((rect) => rect.x)) - 4);
      const y = Math.floor(Math.min(...bounds.map((rect) => rect.y)) - 8);
      const right = Math.ceil(Math.max(...bounds.map((rect) => rect.right)) + 4);
      const bottom = Math.ceil(Math.max(...bounds.map((rect) => rect.bottom)) + 8);
      clip = { x, y, width: right - x, height: bottom - y };
      console.log(`Enquadramento ${JSON.stringify(clip)}; saída ${clip.width * 2} × ${clip.height * 2}.`);
    }
    const png = path.join(temporaryDir, `${config.filename}.png`);
    const webp = path.join(outputDir, `${config.filename}.webp`);
    await page.screenshot({ path: png, type: 'png', ...(clip ? { clip } : {}) });
    const conversion = spawnSync('cwebp', ['-quiet', '-q', '92', '-m', '6', png, '-o', webp], { encoding: 'utf8' });
    if (conversion.status !== 0) throw new Error(`cwebp: ${conversion.stderr}`);
    console.log(`${path.relative(root, webp)} (${(await stat(webp)).size} bytes)`);
    if (config.clip && process.env.MOONT_CAPTURE_SKIP_EXPORTS !== '1') {
      await mkdir(exportDir, { recursive: true });
      for (let index = 0; index < doc.slides.length; index += 1) {
        const [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 30_000 }),
          page.getByRole('button', { name: `Baixar card ${index + 1}`, exact: true }).click(),
        ]);
        const destination = path.join(exportDir, `slide-${String(index + 1).padStart(2, '0')}.png`);
        await download.saveAs(destination);
        console.log(`Exportação nativa: ${destination}`);
      }
    }
    await context.close();
  }
} finally {
  if (browser) await browser.close();
  if (server) await server.close();
  await rm(temporaryDir, { recursive: true, force: true });
}
