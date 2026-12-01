/** Intercepta TODO /api/* — vite preview não serve funções serverless, e
 *  nenhum teste E2E pode tocar rede real (RNF-02). Qualquer endpoint não
 *  previsto responde 404 explícito (aparece no teste, não trava). */

export const SESSAO_ANONIMA = { active: false, email: null, status: 'anonymous' };
export const SESSAO_ATIVA = {
  active: true,
  email: 'assinante@teste.exemplo',
  customerId: 'cus_e2e_1',
  status: 'active',
  currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
};

/** Editor regression fixtures start with an explicitly saved draft.
 * First-use and account restoration tests continue to use mockApi, with no seed.
 */
export async function mockEditorApi(page, opts = {}) {
  await mockApi(page, opts);
  if (!opts.session?.active) return;
  await page.addInitScript(() => {
    if (localStorage.getItem('vc_library') !== null) return;
    localStorage.setItem('vc_library', JSON.stringify([{
      id:'editor-fixture', name:'Carrossel', updatedAt:Date.now(),
      doc:{ fmt:'carrossel', slides:[{
        id:'editor-fixture-slide', num:1, title:'Seu título aqui',
        subtitle:'Subtítulo descritivo que reforça o gancho principal do carrossel.',
        layout:'mc', align:'center',
      }] },
    }]));
    localStorage.setItem('vc_active_doc_id', JSON.stringify('editor-fixture'));
  });
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ session?: object, checkout?: object, confirm?: object, extra?: Record<string, (route) => any> }} opts
 */
export async function mockApi(page, opts = {}) {
  const session = opts.session ?? SESSAO_ANONIMA;
  // Analytics não participa dos cenários de produto. O script externo pode
  // falhar na rede do CI; responder localmente mantém o console estrito sem
  // enviar eventos reais nem substituir stubs de window.plausible dos testes.
  await page.route('https://plausible.io/js/script.tagged-events.js', (route) => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: '/* Plausible simulado: nenhum evento externo no E2E. */',
  }));
  // Onboarding (tour z=120) e intro de modos auto-abrem ~600-850ms após o boot
  // e interceptam cliques quando a CPU está saturada por outro worker. Semeia
  // as flags de "já visto" antes do primeiro script da página.
  if (opts.onboarding !== true) {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('vc_onboarding_done', '1');
        localStorage.setItem('vc_modes_intro_done', '1');
      } catch { /* storage bloqueado */ }
    });
  }
  // Apresentações do assistente nascem com "Revisar o roteiro antes" marcado
  // (preferência do aparelho, `vc_plan_first`). Os cenários antigos exercitam
  // a geração completa; só quem testa o roteiro editável mantém o padrão.
  if (opts.planFirstDefault !== true) {
    await page.addInitScript(() => {
      try {
        if (localStorage.getItem('vc_plan_first') === null) localStorage.setItem('vc_plan_first', '0');
      } catch { /* storage bloqueado */ }
    });
  }
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;

    if (opts.extra) {
      for (const [prefix, handler] of Object.entries(opts.extra)) {
        if (path.startsWith(prefix)) return handler(route);
      }
    }

    if (path === '/api/auth/session') {
      return route.fulfill({ json: session });
    }
    if (path === '/api/stripe/checkout') {
      return route.fulfill({ json: opts.checkout ?? { url: 'https://checkout.stripe.com/c/pay/cs_e2e', sessionId: 'cs_e2e' } });
    }
    if (path === '/api/stripe/confirm') {
      return route.fulfill({ json: opts.confirm ?? { active: true, email: SESSAO_ATIVA.email, customerId: SESSAO_ATIVA.customerId } });
    }
    if (path === '/api/auth/logout') {
      return route.fulfill({ json: { ok: true } });
    }
    if (path === '/api/status') {
      return route.fulfill({ json: { anthropic: true, openai: true, dev: false } });
    }
    return route.fulfill({ status: 404, json: { error: `E2E: endpoint não mockado: ${path}` } });
  });
}
