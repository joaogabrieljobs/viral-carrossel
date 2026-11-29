// LAC-01 (auditoria de 29/11): a conexão OAuth some do painel quando o token de
// acesso de 1 h vence, mas o assistente continua entrando pela renovação de 30
// dias. O painel passa a mostrar a conexão pela renovação viva e a revoga
// pelo client_id inteiro.
import { test, expect } from '@playwright/test';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';

const CLIENTE = '11111111-1111-4111-8111-111111111111';
const emDias = (dias) => new Date(Date.now() + dias * 86_400_000).toISOString();

test('conexão OAuth com acesso vencido aparece e é revogada pelo client_id', async ({ page }) => {
  const exclusoes = [];
  let credenciais = [
    {
      id: null, kind: 'oauth', oauthClientId: CLIENTE, label: 'Claude Code (moont)',
      scopes: ['projects:read', 'projects:write'], createdAt: emDias(-26),
      expiresAt: emDias(-0.1), connectionExpiresAt: emDias(4), revokedAt: null,
      invalidated: false, active: true,
    },
    {
      id: '22222222-2222-4222-8222-222222222222', kind: 'manual', oauthClientId: null, label: 'Codex',
      scopes: ['projects:read', 'projects:write'], createdAt: emDias(-10),
      expiresAt: emDias(80), connectionExpiresAt: null, revokedAt: null, invalidated: false, active: true,
    },
  ];
  await mockApi(page, { extra: {
    '/api/auth/session': (route) => route.fulfill({ json: SESSAO_ATIVA }),
    '/api/library-sync': (route) => route.fulfill({ json: { ok: true, empty: true, manifest: null, meta: null, cloudSaved: true } }),
    '/api/agent-access': (route) => {
      const request = route.request();
      if (request.method() === 'DELETE') {
        const body = request.postDataJSON();
        exclusoes.push(body);
        credenciais = credenciais.filter((item) => item.oauthClientId !== body.oauthClientId);
        return route.fulfill({ json: { ok: true, credential: { kind: 'oauth', oauthClientId: body.oauthClientId, active: false } } });
      }
      return route.fulfill({ json: { ok: true, credentials: credenciais } });
    },
  } });
  await page.goto('/?app=1');
  await expect(page.locator('[data-vc-tour="account-home"]')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Perfil', exact: true }).first().click();

  const painel = page.locator('section', { hasText: 'Conexões e chaves ativas' });
  await expect(painel.getByText('Claude Code (moont)')).toBeVisible();
  await expect(painel.getByText(/Conexão OAuth · renova sozinha a cada uso\. Sem uso, encerra em/)).toBeVisible();
  await expect(painel.getByText('Codex', { exact: true })).toBeVisible();
  await painel.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/integracoes-oauth-antes.png', fullPage: false });

  await painel.getByRole('button', { name: 'Revogar Claude Code (moont)' }).click();
  await painel.getByRole('button', { name: 'Confirmar revogação de Claude Code (moont)' }).click();
  await expect.poll(() => exclusoes.length).toBe(1);
  expect(exclusoes[0]).toEqual({ oauthClientId: CLIENTE });
  await expect(painel.getByText('Claude Code (moont)')).toHaveCount(0);
  await expect(painel.getByText('Codex', { exact: true })).toBeVisible();
});
