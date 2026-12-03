/**
 * Versão nova no ar (pedido do João em 03/12/2026, depois do ZEUS 8): a aba
 * aberta antes de uma publicação continua com o código antigo por horas e gera
 * com regras que já mudaram. Antes de cada geração, o app compara o pacote que
 * carregou (assets/index-<hash>.js) com o que a página inicial publica agora.
 * Sem rede, em desenvolvimento ou com resposta estranha, nada é bloqueado.
 */
const BUNDLE_RE = /\/assets\/index-[A-Za-z0-9_-]+\.js/;

/** Pacote principal que esta aba carregou; '' em desenvolvimento. */
export function loadedBundle(doc = typeof document !== 'undefined' ? document : null) {
  const scripts = doc?.querySelectorAll ? [...doc.querySelectorAll('script[src]')] : [];
  for (const script of scripts) {
    const match = String(script.getAttribute('src') || '').match(BUNDLE_RE);
    if (match) return match[0];
  }
  return '';
}

/** Pacote principal citado no HTML publicado; '' quando não há. */
export function publishedBundle(html) {
  const match = String(html || '').match(BUNDLE_RE);
  return match ? match[0] : '';
}

let lastCheck = { at: 0, stale: false };
const CHECK_TTL_MS = 60_000;

/** true só quando as duas versões são conhecidas e diferentes. */
export async function isNewVersionAvailable({ fetchImpl = typeof fetch === 'function' ? fetch : null, doc, now = Date.now(), timeoutMs = 3000 } = {}) {
  const loaded = loadedBundle(doc);
  if (!loaded || !fetchImpl) return false;
  if (lastCheck.at && now - lastCheck.at < CHECK_TTL_MS) return lastCheck.stale;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(`/?vc_version_check=${now}`, { cache: 'no-store', credentials: 'same-origin', ...(controller ? { signal: controller.signal } : {}) });
    if (!response?.ok) return false;
    const published = publishedBundle(await response.text());
    const stale = !!published && published !== loaded;
    lastCheck = { at: now, stale };
    return stale;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// "Cancelar" vale para esta aba: a pessoa não é perguntada de novo a cada geração.
let declined = false;
export const declineNewVersion = () => { declined = true; };
export const newVersionDeclined = () => declined;

export function resetVersionCheckForTests() {
  lastCheck = { at: 0, stale: false };
  declined = false;
}

export const NEW_VERSION_PROMPT = 'Há uma versão nova do Moont no ar, com regras de geração mais recentes que as desta aba.\n\nOK recarrega a página agora (seu projeto fica salvo) e você gera de novo. Cancelar gera com a versão desta aba.';
