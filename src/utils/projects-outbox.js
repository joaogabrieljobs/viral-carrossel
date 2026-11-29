/**
 * Fila durável de alterações por projeto e por conta. localStorage é apenas
 * cache de UI; a confirmação desta transação IndexedDB é o recibo local.
 */
import { sessionDataOwnerAliases, readDataOwner } from './account-data-owner.js';
import { isAccountDataWriteOwnerCurrent } from './storage.js';
import { CLOUD_IMAGE_MAX_CHARS, imageContentType } from './cloud-image-assets.js';
import { uploadAssetsBestEffort } from './library-sync.js';
import { detachTeamShareMetadata } from './team-share-metadata.js';
import {
  ProjectApiError, deleteProject, getProject, isProjectConflict,
  isProjectDeletedConflict, putProject,
} from './projects-client.js';

export const PROJECTS_OUTBOX_DB = 'viral-carrossel-project-outbox';
const STORE = 'operations';
const DB_VERSION = 1;
const TIMEOUT_MS = 8_000;
const PROJECT_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;
const MAX_ENTRY_BYTES = 2 * 1024 * 1024;
const flushFlights = new Map();
/**
 * RT24 (conta 6): o que ESTA aba pôs na fila, por projeto. A fila é do
 * navegador: a abertura de outra aba pode enviar a gravação pendente desta, e
 * então esta aba não fica sabendo da versão confirmada. A edição seguinte
 * leva esta lembrança junto; se a conta responder conflito com um texto que
 * esta própria aba escreveu, não é versão de outra pessoa nem de outra aba.
 */
const queuedHere = new Map();

function rememberQueuedHere(op) {
  if (op?.kind !== 'put' || typeof op.entryFingerprint !== 'string' || !Number.isSafeInteger(op.baseVersion)) return;
  const rows = queuedHere.get(op.key) || [];
  if (rows.some((row) => row.fingerprint === op.entryFingerprint && row.baseVersion === op.baseVersion)) return;
  queuedHere.set(op.key, [...rows, { fingerprint: op.entryFingerprint, baseVersion: op.baseVersion }].slice(-20));
}

function outboxError(message, code) {
  return new ProjectApiError(message, { code });
}

function assertActiveOwner(ownerId) {
  if (typeof ownerId !== 'string' || !ownerId || readDataOwner() !== ownerId
    || !isAccountDataWriteOwnerCurrent()) {
    throw outboxError('A conta mudou. As alterações pendentes não foram enviadas.', 'project_owner_changed');
  }
}

function assertId(id) {
  if (typeof id !== 'string' || !PROJECT_ID.test(id)) {
    throw outboxError('ID de projeto inválido.', 'project_bad_id');
  }
}

function assertVersion(version) {
  if (!Number.isSafeInteger(version) || version < 0) {
    throw outboxError('Versão de projeto inválida.', 'project_bad_version');
  }
}

function operationKey(ownerId, projectId) {
  return `${ownerId}\u0000${projectId}`;
}

function operationId() {
  try { return crypto.randomUUID(); }
  catch { return `op_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`; }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    let settled = false;
    let request;
    const finish = (error, db) => {
      if (settled) { db?.close(); return; }
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(db);
    };
    const timer = setTimeout(() => finish(outboxError(
      'O armazenamento local de projetos não respondeu.', 'project_outbox_unavailable',
    )), TIMEOUT_MS);
    try {
      if (typeof indexedDB === 'undefined') {
        throw outboxError('O armazenamento local de projetos está indisponível.', 'project_outbox_unavailable');
      }
      request = indexedDB.open(PROJECTS_OUTBOX_DB, DB_VERSION);
      request.onupgradeneeded = () => {
        if (settled) { request.transaction?.abort(); return; }
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'key' }).createIndex('owner', 'owner');
        }
      };
      request.onsuccess = () => finish(null, request.result);
      request.onerror = () => finish(request.error || outboxError(
        'Não foi possível abrir o armazenamento de projetos.', 'project_outbox_unavailable',
      ));
      request.onblocked = () => finish(outboxError(
        'O armazenamento de projetos está ocupado em outra aba.', 'project_outbox_unavailable',
      ));
    } catch (error) { finish(error); }
  });
}

/** Só confirma após `transaction.oncomplete`: request.onsuccess não é gravação durável. */
async function transaction(mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let settled = false;
    let result;
    let tx;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      db.close();
      if (error) reject(error);
      else resolve(result);
    };
    const timer = setTimeout(() => {
      try { tx?.abort(); } catch { /* transação encerrada */ }
      finish(outboxError('A gravação local do projeto não foi confirmada.', 'project_outbox_timeout'));
    }, TIMEOUT_MS);
    try {
      tx = db.transaction(STORE, mode);
      tx.oncomplete = () => finish();
      tx.onabort = () => finish(tx.error || outboxError(
        'A gravação local do projeto foi interrompida.', 'project_outbox_failed',
      ));
      tx.onerror = () => { /* onabort é a confirmação da falha */ };
      action(tx.objectStore(STORE), (value) => { result = value; }, (error) => {
        try { tx.abort(); } catch { /* transação encerrada */ }
        finish(error);
      });
    } catch (error) {
      try { tx?.abort(); } catch { /* */ }
      finish(error);
    }
  });
}

function persistOperation(ownerId, projectId, kind, entry, baseVersion, projectName = '', entryFingerprint = null, assets = []) {
  assertActiveOwner(ownerId);
  assertId(projectId);
  assertVersion(baseVersion);
  const key = operationKey(ownerId, projectId);
  return transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(key);
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        const previous = read.result;
        const entryJson = kind === 'put' ? JSON.stringify(entry) : '';
        const pendingAssets = kind === 'put' ? [...new Map([
          ...(Array.isArray(previous?.assets) ? previous.assets : []), ...assets,
        ])].filter(([id]) => entryJson.includes(JSON.stringify(id))) : [];
        // Preparar fotos e transmitir usam a mesma operação. Reenfileirar o
        // mesmo snapshot não cria uma nova escrita nem invalida seu recibo.
        if (kind === 'put' && (previous?.kind === 'put'
          || (previous?.kind === 'review_put_failed' && !isRetryableReview(previous)))
          && sameSavedEntry(previous.entry, entry)) {
          const beforeAssets = previous.assets || [];
          const assetsChanged = beforeAssets.length !== pendingAssets.length
            || pendingAssets.some(([id, bytes], index) => beforeAssets[index]?.[0] !== id || beforeAssets[index]?.[1] !== bytes);
          const unchanged = assetsChanged ? { ...previous, assets: pendingAssets } : previous;
          if (unchanged !== previous) store.put(unchanged);
          setResult(unchanged);
          return;
        }
        const now = Date.now();
        // Uma edição de projeto já excluído só pode voltar à nuvem como um
        // projeto novo após uma escolha explícita da pessoa. Salvar de novo
        // atualiza a cópia durável, mas não a retira da revisão.
        // DB-03: já a recusa do servidor (4xx) vale para o conteúdo recusado.
        // Uma edição nova é um envio novo; se for recusada de novo, volta à
        // revisão sem parar a fila. O mesmo conteúdo não é reenviado (acima).
        // QA-2411: o mesmo vale para a edição retida por conflito de versão.
        // Salvar de novo atualiza o texto retido; só a escolha a libera.
        const effectiveKind = (previous?.kind === 'review_put_deleted' || previous?.kind === 'review_put_conflict')
          && kind === 'put' ? previous.kind : kind;
        const keepsEntry = effectiveKind === 'put'
          || effectiveKind === 'review_put_deleted'
          || effectiveKind === 'review_put_conflict'
          || effectiveKind === 'review_put_billing'
          || effectiveKind === 'review_put_failed';
        const op = {
          key, owner: ownerId, projectId, kind: effectiveKind,
          entry: keepsEntry ? entry : null,
          // Edits sucessivos conservam a versão do primeiro envio ainda pendente.
          // Uma exclusão em revisão só pode ser repetida por escolha explícita
          // do usuário, com a versão atual que a UI acabou de observar.
          baseVersion: previous?.kind === 'review_delete'
            ? baseVersion : (previous?.baseVersion ?? baseVersion),
          projectName: kind === 'delete'
            ? String(projectName || previous?.projectName || '').slice(0, 160)
            : effectiveKind === 'review_put_deleted' || effectiveKind === 'review_put_failed'
              || effectiveKind === 'review_put_conflict'
              ? String(entry?.name || previous?.projectName || '').slice(0, 160) : '',
          ...(effectiveKind === 'review_put_deleted' || effectiveKind === 'review_put_conflict'
            ? { reviewVersion: previous.reviewVersion } : {}),
          opId: operationId(),
          ...(entryFingerprint ? { entryFingerprint } : {}),
          ...(pendingAssets.length ? { assets: pendingAssets } : {}),
          // Só estes hashes permitem reconhecer um envio próprio cuja
          // resposta se perdeu. Não são uma autorização para sobrescrever
          // uma edição remota divergente.
          ...(kind === 'put' ? { predecessors: withQueuedHere(pendingPredecessors(previous), key) } : {}),
          // DB-01: a contagem de 5xx seguidos acompanha o projeto até um envio
          // dar certo; uma edição nova não devolve à fila o poder de travá-la.
          ...(previous?.serverFailures && previous.kind !== 'delete' && kind !== 'delete'
            ? { serverFailures: previous.serverFailures } : {}),
          createdAt: previous?.createdAt ?? now,
          updatedAt: now,
        };
        store.put(op);
        setResult(op);
      } catch (error) {
        fail(error);
      }
    };
  });
}

/** Persiste o JSON enviado ao servidor; rejeita documentos que ele não aceita. */
export async function queueProjectPut(ownerId, entry, { baseVersion = 0, assets } = {}) {
  assertId(entry?.id);
  let snapshot;
  try { snapshot = JSON.stringify(entry); }
  catch { throw outboxError('Não foi possível preparar este projeto para salvar.', 'project_bad_entry'); }
  if (!snapshot || new TextEncoder().encode(snapshot).byteLength > MAX_ENTRY_BYTES) {
    throw outboxError('Este projeto excede o tamanho permitido.', 'project_too_large');
  }
  const prepared = JSON.parse(snapshot);
  const assetRows = assets == null ? [] : assets instanceof Map ? [...assets] : null;
  if (!assetRows || assetRows.some(([id, dataUrl]) => typeof id !== 'string'
    || typeof dataUrl !== 'string' || !imageContentType(dataUrl) || dataUrl.length > CLOUD_IMAGE_MAX_CHARS)) {
    throw outboxError('Não foi possível proteger as imagens deste projeto na fila local.', 'project_bad_assets');
  }
  const fingerprint = await savedEntryFingerprint(prepared);
  const op = await persistOperation(ownerId, entry.id, 'put', prepared, baseVersion, '', fingerprint, assetRows);
  rememberQueuedHere(op);
  return op;
}

export function queueProjectDelete(ownerId, projectId, { baseVersion = 0, projectName = '' } = {}) {
  return persistOperation(ownerId, projectId, 'delete', null, baseVersion, projectName);
}

export function getPendingProjectOp(ownerId, projectId) {
  assertActiveOwner(ownerId);
  assertId(projectId);
  return transaction('readonly', (store, setResult) => {
    const read = store.get(operationKey(ownerId, projectId));
    read.onsuccess = () => setResult(read.result || null);
  });
}

export function listPendingProjectOps(ownerId) {
  assertActiveOwner(ownerId);
  return transaction('readonly', (store, setResult) => {
    const read = store.index('owner').getAll(ownerId);
    read.onsuccess = () => setResult((read.result || []).sort((a, b) =>
      a.createdAt - b.createdAt || a.projectId.localeCompare(b.projectId)));
  });
}

/**
 * DB-12: "Sair e apagar deste aparelho" também apaga a fila da conta que pediu
 * (cada operação guarda o documento inteiro e as fotos). Só saem as linhas dos
 * donos informados: a fila de outra conta neste navegador pode ser a única
 * cópia das edições dela. Não confere o dono ativo de propósito: a limpeza
 * roda quando as chaves da conta já saíram do navegador.
 */
export async function wipeProjectOutboxForOwners(ownerIds) {
  const owners = [...new Set((Array.isArray(ownerIds) ? ownerIds : [])
    .filter((id) => typeof id === 'string' && id))];
  if (!owners.length || typeof indexedDB === 'undefined') return 0;
  return transaction('readwrite', (store, setResult, fail) => {
    let removed = 0;
    setResult(0);
    for (const owner of owners) {
      const read = store.index('owner').getAllKeys(owner);
      read.onsuccess = () => {
        for (const key of read.result || []) {
          store.delete(key);
          removed += 1;
        }
        setResult(removed);
      };
      read.onerror = () => fail(read.error || outboxError(
        'Não foi possível apagar as alterações pendentes deste aparelho.', 'project_outbox_failed',
      ));
    }
  });
}

/** Nunca remove uma edição nova que chegou enquanto a antiga estava em trânsito. */
export function acknowledgeProjectOp(ownerId, sentOp, version) {
  assertActiveOwner(ownerId);
  assertVersion(version);
  const key = operationKey(ownerId, sentOp.projectId);
  return transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(key);
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        const current = read.result;
        if (!current) { setResult(false); return; }
        if (current.opId === sentOp.opId) {
          store.delete(key);
          setResult(true);
        } else if (current.baseVersion === sentOp.baseVersion) {
          store.put({ ...current, baseVersion: version });
          setResult(false);
        } else {
          setResult(false);
        }
      } catch (error) { fail(error); }
    };
  });
}

/** Confirma a cópia recuperada sem atribuir sua versão ao projeto original. */
function settleRecoveredPut(ownerId, sentOp) {
  assertActiveOwner(ownerId);
  return transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(operationKey(ownerId, sentOp.projectId));
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        if (read.result?.opId === sentOp.opId) {
          store.delete(operationKey(ownerId, sentOp.projectId));
          setResult(true);
        } else {
          // Outra edição chegou enquanto a cópia era enviada. Ela permanece
          // na fila e, se ainda conflitar, atualiza a mesma cópia.
          setResult(false);
        }
      } catch (error) { fail(error); }
    };
  });
}

/** Uma exclusão concorrente fica registrada até a pessoa rever a versão nova. */
function markDeleteForReview(ownerId, sentOp, remote) {
  assertActiveOwner(ownerId);
  return transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(operationKey(ownerId, sentOp.projectId));
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        const current = read.result;
        if (current?.opId !== sentOp.opId) { setResult(false); return; }
        store.put({
          ...current, kind: 'review_delete', reviewVersion: remote.version,
          projectName: String(remote.entry?.name || current.projectName || '').slice(0, 160),
          updatedAt: Date.now(),
        });
        setResult(true);
      } catch (error) { fail(error); }
    };
  });
}

/** A escolha nova não herda o código e a contagem da falha anterior. */
function withoutFailureDiagnostics(op) {
  const {
    reviewCode: _code, reviewStatus: _status, reviewMessage: _message, serverFailures: _failures,
    ...rest
  } = op;
  return rest;
}

/** Um tombstone não autoriza recriar o projeto como cópia automaticamente. */
function markPutForReview(ownerId, sentOp, cloudVersion) {
  assertActiveOwner(ownerId);
  return transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(operationKey(ownerId, sentOp.projectId));
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        const current = read.result;
        // DB-16 (auditoria 29/11): uma edição retida por falha passageira
        // (`review_put_failed`) também vira escolha quando o projeto foi
        // excluído em outro lugar; antes a marca era recusada e a operação
        // ficava reenviando para sempre.
        if (!current || !['put', 'review_put_deleted', 'review_put_billing', 'review_put_failed'].includes(current.kind)) {
          setResult(false);
          return;
        }
        store.put({
          ...withoutFailureDiagnostics(current), kind: 'review_put_deleted',
          reviewVersion: Number.isSafeInteger(cloudVersion) ? cloudVersion : null,
          projectName: String(current.entry?.name || current.projectName || '').slice(0, 160),
          updatedAt: Date.now(),
        });
        setResult(true);
      } catch (error) { fail(error); }
    };
  });
}

/**
 * QA-2411: a conta tem uma versão mais nova do que a que esta aba editou.
 * A edição fica retida, com a versão da conta que a pessoa vai comparar,
 * até ela escolher: manter a minha, usar a da conta ou salvar como cópia.
 */
function markPutForConflict(ownerId, sentOp, cloudVersion) {
  assertActiveOwner(ownerId);
  return transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(operationKey(ownerId, sentOp.projectId));
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        const current = read.result;
        if (!current || !['put', 'review_put_conflict', 'review_put_failed'].includes(current.kind)) {
          setResult(false);
          return;
        }
        store.put({
          ...withoutFailureDiagnostics(current), kind: 'review_put_conflict',
          reviewVersion: Number.isSafeInteger(cloudVersion) ? cloudVersion : null,
          projectName: String(current.entry?.name || current.projectName || '').slice(0, 160),
          updatedAt: Date.now(),
        });
        setResult(true);
      } catch (error) { fail(error); }
    };
  });
}

/** Assinatura recusada não é exclusão. O próximo envio tenta de novo. */
function markPutForBilling(ownerId, sentOp) {
  assertActiveOwner(ownerId);
  return transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(operationKey(ownerId, sentOp.projectId));
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        const current = read.result;
        if (!current || (current.kind !== 'put' && current.kind !== 'review_put_billing')) {
          setResult(false);
          return;
        }
        store.put({
          ...current,
          kind: 'review_put_billing',
          projectName: String(current.entry?.name || current.projectName || '').slice(0, 160),
          updatedAt: Date.now(),
        });
        setResult(true);
      } catch (error) { fail(error); }
    };
  });
}

/** Falha permanente fica visível para revisão e deixa de bloquear o boot. */
function markOperationForFailure(ownerId, sentOp, error) {
  assertActiveOwner(ownerId);
  return transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(operationKey(ownerId, sentOp.projectId));
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        const current = read.result;
        if (!current || current.opId !== sentOp.opId) { setResult(false); return; }
        const isPut = current.kind === 'put' || current.kind === 'review_put_billing'
          || current.kind === 'review_put_failed';
        store.put({
          ...current,
          kind: isPut ? 'review_put_failed' : 'review_delete_failed',
          projectName: String(current.entry?.name || current.projectName || '').slice(0, 160),
          reviewCode: String(error?.code || 'project_sync_failed').slice(0, 100),
          reviewStatus: Number.isInteger(error?.status) ? error.status : null,
          // DB-03: a frase do servidor (limite da conta, por exemplo) é o que
          // a pessoa precisa ler; antes ela era trocada por "a conexão".
          reviewMessage: String(error?.message || '').slice(0, 300),
          updatedAt: Date.now(),
        });
        setResult(true);
      } catch (cause) { fail(cause); }
    };
  });
}

// Falha de upload de foto é passageira (rede, 503, timeout): fica visível
// como revisão para não travar o boot, mas cada envio tenta de novo e uma
// edição nova volta a ser envio comum (MOO-01). O mesmo vale para o 5xx que
// se repetiu no mesmo projeto (DB-01).
const RETRYABLE_REVIEW_CODES = new Set(['project_asset_upload_failed']);
function isServerFailureStatus(status) {
  return Number.isInteger(status) && status >= 500 && status <= 599;
}
function isRetryableReview(op) {
  return op?.kind === 'review_put_failed'
    && (RETRYABLE_REVIEW_CODES.has(op.reviewCode) || isServerFailureStatus(op.reviewStatus));
}
function isRetryableDeleteReview(op) {
  return op?.kind === 'review_delete_failed' && isServerFailureStatus(op.reviewStatus);
}

// DB-01: um projeto que recebe o mesmo 5xx três vezes seguidas deixa de parar
// a fila. As duas primeiras falhas continuam tratadas como indisponibilidade
// geral, para não disparar um pedido por projeto com o servidor fora do ar.
const SERVER_FAILURE_LIMIT = 3;

/** Conta respostas 5xx seguidas desta operação; devolve o total atualizado. */
function recordServerFailure(ownerId, sentOp, error) {
  assertActiveOwner(ownerId);
  return transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(operationKey(ownerId, sentOp.projectId));
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        const current = read.result;
        if (!current || current.opId !== sentOp.opId) { setResult(0); return; }
        const before = current.serverFailures;
        const count = before?.status === error.status ? before.count + 1 : 1;
        store.put({ ...current, serverFailures: { status: error.status, count } });
        setResult(count);
      } catch (cause) { fail(cause); }
    };
  });
}

function isPermanentOperationFailure(error) {
  if (error?.code === 'project_asset_upload_failed' || error?.code === 'project_bad_response') return true;
  // Sessão expirada, timeout e limitação são estados recuperáveis. Marcar um
  // 401/408/425/429 como revisão permanente prende todas as edições seguintes
  // deste projeto no navegador, mesmo depois de a conta ou a rede voltarem.
  const retryableStatuses = new Set([401, 408, 425, 429]);
  return Number.isInteger(error?.status) && error.status >= 400 && error.status < 500
    && error.status !== 402 && error.status !== 409
    && !retryableStatuses.has(error.status);
}

function canonicalJson(value) {
  const normalize = (item) => {
    if (Array.isArray(item)) return item.map(normalize);
    if (item && typeof item === 'object') {
      return Object.fromEntries(Object.keys(item).sort()
        .filter((key) => item[key] !== undefined)
        .map((key) => [key, normalize(item[key])]));
    }
    return item;
  };
  return JSON.stringify(normalize(value));
}

function sameSavedEntry(local, remote) {
  // O servidor carimba updatedAt ao confirmar o PUT. Esse campo não faz
  // parte da edição enviada e não pode impedir o reconhecimento de uma
  // resposta de rede perdida.
  const { updatedAt: _localTimestamp, ...localContent } = local || {};
  const { updatedAt: _remoteTimestamp, ...remoteContent } = remote || {};
  return canonicalJson(localContent) === canonicalJson(remoteContent);
}

async function savedEntryFingerprint(entry) {
  try {
    const { updatedAt: _timestamp, ...content } = entry || {};
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJson(content)));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  } catch { return null; } // Sem prova criptográfica, conserva o conflito.
}

/** Junta à trilha da operação o que esta aba já tinha posto na fila para o projeto. */
function withQueuedHere(predecessors, key) {
  const own = queuedHere.get(key) || [];
  if (!own.length) return predecessors;
  const merged = [...predecessors];
  for (const row of own) {
    if (!merged.some((item) => item.fingerprint === row.fingerprint && item.baseVersion === row.baseVersion)) merged.push(row);
  }
  return merged.length > 20 ? [...merged.slice(0, 10), ...merged.slice(-10)] : merged;
}

function pendingPredecessors(previous) {
  if (!previous || (previous.kind !== 'put' && previous.kind !== 'review_put_billing')) return [];
  const rows = Array.isArray(previous.predecessors) ? previous.predecessors : [];
  const next = previous.entryFingerprint ? [...rows, {
    fingerprint: previous.entryFingerprint, baseVersion: previous.baseVersion,
  }] : rows;
  const unique = next.filter((item, index) => typeof item?.fingerprint === 'string'
    && Number.isSafeInteger(item.baseVersion)
    && next.findIndex((row) => row.fingerprint === item.fingerprint
      && row.baseVersion === item.baseVersion) === index);
  // Mantém o primeiro envio possivelmente em trânsito e os mais recentes.
  return unique.length > 20 ? [...unique.slice(0, 10), ...unique.slice(-10)] : unique;
}

const CONFLICT_COPY_SUFFIX = ' (cópia de conflito)';
export const PROJECT_CONFLICT_REVIEW_MESSAGE = 'Este projeto mudou em outro lugar. Sua edição continua guardada neste navegador: escolha qual versão fica.';

/** Uma cópia por projeto. Novas gravações atualizam essa cópia em vez de abrir outra. */
export function conflictCopyId(projectId) {
  const clean = String(projectId || '').replace(/[^A-Za-z0-9._:-]/g, '');
  if (clean.startsWith('conflict-')) return clean.slice(0, 120);
  return `conflict-${clean}`.slice(0, 120);
}

export function conflictCopyEntry(op) {
  const id = conflictCopyId(op.projectId);
  const rawName = String(op.entry?.name || 'Projeto').trim();
  const name = rawName.endsWith(CONFLICT_COPY_SUFFIX)
    ? rawName.slice(0, 160)
    : `${rawName.slice(0, 120)}${CONFLICT_COPY_SUFFIX}`;
  return {
    ...op.entry,
    doc: detachTeamShareMetadata(op.entry?.doc),
    id,
    name,
    conflictSourceId: op.projectId,
    createdAt: op.createdAt,
  };
}

async function saveConflictCopy(entry, baseVersion, op, { signal, expectedOwnerId }) {
  return putProject(entry, { baseVersion, signal, expectedOwnerId, opId: op.opId });
}

/**
 * DB-14 (auditoria 29/11): a cópia de conflito tem id fixo por projeto. Se a
 * pessoa já excluiu uma cópia anterior, esse id virou lápide e o servidor
 * responde 409 `project_deleted` para sempre. A cópia nova vai para um id
 * derivado da operação, estável entre tentativas da mesma edição.
 */
function alternateConflictCopyEntry(op) {
  const entry = conflictCopyEntry(op);
  const suffix = String(op.opId || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12) || String(Date.now());
  return { ...entry, id: `${entry.id.slice(0, 106)}-${suffix}` };
}

async function recoverPutAsCopy(op, options) {
  try {
    return await recoverPutAsCopyAt(op, conflictCopyEntry(op), options);
  } catch (error) {
    if (!isProjectDeletedConflict(error)) throw error;
    return recoverPutAsCopyAt(op, alternateConflictCopyEntry(op), options);
  }
}

async function recoverPutAsCopyAt(op, entry, { signal, expectedOwnerId }) {
  let copy;
  try {
    copy = await saveConflictCopy(entry, 0, op, { signal, expectedOwnerId });
  } catch (error) {
    if (!isProjectConflict(error)) throw error;
    const existing = await getProject(entry.id, { signal, expectedOwnerId });
    if (!existing || !Number.isSafeInteger(existing.version)) throw error;
    if (sameSavedEntry(entry, existing.entry)) {
      copy = existing;
    } else {
      try {
        copy = await saveConflictCopy(entry, existing.version, op, { signal, expectedOwnerId });
      } catch (updateError) {
        if (!isProjectConflict(updateError)) throw updateError;
        const latest = await getProject(entry.id, { signal, expectedOwnerId });
        if (!latest || !Number.isSafeInteger(latest.version)) throw updateError;
        copy = sameSavedEntry(entry, latest.entry)
          ? latest
          : await saveConflictCopy(entry, latest.version, op, { signal, expectedOwnerId });
      }
    }
  }
  if (!Number.isSafeInteger(copy?.version) || copy.version < 1) {
    throw outboxError('A nuvem não confirmou a cópia do projeto em conflito.', 'project_conflict_copy_unconfirmed');
  }
  return {
    sourceProjectId: op.projectId,
    copyProjectId: entry.id,
    copyName: entry.name,
  };
}

/** Confirma a conta do cookie antes de transmitir qualquer projeto do outbox. */
export async function verifyProjectOutboxOwner(ownerId, { signal } = {}) {
  assertActiveOwner(ownerId);
  let response;
  try {
    response = await fetch('/api/auth/session', { credentials: 'include', cache: 'no-store', signal });
  } catch {
    throw outboxError('Não foi possível confirmar a conta para sincronizar.', 'project_owner_unverified');
  }
  const session = await response.json().catch(() => null);
  if (!response.ok || session?.active !== true) {
    throw outboxError('Entre na conta antes de sincronizar projetos.', 'project_owner_unverified');
  }
  // MOO-21: e-mail ligado a outro cliente neste navegador não autoriza a fila.
  const aliases = sessionDataOwnerAliases(session.email, session.customerId);
  const billingDisabled = session.billingDisabled === true && ownerId === 'billing-disabled';
  if (!aliases.has(ownerId) && !billingDisabled) {
    throw outboxError('A sessão pertence a outra conta. Nada foi enviado.', 'project_owner_changed');
  }
  const expectedOwnerId = session.customerId || (billingDisabled ? 'billing-disabled' : null);
  if (!expectedOwnerId) {
    throw outboxError('Não foi possível confirmar a conta para sincronizar.', 'project_owner_unverified');
  }
  assertActiveOwner(ownerId);
  return expectedOwnerId;
}

async function sendOperation(ownerId, op, { signal, expectedOwnerId, reviewConflicts = false }) {
  assertActiveOwner(ownerId);
  const isPut = op.kind === 'put' || op.kind === 'review_put_billing' || isRetryableReview(op);
  if (isPut && op.assets?.length) {
    const uploaded = await uploadAssetsBestEffort(new Map(op.assets), {
      owner: ownerId, signal, assertCurrent: () => assertActiveOwner(ownerId),
    });
    if (uploaded.failed) {
      throw outboxError('As imagens continuam na fila local. Tente sincronizar novamente.', 'project_asset_upload_failed');
    }
    assertActiveOwner(ownerId);
  }
  try {
    return isPut
      ? await putProject(op.entry, { baseVersion: op.baseVersion, signal, expectedOwnerId, opId: op.opId })
      : await deleteProject(op.projectId, { baseVersion: op.baseVersion, signal, expectedOwnerId, opId: op.opId });
  } catch (error) {
    if (isPut && isProjectDeletedConflict(error)) {
      return { id: op.projectId, needsReviewPut: true, cloudVersion: error.cloudVersion };
    }
    // Assinatura recusada não pode parecer exclusão nem parar os outros projetos.
    if (error?.status === 402) {
      return { id: op.projectId, billingDeferred: true };
    }
    if (!isProjectConflict(error)) throw error;
    assertActiveOwner(ownerId);
    const remote = await getProject(op.projectId, { signal, expectedOwnerId });
    // A resposta do primeiro envio pode ter se perdido. Comparar a versão
    // atual permite reconhecer o mesmo PUT/DELETE sem reenviar e duplicar.
    if (isPut && remote && remote.version > op.baseVersion
      && sameSavedEntry(op.entry, remote.entry)) {
      return remote;
    }
    if (op.kind === 'delete' && !remote) {
      return { id: op.projectId, deleted: true,
        version: Number.isSafeInteger(error.cloudVersion) ? error.cloudVersion : op.baseVersion + 1 };
    }
    // Compatibilidade com servidores que ainda devolvem 409 genérico para
    // um tombstone: GET 404 nunca permite recuperar o PUT como cópia.
    if (isPut && !remote) {
      return { id: op.projectId, needsReviewPut: true, cloudVersion: error.cloudVersion };
    }
    if (isPut && remote?.version === op.baseVersion + 1 && op.predecessors?.length) {
      const fingerprint = await savedEntryFingerprint(remote.entry);
      const isOwnPredecessor = fingerprint && op.predecessors.some((prior) =>
        prior.baseVersion === op.baseVersion && prior.fingerprint === fingerprint);
      if (isOwnPredecessor) {
        // A confirmou na conta; B chegou à fila antes do recibo de A. Só
        // rebaseia B sobre A comprovado, nunca sobre texto de outra aba.
        return sendOperation(ownerId, { ...op, baseVersion: remote.version, predecessors: [] }, {
          signal, expectedOwnerId, reviewConflicts,
        });
      }
    }
    // QA-2411: com a pessoa no editor, o conflito vira uma escolha dela em
    // vez de uma cópia criada sozinha.
    if (isPut && reviewConflicts && Number.isSafeInteger(remote?.version)) {
      return { id: op.projectId, needsReviewConflict: true, cloudVersion: remote.version };
    }
    if (isPut) {
      let recoveredCopy;
      try {
        recoveredCopy = await recoverPutAsCopy(op, { signal, expectedOwnerId });
      } catch (copyError) {
        // Um 409 que a recuperação não sabe tratar não pode escapar da fila:
        // isso parava todos os projetos e fechava a biblioteca no boot
        // (DB-14). A edição fica retida como escolha da pessoa.
        if (copyError?.status === 409 && Number.isSafeInteger(remote?.version)) {
          return { id: op.projectId, needsReviewConflict: true, cloudVersion: remote.version };
        }
        throw copyError;
      }
      assertActiveOwner(ownerId);
      return { id: op.projectId, recoveredCopy };
    }
    if (op.kind === 'delete' && remote) {
      return { id: op.projectId, needsReview: remote };
    }
    throw error;
  }
}

/**
 * A fila fica intacta se rede, sessão ou versão falharem. Uma edição recebida
 * durante o envio é mantida e herda a versão confirmada da operação anterior.
 */
async function flushProjectOutboxSerial(ownerId, { signal, maxOperations = 100, onConfirmed, reviewConflicts = false } = {}) {
  assertActiveOwner(ownerId);
  if (!Number.isSafeInteger(maxOperations) || maxOperations < 1) {
    throw outboxError('Limite de sincronização inválido.', 'project_bad_limit');
  }
  const expectedOwnerId = await verifyProjectOutboxOwner(ownerId, { signal });
  let sent = 0;
  const recoveries = [];
  const heldForReview = new Set(['review_delete', 'review_put_deleted', 'review_put_conflict', 'review_put_failed', 'review_delete_failed']);
  const held = (op) => heldForReview.has(op.kind) && !isRetryableReview(op) && !isRetryableDeleteReview(op);
  let queue = (await listPendingProjectOps(ownerId))
    .filter((op) => !held(op));
  for (let round = 0; round < 20 && queue.length; round += 1) {
    const operations = queue.slice(0, maxOperations);
    queue = queue.slice(maxOperations);
    for (const snapshot of operations) {
      if (signal?.aborted) throw outboxError('Sincronização cancelada.', 'project_sync_aborted');
      assertActiveOwner(ownerId);
      const op = await getPendingProjectOp(ownerId, snapshot.projectId);
      if (!op || op.opId !== snapshot.opId) continue;
      if (held(op)) continue;
      let result;
      try {
        result = await sendOperation(ownerId, op, { signal, expectedOwnerId, reviewConflicts });
      } catch (error) {
        if (!isPermanentOperationFailure(error)) {
          // Sem resposta do servidor (rede, timeout, conta) a fila para, como antes.
          if (!isServerFailureStatus(error?.status)
            || await recordServerFailure(ownerId, op, error) < SERVER_FAILURE_LIMIT) throw error;
        }
        await markOperationForFailure(ownerId, op, error);
        queue = queue.filter((item) => item.projectId !== op.projectId);
        continue;
      }
      assertActiveOwner(ownerId);
      if (result.billingDeferred) {
        await markPutForBilling(ownerId, op);
        queue = queue.filter((item) => item.projectId !== op.projectId);
        continue;
      }
      if (result.recoveredCopy) {
        await settleRecoveredPut(ownerId, op);
        recoveries.push(result.recoveredCopy);
        sent += 1;
        continue;
      }
      if (result.needsReview) {
        await markDeleteForReview(ownerId, op, result.needsReview);
        continue;
      }
      if (result.needsReviewPut) {
        await markPutForReview(ownerId, op, result.cloudVersion);
        continue;
      }
      if (result.needsReviewConflict) {
        await markPutForConflict(ownerId, op, result.cloudVersion);
        continue;
      }
      if (!Number.isSafeInteger(result?.version) || result.version < 0) {
        throw outboxError('A nuvem não confirmou a versão do projeto.', 'project_bad_response');
      }
      await acknowledgeProjectOp(ownerId, op, result.version);
      onConfirmed?.({ projectId: op.projectId, version: result.version, entry: op.entry });
      sent += 1;
    }
  }
  const remaining = await listPendingProjectOps(ownerId);
  const needsReview = remaining.filter((op) => op.kind === 'review_delete'
    || op.kind === 'review_put_deleted'
    || op.kind === 'review_put_conflict'
    || op.kind === 'review_put_billing'
    || op.kind === 'review_put_failed'
    || op.kind === 'review_delete_failed').map((op) => ({
    projectId: op.projectId, projectName: op.projectName || '',
    ...(op.reviewVersion != null ? { reviewVersion: op.reviewVersion } : {}),
    ...(op.kind === 'review_put_deleted' ? { kind: 'put_deleted' } : {}),
    ...(op.kind === 'review_put_conflict' ? { kind: 'put_conflict' } : {}),
    ...(op.kind === 'review_put_billing' ? { kind: 'put_billing' } : {}),
    ...(['review_put_failed', 'review_delete_failed'].includes(op.kind) ? {
      kind: 'sync_failed', operation: op.kind === 'review_put_failed' ? 'put' : 'delete',
      code: op.reviewCode || 'project_sync_failed', status: op.reviewStatus,
    } : {}),
  }));
  return {
    sent, pending: remaining.length,
    ...(recoveries.length ? { recoveries } : {}),
    ...(needsReview.length ? { needsReview } : {}),
  };
}

/** Boot, autosave, Salvar e a revisão não podem mexer na mesma fila em paralelo. */
function runOutboxExclusive(ownerId, signal, run) {
  const previous = flushFlights.get(ownerId) || Promise.resolve();
  const task = previous.catch(() => {}).then(async () => {
    assertActiveOwner(ownerId);
    if (signal?.aborted) throw outboxError('Sincronização cancelada.', 'project_sync_aborted');
    // Web Locks também coordena abas. O encadeamento acima atende browsers
    // sem essa API e conserva cancelamento independente de cada chamador.
    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      return navigator.locks.request(`moont-project-outbox:${ownerId}`, {
        mode: 'exclusive', ...(signal ? { signal } : {}),
      }, run);
    }
    return run();
  });
  flushFlights.set(ownerId, task);
  return task.finally(() => {
    if (flushFlights.get(ownerId) === task) flushFlights.delete(ownerId);
  });
}

export function flushProjectOutbox(ownerId, options = {}) {
  return runOutboxExclusive(ownerId, options.signal, () => flushProjectOutboxSerial(ownerId, options));
}

/**
 * DB-03: projetos cujo envio foi recusado e que continuam só nesta fila. A
 * biblioteca usa esta lista para não esconder o projeto ao abrir a conta.
 */
export async function listRetainedProjectEdits(ownerId) {
  const operations = await listPendingProjectOps(ownerId);
  // QA-2411: a edição retida por conflito também segue na lista até a escolha.
  return operations.filter((op) => (op.kind === 'review_put_failed' || op.kind === 'review_put_conflict')
    && op.entry).map((op) => (op.kind === 'review_put_conflict' ? {
    projectId: op.projectId, entry: op.entry, baseVersion: op.baseVersion,
    code: 'project_conflict', status: 409, message: PROJECT_CONFLICT_REVIEW_MESSAGE,
  } : {
    projectId: op.projectId, entry: op.entry, baseVersion: op.baseVersion,
    code: op.reviewCode || 'project_sync_failed',
    status: Number.isInteger(op.reviewStatus) ? op.reviewStatus : null,
    message: String(op.reviewMessage || ''),
  }));
}

/**
 * Sobrepõe à lista da conta as edições retidas na fila. Projeto que nunca
 * chegou à conta entra no topo; projeto que existe mostra a edição retida no
 * lugar da versão antiga. `unsent` alimenta a marca de "não enviado".
 */
export function overlayRetainedProjectEdits(library, retained) {
  const list = Array.isArray(library) ? library : [];
  const rows = (Array.isArray(retained) ? retained : []).filter((item) => item?.entry?.id === item?.projectId);
  if (!rows.length) return { library: list, unsent: {}, changed: false };
  const byId = new Map(rows.map((item) => [item.projectId, item]));
  const present = new Set();
  const merged = list.map((entry) => {
    const item = byId.get(entry?.id);
    if (!item) return entry;
    present.add(entry.id);
    return item.entry;
  });
  return {
    library: [...rows.filter((item) => !present.has(item.projectId)).map((item) => item.entry), ...merged],
    unsent: Object.fromEntries(rows.map((item) => [item.projectId, {
      onlyHere: !present.has(item.projectId), code: item.code, status: item.status, message: item.message,
    }])),
    changed: true,
  };
}

/** Mensagem para quem acabou de salvar um projeto que continuou na fila. */
export function retainedProjectMessage(op) {
  const refused = op?.kind === 'review_put_failed' && Number.isInteger(op.reviewStatus)
    && op.reviewStatus >= 400 && op.reviewStatus < 500 && op.reviewMessage;
  return refused
    ? `${op.reviewMessage} A edição continua salva neste navegador e será enviada na próxima alteração do projeto.`
    : 'O projeto ficou na fila local. Sincronize quando a conexão voltar.';
}

/**
 * Edições locais de projetos excluídos em outro dispositivo, para a tela de
 * revisão. Não devolve o conteúdo: só o necessário para a pessoa decidir.
 */
export async function listDeletedProjectEdits(ownerId) {
  const operations = await listPendingProjectOps(ownerId);
  return operations.filter((op) => op.kind === 'review_put_deleted' && op.entry).map((op) => ({
    projectId: op.projectId,
    projectName: String(op.projectName || op.entry?.name || '').slice(0, 160),
    copyName: conflictCopyEntry(op).name,
    updatedAt: op.updatedAt || op.createdAt || 0,
  }));
}

/**
 * Escolha explícita da pessoa sobre uma edição retida:
 *  - `copy`: grava a edição na conta como projeto novo e só então libera a fila;
 *  - `discard`: apaga a edição retida (é a única cópia; a tela confirma antes).
 * O projeto excluído nunca é recriado com o id original.
 */
export async function resolveDeletedProjectEdit(ownerId, projectId, action, { signal } = {}) {
  assertActiveOwner(ownerId);
  assertId(projectId);
  if (action !== 'copy' && action !== 'discard') {
    throw outboxError('Escolha manter como projeto novo ou descartar a edição.', 'project_bad_review_action');
  }
  const removeIfSame = (op) => transaction('readwrite', (store, setResult, fail) => {
    const key = operationKey(ownerId, projectId);
    const read = store.get(key);
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        // Uma edição mais nova que chegou durante a escolha continua retida.
        if (read.result?.opId === op.opId && read.result.kind === 'review_put_deleted') {
          store.delete(key);
          setResult(true);
        } else {
          setResult(false);
        }
      } catch (error) { fail(error); }
    };
  });
  return runOutboxExclusive(ownerId, signal, async () => {
    const op = await getPendingProjectOp(ownerId, projectId);
    if (!op || op.kind !== 'review_put_deleted' || !op.entry) return { resolved: false };
    if (action === 'discard') {
      return (await removeIfSame(op)) ? { resolved: true, discarded: true } : { resolved: false };
    }
    const expectedOwnerId = await verifyProjectOutboxOwner(ownerId, { signal });
    if (op.assets?.length) {
      const uploaded = await uploadAssetsBestEffort(new Map(op.assets), {
        owner: ownerId, signal, assertCurrent: () => assertActiveOwner(ownerId),
      });
      if (uploaded.failed) {
        throw outboxError('As imagens da edição ainda não foram enviadas. Tente de novo em instantes.', 'project_asset_upload_failed');
      }
      assertActiveOwner(ownerId);
    }
    const recoveredCopy = await recoverPutAsCopy(op, { signal, expectedOwnerId });
    assertActiveOwner(ownerId);
    const copyEntry = conflictCopyEntry(op);
    return { resolved: await removeIfSame(op), recoveredCopy, copyEntry };
  });
}

/**
 * QA-2411: tudo o que espera uma escolha da pessoa, para a mesma tela: edição
 * de projeto excluído em outro dispositivo e edição feita sobre uma versão
 * antiga (outra aba ou outro aparelho salvou antes). Sem o conteúdo.
 */
export async function listProjectEditReviews(ownerId) {
  const operations = await listPendingProjectOps(ownerId);
  return operations.filter((op) => (op.kind === 'review_put_deleted' || op.kind === 'review_put_conflict')
    && op.entry).map((op) => ({
    kind: op.kind === 'review_put_conflict' ? 'conflict' : 'deleted',
    projectId: op.projectId,
    projectName: String(op.projectName || op.entry?.name || '').slice(0, 160),
    copyName: conflictCopyEntry(op).name,
    updatedAt: op.updatedAt || op.createdAt || 0,
  }));
}

/**
 * Escolha explícita sobre uma edição retida por conflito de versão:
 *  - `mine`: a edição volta à fila sobre a versão da conta que a pessoa viu; o
 *    salvamento seguinte a envia (se a conta mudar de novo, a escolha volta);
 *  - `copy`: grava a edição na conta como projeto novo e só então libera a fila;
 *  - `account`: apaga a edição retida e fica a versão da conta (a tela confirma antes).
 */
export async function resolveProjectConflictEdit(ownerId, projectId, action, { signal } = {}) {
  assertActiveOwner(ownerId);
  assertId(projectId);
  if (action !== 'mine' && action !== 'copy' && action !== 'account') {
    throw outboxError('Escolha manter a sua edição, usar a versão da conta ou salvar como cópia.', 'project_bad_review_action');
  }
  const key = operationKey(ownerId, projectId);
  // Uma edição mais nova que chegou durante a escolha continua retida.
  const settleIfSame = (op, next) => transaction('readwrite', (store, setResult, fail) => {
    const read = store.get(key);
    read.onsuccess = () => {
      try {
        assertActiveOwner(ownerId);
        if (read.result?.opId !== op.opId || read.result.kind !== 'review_put_conflict') {
          setResult(false);
          return;
        }
        if (next) store.put(next(read.result));
        else store.delete(key);
        setResult(true);
      } catch (error) { fail(error); }
    };
  });
  return runOutboxExclusive(ownerId, signal, async () => {
    const op = await getPendingProjectOp(ownerId, projectId);
    if (!op || op.kind !== 'review_put_conflict' || !op.entry) return { resolved: false };
    if (action === 'account') {
      return (await settleIfSame(op)) ? { resolved: true, discarded: true } : { resolved: false };
    }
    if (action === 'mine') {
      if (!Number.isSafeInteger(op.reviewVersion)) return { resolved: false };
      const released = await settleIfSame(op, ({ reviewVersion: _reviewVersion, ...current }) => ({
        ...current, kind: 'put', baseVersion: op.reviewVersion, projectName: '', predecessors: [], updatedAt: Date.now(),
      }));
      return released ? { resolved: true, baseVersion: op.reviewVersion } : { resolved: false };
    }
    const expectedOwnerId = await verifyProjectOutboxOwner(ownerId, { signal });
    if (op.assets?.length) {
      const uploaded = await uploadAssetsBestEffort(new Map(op.assets), {
        owner: ownerId, signal, assertCurrent: () => assertActiveOwner(ownerId),
      });
      if (uploaded.failed) {
        throw outboxError('As imagens da edição ainda não foram enviadas. Tente novamente em instantes.', 'project_asset_upload_failed');
      }
      assertActiveOwner(ownerId);
    }
    const recoveredCopy = await recoverPutAsCopy(op, { signal, expectedOwnerId });
    assertActiveOwner(ownerId);
    return { resolved: await settleIfSame(op), recoveredCopy, copyEntry: conflictCopyEntry(op) };
  });
}
