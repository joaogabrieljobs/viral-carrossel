// Quantidade de imagens "na maioria dos slides" (02/12, depois do ZEUS 8): o
// roteiro pediu foto em 14 de 15 slides, mas só o Modular abria espaço para a
// foto ao lado dos ícones; nenhuma família fazia isso com etapas. Agora, com
// essa escolha, ícones e etapas de qualquer família com faixa larga de
// evidência (Executiva, Tipográfica e Modular) dividem a faixa com uma foto
// pequena; a foto pedida vem antes da família proposta. Gera um deck pelo
// assistente (IA e imagens simuladas) e confere a geometria desenhada de cada
// página: foto sem cobrir texto e texto dentro do slide.
// Capturas em test-results/foto-ao-lado-dos-blocos/ para conferir a olho.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { mkdirSync } from 'node:fs';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { presentationBatch } from './helpers/presentation-batches.js';
import { creativeDirectorReply, isCreativeDirectorPrompt } from './helpers/creative-director.js';
import { PRESENTATION_PLAN_FREE_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';

const OUT = 'test-results/foto-ao-lado-dos-blocos';
const session = { ...SESSAO_ATIVA, tier: 'creator', imageQuota: { limit: 50, used: 0, remaining: 50 } };
const photo = fs.readFileSync(new URL('../../public/landing/moont-v3/source/02-crossing-evening.webp', import.meta.url)).toString('base64');
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const library = page => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]'));
const NOME = 'Foto ao lado dos blocos';
const ICONS_A = { type: 'icons', items: [
  { title: 'Esquece tudo', body: 'Cada conversa começa do zero', icon: 'message-circle' },
  { title: 'Só responde', body: 'Não executa ações reais', icon: 'clock' },
  { title: 'Paga caro', body: 'Modelo de ponta para tudo', icon: 'dollar-sign' },
  { title: 'Sem confiança', body: 'Ninguém delega dados sensíveis', icon: 'shield' },
] };
// ZEUS (02/12): 4 ícones com texto longo ao lado da foto partiam a palavra
// e cortavam os círculos no alto. Com a medida, a foto só abre se o bloco couber.
const ICONS_B = { type: 'icons', items: [
  { title: 'Sem migração', body: 'Usa arquivos, logins e conversas que já estão na máquina.', icon: 'shield' },
  { title: 'Modelos locais', body: 'Roda na própria máquina quando falta internet ou a tarefa não precisa sair.', icon: 'zap' },
  { title: 'Ecossistema aberto', body: 'Conectores padrão MCP, habilidades e plugins ampliam capacidades.', icon: 'globe' },
  { title: 'Dados sob controle', body: 'Memória e histórico ficam no computador do cliente.', icon: 'book-open' },
] };
const STEPS_A = { type: 'steps', items: [
  { title: 'Gratuito e local', body: 'Modelos que rodam no próprio computador, sem custo por tarefa.' },
  { title: 'Padrão', body: 'Modelos pagos de custo baixo para tarefas do dia a dia.' },
  { title: 'Avançado', body: 'Modelos de ponta, usados só quando os anteriores falham.' },
] };
const STEPS_B = { type: 'steps', items: [
  { title: 'Conversa', body: 'Em português, por texto ou voz.' },
  { title: 'Age', body: 'Nos arquivos, navegador, WhatsApp, agenda e e-mail.' },
  { title: 'Lembra', body: 'Do negócio, das preferências e do que já foi feito.' },
  { title: 'Pede licença', body: 'Antes de qualquer coisa que não dá para desfazer.' },
] };
const blockText = block => block.items.map(item => `${item.title}: ${item.body}.`).join(' ');
// Capa, meio (posição 4, sem bloco) e fecho em foto cheia; ícones e etapas entre eles.
const BLOCKS = [null, ICONS_A, STEPS_A, null, ICONS_B, STEPS_B, null];
const COUNT = BLOCKS.length;
const TEMA = `Apresentar o assistente ZEUS para donos de pequenos negócios. ${[ICONS_A, STEPS_A, ICONS_B, STEPS_B].map(blockText).join(' ')}`;
// Famílias propostas de propósito fora das três que desenham a foto ao lado do bloco.
const PROPOSED = ['editorial', 'swiss', 'cultural', 'technical'];
const BLOCK_POSITIONS = BLOCKS.flatMap((block, i) => (block ? [i] : []));
const DESIGN = BLOCKS.map((block, i) => (block
  ? { family: PROPOSED[BLOCK_POSITIONS.indexOf(i)], ground: 'bg', photo: 'small', block: block.type, emphasis: [], icons: block.type === 'icons' ? block.items.map(item => item.icon) : [] }
  : { family: i === 0 ? 'editorial' : 'executive', ground: 'bg', photo: 'half', block: 'none', emphasis: [], icons: [] }));
const plano = () => ({
  schemaVersion: 3, promptVersion: PRESENTATION_PLAN_FREE_PROMPT_VERSION,
  objective: 'Apresentar o ZEUS.', audience: 'Donos de pequenos negócios.', thesis: 'Um assistente que age.',
  rules: [], evidence: [], gaps: [],
  deckDesign: {
    palette: { bg: '#F7F3EA', surface: '#E2D7C1', ink: '#1A1712', muted: '#4E4738', accent: '#1D3BFF', accent2: '#1F4E5F', inverse: '#1A1712', inverseInk: '#F7F3EA' },
    fonts: { display: 'Space Grotesk', text: 'IBM Plex Sans' },
    mood: 'Bright studio light, cobalt and lemon accents, friendly editorial framing.',
  },
  slides: DESIGN.map((design, i) => ({
    index: i + 1, visualRole: i === 0 ? 'cover' : i === COUNT - 1 ? 'closing' : 'content',
    purpose: i === 0 ? 'introduction' : i === COUNT - 1 ? 'decision' : 'solution',
    question: `Pergunta ${i + 1}?`, keyMessage: `Mensagem ${i + 1}.`, evidenceIds: [],
    scene: { subject: `small business owner ${i + 1}`, action: 'working at the counter', setting: 'neighbourhood shop', shot: 'medium' },
    avoid: '', design,
  })),
});
const TEXTOS = [
  ['ZEUS, o assistente que trabalha por você', 'Conversa, age, lembra e trabalha sozinho, no seu computador.'],
  ['A IA de hoje **conversa muito e faz pouco**', 'Ferramentas que não se falam: cada conversa começa do zero e nada é executado.'],
  ['Cada pedido vai para o **modelo mais barato capaz**', 'Do gratuito e local ao avançado, sobe só quando o anterior falha.'],
  ['O ZEUS trabalha enquanto você cuida do negócio', 'Um assistente no seu computador que conversa, age e pede licença.'],
  ['O que é difícil de copiar está na **combinação**', 'Arquivos, logins e conversas já moram no computador do dono do negócio, e os dados ficam com o cliente.'],
  ['Um assistente que **age de verdade**', 'Conversa, age, lembra e pede licença antes do que não dá para desfazer.'],
  ['Um funcionário digital de confiança', 'Conhece o negócio, faz o trabalho repetitivo e pede licença para o que importa.'],
];
const TEXTO = i => TEXTOS[i];
const redacao = () => ({
  slides: Array.from({ length: COUNT }, (_, i) => {
    const [title, subtitle] = TEXTO(i);
    return { title, subtitle, bodyAfterImage: '', imageQuery: '', presentationBlocks: BLOCKS[i] ? [BLOCKS[i]] : [], speakerNotes: '' };
  }),
  caption: 'ZEUS.',
});

test('"Na maioria dos slides": capa, meio e fecho em foto de tela cheia e páginas de ícones e de etapas com foto pequena ao lado do bloco', async ({ page }) => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  await page.setViewportSize({ width: 2560, height: 1540 });
  const images = [];
  await mockApi(page, { session, extra: {
    '/api/ai/compatible': route => {
      const body = route.request().postDataJSON();
      const prompt = body.payload.messages.find(m => m.role === 'user').content;
      const value = prompt.startsWith('PLANEJAMENTO ESTRUTURADO') ? plano()
        : isCreativeDirectorPrompt(prompt) ? creativeDirectorReply(prompt)
          : prompt.includes('POSIÇÕES DESTA CHAMADA: ') ? { ...redacao(), slides: presentationBatch(prompt, redacao().slides) }
            : { edits: [] };
      return route.fulfill({ json: completion(value) });
    },
    '/api/ai/sjinn-image': route => { images.push(route.request().postDataJSON()); return route.fulfill({ json: { b64_json: photo, mime: 'image/webp' } }); },
  } });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('foto-blocos')) return;
    sessionStorage.setItem('foto-blocos', '1');
    localStorage.setItem('vc_library', '[]');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_image_density', 'most');
  });
  await page.goto('/?app=1');
  await page.getByRole('button', { name: 'Criar um projeto', exact: true }).click();
  const wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  const continuar = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await wizard.getByRole('radio', { name: /^Apresentação/ }).click();
  await wizard.getByLabel(/^Nome do projeto/).fill(NOME);
  await continuar();
  await continuar();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill(TEMA);
  await continuar();
  await wizard.getByRole('radio', { name: /^Deixar o Moont organizar/ }).click();
  await continuar();
  await wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true }).fill(String(COUNT));
  await continuar();
  await wizard.getByRole('group', { name: 'Estilos para começar' }).getByRole('button', { name: /^Livre: o Moont decide/ }).click();
  await wizard.getByRole('radio', { name: /^Gerar texto e imagens/ }).click();
  // A preferência gravada no aparelho já vem marcada.
  await expect(wizard.getByRole('radio', { name: /^Na maioria dos slides/ })).toHaveAttribute('aria-checked', 'true');
  await continuar();
  await wizard.getByRole('button', { name: `Criar e gerar ${COUNT} slides`, exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 90_000 });
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME)?.doc?.presentationQuality?.renderCheckStatus, { timeout: 60_000 }).toMatch(/^(passed|needs_attention)$/);

  const doc = (await library(page)).find(p => p.name === NOME).doc;
  expect(doc.presentationPlan.imageDensity?.density).toBe('most');
  const pages = doc.slides.map((slide, i) => ({ i: i + 1, family: slide.presentationFreeDesign?.family, block: slide.presentationFreeDesign?.block,
    photo: slide.presentationFreeDesign?.photo, zones: slide.canvas?.zones }));
  // Cada página de bloco nas famílias de faixa larga ganhou foto pequena; o lote pediu uma imagem por página com foto.
  const blockPages = pages.filter(p => ['icons', 'steps'].includes(p.block));
  expect(blockPages, 'os blocos do material ficam').toHaveLength(4);
  const withPhoto = pages.filter(p => p.photo !== 'none');
  // A foto pedida vem antes da família proposta: a página de bloco vai para
  // uma família que desenha a foto ao lado do bloco.
  expect(blockPages.filter(p => p.photo === 'none').map(p => p.i), 'só o bloco longo fica sem foto, para não cortar').toEqual(blockPages.filter(p => p.photo === 'none' && p.i === 5).map(p => p.i));
  expect(blockPages.filter(p => p.photo !== 'none').length).toBeGreaterThanOrEqual(3);
  expect(new Set(blockPages.map(p => p.family)).size, 'em mais de uma família').toBeGreaterThan(1);
  await expect.poll(() => images.filter(image => image.usageContext?.cardId !== 'deck-art').length, { timeout: 60_000 }).toBe(withPhoto.length);

  // Geometria desenhada no editor: foto sem cobrir título, apoio ou bloco.
  const cards = page.locator('main [data-vc-card-surface]');
  await expect(cards).toHaveCount(COUNT);
  const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
  // Capa, meio e fecho (02/12): foto de tela cheia com o texto por cima, mesmo com outra família proposta.
  const fullPages = [pages[0], pages[3], pages[COUNT - 1]];
  expect(doc.presentationPlan.fullPhotoPages).toEqual([0, 3, COUNT - 1]);
  for (const p of fullPages) {
    expect(p, `página ${p.i}: foto cheia`).toMatchObject({ photo: 'full' });
    expect(doc.slides[p.i - 1].presentationFreeDesign.ground).toBe('photo');
    expect(['cinematic', 'photo']).toContain(p.family);
  }
  for (const p of [...fullPages, ...blockPages]) {
    const index = p.i - 1;
    await page.getByLabel('Ir para o card', { exact: true }).selectOption(String(index));
    await cards.nth(index).scrollIntoViewIfNeeded();
    while (await notices.count()) await notices.first().click();
    await page.mouse.move(5, 5);
    await page.waitForTimeout(150);
    const facts = await cards.nth(index).evaluate((card) => {
      const photoZone = card.querySelector('[data-vc-photo-zone]')?.getBoundingClientRect();
      const texts = [];
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim() || node.parentElement?.closest('button, [role="toolbar"], [role="group"]')) continue;
        const range = document.createRange(); range.selectNodeContents(node);
        for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) texts.push({ text: node.textContent.trim().slice(0, 30), l: r.left, r: r.right, t: r.top, b: r.bottom });
      }
      const frame = card.getBoundingClientRect();
      // Ícone ou item fora da faixa do bloco = cortado pelo overflow da faixa.
      const zone = card.querySelector('[data-vc-quality-zone="evidence"]')?.getBoundingClientRect();
      const clipped = zone ? [...card.querySelectorAll('[data-vc-icon], [data-vc-icons-title], [data-vc-icons-body]')]
        .filter(node => { const r = node.getBoundingClientRect(); return r.top < zone.top - 1 || r.bottom > zone.bottom + 1; }).length : 0;
      // Palavra partida em duas linhas no título dos ícones.
      const broken = [...card.querySelectorAll('[data-vc-icons-title]')].flatMap((node) => {
        const textNode = [...node.childNodes].find(child => child.nodeType === 3) || node.firstChild;
        if (!textNode || textNode.nodeType !== 3) return [];
        const out = []; let at = 0;
        for (const word of textNode.textContent.split(/(\s+)/)) {
          if (word.trim()) { const range = document.createRange(); range.setStart(textNode, at); range.setEnd(textNode, at + word.length);
            const tops = new Set([...range.getClientRects()].map(r => Math.round(r.top))); if (tops.size > 1) out.push(word); }
          at += word.length;
        }
        return out;
      });
      const inside = texts.every(r => r.l >= frame.left - 1 && r.r <= frame.right + 1 && r.t >= frame.top - 1 && r.b <= frame.bottom + 1);
      const covered = photoZone ? texts.filter(r => r.l < photoZone.right - 1 && r.r > photoZone.left + 1 && r.t < photoZone.bottom - 1 && r.b > photoZone.top + 1).map(r => r.text) : [];
      return { hasPhoto: !!photoZone && photoZone.width > 20, covered, inside, clipped, broken, photoArea: photoZone ? (photoZone.width * photoZone.height) / (frame.width * frame.height) : 0 };
    });
    await cards.nth(index).screenshot({ path: `${OUT}/${String(p.i).padStart(2, '0')}-${p.family}-${p.block}-${p.photo}.png` });
    expect(facts.inside, `página ${p.i} (${p.family}): texto dentro do slide`).toBe(true);
    expect(facts.clipped, `página ${p.i} (${p.family}): ícones e textos dentro da faixa`).toBe(0);
    expect(facts.broken, `página ${p.i} (${p.family}): nenhuma palavra partida`).toEqual([]);
    if (p.photo !== 'none') expect(facts.hasPhoto, `página ${p.i} (${p.family}): foto desenhada`).toBe(true);
    // Na capa o texto fica sobre a foto de propósito; nas páginas de bloco, nunca.
    if (p.photo === 'small') expect(facts.covered, `página ${p.i} (${p.family}): foto não cobre texto`).toEqual([]);
    if (p.photo === 'full') expect(facts.photoArea, `página ${p.i}: foto ocupa o slide inteiro`).toBeGreaterThan(0.95);
  }
});
