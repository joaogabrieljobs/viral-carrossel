/**
 * Candidaturas de creator e feedback no banco (migrações 026 e 027). Só o
 * servidor chega aqui; as tabelas não têm policy.
 *
 * Quem grava recebe `userId` já conferido pela rota (cookie verificado): esta
 * camada não lê sessão e nunca aceita `user_id` vindo de outro lugar.
 */
import { getPostgresConnection } from './postgres-connection.js';
import { CREATOR_STATUS, statusCreatorValido } from '../../shared/creators.js';
import { FEEDBACK_STATUS, FEEDBACK_TIPOS, statusFeedbackValido } from '../../shared/feedback.js';

export const INBOX_PAGE_SIZE = 25;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v) => typeof v === 'string' && UUID.test(v);

const iso = (v) => (v == null ? null : new Date(v).toISOString());

const CREATOR_COLS = 'id, created_at, updated_at, name, email, bio, area, links, proposal, locale, user_id, status, admin_note';
const FEEDBACK_COLS = 'id, created_at, updated_at, user_id, type, message, page, app_version, user_agent, status, admin_note';

function creatorRow(r) {
  return {
    id: String(r.id),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    name: r.name,
    email: r.email,
    bio: r.bio,
    area: r.area,
    links: Array.isArray(r.links) ? r.links.filter((l) => typeof l === 'string') : [],
    proposal: r.proposal ?? null,
    locale: r.locale === 'en' ? 'en' : 'pt',
    userId: r.user_id ?? null,
    status: statusCreatorValido(r.status) ? r.status : 'nova',
    adminNote: r.admin_note ?? null,
  };
}

function feedbackRow(r) {
  return {
    id: String(r.id),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    userId: r.user_id,
    type: FEEDBACK_TIPOS.includes(r.type) ? r.type : 'sugestao',
    message: r.message,
    page: r.page ?? null,
    appVersion: r.app_version ?? null,
    userAgent: r.user_agent ?? null,
    status: statusFeedbackValido(r.status) ? r.status : 'nova',
    adminNote: r.admin_note ?? null,
  };
}

function pageOffset(page) {
  const n = Number.parseInt(page, 10);
  return (Number.isInteger(n) && n > 0 ? n - 1 : 0) * INBOX_PAGE_SIZE;
}

export function createCreatorsFeedbackStore({ sql: injectedSql } = {}) {
  const connection = () => injectedSql || getPostgresConnection();
  const q = (statement, params = []) => connection().unsafe(statement, params);

  /** Grava a candidatura (status `nova`). `userId` só vem de sessão verificada. */
  async function insertCreator(c, userId) {
    const [row] = await q(`/* creator_insert */
      INSERT INTO moont.creator_applications (name, email, bio, area, links, proposal, locale, user_id)
      VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pt', $7) RETURNING id`,
    [c.name, c.email, c.bio, c.area, JSON.stringify(c.links), c.proposal, userId || null]);
    if (!row) throw new Error('creator_applications: sem retorno');
    return { id: String(row.id) };
  }

  /** Fila do admin: mais nova primeiro, opcionalmente de um status só. */
  async function listCreators({ status, page } = {}) {
    const filtro = statusCreatorValido(status) ? status : null;
    const rows = await q(`/* creator_list */
      SELECT ${CREATOR_COLS} FROM moont.creator_applications
      WHERE ($1::text IS NULL OR status = $1) ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
    [filtro, INBOX_PAGE_SIZE + 1, pageOffset(page)]);
    const counts = await q(`SELECT status, count(*)::int AS n FROM moont.creator_applications GROUP BY status`);
    const byStatus = Object.fromEntries(CREATOR_STATUS.map((s) => [s, 0]));
    for (const c of counts) if (c.status in byStatus) byStatus[c.status] = c.n;
    return { items: rows.slice(0, INBOX_PAGE_SIZE).map(creatorRow), hasMore: rows.length > INBOX_PAGE_SIZE, counts: byStatus };
  }

  async function getCreator(id) {
    if (!isUuid(id)) return null;
    const [row] = await q(`SELECT ${CREATOR_COLS} FROM moont.creator_applications WHERE id = $1::uuid`, [id]);
    return row ? creatorRow(row) : null;
  }

  /**
   * Muda só os campos enviados. O UPDATE só vale se a linha ainda está em
   * `statusAtual`: dois admins decidindo ao mesmo tempo não atropelam a regra
   * (devolve null; a rota responde 409). `tx` opcional para gravar a trilha
   * na mesma transação.
   */
  async function updateCreator(id, statusAtual, { status, note }, tx) {
    const sets = ['updated_at = now()'];
    const params = [id, statusAtual];
    if (status !== undefined) { params.push(status); sets.push(`status = $${params.length}`); }
    if (note !== undefined) { params.push(note); sets.push(`admin_note = $${params.length}`); }
    const run = tx ? (s, p) => tx.unsafe(s, p) : q;
    const [row] = await run(`/* creator_update */
      UPDATE moont.creator_applications SET ${sets.join(', ')}
      WHERE id = $1::uuid AND status = $2 RETURNING ${CREATOR_COLS}`, params);
    return row ? creatorRow(row) : null;
  }

  async function insertFeedback(f, userId) {
    const [row] = await q(`/* feedback_insert */
      INSERT INTO moont.feedback (user_id, type, message, page, app_version, user_agent)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [userId, f.type, f.message, f.page, f.appVersion, f.userAgent]);
    if (!row) throw new Error('feedback: sem retorno');
    return { id: String(row.id) };
  }

  async function listFeedback({ status, type, page } = {}) {
    const st = statusFeedbackValido(status) ? status : null;
    const tp = FEEDBACK_TIPOS.includes(type) ? type : null;
    const rows = await q(`/* feedback_list */
      SELECT ${FEEDBACK_COLS} FROM moont.feedback
      WHERE ($1::text IS NULL OR status = $1) AND ($2::text IS NULL OR type = $2)
      ORDER BY created_at DESC, id DESC LIMIT $3 OFFSET $4`,
    [st, tp, INBOX_PAGE_SIZE + 1, pageOffset(page)]);
    const counts = await q(`SELECT status, count(*)::int AS n FROM moont.feedback GROUP BY status`);
    const byStatus = Object.fromEntries(FEEDBACK_STATUS.map((s) => [s, 0]));
    for (const c of counts) if (c.status in byStatus) byStatus[c.status] = c.n;
    return { items: rows.slice(0, INBOX_PAGE_SIZE).map(feedbackRow), hasMore: rows.length > INBOX_PAGE_SIZE, counts: byStatus };
  }

  async function getFeedback(id) {
    if (!isUuid(id)) return null;
    const [row] = await q(`SELECT ${FEEDBACK_COLS} FROM moont.feedback WHERE id = $1::uuid`, [id]);
    return row ? feedbackRow(row) : null;
  }

  async function updateFeedback(id, statusAtual, { status, note }, tx) {
    const sets = ['updated_at = now()'];
    const params = [id, statusAtual];
    if (status !== undefined) { params.push(status); sets.push(`status = $${params.length}`); }
    if (note !== undefined) { params.push(note); sets.push(`admin_note = $${params.length}`); }
    const run = tx ? (s, p) => tx.unsafe(s, p) : q;
    const [row] = await run(`/* feedback_update */
      UPDATE moont.feedback SET ${sets.join(', ')}
      WHERE id = $1::uuid AND status = $2 RETURNING ${FEEDBACK_COLS}`, params);
    return row ? feedbackRow(row) : null;
  }

  /** Transação com a trilha (`moont.admin_actions`) junto da mudança. */
  const begin = (work) => connection().begin(work);

  return {
    insertCreator, listCreators, getCreator, updateCreator,
    insertFeedback, listFeedback, getFeedback, updateFeedback, begin,
  };
}
