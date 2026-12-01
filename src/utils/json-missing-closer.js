/**
 * Reparo de UM tipo de deslize de JSON, medido em produção (ZEUS 5, 01/12):
 * o roteiro de 15 slides veio completo (finish_reason "stop", 5.549 tokens),
 * mas a IA não fechou o objeto `scene` do slide 2. O texto seguia
 * `..."icons":[]}},{"index":3,...` e o JSON inteiro era descartado.
 *
 * O reparo só age quando o próprio texto prova onde falta o fecho: dentro de
 * um objeto, depois de uma vírgula, chega `{` no lugar de uma chave. Então
 * falta um `}` antes daquela vírgula. Nenhum outro deslize é adivinhado; o
 * resultado continua passando pela validação estrita do chamador.
 */
// O deslize é sistemático: no ZEUS 5 faltou o fecho da cena em 14 de 15
// slides. Um fecho por posição, com folga, cobre o teto de 72 slides.
const MAX_FIXES = 80;

function missingCloserAt(text) {
  const stack = [];
  let inString = false;
  let escaped = false;
  let lastSignificant = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') { inString = false; lastSignificant = i; }
      continue;
    }
    if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t') continue;
    if (ch === '"') { inString = true; continue; }
    if ((ch === '{' || ch === '[') && stack.at(-1) === '{' && text[lastSignificant] === ',') return lastSignificant;
    // O último slide também fica aberto: `]` chega com um objeto por fechar.
    if (ch === ']' && stack.at(-1) === '{') return i;
    if (ch === '{' || ch === '[') stack.push(ch);
    else if (ch === '}' || ch === ']') stack.pop();
    lastSignificant = i;
  }
  return -1;
}

/** Devolve o objeto reparado ou null quando o texto não tem esse deslize. */
export function parseJsonWithMissingClosers(text) {
  let current = String(text || '');
  for (let fix = 0; fix < MAX_FIXES; fix += 1) {
    const at = missingCloserAt(current);
    if (at < 0) return null;
    current = `${current.slice(0, at)}}${current.slice(at)}`;
    try { return JSON.parse(current); } catch { /* próximo fecho faltante, se houver */ }
  }
  return null;
}

/**
 * Com o fecho no lugar, os campos que vinham depois da cena ficam dentro
 * dela. `avoid` e `design` pertencem à posição: voltam para o slide quando
 * ele não os tem, em vez de sumirem na limpeza da cena.
 */
export function hoistSlideFieldsOutOfScene(plan, keys = ['avoid', 'design']) {
  if (!plan || typeof plan !== 'object' || !Array.isArray(plan.slides)) return plan;
  for (const slide of plan.slides) {
    const scene = slide?.scene;
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) continue;
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(scene, key) && !Object.prototype.hasOwnProperty.call(slide, key)) {
        slide[key] = scene[key];
        delete scene[key];
      }
    }
  }
  return plan;
}
