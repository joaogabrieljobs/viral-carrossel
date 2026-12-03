import { selectEditorMode } from './helpers/project-entry.js';
import { creativeDirectorReply, isCreativeDirectorPrompt } from './helpers/creative-director.js';
import { test, expect } from '@playwright/test';
import { mockEditorApi as mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
const session = { ...SESSAO_ATIVA, tier: 'creator', imageQuota: { limit: 50, remaining: 50, used: 0 } };
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const draft = (version = 'Original') => ({
  slides: [1, 2, 3].map(i => ({ title: `${version} ${i}`, // Textos distintos por card: frase igual em 3+ cards pede reparo de repetição.
  subtitle: ['Crie imagens no MUSA 1.', 'Monte personagens no estúdio 2.', 'Publique seu mundo criativo 3.'][i - 1], imageQuery: 'expressive three dimensional orange imaginary world inside a creative studio' })),
  caption: 'Explore seu mundo criativo no MUSA.',
  projectDesign: { titleFont: 'Anton', bodyFont: 'Inter', titleWeight: 400, titleCase: 'upper', accent: '#FF5C00', layout: 'fullbleed' },
});
const doc = page => page.evaluate(() => {
  const lib = JSON.parse(localStorage.getItem('vc_library') || '[]');
  return (lib.find(e => e.id === localStorage.getItem('vc_active_doc_id')) || lib[0])?.doc;
});
async function enterSavedProject(page) {
  await page.getByRole('button', { name: 'Abrir um projeto', exact: true }).click();
  await page.getByRole('button', { name: 'Abrir Carrossel', exact: true }).first().click();
}
async function openEditor(page, extra) {
  await mockApi(page, { session, extra });
  await page.goto('/?app=1');
  await enterSavedProject(page);
  await selectEditorMode(page, 'diretor');
  await page.getByRole('tab', { name: /^Narrativa$/i }).first().click();
}
async function openPanel(page, label) {
  const button = page.getByRole('button', { name: label }).first();
  if (await button.getAttribute('aria-expanded') !== 'true') await button.click();
}
async function prompt(page) {
  await selectEditorMode(page, 'diretor');
  await page.getByRole('tab', { name: /^Narrativa$/i }).first().click();
  await openPanel(page, /PROMPT PARA GERAR/i);
  await page.getByLabel('Prompt para gerar', { exact: true }).fill('CRIE 3 CARDS ANUNCIANDO O MUSA');
}
const generate = page => page.getByRole('button', { name: /Gerar com contexto e referências/i }).click();
async function openFold(page, title) {
  const summary = page.locator('summary').filter({ has: page.getByText(title, { exact: true }) }).first();
  if (!await summary.evaluate(node => node.parentElement.open)) await summary.click();
}
async function projectContext(page, sections = []) {
  await selectEditorMode(page, 'diretor');
  await page.getByRole('tab', { name: /^Marca$/i }).first().click();
  await openFold(page, 'Deste projeto');
  for (const section of sections) await openFold(page, section);
}
async function cardLogo(page) {
  await selectEditorMode(page, 'diretor');
  await page.getByRole('tab', { name: /^Marca$/i }).first().click();
  await openFold(page, 'Logo nos cards');
}

test('editor mostra a prévia enquanto a revisão espera e só aplica o texto final', async ({ page }) => {
  test.setTimeout(60_000);
  let releaseReview;
  const reviewing = new Promise(resolve => { releaseReview = resolve; });
  let requestedReview = false;
  await openEditor(page, {
    '/api/ai/compatible': async route => {
      const promptText = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      if (promptText.startsWith('REVISÃO EDITORIAL')) {
        requestedReview = true;
        await reviewing;
        return route.fulfill({ json: completion({ edits: [{ slideIndex: 0, reason: 'Clareza', title: 'Crie com o MUSA' }] }) });
      }
      return route.fulfill({ json: completion(draft('Prévia MUSA')) });
    },
  });
  await prompt(page);
  const before = await doc(page);
  await generate(page);
  await expect.poll(() => requestedReview).toBe(true);
  const preview = page.locator('#vc-cards-viewport').getByLabel('Prévia dos cards', { exact: true });
  await expect(preview.getByRole('article')).toHaveCount(3);
  await expect(preview.getByRole('article', { name: 'Card 1', exact: true })).toContainText('Prévia MUSA 1');
  expect((await doc(page)).slides).toEqual(before.slides);
  releaseReview();
  await expect.poll(async () => (await doc(page))?.slides[0]?.title).toBe('Crie com o MUSA');
  await expect(preview).toHaveCount(0);
});

// ZEUS 6 (02/12): o aviso de revisão não segura mais as imagens. Quem pediu
// "Texto e imagens" recebia só texto; o aviso continua, as imagens seguem.
test('rascunho com informação não confirmada mostra aviso persistente e gera as imagens pedidas', async ({ page }) => {
  test.setTimeout(60_000);
  const images = [];
  const unverified = draft('Crie com o MUSA');
  unverified.slides[1].subtitle = 'Sem taxas escondidas.';
  await openEditor(page, {
    '/api/ai/compatible': route => {
      const promptText = route.request().postDataJSON().payload.messages.find(message => message.role === 'user').content;
      return route.fulfill({ json:completion(promptText.startsWith('REVISÃO EDITORIAL') ? { edits:[] } : unverified) });
    },
    '/api/ai/sjinn-image': route => {
      images.push(route.request().postDataJSON());
      return route.fulfill({ json:{b64_json:PNG,mime:'image/png'} });
    },
  });
  await prompt(page);
  await page.getByRole('complementary').getByRole('radio', { name:'Texto e imagens', exact:true }).check();
  await generate(page);
  const notice = page.getByRole('region', { name:'Revisão pendente do conteúdo', exact:true });
  await expect(notice).toContainText('Cards: 2');
  await expect.poll(() => images.length).toBeGreaterThan(0);
  await expect(page.getByRole('region', { name:'Geração em andamento', exact:true })).toHaveCount(0);
  await expect.poll(async () => (await doc(page))?.editorialReviewStatus).toBe('needs_attention');
  expect((await doc(page)).slides).toHaveLength(3);
  await page.reload();
  await enterSavedProject(page);
  await expect(notice).toContainText('Cards: 2');
  await notice.getByText('O que conferir', { exact:true }).click();
  await expect(notice).toContainText('Sem taxas escondidas');
  expect(await page.locator('[data-vc-export-tree]').textContent()).not.toContain('Rascunho preservado');
  await notice.getByRole('button', { name:'Conferi o conteúdo', exact:true }).click();
  await expect(notice).toHaveCount(0);
});

test('prévia e aviso preservam rascunho recuperado sem tratar falha de estrutura como excesso de texto', async ({ page }) => {
  test.setTimeout(60_000);
  let releaseReview;
  const reviewing = new Promise(resolve => { releaseReview = resolve; });
  let requestedReview = false;
  const incomplete = draft('Conteúdo recuperável');
  incomplete.slides = incomplete.slides.slice(0, 2);
  incomplete.slides[1].title = '';
  incomplete.slides[1].subtitle = 'Organize as referências e a direção visual do trabalho em um único lugar para desenvolver suas ideias com clareza e manter cada escolha disponível enquanto prepara o próximo conteúdo';
  await openEditor(page, {
    '/api/ai/compatible': async route => {
      const text = route.request().postDataJSON().payload.messages.find(message => message.role === 'user').content;
      if (text.startsWith('REVISÃO EDITORIAL')) {
        requestedReview = true;
        await reviewing;
        return route.fulfill({ json:completion({ edits:[] }) });
      }
      return route.fulfill({ json:completion(incomplete) });
    },
  });
  await prompt(page);
  const before = await doc(page);
  await generate(page);
  await expect.poll(() => requestedReview).toBe(true);
  const preview = page.locator('#vc-cards-viewport').getByLabel('Prévia dos cards', { exact:true });
  await expect(preview.getByRole('article')).toHaveCount(3);
  await expect(preview.getByRole('article', { name:'Card 2', exact:true })).toContainText(incomplete.slides[1].subtitle);
  expect((await doc(page)).slides).toEqual(before.slides);
  releaseReview();
  await expect.poll(async () => (await doc(page))?.editorialReviewStatus).toBe('needs_attention');
  const saved = await doc(page);
  expect(saved.slides).toHaveLength(3);
  expect([saved.slides[1].title, saved.slides[1].subtitle].join(' ')).toBe(incomplete.slides[1].subtitle);
  expect(saved.editorialReviewIssues).toEqual(expect.arrayContaining([
    expect.objectContaining({ slideIndex:null, code:'missing_slides_padded' }),
    expect.objectContaining({ slideIndex:1, kind:'recovered_title', code:'social_title_recovered' }),
  ]));
  const notice = page.getByRole('region', { name:'Revisão pendente do conteúdo', exact:true });
  await notice.getByText('O que conferir', { exact:true }).click();
  await expect(notice).toContainText('Estrutura do rascunho: a IA devolveu menos cards');
  await expect(notice).toContainText('Card 2: título recuperado automaticamente');
  await expect(notice).toContainText('Card 3: falta um título');
});

test('tema original continua sendo fonte factual no refinamento individual, em lote e na legenda', async ({ page }) => {
  test.setTimeout(60_000);
  const topic = 'Crie 3 cards sobre a clínica: 22 anos de experiência. Avaliação por R$ 399.';
  const refined = { title:'Experiência no cuidado', subtitle:'22 anos de experiência. Avaliação por R$ 399.' };
  const finalCaption = 'Conheça a clínica com 22 anos de experiência. Avaliação por R$ 399.';
  const refinementPrompts = [];
  await openEditor(page, {
    '/api/ai/compatible': route => {
      const text = route.request().postDataJSON().payload.messages.find(message => message.role === 'user').content;
      if (text.startsWith('REVISÃO EDITORIAL')) return route.fulfill({ json:completion({ edits:[] }) });
      if (text.includes('Instrução de refinamento:')) {
        refinementPrompts.push(text);
        return route.fulfill({ json:completion(refined) });
      }
      if (text.includes('Reescreva TODOS os slides do carrossel')) {
        refinementPrompts.push(text);
        return route.fulfill({ json:completion({ slides:[1,2,3].map(index => ({ ...refined, title:`Conheça o cuidado ${index}` })) }) });
      }
      if (text.startsWith('Atue como estrategista de conteúdo para Instagram. Crie a legenda')) {
        refinementPrompts.push(text);
        return route.fulfill({ json:{ choices:[{ message:{ content:finalCaption } }] } });
      }
      return route.fulfill({ json:completion({ slides:[1,2,3].map(index => ({ title:`Conheça a clínica ${index}`, subtitle:'Um cuidado pensado para você.', imageQuery:'' })), caption:'Conheça nossa proposta.' }) });
    },
  });
  await prompt(page);
  await page.getByLabel('Prompt para gerar', { exact:true }).fill(topic);
  await generate(page);
  await expect.poll(async () => (await doc(page))?.editorialContext?.topic).toBe(topic);
  await expect(page.getByRole('region', { name:'Geração em andamento', exact:true })).toHaveCount(0);
  expect((await doc(page)).material?.content || '').toBe('');

  await page.getByRole('tab', { name:/^Narrativa$/i }).first().click();
  await openPanel(page, /EDITAR CARD/i);
  await page.getByRole('button', { name:'Refinar com IA', exact:true }).first().click();
  await page.getByRole('button', { name:'Mais direto', exact:true }).click();
  await expect.poll(async () => (await doc(page))?.slides[0]?.subtitle).toBe(refined.subtitle);

  await page.getByRole('button', { name:'Refinar com IA', exact:true }).last().click();
  await page.getByRole('button', { name:'Mais direto', exact:true }).click();
  await expect.poll(async () => (await doc(page))?.slides[2]?.title).toBe('Conheça o cuidado 3');
  await page.getByRole('button', { name:'Regerar', exact:true }).click();
  await expect.poll(async () => (await doc(page))?.caption).toBe(finalCaption);
  expect(refinementPrompts).toHaveLength(3);
  for (const text of refinementPrompts) expect(text).toContain(`<material_factual_do_usuario>\n${topic}`);
});

test('analisar meu tom usa somente IA de texto e não inicia carrossel', async ({ page }) => {
  const textOnlySession = {
    ...SESSAO_ATIVA,
    tier: 'essential',
    imageQuota: { limit: 0, remaining: 0, used: 0 },
  };
  let releaseAnalysis;
  let analysisStarted = false;
  const prompts = [];
  const pending = new Promise((resolve) => { releaseAnalysis = resolve; });
  await mockApi(page, {
    session: textOnlySession,
    extra: {
      '/api/fetch-source': (route) => route.fulfill({
        json: {
          ok: true,
          text: 'MUSA — direção criativa para quem quer transformar ideia em linguagem visual. Clareza antes de volume. Criatividade com intenção, processo e repertório.',
        },
      }),
      '/api/ai/compatible': async (route) => {
        const promptText = route.request().postDataJSON().payload.messages.find((message) => message.role === 'user').content;
        prompts.push(promptText);
        analysisStarted = true;
        await pending;
        return route.fulfill({ json: {
          choices: [{ message: { content: `\`\`\`json
{
  "resumo": "Direto, humano e preciso",
  "traços": ["direto", "humano", "preciso",],
  "faça": "Nomeie o mecanismo com exemplos concretos.\nMostre o processo.",
  "evite": "Tom de guru e frases vazias",
  "estilo_cta": "Convide para um próximo passo simples",
  "frases_exemplo": ["Clareza antes de volume.",],
}
\`\`\`` } }],
        } });
      },
    },
  });
  await page.goto('/?app=1');
  await enterSavedProject(page);
  const before = await doc(page);
  await page.getByRole('button', { name: /Usar publicações para extrair o DNA/i }).click();
  await page.getByLabel('Links do perfil e das publicações').fill('https://instagram.com/musa.exemplo');
  const analyzeButton = page.getByRole('button', { name: 'Analisar meu tom', exact: true });
  await expect(analyzeButton).toBeVisible();
  await analyzeButton.click();
  await expect.poll(() => analysisStarted).toBe(true);
  await expect(page.getByRole('button', { name: /Analisando/i })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Análise de tom em andamento' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar análise' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0);
  expect((await doc(page)).slides).toEqual(before.slides);
  releaseAnalysis();
  await expect(page.getByText('Confirme o tom antes de salvar', { exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '1 fonte lida' })).toBeVisible();
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).toContain('estrategista de voz de marca');
  expect(prompts[0]).toContain('https://instagram.com/musa.exemplo');
  expect(prompts[0]).toContain('Clareza antes de volume');
  expect(prompts[0]).not.toContain('Crie um carrossel de');
  expect((await doc(page)).slides).toEqual(before.slides);
  await page.getByRole('button', { name: 'Salvar tom da marca', exact: true }).click();
  await expect.poll(async () => page.evaluate(() => {
    const brands = JSON.parse(localStorage.getItem('vc_brands') || '[]');
    const activeId = JSON.parse(localStorage.getItem('vc_active_brand_id') || '"default"');
    return brands.find((item) => item.id === activeId)?.brandTone?.summary || '';
  })).toBe('Direto, humano e preciso');
});

test('objetivo do Criar rápido aplica e persiste o modo narrativo sugerido', async ({ page }) => {
  const prompts = [];
  await mockApi(page, {
    session,
    extra: {
      '/api/ai/compatible': (route) => {
        const promptText = route.request().postDataJSON().payload.messages.find((message) => message.role === 'user').content;
        prompts.push(promptText);
        return route.fulfill({
          json: completion(promptText.startsWith('REVISÃO EDITORIAL')
            ? { edits: [] }
            : {
                slides: Array.from({ length: 6 }, (_, index) => ({
                  title: `Educativo ${index + 1}`,
                  subtitle: `Passo concreto ${index + 1}.`,
                  bodyAfterImage: index < 2 ? '' : `Aplicação prática do passo ${index + 1}, com um exemplo simples para testar hoje.`,
                  imageQuery: `editorial educational scene step ${index + 1}`,
                })),
                caption: 'Um passo por vez, com aplicação prática.',
              }),
        });
      },
    },
  });
  await page.goto('/?app=1');
  await enterSavedProject(page);
  await page.getByRole('button', { name: 'Educar', exact: true }).click();
  await expect(page.getByLabel('Pedido para gerar carrossel', { exact: true })).toHaveValue(/carrossel educativo/i);
  await expect.poll(async () => (await doc(page))?.quickNarrativeMode).toBe('how_to');
  await page.getByRole('button', { name: 'Gerar carrossel', exact: true }).click();
  await expect.poll(async () => (await doc(page))?.slides[0]?.title).toBe('Educativo 1');
  expect(prompts[0]).toContain('Ensine o procedimento na ordem em que o leitor pode executá-lo.');
});

test('roteiro inline com rótulos equivalentes define quantidade, ordem e fidelidade', async ({ page }) => {
  const prompts = [];
  const scriptedDraft = {
    slides: [
      { title: 'Abra com a mudança', subtitle: 'Apresente o novo cenário.', imageQuery: '' },
      { title: 'Explique a consequência', subtitle: 'Mostre o impacto para o público.', imageQuery: '' },
      { title: 'Convide para agir', subtitle: 'Encerre com o próximo passo.', imageQuery: '' },
    ],
    caption: 'Uma sequência fiel ao roteiro.',
  };
  await openEditor(page, {
    '/api/ai/compatible': route => {
      const text = route.request().postDataJSON().payload.messages.find(message => message.role === 'user').content;
      prompts.push(text);
      return route.fulfill({ json: completion(text.startsWith('REVISÃO EDITORIAL') ? { edits: [] } : scriptedDraft) });
    },
  });
  await openPanel(page, /PROMPT PARA GERAR/i);
  await page.getByLabel('Prompt para gerar', { exact: true }).fill(
    'Carrossel 01; Abra com a mudança. Página 02; Explique a consequência. Post 03; Convide para agir.',
  );
  page.once('dialog', async dialog => {
    expect(dialog.message()).toMatch(/use esses blocos/i);
    await dialog.accept();
  });
  await generate(page);

  await expect.poll(async () => (await doc(page))?.slides.length).toBe(3);
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0);
  expect(prompts).toHaveLength(2);
  expect(prompts[0]).toContain('ROTEIRO EXPLÍCITO POR CARD');
  expect(prompts[0]).toContain('exatamente 3 cards');
  expect(prompts[1]).toContain('ROTEIRO EXPLÍCITO');
  expect(prompts[0].indexOf('Abra com a mudança')).toBeLessThan(prompts[0].indexOf('Explique a consequência'));
  expect(prompts[0].indexOf('Explique a consequência')).toBeLessThan(prompts[0].indexOf('Convide para agir'));
  expect(prompts[1]).toContain('Não funda, reordene, mova para outro card nem omita um bloco');
});

test('roteiro por card mantém blocos que ultrapassam o limite do tema curto', async ({ page }) => {
  const prompts = [];
  const finalInstruction = 'Feche com a ação que a pessoa deve realizar agora.';
  await mockApi(page, {
    session,
    extra: {
      '/api/ai/compatible': route => {
        const text = route.request().postDataJSON().payload.messages.find(message => message.role === 'user').content;
        prompts.push(text);
        return route.fulfill({ json: completion(text.startsWith('REVISÃO EDITORIAL')
          ? { edits: [] }
          : {
              slides: [
                { title: 'Contexto', subtitle: 'Primeiro bloco.', imageQuery: '' },
                { title: 'Ação', subtitle: finalInstruction, imageQuery: '' },
              ],
              caption: 'Roteiro completo.',
            }) });
      },
    },
  });
  await page.goto('/?app=1');
  await enterSavedProject(page);
  const request = `Card 01; ${'contexto '.repeat(190)}\nCard 02; ${finalInstruction}`;
  await page.getByLabel('Pedido para gerar carrossel', { exact: true }).fill(request);
  await expect(page.getByText(/Roteiro reconhecido: 2 cards/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Gerar carrossel', exact: true }).click();

  await expect.poll(async () => (await doc(page))?.slides.length).toBe(2);
  expect(request.length).toBeGreaterThan(1500);
  expect(prompts[0]).toContain(finalInstruction);
  expect(prompts[0]).toContain('ROTEIRO EXPLÍCITO POR CARD');
});

// Somente APIs mockadas: nenhum crédito real e nenhuma conta de produção.
test('remix exige escolha, mantém visual e usa contexto/referências atuais nas imagens', async ({ page }) => {
  test.setTimeout(90_000);
  const prompts = [], imageRequests = [], directorPrompts = [];
  let version = 0;
  await openEditor(page, {
    '/api/ai/compatible': route => {
      const p = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      // Diretor criativo do carrossel (03/12): só na geração nova com imagens.
      if (isCreativeDirectorPrompt(p)) { directorPrompts.push(p); return route.fulfill({ json: completion(creativeDirectorReply(p)) }); }
      prompts.push(p);
      return route.fulfill({ json: completion(p.startsWith('REVISÃO EDITORIAL') ? { edits: [] } : draft(`Versão ${++version}`)) });
    },
    '/api/ai/sjinn-image': route => {
      imageRequests.push(route.request().postDataJSON());
      return route.fulfill({ json: { b64_json: PNG, mime: 'image/png' } });
    },
  });
  await projectContext(page, ['Brief', 'Estilo visual', 'Referências']);
  await page.getByLabel('Nome do contexto', { exact: true }).fill('MUSA');
  await page.getByLabel('Brief do projeto').fill('# MUSA\nStudio de imagem, vídeo e áudio. Não invente preços.');
  await page.getByLabel('Estilo visual do projeto').fill('3D expressivo, laranja, tipografia Anton.');
  await page.locator('input[accept="image/*"][multiple]').first().setInputFiles([
    { name: 'mood-a.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') },
    { name: 'mood-b.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') },
  ]);
  await expect(page.getByRole('button', { name: 'Remover mood-b.png', exact: true })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Contexto ativo' })).toContainText('MUSA — Contexto ON');
  await prompt(page);
  await expect(page.getByRole('complementary').getByRole('radio', { name: 'Só texto', exact: true })).toBeChecked();
  await page.getByRole('complementary').getByRole('radio', { name: 'Texto e imagens', exact: true }).check();
  await page.screenshot({ path: '/tmp/viral-generation-prompt.png' });
  await generate(page);
  await expect.poll(async () => (await doc(page))?.slides.filter(s => s.bgImageId).length).toBe(3);
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0);
  const before = await doc(page);
  await openPanel(page, /EDITAR CARD/i);
  const tones = page.getByRole('group', { name: 'Tom do remix' });
  await expect(tones.getByRole('button')).toHaveCount(8);
  await tones.getByRole('button', { name: 'Leve', exact: true }).click();
  expect(prompts).toHaveLength(2);
  expect(directorPrompts, 'geração nova com imagens: uma chamada do diretor').toHaveLength(1);
  await expect(page.getByRole('complementary').getByRole('radio', { name: 'Só texto', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Refazer só texto', exact: true }).click();
  await expect.poll(async () => (await doc(page))?.slides[0].title).toBe('Versão 2 1');
  const after = await doc(page);
  expect(imageRequests).toHaveLength(3);
  expect(after.brand).toEqual(before.brand);
  expect(after.visualPreset).toEqual(before.visualPreset);
  for (let i = 0; i < 3; i++) {
    const withoutCopy = ({ title, subtitle, bodyAfterImage, ...rest }) => rest;
    expect(withoutCopy(after.slides[i])).toEqual(withoutCopy(before.slides[i]));
  }
  expect(prompts[2]).toContain('REMIX DO CARROSSEL ATUAL');
  expect(prompts[2]).toContain('Não invente preços');
  await projectContext(page, ['Estilo visual']);
  await page.getByLabel('Estilo visual do projeto').fill('Colagem de papel laranja, recortes com textura.');
  await page.getByRole('tab', { name: /^Narrativa$/i }).first().click();
  await openPanel(page, /EDITAR CARD/i);
  await tones.getByRole('button', { name: 'Comercial', exact: true }).click();
  await page.getByRole('complementary').getByRole('radio', { name: 'Texto e imagens', exact: true }).check();
  await page.getByRole('button', { name: 'Refazer texto e imagens', exact: true }).click();
  await expect.poll(() => imageRequests.length).toBe(6);
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0);
  expect(prompts[4]).toContain('Colagem de papel laranja');
  expect(prompts[4]).not.toContain('variação solicitada: leve');
  for (const request of imageRequests.slice(3)) {
    expect(request.imageList).toHaveLength(2);
    expect(request.prompt).toContain('Colagem de papel laranja');
  }
  expect((await doc(page)).slides.map(s => s.canvas)).toEqual(before.slides.map(s => s.canvas));
  expect(directorPrompts, 'refazer não chama o diretor').toHaveLength(1);
});

test('prompt tem modos persistidos, Nenhum não impõe método e só texto não pede imagens', async ({ page }) => {
  const prompts = [], images = [];
  await openEditor(page, {
    '/api/ai/compatible': route => {
      const p = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      prompts.push(p);
      return route.fulfill({ json: completion(p.startsWith('REVISÃO EDITORIAL') ? { edits: [] } : draft()) });
    },
    '/api/ai/sjinn-image': route => { images.push(1); return route.fulfill({ json: { b64_json: PNG } }); },
  });
  await prompt(page);
  const modes = page.getByLabel('Modo narrativo', { exact: true });
  await expect(modes).toHaveValue('none');
  await generate(page);
  await expect.poll(async () => (await doc(page))?.slides.length).toBe(3);
  expect(prompts[0]).toContain('SEM MODO NARRATIVO');
  expect(prompts[0]).not.toContain('MÉTODO — Explicar com autoridade');
  expect(images).toHaveLength(0);
  await prompt(page);
  await modes.selectOption('storytelling');
  await generate(page);
  const replace = page.getByRole('dialog', { name: 'Substituir os cards?', exact: true });
  await expect(replace).toBeVisible();
  expect(prompts).toHaveLength(2);
  await replace.getByRole('button', { name: 'Substituir', exact: true }).click();
  await expect.poll(() => prompts.length).toBe(4);
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0);
  expect(prompts[2]).toContain('MÉTODO — Contar uma história');
  await expect.poll(async () => (await doc(page))?.quickNarrativeMode).toBe('storytelling');
  await page.reload();
  await enterSavedProject(page);
  await page.getByRole('tab', { name: /^Narrativa$/i }).first().click();
  await openPanel(page, /PROMPT PARA GERAR/i);
  await expect(modes).toHaveValue('storytelling');
});

test('cancelar é global, descarta texto atrasado e libera uma nova geração', async ({ page }) => {
  let release, started = false, draftCalls = 0;
  const pending = new Promise(resolve => { release = resolve; });
  await openEditor(page, { '/api/ai/compatible': async route => {
    const p = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
    if (p.startsWith('REVISÃO EDITORIAL')) return route.fulfill({ json: completion({ edits: [] }) });
    draftCalls++;
    if (draftCalls === 1) { started = true; await pending; }
    await route.fulfill({ json: completion(draft(draftCalls === 1 ? 'Atrasada' : 'Nova')) }).catch(() => {});
  } });
  const before = await doc(page);
  await prompt(page);
  await generate(page);
  await expect.poll(() => started).toBe(true);
  await page.getByRole('tab', { name: /^Visual$/i }).first().click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Cancelar geração', exact: true })).toBeVisible();
  await page.screenshot({ path: '/tmp/viral-cancel-mobile.png' });
  await page.getByRole('button', { name: /Cancelar (?:geração|operação)/i }).click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0);
  release();
  await page.getByRole('tab', { name: /^Narrativa$/i }).first().click();
  await expect(page.getByLabel('Prompt para gerar', { exact: true })).toBeEnabled();
  await expect(page.getByLabel('Prompt para gerar', { exact: true })).toHaveValue('CRIE 3 CARDS ANUNCIANDO O MUSA');
  expect((await doc(page)).slides).toEqual(before.slides);
  await generate(page);
  await expect.poll(async () => (await doc(page))?.slides[0].title).toBe('Nova 1');
  expect(draftCalls).toBe(2);
});

test('cancelar imagens para a fila e mantém imagens já concluídas', async ({ page }) => {
  let imageCalls = 0, release;
  const pending = new Promise(resolve => { release = resolve; });
  await openEditor(page, {
    '/api/ai/compatible': route => {
      const p = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      return route.fulfill({ json: completion(p.startsWith('REVISÃO EDITORIAL') ? { edits: [] } : draft()) });
    },
    '/api/ai/sjinn-image': async route => {
      imageCalls++;
      if (imageCalls === 2) await pending;
      await route.fulfill({ json: { b64_json: PNG, mime: 'image/png' } }).catch(() => {});
    },
  });
  await prompt(page);
  await page.getByRole('complementary').getByRole('radio', { name: 'Texto e imagens', exact: true }).check();
  await generate(page);
  await expect.poll(() => imageCalls).toBe(2);
  await page.getByRole('tab', { name: /^Marca$/i }).first().click();
  await page.getByRole('button', { name: 'Cancelar geração', exact: true }).click();
  release();
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0);
  await expect.poll(async () => (await doc(page))?.slides.filter(s => s.bgImageId).length).toBe(1);
  expect(imageCalls).toBe(2);
  expect((await doc(page)).slides.some(s => s.bgImageFailed)).toBe(false);
});

test('cancelar Gerar imagens do Criador não inicia o card seguinte', async ({ page }) => {
  let imageCalls = 0;
  let releaseFirstImage;
  const firstImagePending = new Promise(resolve => { releaseFirstImage = resolve; });
  await openEditor(page, {
    '/api/ai/compatible': route => {
      const p = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      return route.fulfill({ json: completion(p.startsWith('REVISÃO EDITORIAL') ? { edits: [] } : draft()) });
    },
    '/api/ai/sjinn-image': async route => {
      imageCalls++;
      if (imageCalls === 1) await firstImagePending;
      await route.fulfill({ json: { b64_json: PNG, mime: 'image/png' } }).catch(() => {});
    },
  });
  await prompt(page);
  await generate(page);
  await expect.poll(async () => (await doc(page))?.slides[0]?.title).toBe('Original 1');

  await selectEditorMode(page, 'criador');
  await page.getByRole('tab', { name: /^Início$/i }).first().click();
  await page.getByRole('button', { name: 'Gerar imagens', exact: true }).click();
  await expect(page.getByText('Quais cards terão imagem?')).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar: gerar 3 imagens · 3 créditos', exact: true }).click();
  await expect.poll(() => imageCalls).toBe(1);
  await page.getByRole('button', { name: /Cancelar (?:geração|operação)/i }).click();
  releaseFirstImage();
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0);
  // Dá ao loop cancelado duas oportunidades de iniciar outro request. O teste
  // falha na regressão em que o card 2 nascia como um job novo após o cancelamento.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(imageCalls).toBe(1);
  expect((await doc(page)).slides.filter(s => s.bgImageId)).toHaveLength(0);
});

test('ações globais dos cards geram, excluem imagem e limpam texto selecionado', async ({ page }) => {
  await openEditor(page, {
    '/api/ai/compatible': route => {
      const p = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      return route.fulfill({ json: completion(p.startsWith('REVISÃO EDITORIAL') ? { edits: [] } : draft()) });
    },
    '/api/ai/sjinn-image': route => route.fulfill({ json: { b64_json: PNG, mime: 'image/png' } }),
  });
  await prompt(page);
  await generate(page);
  await expect.poll(async () => (await doc(page))?.slides[0]?.title).toBe('Original 1');

  await page.getByRole('tab', { name: /^Narrativa$/i }).first().click();
  await page.getByRole('button', { name: 'Selecionar card 1', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Desmarcar card 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Gerar imagens (1)', exact: true }).click();
  await page.getByRole('group', { name: 'Confirmar geração de imagens' })
    .getByRole('button', { name: 'Confirmar · 1 crédito', exact: true })
    .click();
  await expect.poll(async () => !!(await doc(page))?.slides[0]?.bgImageId).toBe(true);

  await page.getByRole('button', { name: 'Excluir imagens', exact: true }).click();
  await expect.poll(async () => (await doc(page))?.slides[0]?.bgImageId ?? null).toBeNull();
  await page.getByRole('button', { name: 'Limpar textos', exact: true }).click();
  await expect.poll(async () => {
    const first = (await doc(page))?.slides[0];
    return [first?.title, first?.subtitle, first?.bodyAfterImage].join('|');
  }).toBe('||');
});

test('logo PNG transparente pertence só ao card escolhido e volta no reload/backup', async ({ page }) => {
  test.setTimeout(60_000);
  await openEditor(page, { '/api/ai/compatible': route => {
    const p = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
    return route.fulfill({ json: completion(p.startsWith('REVISÃO EDITORIAL') ? { edits: [] } : draft()) });
  } });
  await prompt(page);
  await generate(page);
  await expect.poll(async () => (await doc(page))?.slides[0]?.title).toBe('Original 1');
  await cardLogo(page);
  await expect(page.getByRole('button', { name: 'Importar logo PNG neste card', exact: true })).toBeVisible();
  // Fixture com metade dos pixels transparentes; o upload não pode converter em JPEG.
  const pngData = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 20; canvas.height = 20;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#ff5500'; ctx.fillRect(0, 0, 10, 20);
    return canvas.toDataURL('image/png');
  });
  await projectContext(page, ['Logo deste projeto']);
  await page.getByLabel('Arquivo PNG ou JPEG da logo do projeto').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(pngData.split(',')[1], 'base64') });
  await expect.poll(async () => (await doc(page))?.styleKit.logo?.imageId).toBeTruthy();
  expect((await doc(page)).slides.some(s => s.logoImageId)).toBe(false);
  await cardLogo(page);
  await page.getByRole('button', { name: 'Aplicar logo do projeto neste card', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Logo deste card', exact: true })).toBeVisible();
  await expect.poll(async () => (await doc(page))?.slides[0].logoImageId).toBeTruthy();
  const saved = await doc(page);
  expect(saved.slides.filter(s => s.logoImageId)).toHaveLength(1);
  expect(saved.slides[0].logoImage).toBeUndefined();
  await page.getByLabel('Posição da logo neste card').selectOption('bl');
  await expect.poll(async () => (await doc(page))?.slides[0].logoPosition).toBe('bl');
  // A camada de logo usa <img> para preservar a nitidez no preview e no export.
  const exportedLogos = page.locator('[data-vc-export-tree] img[src^="blob:"]');
  await expect.poll(async () => exportedLogos.evaluateAll(nodes => nodes.filter(img => img.complete && img.naturalWidth > 0).length)).toBe(1);
  await page.screenshot({ path: '/tmp/viral-project-logo.png' });
  const alpha = await page.getByRole('img', { name: 'Logo deste card', exact: true }).evaluate(img => {
    const canvas = document.createElement('canvas'); canvas.width = 20; canvas.height = 20;
    const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
    return ctx.getImageData(15, 10, 1, 1).data[3];
  });
  expect(alpha).toBe(0);
  await page.reload();
  await enterSavedProject(page);
  await cardLogo(page);
  await expect(page.getByRole('img', { name: 'Logo deste card', exact: true })).toBeVisible();
  await expect(page.getByLabel('Posição da logo neste card')).toHaveValue('bl');
  await page.getByRole('button', { name: /^Card 2 de / }).click();
  await expect(page.getByRole('button', { name: 'Importar logo PNG neste card', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Logo deste card', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Aplicar logo do projeto neste card', exact: true }).click();
  await expect.poll(async () => (await doc(page))?.slides[1].logoImageId).toBe(saved.slides[0].logoImageId);
  expect((await doc(page)).slides[2].logoImageId).toBeFalsy();
  await page.getByRole('button', { name: 'Abrir biblioteca de projetos salvos', exact: true }).click();
  const downloadReady = page.waitForEvent('download');
  await page.getByTitle('Exportar toda a biblioteca como JSON', { exact: true }).click();
  const download = await downloadReady;
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const backup = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(backup.docs[0].doc.styleKit.logo.dataUrl).toBe(pngData);
  expect(backup.docs[0].doc.slides[0].logoImage).toBe(pngData);
  expect(backup.docs[0].doc.slides[0].logoImageId).toBeUndefined();
  await page.locator('input[accept=".json,application/json"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await expect.poll(async () => (await doc(page))?.slides[0].logoImageId).not.toBe(saved.slides[0].logoImageId);
  await cardLogo(page);
  await page.getByRole('button', { name: /^Card 1 de / }).click();
  await expect(page.getByRole('img', { name: 'Logo deste card', exact: true })).toBeVisible();
});

test('Prender atenção recupera títulos ausentes dos cards 3–5 sem perder texto nem markup', async ({ page }) => {
  const prompts = [];
  const subtitles = [
    'Seu cliente procura no Google.', 'Seu endereço precisa ser encontrado.',
    'Fora do algoritmo. Seu site continua acessível pelo link.',
    'Uma *porta de entrada de verdade*. Horários e contatos em um só lugar.',
    'Da descoberta à conversa. Visite get_webexpresso.com para saber mais.',
  ];
  const generated = {
    slides: subtitles.map((subtitle, index) => ({
      title: index < 2 ? `Halloween WebExpresso ${index + 1}` : index === 3 ? 'Seu título aqui' : '',
      subtitle, bodyAfterImage: index < 2 ? '' : 'O plano está em estudo.', imageQuery: '',
    })),
    caption: 'A campanha de Halloween da WebExpresso.',
  };
  await openEditor(page, { '/api/ai/compatible': route => {
    const text = route.request().postDataJSON().payload.messages.find(message => message.role === 'user').content;
    prompts.push(text);
    return route.fulfill({ json: completion(text.startsWith('REVISÃO EDITORIAL') ? { edits: [] } : generated) });
  } });
  await openPanel(page, /PROMPT PARA GERAR/i);
  await page.getByLabel('Prompt para gerar', { exact: true }).fill('Crie 5 cards sobre a campanha Halloween WebExpresso.');
  await page.getByLabel('Modo narrativo', { exact: true }).selectOption('viral');
  await generate(page);
  await expect.poll(async () => (await doc(page))?.slides.length).toBe(5);
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0);
  const saved = await doc(page);
  expect(saved.mode).toBe('viral');
  expect(saved.slides.slice(2).map(slide => slide.title)).toEqual([
    'Fora do algoritmo.', 'Uma *porta de entrada de verdade*.', 'Da descoberta à conversa.',
  ]);
  for (let index = 2; index < 5; index++) {
    expect([saved.slides[index].title, saved.slides[index].subtitle].join(' ')).toBe(subtitles[index]);
    expect(saved.slides[index].bodyAfterImage).toBe('O plano está em estudo.');
  }
  expect(prompts).toHaveLength(2);
  expect(prompts[0]).toContain('"title" OBRIGATÓRIO');
  expect(prompts[1]).toMatch(/TODOS os cards(?:, em qualquer modo narrativo,)? exigem title curto/);
  const fourth = page.locator(`main [data-vc-card-surface="${saved.slides[3].id}"]`);
  await expect(fourth.locator('[data-vc-italic]')).toHaveText('porta de entrada de verdade');
  await expect(fourth).not.toContainText('*');
  await page.reload();
  await enterSavedProject(page);
  await expect.poll(async () => (await doc(page))?.slides.slice(2).map(slide => slide.title)).toEqual(saved.slides.slice(2).map(slide => slide.title));
  await expect(fourth.locator('[data-vc-italic]')).toHaveText('porta de entrada de verdade');
  expect(prompts).toHaveLength(2);
});
