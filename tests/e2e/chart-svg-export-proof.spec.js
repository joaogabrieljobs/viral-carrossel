// Gráficos nativos, Task 1 (docs/superpowers/plans/2026-12-01-graficos-nativos.md):
// prova de que a captura da exportação (html2canvas, escala 3) desenha SVG
// inline de linha e de arco. Decide se a rosca entra neste ciclo.
//
// Resultado em 01/12/2026: linha e arcos passam (cor da linha, das duas fatias e
// centro vazado conferidos no canvas). A rosca entra em SVG; o plano segue como está.
import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const LINE = [0xD4, 0x38, 0x0D];
const SLICE_B = [0x1F, 0x6F, 0xEB];

const near = (pixel, color, tolerance = 12) => color.every((channel, i) => Math.abs(pixel[i] - channel) <= tolerance);

test('a captura da exportação desenha a linha e os arcos do SVG', async ({ page }) => {
  await page.setContent(`<div id="chart" style="width:600px;height:300px;background:#ffffff;display:flex">
    <svg width="300" height="300" viewBox="-8 -8 316 316" xmlns="http://www.w3.org/2000/svg">
      <polyline points="0,300 100,200 200,100 300,0" fill="none" stroke="#D4380D" stroke-width="4"/>
    </svg>
    <svg width="300" height="300" viewBox="-8 -8 316 316" xmlns="http://www.w3.org/2000/svg">
      <path d="M150 0 A150 150 0 0 1 150 300 L150 210 A60 60 0 0 0 150 90 Z" fill="#D4380D"/>
      <path d="M150 300 A150 150 0 0 1 150 0 L150 90 A60 60 0 0 0 150 210 Z" fill="#1F6FEB"/>
    </svg>
  </div>`);
  await page.addScriptTag({ path: require.resolve('html2canvas/dist/html2canvas.min.js') });
  const pixels = await page.evaluate(async () => {
    const canvas = await window.html2canvas(document.getElementById('chart'), { scale: 3, backgroundColor: null });
    const context = canvas.getContext('2d');
    // Coordenadas no espaço do div (600 × 300) multiplicadas pela escala.
    const at = (x, y) => Array.from(context.getImageData(Math.round(x * 3), Math.round(y * 3), 1, 1).data);
    // viewBox com 8 px de folga: ponto (150,150) do desenho fica em 300/316*(150+8).
    const k = 300 / 316;
    const map = (ox, x, y) => [ox + k * (x + 8), k * (y + 8)];
    return {
      line: at(...map(0, 150, 150)),
      sliceA: at(...map(300, 255, 150)),
      sliceB: at(...map(300, 45, 150)),
      hole: at(...map(300, 150, 150)),
    };
  });
  expect(near(pixels.line, LINE), `linha: ${pixels.line}`).toBe(true);
  expect(near(pixels.sliceA, LINE), `fatia A: ${pixels.sliceA}`).toBe(true);
  expect(near(pixels.sliceB, SLICE_B), `fatia B: ${pixels.sliceB}`).toBe(true);
  // Centro da rosca: fundo branco do div.
  expect(near(pixels.hole, [255, 255, 255]), `centro: ${pixels.hole}`).toBe(true);
});
