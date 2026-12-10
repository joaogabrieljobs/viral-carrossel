import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  consumeImageCredit,
  getQuotaUsage,
  refundImageCredit,
  resetMemoryQuotas,
} from '../../api/_lib/image-quota.js';
import {
  resolveTierFromPriceId,
  resolveTierFromSubscription,
  imageQuotaForTier,
  getPlan,
} from '../../api/_lib/plans.js';
import { PLAN_TIERS, PLAN_ORDER } from '../../shared/plans.js';

describe('shared plans', () => {
  it('tem 4 tiers com quotas LOCKED do PRD', () => {
    expect(PLAN_ORDER).toEqual(['essential', 'creator', 'pro', 'max']);
    expect(PLAN_TIERS.essential.imageQuota).toBe(0);
    expect(PLAN_TIERS.creator.imageQuota).toBe(50);
    expect(PLAN_TIERS.pro.imageQuota).toBe(150);
    expect(PLAN_TIERS.max.imageQuota).toBe(300);
  });
});

describe('plans resolve', () => {
  it('price desconhecido cai em essential; STRIPE_PRICE_ID legado continua creator', () => {
    expect(resolveTierFromPriceId('price_unknown')).toBe('essential');
    expect(resolveTierFromPriceId('price_test_fake')).toBe('creator');
    expect(imageQuotaForTier('creator')).toBe(50);
    expect(getPlan('essential').priceBRL).toBe(19.9);
  });

  it('price mapeado vence metadata de tier desatualizada', () => {
    expect(resolveTierFromSubscription({
      metadata: { tier: 'max' },
      items: { data: [{ price: { id: 'price_test_fake', metadata: { tier: 'max' } } }] },
    })).toBe('creator');
    expect(resolveTierFromSubscription({
      metadata: { tier: 'pro' },
      items: { data: [{ price: { id: 'price_sem_mapa' } }] },
    })).toBe('pro');
  });

  // MOO-39: o contador do console admin não pode inflar o Essencial com
  // assinaturas de preço desconhecido; o modo estrito devolve null.
  it('modo estrito não cai em Essencial para preço sem mapa nem tier', () => {
    const semMapa = { metadata: { product: 'viral-carrossel' }, items: { data: [{ price: { id: 'price_sem_mapa' } }] } };
    expect(resolveTierFromSubscription(semMapa)).toBe('essential');
    expect(resolveTierFromSubscription(semMapa, { strict: true })).toBeNull();
    expect(resolveTierFromSubscription(null, { strict: true })).toBeNull();
    expect(resolveTierFromSubscription({ items: { data: [{ price: { id: 'price_test_fake' } }] } }, { strict: true }))
      .toBe('creator');
    expect(resolveTierFromSubscription({ metadata: { tier: 'pro' }, items: { data: [{ price: { id: 'price_sem_mapa' } }] } }, { strict: true }))
      .toBe('pro');
  });
});

describe('image-quota memory', () => {
  beforeEach(() => {
    resetMemoryQuotas();
  });

  it('bloqueia quando limit=0', async () => {
    const r = await consumeImageCredit({
      customerId: 'cus_a',
      periodStartSec: 1000,
      periodEndSec: 2000,
      limit: 0,
    });
    expect(r.allowed).toBe(false);
    expect(r.reason).toBe('no_quota');
  });

  it('consome até o limite e depois bloqueia', async () => {
    const args = {
      customerId: 'cus_b',
      periodStartSec: 1000,
      periodEndSec: 2000,
      limit: 2,
    };
    const a = await consumeImageCredit(args);
    const b = await consumeImageCredit(args);
    const c = await consumeImageCredit(args);
    expect(a.allowed).toBe(true);
    expect(a.used).toBe(1);
    expect(b.allowed).toBe(true);
    expect(b.used).toBe(2);
    expect(c.allowed).toBe(false);
    expect(c.reason).toBe('exhausted');
    const usage = await getQuotaUsage(args);
    expect(usage.used).toBe(2);
    expect(usage.remaining).toBe(0);
  });

  it('refund devolve crédito após falha', async () => {
    const args = {
      customerId: 'cus_c',
      periodStartSec: 1000,
      periodEndSec: 2000,
      limit: 1,
    };
    await consumeImageCredit(args);
    await refundImageCredit({ customerId: 'cus_c', periodStartSec: 1000 });
    const again = await consumeImageCredit(args);
    expect(again.allowed).toBe(true);
    expect(again.used).toBe(1);
  });

  it('repete o mesmo operationId sem descontar outro crédito', async () => {
    const args = {
      customerId: 'cus_d',
      periodStartSec: 1000,
      periodEndSec: 2000,
      limit: 2,
      operationId: 'generation-1',
    };
    const first = await consumeImageCredit(args);
    const replay = await consumeImageCredit(args);
    expect(first.allowed).toBe(true);
    expect(first.used).toBe(1);
    expect(replay).toMatchObject({ allowed: false, replayed: true, reason: 'already_reserved' });
    const usage = await getQuotaUsage(args);
    expect(usage.used).toBe(1);
    await refundImageCredit({ customerId: 'cus_d', periodStartSec: 1000, operationId: 'generation-1' });
    await refundImageCredit({ customerId: 'cus_d', periodStartSec: 1000, operationId: 'generation-1' });
    expect((await getQuotaUsage(args)).used).toBe(0);
  });

  it('não devolve crédito para operationId que nunca foi reservado', async () => {
    const args = {
      customerId: 'cus_e', periodStartSec: 1000, periodEndSec: 2000,
      limit: 2, operationId: 'generation-real',
    };
    await consumeImageCredit(args);
    await refundImageCredit({
      customerId:'cus_e', periodStartSec:1000, operationId:'generation-missing',
    });
    expect((await getQuotaUsage(args)).used).toBe(1);
  });
});

describe('image-quota Upstash', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('reembolsa o mesmo operationId atomicamente uma única vez', async () => {
    vi.stubEnv('VITEST', 'false');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('UPSTASH_DISABLED', '');
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'redis-test');
    let used = 1;
    let status = 'reserved';
    const fetchMock = vi.fn(async (_url, init) => {
      const command = JSON.parse(init.body);
      expect(command[0]).toBe('EVAL');
      if (status === 'reserved') {
        used = Math.max(0, used - 1);
        status = 'refunded';
      }
      return new Response(JSON.stringify({ result:used }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const args = {
      customerId:'cus_upstash', periodStartSec:1000, operationId:'generation-upstash',
    };
    await Promise.all([refundImageCredit(args), refundImageCredit(args)]);

    expect(used).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
