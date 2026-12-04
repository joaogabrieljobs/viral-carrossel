// Reteste 04/12 (21d1877, M15): roteiro colado sem "Card N", "Slide N" nem
// "---". O passo Conteúdo avisa na hora que não reconheceu os blocos e diz como
// marcar; com "Já tenho o roteiro" já escolhido na Narrativa, a volta ao
// Conteúdo mostra o aviso forte. Nenhuma chamada de IA.
import { test, expect } from '@playwright/test';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';

const session = { ...SESSAO_ATIVA, tier: 'essential', imageQuota: { limit: 0, used: 0, remaining: 0 } };
// O roteiro do projeto E sem marcação: um parágrafo por card.
const SEM_MARCACAO = [
  'Oficina de cerâmica da Lu',
  'Bem-vinda à Oficina da Lu! Aqui você aprende a fazer sua primeira peça em 4 encontros',
  'O que você vai precisar\navental, toalha velha, unha curta',
  '"Eu achava que não tinha jeito pra isso. Saí com seis canecas." Ana, aluna de março',
  'turmas: terças 19h ou sábados 9h\nvalor: R$ 480 os 4 encontros, material incluso\n8 alunos por turma no máximo',
  'Inscrição pelo whats (79) 99999-0000',
].join('\n\n');

test('roteiro sem marcação: o passo Conteúdo avisa e explica como marcar os blocos', async ({ page }) => {
  test.setTimeout(90_000);
  await mockApi(page, { session });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('aviso-conteudo-fixture')) return;
    sessionStorage.setItem('aviso-conteudo-fixture', '1');
    localStorage.setItem('vc_library', '[]');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
  });
  await page.goto('/?app=1');
  await page.getByRole('button', { name: 'Criar um projeto', exact: true }).click();
  const wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  const continuar = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await wizard.getByLabel(/^Nome do projeto/).fill('Oficina sem marcação');
  await continuar();
  await continuar();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill('Boas-vindas aos alunos novos da oficina.');
  await wizard.getByRole('textbox', { name: /^Texto de apoio/ }).fill(SEM_MARCACAO);

  // Na hora, ainda no Conteúdo: não reconheceu os blocos e diz como marcar.
  const aviso = wizard.locator('[data-vc-own-script-unmarked]');
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText('não reconheci os blocos');
  await expect(aviso).toContainText('"Card 1", "Card 2"');
  await expect(aviso).toContainText('"---"');
  await expect(wizard.locator('[data-vc-own-script-notice]')).toHaveCount(0);

  // Narrativa: escolhe "Já tenho o roteiro" e volta ao Conteúdo pelo guia.
  await continuar();
  await wizard.getByRole('radio', { name: /^Já tenho o roteiro/ }).click();
  await wizard.getByRole('button', { name: 'Ir para o Conteúdo', exact: true }).click();
  await expect(aviso).toHaveAttribute('role', 'alert');
  await expect(aviso).toContainText('Você escolheu "Já tenho o roteiro"');

  // Marcando com "---", o aviso some e o roteiro é reconhecido.
  await wizard.getByRole('textbox', { name: /^Texto de apoio/ }).fill(SEM_MARCACAO.split('\n\n').join('\n---\n'));
  await expect(aviso).toHaveCount(0);
  await expect(wizard.locator('[data-vc-own-script-notice]')).toContainText('O texto de cada bloco será mantido');
});
