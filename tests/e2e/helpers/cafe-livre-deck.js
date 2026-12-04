// Deck Livre do Café Ladeira (reteste 21d1877, 04/12): dez slides sem foto,
// compostos pelo mesmo diretor de arte do app (getPresentationCompositionOverrides
// com o preset Livre) e gravados na biblioteca. Nenhuma IA é chamada: o roteiro
// e a direção de arte por página são os que a geração devolveria.
import { expect } from '@playwright/test';
import { mockApi, SESSAO_ATIVA } from './api-mock.js';
import { enterEditorFromHome } from './project-entry.js';
import { DEFAULT_BRAND, mkSlide } from '../../../src/utils/doc-schema.js';
import { FAMILY_KEYS } from '../../../src/utils/presentation-families.js';
import { applyPresentationVisualPreset, getPresentationCompositionOverrides } from '../../../src/styles/presentation-presets.jsx';

export const CAFE_DECK_DESIGN = {
  palette: { bg: '#EFE9E1', surface: '#E3DAD0', ink: '#1E1812', muted: '#4D4336', accent: '#B5432A', accent2: '#2F4A3A', inverse: '#1E1812', inverseInk: '#F6F1E7' },
  fonts: { display: 'Fraunces', text: 'Inter' },
  mood: 'Warm morning light in a small coffee shop, documentary framing.',
};

const STEPS = ['Escolher o ponto no Rio Vermelho, perto dos escritórios', 'Reformar em 90 dias com a mesma arquitetura da primeira',
  'Treinar a equipe nova dentro da loja atual', 'Abrir só com café e pão na primeira fase', 'Lançar o almoço depois de três meses de operação'];

/** Roteiro dos dez slides; o 5 é o quadro de etapas e o 6 a comparação em parágrafo. */
export const CAFE_SLIDES = [
  { title: 'Café Ladeira', subtitle: 'Café especial torrado no alto da ladeira, desde 2019.', role: 'cover', purpose: 'introduction' },
  { title: 'Quem somos', subtitle: 'Uma torrefação de bairro que torra pequenos lotes toda semana e serve no balcão.', eyebrow: 'Origem', purpose: 'context' },
  { title: 'Números da casa', eyebrow: 'Resultado', purpose: 'evidence',
    blocks: [{ type: 'metrics', items: [{ value: '320', label: 'cafés por dia' }, { value: 'R$ 18', label: 'ticket médio' }, { value: '1.200', label: 'clientes fiéis' }, { value: '18%', label: 'margem' }] }] },
  { title: 'O que dizem', purpose: 'evidence', blocks: [{ type: 'quote', text: 'Foi o melhor café que tomei na vida, e voltei todos os dias do primeiro mês.', author: 'Ana Souza, cliente desde 2021' }] },
  { title: 'Como vamos abrir a segunda loja', eyebrow: 'Plano', purpose: 'plan',
    blocks: [{ type: 'steps', items: STEPS.map((text, i) => ({ title: String(i + 1).padStart(2, '0'), body: text })) }] },
  { title: 'Loja atual e loja nova', eyebrow: 'Comparação', purpose: 'comparison',
    subtitle: 'Loja atual: 40 lugares, só manhã e tarde, 6 pessoas na equipe.\nLoja nova: 70 lugares, manhã, almoço e tarde, 11 pessoas na equipe.' },
  { title: 'O pedido', eyebrow: 'Investimento', purpose: 'decision',
    subtitle: 'Queremos abrir a segunda loja no centro até março. Precisamos de R$ 180 mil para reforma, máquina e estoque inicial.' },
  { title: 'Para onde vai o dinheiro', purpose: 'context', subtitle: 'Reforma, máquina de espresso de dois grupos e o estoque dos três primeiros meses.' },
  { title: 'Quando volta', purpose: 'evidence', subtitle: 'O retorno estimado vem em 30 meses, com a mesma margem da primeira loja.' },
  { title: 'Venha tomar um café com a gente', subtitle: 'Marina Souza, fundadora\ncontato@cafeladeira.com.br', role: 'closing', purpose: 'decision' },
];

/** Família de cada página na rodada: gira a lista; o slide 6 fica no Editorial, como no reteste. */
export function cafeFamilies(round = 0) {
  return CAFE_SLIDES.map((_, i) => (i === 5 ? 'editorial' : FAMILY_KEYS[(i + round * 3) % FAMILY_KEYS.length]));
}

export function cafeProject({ round = 0, id = `cafe-livre-${round}`, families = cafeFamilies(round) } = {}) {
  const grounds = ['bg', 'surface', 'bg', 'bg', 'bg'];
  const count = CAFE_SLIDES.length;
  const slides = [];
  CAFE_SLIDES.forEach((item, index) => {
    const design = { family: families[index], ground: index === 0 || index === count - 1 ? 'bg' : grounds[(index + round) % grounds.length],
      photo: 'none', block: item.blocks?.[0]?.type || 'none', emphasis: [], icons: [], items: item.blocks?.[0]?.items?.length || 0 };
    const slide = { ...mkSlide(index + 1, DEFAULT_BRAND), id: `${id}-s${index + 1}`, title: item.title, subtitle: item.subtitle || '',
      bodyAfterImage: '', eyebrow: item.eyebrow || '', imageQuery: '', bgImage: '', presentationBlocks: item.blocks || [],
      elementsUnlocked: true, useCultureLayout: false, presentationPresetId: 'presentation_free',
      presentationPlan: { visualRole: item.role || 'content', purpose: item.purpose, design } };
    const composed = getPresentationCompositionOverrides('presentation_free',
      { slide, index, count, previous: slides, deckDesign: CAFE_DECK_DESIGN });
    slides.push({ ...slide, ...composed });
  });
  return { id, name: `Café Ladeira Livre ${round + 1}`, doc: {
    fmt: 'apresentacao', productKind: 'apresentacao', creativePreset: 'apresentacao', visualPreset: 'presentation_free',
    presentationDeckDesign: CAFE_DECK_DESIGN,
    brand: applyPresentationVisualPreset({ ...DEFAULT_BRAND, showHandle: false, logo: null }, 'presentation_free'), slides } };
}

/** Abre o projeto semeado no editor e espera as fontes; devolve as superfícies dos slides. */
export async function openSeededProject(page, project) {
  await mockApi(page, { session: SESSAO_ATIVA });
  await page.addInitScript(project => {
    if (localStorage.getItem('vc_library')) return;
    localStorage.setItem('vc_library', JSON.stringify([project]));
    localStorage.setItem('vc_active_doc_id', JSON.stringify(project.id));
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
  }, project);
  await page.goto('/?app=1');
  await expect(page.locator('[data-vc-tour="account-home"]')).toBeVisible({ timeout: 30_000 });
  await enterEditorFromHome(page);
  const cards = page.locator('main [data-vc-card-surface]');
  await expect(cards).toHaveCount(project.doc.slides.length);
  await page.evaluate(() => document.fonts.ready);
  return cards;
}

/**
 * Caixas renderizadas de cada slide, em px de 1920 × 1080: linhas de texto
 * (título, apoio, quadro, rótulos) e adornos finos do chrome (fios, grade e
 * barras com até 12 px na menor dimensão). Controles do editor não contam.
 */
export async function slideBoxes(cards) {
  return cards.evaluateAll(roots => roots.map(root => {
    const frame = root.getBoundingClientRect();
    const sx = 1920 / frame.width, sy = 1080 / frame.height;
    const box = r => ({ x: (r.left - frame.left) * sx, y: (r.top - frame.top) * sy, w: r.width * sx, h: r.height * sy });
    const texts = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      if (node.parentElement?.closest('button, [role="toolbar"], [role="group"], [data-vc-art-device]')) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) texts.push({ ...box(r), text: node.textContent.trim().slice(0, 40) });
    }
    const devices = [...root.querySelectorAll('[data-vc-art-device]')].map(node => ({
      key: node.getAttribute('data-vc-art-device'), text: (node.textContent || '').trim(), ...box(node.getBoundingClientRect()),
    })).filter(d => !d.text && /^(rule|grid|block)-/.test(d.key) && Math.min(d.w, d.h) <= 12 && Math.max(d.w, d.h) > 12);
    return { texts, devices };
  }));
}

/** Pares adorno × linha de texto que se cruzam (área > 0). */
export function crossings({ texts, devices }) {
  const out = [];
  for (const d of devices) for (const t of texts) {
    const w = Math.min(d.x + d.w, t.x + t.w) - Math.max(d.x, t.x);
    const h = Math.min(d.y + d.h, t.y + t.h) - Math.max(d.y, t.y);
    if (w > 0 && h > 0) out.push({ device: d.key, text: t.text, area: Math.round(w * h) });
  }
  return out;
}
