/**
 * Caixa de um elemento depois que o layout parou de mexer (CI de 04/12: o
 * slide terminava de se ajustar à tela do celular depois da medida e o toque
 * caía no cabeçalho da tabela ou fora da moldura). Mede em sequência até duas
 * leituras seguidas iguais (até `timeout`).
 */
export async function stableBox(locator, { timeout = 10_000, interval = 120 } = {}) {
  const started = Date.now();
  let previous = await locator.boundingBox();
  for (;;) {
    await new Promise(resolve => setTimeout(resolve, interval));
    const current = await locator.boundingBox();
    const same = previous && current && ['x', 'y', 'width', 'height'].every(key => Math.abs(previous[key] - current[key]) < 0.5);
    if (same) return current;
    if (Date.now() - started > timeout) throw new Error('stableBox: o elemento não parou de mexer');
    previous = current;
  }
}
