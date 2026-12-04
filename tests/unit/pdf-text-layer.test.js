import { describe, expect, it } from 'vitest';
import { inflateSync } from 'node:zlib';
import { jsPDF } from 'jspdf';
import { addInvisibleTextLayer, collectPdfTextRuns, pdfSafeText } from '../../src/utils/pdf-text-layer.js';

// Teste real 03/12: o PDF exportado era só imagem (sem busca, seleção nem
// cópia). A página continua sendo a imagem; por cima entra o texto real em
// modo invisível ("3 Tr").

function pageStreams(buffer) {
  const raw = Buffer.from(buffer).toString('latin1');
  const out = [];
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  while ((m = re.exec(raw))) {
    const bytes = Buffer.from(m[1], 'latin1');
    try { out.push(inflateSync(bytes).toString('latin1')); } catch { out.push(m[1]); }
  }
  return out.join('\n');
}

describe('texto seguro para a fonte padrão do PDF', () => {
  it('mantém acentos do português e pontuação do Windows-1252', () => {
    expect(pdfSafeText('Ação, coração — “aspas” … • €')).toBe('Ação, coração — “aspas” … • €');
  });
  it('tira emoji e alfabetos que a fonte padrão não codifica, sem estragar o resto', () => {
    expect(pdfSafeText('Comece 🚀 agora → já')).toBe('Comece agora -> já');
    expect(pdfSafeText('中文 ok')).toBe('ok');
  });
});

describe('camada invisível no jsPDF', () => {
  it('escreve o texto em modo invisível, na posição da linha, sem desenhar nada', () => {
    const pdf = new jsPDF({ unit: 'px', format: [1080, 1350], orientation: 'portrait', compress: true });
    const added = addInvisibleTextLayer(pdf, [
      { text: 'Ação é coração', x: 100, y: 200, width: 600, fontSize: 80 },
      { text: 'Segunda linha', x: 100, y: 400, width: 300, fontSize: 40 },
    ]);
    expect(added).toBe(2);
    const content = pageStreams(pdf.output('arraybuffer'));
    expect(content).toMatch(/3 Tr/);
    expect(content).toContain('(A\xe7\xe3o \xe9 cora\xe7\xe3o) Tj');
    expect(content).toContain('(Segunda linha) Tj');
    // Escala horizontal para a seleção cobrir a linha da imagem.
    expect(content).toMatch(/[\d.]+ Tz/);
  });

  it('sem linhas, não mexe no PDF', () => {
    const pdf = new jsPDF({ unit: 'px', format: [1080, 1350] });
    expect(addInvisibleTextLayer(pdf, [])).toBe(0);
    expect(collectPdfTextRuns(null, { pageWidth: 1080, pageHeight: 1350 })).toEqual([]);
  });
});
