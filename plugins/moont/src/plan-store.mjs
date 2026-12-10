import { randomUUID } from 'node:crypto';
import { chmod, mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { MoontApiError } from './client.mjs';

const planIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Planos mais velhos que isto saem do disco (MOONT-MCP-08). */
export const PLAN_RETENTION_MS = 30 * 86_400_000;

export class FilePlanStore {
  constructor(directory = join(process.env.PLUGIN_DATA || join(homedir(), '.local', 'share', 'moont-codex'), 'plans')) {
    this.directory = directory;
    this.cache = new Map();
    this.pruned = false;
  }

  /** Apaga planos com mais de 30 dias. Roda uma vez por processo, na primeira gravação. */
  async prune(now = Date.now()) {
    let names;
    try { names = await readdir(this.directory); } catch { return 0; }
    let removed = 0;
    for (const name of names) {
      if (!name.endsWith('.json') && !name.endsWith('.tmp')) continue;
      const path = join(this.directory, name);
      try {
        if (now - (await stat(path)).mtimeMs > PLAN_RETENTION_MS) {
          await unlink(path);
          this.cache.delete(name.replace(/\.json$/, ''));
          removed += 1;
        }
      } catch { /* outro processo pode ter apagado */ }
    }
    return removed;
  }

  pathFor(planId) {
    // MOONT-MCP-14: id fora do formato é erro do pedido, não falha do plugin.
    if (typeof planId !== 'string' || !planIdPattern.test(planId)) {
      throw new MoontApiError('planId inválido. Use o planId devolvido pela prévia ou pela aplicação.', { code: 'plan_id_invalid' });
    }
    return join(this.directory, `${planId}.json`);
  }

  async get(planId) {
    if (this.cache.has(planId)) return this.cache.get(planId);
    try {
      const plan = JSON.parse(await readFile(this.pathFor(planId), 'utf8'));
      this.cache.set(planId, plan);
      return plan;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  async set(planId, plan) {
    const path = this.pathFor(planId);
    if (!this.pruned) {
      this.pruned = true;
      await this.prune();
    }
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    try { await chmod(this.directory, 0o700); } catch { /* o diretório já pode existir sem permitir chmod */ }
    const temporaryPath = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporaryPath, JSON.stringify(plan), { mode: 0o600, flag: 'wx' });
    await rename(temporaryPath, path);
    this.cache.set(planId, plan);
  }
}
