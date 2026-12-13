/**
 * Candidatura "Seja um Moont Creator": regras de entrada num lugar só.
 *
 * Puro (sem servidor, sem React): a rota valida com isto e o formulário reusa
 * os mesmos limites para contar caracteres. O servidor decide; o que o
 * formulário confere é conveniência.
 *
 * Tamanhos contam caracteres (code points), como o `char_length` do Postgres,
 * não bytes nem unidades UTF-16: emoji na bio vale um, não dois.
 *
 * O erro volta como CÓDIGO por campo (`required`, `too_long`…), nunca como
 * frase: quem desenha a tela traduz, e a rota não devolve texto de validação.
 */

export const AREAS = ['content_creator', 'production_company', 'brand', 'agency', 'other'];

export const AREA_LABELS = {
  content_creator: 'Criador de conteúdo',
  production_company: 'Produtora',
  brand: 'Marca',
  agency: 'Agência',
  other: 'Outra',
};

export const LIMITES = {
  nome: 120,
  nomeMin: 2,
  email: 254,
  bio: 600,
  bioMin: 10,
  proposta: 1500,
  links: 5,
  link: 500,
  nota: 2000,
  /** Corpo do POST em bytes. Cobre o pior caso legítimo (texto todo em emoji) com folga. */
  corpo: 20_000,
};

/**
 * Campo-isca: invisível para quem usa o formulário. Preenchido = robô. O nome é
 * de propósito algo que o autofill do navegador não preenche: com `website`,
 * `url` ou `email`, uma pessoa de verdade teria o campo preenchido por ele e a
 * candidatura sumiria em silêncio (a rota finge sucesso para robô).
 */
export const CAMPO_ISCA = 'promo_code';

export const CREATOR_STATUS = ['nova', 'em_conversa', 'aceita', 'recusada'];

export const CREATOR_STATUS_LABELS = {
  nova: 'Nova',
  em_conversa: 'Em conversa',
  aceita: 'Aceita',
  recusada: 'Recusada',
};

/**
 * Controle e invisíveis: nulo (o Postgres recusa \u0000 em text), C0/C1 sem tab
 * e quebra de linha, separadores de linha Unicode, zero-width e caracteres de
 * direção (RLO inverteria o nome na tela do admin). O 200D (junção de emoji) fica.
 */
// eslint-disable-next-line no-control-regex
const CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u2028\u2029\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

/** Uma linha só: controle fora, espaços e quebras viram um espaço. */
export function textoLinha(v) {
  return v.normalize('NFC').replace(CONTROLE, '').replace(/\s+/g, ' ').trim();
}

/** Texto livre: controle fora, quebra de linha unificada em `\n`. */
export function textoLivre(v) {
  return v.normalize('NFC').replace(CONTROLE, '').replace(/\r\n?/g, '\n').trim();
}

export const tamanho = (s) => [...s].length;

const ESQUEMA_QUALQUER = /^[a-z][a-z0-9+.-]*:/i;
const ESQUEMA_COM_BARRAS = /^[a-z][a-z0-9+.-]*:\/\//i;
/** `exemplo.com:8080/x` parece esquema para o regex acima, mas é host:porta. */
const HOST_PORTA = /^[a-z0-9.-]+:\d+(?:[/?#]|$)/i;

/**
 * Link http/https normalizado, ou null. Sem esquema ganha `https://` (quem digita
 * `instagram.com/ana` não errou). Qualquer outro esquema (`javascript:`, `data:`,
 * `file:`, `mailto:`…), credencial embutida, espaço no meio, host sem ponto
 * ou endereço acima de 500 caracteres: null.
 */
export function normalizarLink(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.normalize('NFC').replace(CONTROLE, '').trim();
  if (!s || s.length > LIMITES.link || /\s/.test(s)) return null;
  if (!ESQUEMA_COM_BARRAS.test(s)) {
    if (ESQUEMA_QUALQUER.test(s) && !HOST_PORTA.test(s)) return null;
    s = `https://${s.replace(/^\/+/, '')}`;
  }
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  if (!u.hostname.includes('.')) return null;
  const href = u.href;
  return href.length > LIMITES.link ? null : href;
}

/** Para a tela do admin: só devolve o que é http/https, mesmo que o banco tenha outra coisa. */
export const linkSeguro = normalizarLink;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Texto com mínimo e máximo em caracteres. Devolve `{ valor }` ou `{ erro }`. */
export function campoTexto(entrada, limpar, min, max) {
  if (entrada === undefined || entrada === null) return { erro: 'required' };
  if (typeof entrada !== 'string') return { erro: 'invalid' };
  const s = limpar(entrada);
  const n = tamanho(s);
  if (n === 0) return { erro: 'required' };
  if (n < min) return { erro: 'too_short' };
  if (n > max) return { erro: 'too_long' };
  return { valor: s };
}

function campoEmail(entrada) {
  if (entrada === undefined || entrada === null) return { erro: 'required' };
  if (typeof entrada !== 'string') return { erro: 'invalid' };
  const s = textoLinha(entrada).toLowerCase();
  if (!s) return { erro: 'required' };
  if (s.length > LIMITES.email) return { erro: 'too_long' };
  if (!EMAIL.test(s)) return { erro: 'invalid' };
  return { valor: s };
}

function campoLinks(entrada) {
  if (entrada === undefined || entrada === null) return { erro: 'required' };
  if (!Array.isArray(entrada)) return { erro: 'invalid' };
  // Linha em branco do formulário não conta; item que não é texto, sim (e é inválido).
  const preenchidos = entrada.filter((x) => !(typeof x === 'string' && x.trim() === ''));
  if (preenchidos.length === 0) return { erro: 'required' };
  if (preenchidos.length > LIMITES.links) return { erro: 'too_many' };
  const out = [];
  const vistos = new Set();
  for (const x of preenchidos) {
    const n = normalizarLink(x);
    if (!n) return { erro: 'invalid_url' };
    const chave = n.toLowerCase();
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    out.push(n);
  }
  return { valor: out };
}

/**
 * Valida e normaliza o corpo. Chave que o formulário não tem (user_id, status,
 * id, locale…) é descartada: quem manda no dono da candidatura é a sessão.
 * @returns {{ ok: true, dados: object } | { ok: false, campos: Record<string, string> }}
 */
export function validarCandidatura(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
    return { ok: false, campos: { form: 'invalid' } };
  }
  const campos = {};
  const dados = {};
  const nome = campoTexto(entrada.name, textoLinha, LIMITES.nomeMin, LIMITES.nome);
  if (nome.erro) campos.name = nome.erro; else dados.name = nome.valor;
  const email = campoEmail(entrada.email);
  if (email.erro) campos.email = email.erro; else dados.email = email.valor;
  const bio = campoTexto(entrada.bio, textoLivre, LIMITES.bioMin, LIMITES.bio);
  if (bio.erro) campos.bio = bio.erro; else dados.bio = bio.valor;
  if (entrada.area === undefined || entrada.area === null || entrada.area === '') campos.area = 'required';
  else if (!AREAS.includes(entrada.area)) campos.area = 'invalid';
  else dados.area = entrada.area;
  const links = campoLinks(entrada.links);
  if (links.erro) campos.links = links.erro; else dados.links = links.valor;
  // Proposta é opcional: vazia vira null.
  if (entrada.proposal === undefined || entrada.proposal === null) dados.proposal = null;
  else if (typeof entrada.proposal !== 'string') campos.proposal = 'invalid';
  else {
    const s = textoLivre(entrada.proposal);
    if (tamanho(s) > LIMITES.proposta) campos.proposal = 'too_long';
    else dados.proposal = s === '' ? null : s;
  }
  if (Object.keys(campos).length) return { ok: false, campos };
  return { ok: true, dados };
}

/**
 * Transições que o admin pode fazer. `nova` é só a entrada: ninguém volta para
 * ela. `aceita` e `recusada` são decisões; para trocar uma pela outra o admin
 * reabre a conversa antes, o que deixa o histórico honesto. Manter o mesmo
 * status vale (só a nota mudou).
 */
const TRANSICOES = {
  nova: ['em_conversa', 'aceita', 'recusada'],
  em_conversa: ['aceita', 'recusada'],
  aceita: ['em_conversa'],
  recusada: ['em_conversa'],
};

export const statusCreatorValido = (v) => typeof v === 'string' && CREATOR_STATUS.includes(v);

export function transicaoCreatorValida(de, para) {
  if (!statusCreatorValido(de) || !statusCreatorValido(para)) return false;
  return de === para || TRANSICOES[de].includes(para);
}

/** Nota interna do admin: texto livre até 2000; vazio apaga (`null`). */
export function validarNota(v) {
  if (v === null) return { valor: null };
  if (typeof v !== 'string') return { erro: 'invalid' };
  const s = textoLivre(v);
  if (tamanho(s) > LIMITES.nota) return { erro: 'too_long' };
  return { valor: s === '' ? null : s };
}

/**
 * Mudança do admin: só os campos enviados contam. Devolve apenas o que veio
 * (`status` e/ou `note`); sem nenhum dos dois, ou com valor inválido, falha.
 */
export function validarAtualizacaoAdmin(entrada, statusPermitidos) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return { ok: false };
  const dados = {};
  if (entrada.status !== undefined) {
    if (typeof entrada.status !== 'string' || !statusPermitidos.includes(entrada.status)) return { ok: false };
    dados.status = entrada.status;
  }
  if (entrada.note !== undefined) {
    const n = validarNota(entrada.note);
    if (n.erro) return { ok: false };
    dados.note = n.valor;
  }
  if (dados.status === undefined && dados.note === undefined) return { ok: false };
  return { ok: true, dados };
}
