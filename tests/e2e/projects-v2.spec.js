import { openProjectLibrary, createTextProject } from './helpers/project-entry.js';
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';

test.skip(process.env.VITE_PROJECTS_V2 !== 'true', 'Executar com VITE_PROJECTS_V2=true');
test.setTimeout(90_000);

const BRAND = { id: 'brand-v2', name: 'Marca teste' };
const entry = (id, name) => ({
  id, name, status: 'draft', createdAt: Date.now(), updatedAt: Date.now(),
  doc: {
    brand: BRAND, productKind: 'carrossel', fmt: 'feed',
    slides: [{ id: `${id}-slide`, num: 1, title: `Texto de ${name}`, subtitle: 'Texto preservado.' }],
    styleKit: { stylePrompt: '', contextMd: '', refImages: [], logoOnGenerate: true },
  },
});

function accountSeed() {
  return {
    rows: new Map([['p-a', { entry: entry('p-a', 'Projeto A'), version: 1 }]]),
    revision: 1,
    metaRevision: 1,
    metadata: {
      brands: [BRAND], folders: [], activeDocId: 'p-a', activeBrandId: BRAND.id,
      userProfile: null, onboardingDone: '1', modesIntroDone: '1', assetIds: [],
    },
    puts: [], deletes: [],
  };
}

async function mockV2(page, cloud, session = SESSAO_ATIVA) {
  await page.context().route('**/*', (route) => {
    const { hostname, protocol } = new URL(route.request().url());
    if (['localhost', '127.0.0.1'].includes(hostname) || !/^https?:$/.test(protocol)) return route.continue();
    return route.abort('blockedbyclient');
  });
  await mockApi(page, {
    session,
    extra: {
      '/api/projects': async (route) => {
        const request = route.request();
        const owner = request.headers()['x-project-owner'];
        if (owner !== session.customerId) return route.fulfill({ status: 409, json: { code: 'project_owner_changed' } });
        const url = new URL(request.url());
        const body = request.method() === 'GET' ? null : request.postDataJSON();
        if (request.method() === 'GET' && url.searchParams.has('id')) {
          if (cloud.projectGate) await cloud.projectGate;
          const row = cloud.rows.get(url.searchParams.get('id'));
          return row ? route.fulfill({ json: { ok: true, project: { id: row.entry.id,
            entry: row.entry, version: row.version, deleted: false } } })
            : route.fulfill({ status: 404, json: { code: 'project_not_found' } });
        }
        if (request.method() === 'GET') {
          return route.fulfill({ json: { ok: true, total: cloud.rows.size, nextCursor: null,
            projects: [...cloud.rows.values()].map((row) => ({ id: row.entry.id,
              entry: { id: row.entry.id, name: row.entry.name, status: row.entry.status },
              version: row.version, deleted: false })) } });
        }
        const id = request.method() === 'DELETE' ? body.id : body.entry.id;
        if (request.method() === 'PUT' && cloud.putGate) {
          const gate = cloud.putGate;
          cloud.putGate = null;
          cloud.putStarted = true;
          await gate;
        }
        if (request.method() === 'PUT' && cloud.tombstones?.has(id)) {
          return route.fulfill({ status: 409, json: {
            error: 'Este projeto foi excluído.', code: 'project_deleted', cloudVersion: cloud.tombstones.get(id),
          } });
        }
        const previous = cloud.rows.get(id);
        if (body.baseVersion !== (previous?.version || 0)) {
          return route.fulfill({ status: 409, json: { error: 'Projeto mudou.', code: 'project_conflict', cloudVersion: previous?.version || 0 } });
        }
        if (request.method() === 'DELETE') {
          if (cloud.forceDeleteConflictOnce) {
            cloud.forceDeleteConflictOnce = false;
            cloud.rows.set(id, { entry: entry(id, 'Versão revista'), version: 2 });
            return route.fulfill({ status: 409, json: {
              error: 'Este projeto mudou na nuvem.', code: 'project_conflict', cloudVersion: 2,
            } });
          }
          cloud.rows.delete(id);
          cloud.deletes.push(id);
          cloud.revision += 1;
          return route.fulfill({ json: { ok: true, project: { id, version: body.baseVersion + 1, deleted: true } } });
        }
        if (cloud.forceConflictOnce) {
          cloud.forceConflictOnce = false;
          cloud.rows.set(id, { entry: entry(id, 'Versão de outro dispositivo'), version: 1 });
          return route.fulfill({ status: 409, json: {
            error: 'Este projeto mudou na nuvem.', code: 'project_conflict', cloudVersion: 1,
          } });
        }
        const saved = { ...body.entry, updatedAt: Date.now() };
        cloud.rows.set(id, { entry: saved, version: body.baseVersion + 1 });
        cloud.puts.push({ id, baseVersion: body.baseVersion, fmt: body.entry.doc?.fmt });
        cloud.revision += 1;
        if (cloud.holdPutNumber === cloud.puts.length && cloud.afterPutGate) {
          await cloud.afterPutGate;
          // Este cenário recarrega a página depois do commit remoto e antes
          // da resposta. A rejeição da resposta antiga é esperada no mock.
          return route.fulfill({ json: { ok: true, project: { id, entry: saved,
            version: body.baseVersion + 1, deleted: false } } }).catch(() => {});
        }
        return route.fulfill({ json: { ok: true, project: { id, entry: saved, version: body.baseVersion + 1, deleted: false } } });
      },
      '/api/account-library-meta': (route) => {
        const request = route.request();
        if (request.headers()['x-account-owner'] !== session.customerId) {
          return route.fulfill({ status: 409, json: { code: 'account_meta_owner_changed' } });
        }
        if (request.method() === 'GET') return route.fulfill({ json: { ok: true,
          metadata: cloud.metadata, revision: cloud.metaRevision, updatedAt: Date.now() } });
        const body = request.postDataJSON();
        if (body.baseRevision !== cloud.metaRevision) return route.fulfill({ status: 409, json: {
          error: 'Metadados mudaram.', code: 'account_meta_conflict', cloudRevision: cloud.metaRevision,
        } });
        cloud.metadata = { ...cloud.metadata, ...body.metadata };
        cloud.metaRevision += 1;
        return route.fulfill({ json: { ok: true, metadata: cloud.metadata,
          revision: cloud.metaRevision, updatedAt: Date.now() } });
      },
      '/api/library-sync': async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() === 'GET' && url.searchParams.has('asset')) {
          if (cloud.assetGate) await cloud.assetGate;
          const assetId = url.searchParams.get('asset');
          if (cloud.assetGates?.get(assetId)) await cloud.assetGates.get(assetId);
          const dataUrl = cloud.assets?.get(assetId);
          return dataUrl
            ? route.fulfill({ json: { ok: true, asset: { dataUrl } } })
            : route.fulfill({ status: 404, json: { error: 'Asset não encontrado.' } });
        }
        if (request.method() === 'GET' && url.searchParams.get('full') === '1') {
          if (cloud.fullGate) await cloud.fullGate;
          return route.fulfill({ json: { ok: true, manifest: {
            vcVersion: 3, customerId: session.customerId, revision: cloud.revision,
            updatedAt: Date.now(), docs: [...cloud.rows.values()].map((row) => row.entry),
            deletedIds: cloud.deletes, folders: cloud.metadata.folders,
            brands: cloud.metadata.brands, activeDocId: cloud.metadata.activeDocId,
            activeBrandId: cloud.metadata.activeBrandId, assetIds: [],
          } } });
        }
        if (request.method() === 'GET') return route.fulfill({ json: { ok: true, empty: false,
          customerId: session.customerId, meta: { projectCount: cloud.rows.size, revision: cloud.revision } } });
        const body = request.postDataJSON();
        if (/^putasset/i.test(String(body.action))) {
          return route.fulfill({ json: { ok: true, assetId: body.assetId, complete: true } });
        }
        return route.fulfill({ status: 400, json: { error: 'Push legado não permitido no teste v2.' } });
      },
    },
  });
}

async function home(page) {
  if (!await page.locator('[data-vc-tour="account-home"]').isVisible()) {
    await page.getByRole('button', { name:'Perfil', exact:true }).first().click();
  }
  await openProjectLibrary(page);
}

test('Salvar cria só o projeto ativo; novo browser restaura e exclusão não reaparece', async ({ page, browser }) => {
  const cloud = accountSeed();
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  await createTextProject(page, { name:'Projeto novo' });
  await page.getByRole('button', { name: 'Salvar projeto agora' }).click();
  await expect.poll(() => cloud.puts.filter((item) => item.id !== 'p-a').length).toBe(1);
  expect(cloud.puts.every((item) => item.id !== 'p-a')).toBe(true);
  await page.reload();
  await home(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto novo', exact:true }).first()).toBeVisible();

  const anotherContext = await browser.newContext();
  const anotherPage = await anotherContext.newPage();
  await mockV2(anotherPage, cloud);
  await anotherPage.goto('/?app=1');
  await openProjectLibrary(anotherPage);
  await expect(anotherPage.getByRole('button', { name:'Abrir Projeto novo', exact:true }).first()).toBeVisible();
  await anotherPage.getByRole('button', { name: 'Apagar Projeto novo' }).click();
  await anotherPage.getByRole('button', { name: 'Confirmar exclusão' }).click();
  await expect.poll(() => cloud.deletes.length).toBe(1);
  await page.reload();
  await home(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto novo', exact:true })).toHaveCount(0);
  await anotherContext.close();
});

test('outra conta não recebe os projetos da primeira', async ({ page, browser }) => {
  const first = accountSeed();
  await mockV2(page, first);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();

  const other = accountSeed();
  other.rows = new Map([['p-b', { entry: entry('p-b', 'Projeto da conta B'), version: 1 }]]);
  other.metadata.activeDocId = 'p-b';
  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  await mockV2(pageB, other, { ...SESSAO_ATIVA, email: 'outra@teste.exemplo', customerId: 'cus_e2e_2' });
  await pageB.goto('/?app=1');
  await openProjectLibrary(pageB);
  await expect(pageB.getByRole('button', { name:'Abrir Projeto da conta B', exact:true }).first()).toBeVisible();
  await expect(pageB.getByRole('button', { name:'Abrir Projeto A', exact:true })).toHaveCount(0);
  await contextB.close();
});

test('abrir o projeto ativo usa a versão mais recente do servidor', async ({ page }) => {
  const cloud = accountSeed();
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  const updated = entry('p-a', 'Projeto A');
  updated.doc.slides[0].title = 'Texto vindo da nuvem';
  cloud.rows.set('p-a', { entry: updated, version: 2 });
  await page.getByRole('button', { name: 'Abrir Projeto A' }).first().click();
  await expect(page.getByText('Texto vindo da nuvem', { exact: true }).first()).toBeVisible();
});

test('entra no editor enquanto fotos demoram, mostra progresso e preserva texto editado', async ({ page }) => {
  const cloud = accountSeed();
  const withPhotos = entry('p-a', 'Projeto A');
  withPhotos.doc.slides = [
    { id: 'slide-photo-1', num: 1, title: 'Título original', bgImageAssetId: 'photo-a' },
    { id: 'slide-photo-2', num: 2, title: 'Segundo card', bgImageAssetId: 'photo-b' },
  ];
  cloud.rows.set('p-a', { entry: withPhotos, version: 1 });
  const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==';
  cloud.assets = new Map([['photo-a', pixel], ['photo-b', pixel]]);
  let releaseFirstPhoto;
  let releaseSecondPhoto;
  cloud.assetGates = new Map([
    ['photo-a', new Promise((resolve) => { releaseFirstPhoto = resolve; })],
    ['photo-b', new Promise((resolve) => { releaseSecondPhoto = resolve; })],
  ]);
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  await expect(page.getByText('Fotos: 0 de 2').first()).toBeVisible();

  await page.getByRole('button', { name: 'Abrir Projeto A' }).first().click();
  const title = page.locator('main h1[data-vc-inline-editable="true"]').first();
  await expect(title).toBeVisible({ timeout: 3_000 });
  await expect(title).toContainText('Título original');
  await expect(page.getByText('Fotos: 0 de 2').first()).toBeVisible();
  await title.dblclick();
  await expect(title).toHaveAttribute('contenteditable', 'true');
  await title.evaluate((node) => {
    node.innerText = 'Título editado durante as fotos';
    node.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });

  releaseFirstPhoto();
  await expect(page.getByText('Fotos: 1 de 2').first()).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => page.locator('[data-vc-card-surface="slide-photo-1"]').first()
    .evaluate((node) => [...node.querySelectorAll('*')].some((child) =>
      /url\(["']?(?:blob:|data:image\/)/.test(getComputedStyle(child).backgroundImage)))).toBe(true);
  await expect(page.getByText('Fotos: 1 de 2').first()).toBeVisible();

  await page.getByRole('button', { name: 'Salvar projeto agora' }).click();
  await expect.poll(() => cloud.puts.length).toBeGreaterThan(0);
  releaseSecondPhoto();
  await expect(page.getByText('Fotos: 2 de 2').first()).toBeVisible({ timeout: 20_000 });
  await expect(title).toContainText('Título editado durante as fotos');
  await expect(page.getByText(/biblioteca mudou durante o envio/i)).toHaveCount(0);
});

test('conflito 409 preserva ambas as versões como projetos separados', async ({ page }) => {
  const cloud = accountSeed();
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  await createTextProject(page, { name:'Projeto em edição' });
  cloud.forceConflictOnce = true;
  await page.getByRole('button', { name: 'Salvar projeto agora' }).click();
  // QA 24/11 (conta 2): a cópia não é mais criada sozinha; a pessoa escolhe.
  const dialog = page.getByRole('dialog', { name: 'Este projeto tem duas versões' });
  await expect(dialog).toBeVisible();
  expect(cloud.puts).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Salvar como cópia', exact: true }).click();
  await expect.poll(() => cloud.puts.length).toBe(1);
  await expect(dialog).toHaveCount(0);
  const conflicted = [...cloud.rows.values()].find((row) => row.entry.name === 'Versão de outro dispositivo');
  expect(conflicted?.version).toBe(1);
  expect([...cloud.rows.values()].some((row) => row.entry.name === 'Projeto em edição (cópia de conflito)')).toBe(true);
  await page.reload();
  await home(page);
  await expect(page.getByRole('button', { name:'Abrir Versão de outro dispositivo', exact:true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name:'Abrir Projeto em edição (cópia de conflito)', exact:true }).first()).toBeVisible();
});

test('DELETE em conflito mantém o projeto e a revisão pendente não bloqueia o boot', async ({ page }) => {
  const cloud = accountSeed();
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  cloud.forceDeleteConflictOnce = true;
  await page.getByRole('button', { name: 'Apagar Projeto A' }).click();
  await page.getByRole('button', { name: 'Confirmar exclusão' }).click();
  await expect(page.getByText(/A exclusão não foi feita/)).toBeVisible();
  expect(cloud.deletes).toHaveLength(0);
  await page.reload();
  await home(page);
  await expect(page.getByRole('button', { name:'Abrir Versão revista', exact:true }).first()).toBeVisible();
  await expect(page.getByText(/exclusão\(ões\) precisam de revisão/)).toBeVisible();
});

test('trocar formatos durante autosave protege sucessor durável e recupera reload sem cópia', async ({ page }) => {
  const cloud = accountSeed();
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Abrir Projeto A' }).first().click();
  const formats = page.getByRole('group', { name: 'Formato do card (exportação)' }).first();
  let releasePut;
  let releaseLostResponse;
  cloud.putGate = new Promise((resolve) => { releasePut = resolve; });
  cloud.holdPutNumber = 2;
  cloud.afterPutGate = new Promise((resolve) => { releaseLostResponse = resolve; });
  await formats.getByRole('button', { name: 'Apresentação 16:9', exact: true }).click();
  await expect.poll(() => cloud.putStarted, { timeout: 15_000 }).toBe(true);
  await formats.getByRole('button', { name: 'Stories', exact: true }).click();
  await formats.getByRole('button', { name: 'Feed 4:5', exact: true }).click();
  releasePut();
  await expect.poll(() => cloud.puts.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await expect.poll(() => cloud.rows.get('p-a')?.entry.doc.fmt).toBe('carrossel');
  expect(cloud.puts.slice(-2).map((item) => item.baseVersion)).toEqual([1, 2]);
  expect([...cloud.rows.keys()]).toEqual(['p-a']);
  expect(cloud.rows.get('p-a').entry.doc.slides[0].title).toBe('Texto de Projeto A');
  const readPending = () => page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('viral-carrossel-project-outbox');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('operations', 'readonly');
      const read = tx.objectStore('operations').getAll();
      read.onsuccess = () => { const rows = read.result; tx.oncomplete = () => { db.close(); resolve(rows); }; };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }));
  await expect.poll(async () => (await readPending()).map((op) => op.entry?.doc?.fmt)).toEqual(['carrossel']);
  await expect(page.getByText(/A biblioteca mudou durante a sincronização/)).toHaveCount(0);
  await expect(page.getByText('Sincronização pendente', { exact: true })).toHaveCount(0);
  await page.reload();
  releaseLostResponse();
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('vc_active_doc_id') || 'null'))).toBe('p-a');
  await expect.poll(async () => (await readPending()).length).toBe(0);
  expect([...cloud.rows.keys()]).toEqual(['p-a']);
  expect(cloud.rows.get('p-a').version).toBe(3);
  expect(cloud.puts).toHaveLength(2);
});

test('reload mantém projeto escolhido quando a lista começa por uma cópia e a preferência remota é antiga', async ({ page }) => {
  const cloud = accountSeed();
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Abrir Projeto A' }).first().click();
  const copy = { ...entry('conflict-p-a', 'Projeto A (cópia de conflito)'), conflictSourceId: 'p-a' };
  cloud.rows = new Map([['conflict-p-a', { entry: copy, version: 1 }], ...cloud.rows]);
  cloud.metadata.activeDocId = 'conflict-p-a';
  await page.reload();
  await home(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A (cópia de conflito)', exact:true }).first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('vc_active_doc_id') || 'null'))).toBe('p-a');
  expect(cloud.rows.get('p-a').entry.name).toBe('Projeto A');
  expect(cloud.rows.get('conflict-p-a').entry.name).toBe('Projeto A (cópia de conflito)');
});

test('abre projetos e textos antes de um cache de imagens travado responder', async ({ page }) => {
  const cloud = accountSeed();
  const janine = entry('p-a', 'Projeto A');
  janine.doc.slides = Array.from({ length: 23 }, (_, index) => ({
    id: `card-${index + 1}`, num: index + 1,
    title: `Texto ${index + 1}`, bgImageAssetId: 'photo-shared', bgImageId: `old-${index + 1}`,
  }));
  cloud.rows.set('p-a', { entry: janine, version: 1 });
  cloud.assets = new Map([['photo-shared', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==']]);
  await page.addInitScript(() => {
    const native = window.indexedDB;
    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      value: {
        open(name, ...args) {
          if (name === 'viral-carrossel-img') return {}; // nunca dispara success/error
          return native.open(name, ...args);
        },
        deleteDatabase(name) { return native.deleteDatabase(name); },
      },
    });
  });
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible({ timeout: 6_000 });
  await expect(page.getByText('23 cards').first()).toBeVisible({ timeout: 6_000 });
  await page.reload();
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible({ timeout: 6_000 });
  await page.getByRole('button', { name: 'Abrir Projeto A' }).first().click();
  await expect(page.locator('main h1[data-vc-inline-editable="true"]').first()).toContainText('Texto 1', { timeout: 3_000 });
  await expect(page.getByText('Fotos: 0 de 23').first()).toBeVisible();
});

test('abertura pendurada termina com aviso e deixa o projeto na lista', async ({ page }) => {
  const cloud = accountSeed();
  await page.clock.install();
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  cloud.projectGate = new Promise(() => {});
  const detailRequest = page.waitForRequest((request) => request.url().includes('/api/projects?id=p-a'));
  await page.getByRole('button', { name: 'Abrir Projeto A' }).first().click();
  await detailRequest;
  await expect(page.getByText('Abrindo projeto…')).toBeVisible();
  await page.clock.fastForward(16_000);
  await expect(page.getByText(/A abertura demorou demais/)).toBeVisible();
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  await expect(page.getByText('Abrindo projeto…')).toHaveCount(0);
});

test('boot V2 com leitura pendurada mostra retry sem apagar a cópia local', async ({ page }) => {
  const cloud = accountSeed();
  cloud.fullGate = new Promise(() => {});
  const localEntry = entry('p-a', 'Projeto local protegido');
  await page.addInitScript((savedEntry) => {
    localStorage.setItem('vc_data_owner', 'email:assinante@teste.exemplo');
    localStorage.setItem('vc_library', JSON.stringify([savedEntry]));
  }, localEntry);
  await page.clock.install();
  await mockV2(page, cloud);
  const fullRequest = page.waitForRequest((request) => request.url().includes('/api/library-sync?full=1'));
  await page.goto('/?app=1');
  await fullRequest;
  await page.clock.fastForward(46_000);
  await expect(page.getByText(/restauração está demorando demais/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]')[0]?.name))
    .toBe('Projeto local protegido');
});

// Auditoria 23/11 (DB-02): a edição de um projeto excluído em outro
// dispositivo ficava retida "para revisão" sem tela de revisão; Sync,
// salvamento automático e Sair falhavam para sempre naquele navegador.
async function holdEditOfProjectDeletedElsewhere(page, cloud, name, testInfo) {
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
  await createTextProject(page, { name });
  await page.getByRole('button', { name: 'Salvar projeto agora' }).click();
  await expect.poll(() => cloud.puts.filter((item) => item.id !== 'p-a').length).toBe(1);
  const id = cloud.puts.find((item) => item.id !== 'p-a').id;
  // Outro dispositivo exclui o projeto enquanto este navegador segue editando.
  cloud.tombstones = new Map([[id, cloud.rows.get(id).version + 1]]);
  cloud.rows.delete(id);
  cloud.deletes.push(id);
  const title = page.locator('main h1[data-vc-inline-editable="true"]').first();
  await expect(title).toBeVisible();
  // O duplo clique leva ao campo de texto do painel, já focado no título.
  await title.dblclick();
  const field = page.locator('textarea:focus');
  await expect(field).toHaveValue(`Conteúdo de ${name}`);
  await field.fill('Edição que só existe neste navegador');
  await expect(title).toHaveText('Edição que só existe neste navegador');
  const dialog = page.getByRole('dialog', { name: 'Edição de um projeto excluído' });
  const save = page.getByRole('button', { name: 'Salvar projeto agora' });
  await expect(async () => {
    // O salvamento automático pode chegar antes do clique e abrir a escolha sozinho.
    if (!await dialog.isVisible()) await save.click({ timeout: 1_000 });
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect(dialog.getByText(name, { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('revisao-edicao-retida.png') });
  return { id, dialog };
}

test('edição de projeto excluído em outro dispositivo: manter grava como projeto novo e a fila segue', async ({ page }, testInfo) => {
  const cloud = accountSeed();
  await mockV2(page, cloud);
  const { id, dialog } = await holdEditOfProjectDeletedElsewhere(page, cloud, 'Projeto retido', testInfo);
  await dialog.getByRole('button', { name: 'Manter como projeto novo', exact: true }).click();
  await expect.poll(() => cloud.rows.has(`conflict-${id}`)).toBe(true);
  await expect(dialog).toHaveCount(0);
  // O id original não é recriado; a edição local está na cópia.
  expect(cloud.rows.has(id)).toBe(false);
  expect(JSON.stringify(cloud.rows.get(`conflict-${id}`).entry)).toContain('Edição que só existe neste navegador');
  await home(page);
  // A lista se atualiza sozinha logo depois da escolha.
  await expect(page.getByRole('button', { name:'Abrir Projeto retido (cópia de conflito)', exact:true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name:'Abrir Projeto retido', exact:true })).toHaveCount(0);
  // Depois da escolha, recarregar não traz aviso de revisão nem o projeto excluído.
  await page.reload();
  await home(page);
  await expect(page.getByRole('button', { name:'Abrir Projeto retido (cópia de conflito)', exact:true }).first()).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Edição de um projeto excluído' })).toHaveCount(0);
});

test('edição de projeto excluído em outro dispositivo: reaparece ao recarregar, descartar libera Sync e novos envios', async ({ page }, testInfo) => {
  const cloud = accountSeed();
  await mockV2(page, cloud);
  const { id, dialog } = await holdEditOfProjectDeletedElsewhere(page, cloud, 'Projeto sem volta', testInfo);
  await dialog.getByRole('button', { name: 'Decidir depois', exact: true }).last().click();
  await expect(dialog).toHaveCount(0);
  // Recarregar: o projeto sai da lista (não existe na conta), mas a edição
  // retida volta a pedir decisão em vez de sumir sem controle.
  await page.reload();
  const afterReload = page.getByRole('dialog', { name: 'Edição de um projeto excluído' });
  await expect(afterReload).toBeVisible({ timeout: 20_000 });
  await afterReload.getByRole('button', { name: 'Descartar edição', exact: true }).click();
  await expect(afterReload.getByText('Esta é a única cópia dessa edição. Descartar não pode ser desfeito.')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('revisao-descartar-1280.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: testInfo.outputPath('revisao-descartar-390.png') });
  await page.setViewportSize({ width: 1280, height: 720 });
  await afterReload.getByRole('button', { name: 'Descartar de vez', exact: true }).click();
  await expect(afterReload).toHaveCount(0);
  expect(cloud.rows.has(id)).toBe(false);
  expect(cloud.rows.has(`conflict-${id}`)).toBe(false);
  // Fila livre: Sync conclui e um projeto novo sobe normalmente.
  await home(page);
  await page.getByRole('button', { name: 'Atualizar da conta', exact: true }).click();
  await expect(page.getByText(/Lista sincronizada · 1 projeto/)).toBeVisible();
  await expect(page.getByRole('button', { name:'Abrir Projeto sem volta', exact:true })).toHaveCount(0);
  const before = cloud.puts.length;
  await createTextProject(page, { name:'Projeto depois da fila' });
  await page.getByRole('button', { name: 'Salvar projeto agora' }).click();
  await expect.poll(() => cloud.puts.length).toBeGreaterThan(before);
  await expect(page.getByRole('dialog', { name: 'Edição de um projeto excluído' })).toHaveCount(0);
});

// QA 24/11 (conta 2): duas abas na mesma conta. A segunda aba, com a versão
// antiga, salvava e ficava "pendente" sem dizer por quê.
async function openProjectAInTwoTabs(page, cloud) {
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await page.getByRole('button', { name:'Abrir Projeto A', exact:true }).first().click();
  const second = await page.context().newPage();
  await mockV2(second, cloud);
  await second.goto('/?app=1');
  await openProjectLibrary(second);
  await second.getByRole('button', { name:'Abrir Projeto A', exact:true }).first().click();
  return second;
}

async function editTitle(page, text) {
  const title = page.locator('main h1[data-vc-inline-editable="true"]').first();
  await expect(title).toBeVisible();
  // O duplo clique abre o campo do título no painel (o foco depende de a aba estar na frente).
  await title.dblclick();
  const field = page.locator('textarea').first();
  await expect(field).toBeVisible();
  await field.fill(text);
  await expect(title).toHaveText(text);
}

async function saveStaleEditInSecondTab(page, cloud) {
  const second = await openProjectAInTwoTabs(page, cloud);
  await page.bringToFront();
  await editTitle(page, 'Edição da primeira aba');
  await page.getByRole('button', { name: 'Salvar projeto agora' }).click();
  await expect.poll(() => cloud.rows.get('p-a').version).toBe(2);
  await second.bringToFront();
  await editTitle(second, 'Edição da segunda aba');
  const dialog = second.getByRole('dialog', { name: 'Este projeto tem duas versões' });
  const save = second.getByRole('button', { name: 'Salvar projeto agora' });
  await expect(async () => {
    // O salvamento automático pode chegar antes do clique e abrir a escolha sozinho.
    if (!await dialog.isVisible()) await save.click({ timeout: 1_000 });
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  // Nada foi decidido pela pessoa: a conta segue com a versão da primeira aba,
  // nenhuma cópia foi criada e a edição da segunda aba continua no editor.
  expect(cloud.rows.get('p-a')).toMatchObject({ version: 2 });
  expect(cloud.rows.get('p-a').entry.doc.slides[0].title).toBe('Edição da primeira aba');
  expect(cloud.rows.has('conflict-p-a')).toBe(false);
  await expect(dialog.getByText('Projeto A', { exact: true })).toBeVisible();
  for (const name of ['Manter a minha', 'Usar a da conta', 'Salvar como cópia']) {
    await expect(dialog.getByRole('button', { name, exact: true })).toBeVisible();
  }
  return { second, dialog };
}
const editorTitle = (page) => page.locator('main h1[data-vc-inline-editable="true"]').first();

test('duas abas: salvar com versão antiga pede a escolha e "Manter a minha" grava sobre a versão vista', async ({ page }, testInfo) => {
  const cloud = accountSeed();
  const { second, dialog } = await saveStaleEditInSecondTab(page, cloud);
  await second.screenshot({ path: testInfo.outputPath('conflito-duas-abas-1280.png') });
  await dialog.getByRole('button', { name: 'Manter a minha', exact: true }).click();
  await expect.poll(() => cloud.rows.get('p-a').version).toBe(3);
  expect(cloud.rows.get('p-a').entry.doc.slides[0].title).toBe('Edição da segunda aba');
  expect(cloud.puts.at(-1)).toMatchObject({ id: 'p-a', baseVersion: 2 });
  expect(cloud.rows.has('conflict-p-a')).toBe(false);
  await expect(dialog).toHaveCount(0);
  await expect(editorTitle(second)).toHaveText('Edição da segunda aba');
  await expect(second.getByText(/^Salvo na conta às/)).toBeVisible({ timeout: 15_000 });
});

test('duas abas: "Usar a da conta" só descarta a edição depois de confirmar e mostra a versão da conta', async ({ page }) => {
  const cloud = accountSeed();
  const { second, dialog } = await saveStaleEditInSecondTab(page, cloud);
  const putsBefore = cloud.puts.length;
  await dialog.getByRole('button', { name: 'Usar a da conta', exact: true }).click();
  await expect(dialog.getByText(/A sua edição deste projeto será descartada/)).toBeVisible();
  // Até aqui a edição continua no editor e nada foi apagado.
  await expect(editorTitle(second)).toHaveText('Edição da segunda aba');
  await dialog.getByRole('button', { name: 'Descartar a minha e usar a da conta', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(editorTitle(second)).toHaveText('Edição da primeira aba', { timeout: 20_000 });
  expect(cloud.rows.get('p-a')).toMatchObject({ version: 2 });
  expect(cloud.rows.has('conflict-p-a')).toBe(false);
  expect(cloud.puts.length).toBe(putsBefore);
});

test('duas abas: "Decidir depois" guarda a edição ao recarregar e "Salvar como cópia" preserva as duas versões', async ({ page }) => {
  const cloud = accountSeed();
  const { second, dialog } = await saveStaleEditInSecondTab(page, cloud);
  await dialog.getByRole('button', { name: 'Decidir depois', exact: true }).last().click();
  await expect(dialog).toHaveCount(0);
  await second.reload();
  // A escolha volta sozinha e a edição não some atrás da versão da conta.
  const again = second.getByRole('dialog', { name: 'Este projeto tem duas versões' });
  await expect(again).toBeVisible({ timeout: 20_000 });
  expect(cloud.rows.get('p-a').entry.doc.slides[0].title).toBe('Edição da primeira aba');
  await again.getByRole('button', { name: 'Salvar como cópia', exact: true }).click();
  await expect.poll(() => cloud.rows.has('conflict-p-a')).toBe(true);
  expect(cloud.rows.get('conflict-p-a').entry.doc.slides[0].title).toBe('Edição da segunda aba');
  expect(cloud.rows.get('p-a')).toMatchObject({ version: 2 });
  expect(cloud.rows.get('p-a').entry.doc.slides[0].title).toBe('Edição da primeira aba');
  await expect(again).toHaveCount(0);
  await home(second);
  await expect(second.getByRole('button', { name:'Abrir Projeto A (cópia de conflito)', exact:true }).first()).toBeVisible({ timeout: 20_000 });
  await expect(second.getByRole('button', { name:'Abrir Projeto A', exact:true }).first()).toBeVisible();
});

// MO-14 (19/12): projeto antigo em Stories é recalculado ao abrir. Só abrir não
// pode regravar a conta; a composição nova sobe junto da primeira edição.
test('Stories antigo abre recalculado sem gravar; a edição grava a composição nova uma vez', async ({ page }) => {
  const slides = JSON.parse(readFileSync(new URL('../fixtures/stories-foto-antiga-1912.json', import.meta.url), 'utf8'))
    .map((slide, i) => ({ ...slide, id: slide.id || `antigo-${i}`, num: i + 1 }));
  const cloud = accountSeed();
  const old = entry('p-a', 'Projeto A');
  old.doc = { ...old.doc, fmt: 'stories', visualPreset: 'social_free', creativePreset: 'livre', slides };
  cloud.rows.set('p-a', { entry: old, version: 7 });
  const photos = () => cloud.rows.get('p-a').entry.doc.slides.map(slide => slide.canvas.zones.photo);
  const before = structuredClone(photos());
  expect(before.some(zone => zone.x !== 0 || zone.w !== 100)).toBe(true);
  await mockV2(page, cloud);
  await page.goto('/?app=1');
  await openProjectLibrary(page);
  await page.getByRole('button', { name: 'Abrir Projeto A' }).first().click();
  const title = page.locator('main h1[data-vc-inline-editable="true"]').first();
  await expect(title).toBeVisible();
  // O envio automático espera 4 s depois de uma mudança.
  await page.waitForTimeout(7_000);
  expect(cloud.puts).toEqual([]);
  expect(photos()).toEqual(before);

  await title.dblclick();
  // No Livre, o duplo clique leva ao campo do painel.
  const field = page.locator('textarea:focus');
  await expect(field).toHaveValue('Uma ideia, dois formatos');
  await field.fill('Título editado');
  await expect.poll(() => cloud.puts.length, { timeout: 15_000 }).toBe(1);
  expect(cloud.puts[0]).toMatchObject({ id: 'p-a', baseVersion: 7 });
  expect(cloud.rows.get('p-a').entry.doc.slides[0].title).toBe('Título editado');
  photos().forEach((zone, i) => {
    expect(zone).toMatchObject({ x: 0, y: 0, w: 100 });
    expect(zone.h).toBeCloseTo(before[i].y + before[i].h, 1);
  });

  await page.reload();
  await home(page);
  await page.getByRole('button', { name: 'Abrir Projeto A' }).first().click();
  await expect(page.getByText('Título editado').first()).toBeVisible();
  await page.waitForTimeout(7_000);
  expect(cloud.puts).toHaveLength(1);
});
