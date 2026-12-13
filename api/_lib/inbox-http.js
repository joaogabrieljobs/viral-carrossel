/**
 * Apoio das rotas de entrada de texto de gente (candidatura de creator e
 * feedback): leitura do corpo com teto de bytes.
 */

/** Corpo JSON como objeto, ou o motivo da recusa: 'too_large' (413) ou 'invalid' (400). */
export function readJsonBody(req, maxBytes) {
  const declared = Number(req.headers?.['content-length']);
  if (Number.isFinite(declared) && declared > maxBytes) return { error: 'too_large' };
  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > maxBytes) return { error: 'too_large' };
    try { body = JSON.parse(body); } catch { return { error: 'invalid' }; }
  } else if (Buffer.isBuffer(body)) {
    if (body.length > maxBytes) return { error: 'too_large' };
    try { body = JSON.parse(body.toString('utf8')); } catch { return { error: 'invalid' }; }
  } else if (body && typeof body === 'object') {
    // Já interpretado pela plataforma: o tamanho do texto equivalente vale o mesmo teto.
    let size = 0;
    try { size = Buffer.byteLength(JSON.stringify(body), 'utf8'); } catch { return { error: 'invalid' }; }
    if (size > maxBytes) return { error: 'too_large' };
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'invalid' };
  return { body };
}
