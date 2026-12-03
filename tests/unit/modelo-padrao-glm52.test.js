import { describe, expect, it } from 'vitest';
import { DEFAULT_AI_SETTINGS, ZAI_MODEL_REV, normalizeAISettings } from '../../src/config/ai-providers.js';
import { ZAI_FALLBACK_MODELS, isPlatformModelAllowed } from '../../shared/ai-models.js';

describe('modelo padrão de texto: GLM-5.2 (03/12/2026)', () => {
  it('conta nova começa no glm-5.2, servido pela chave da plataforma', () => {
    const s = normalizeAISettings({});
    expect(s.textProvider).toBe('zai');
    expect(s.textModels.zai).toBe('glm-5.2');
    expect(DEFAULT_AI_SETTINGS.textModels.zai).toBe('glm-5.2');
    expect(isPlatformModelAllowed('zai', 'glm-5.2')).toBe(true);
  });

  it('preferência salva antes da revisão com glm-4.7 sobe uma vez para glm-5.2', () => {
    const saved = { textProvider: 'zai', textModels: { zai: 'glm-4.7' } };
    const s = normalizeAISettings(saved);
    expect(s.textModels.zai).toBe('glm-5.2');
    expect(s.zaiModelRev).toBe(ZAI_MODEL_REV);
  });

  it('quem escolhe Equilíbrio (glm-4.7) depois da revisão continua no glm-4.7', () => {
    const migrated = normalizeAISettings({ textModels: { zai: 'glm-4.7' } });
    const chosen = { ...migrated, textModels: { ...migrated.textModels, zai: 'glm-4.7' } };
    const again = normalizeAISettings(JSON.parse(JSON.stringify(chosen)));
    expect(again.textModels.zai).toBe('glm-4.7');
  });

  it('a revisão não mexe em Rápido (flashx) nem em outro provedor', () => {
    expect(normalizeAISettings({ textModels: { zai: 'glm-4.7-flashx' } }).textModels.zai).toBe('glm-4.7-flashx');
    const kimi = normalizeAISettings({ textProvider: 'kimi', keys: { kimi: 'k' }, textModels: { kimi: 'kimi-k3' } });
    expect(kimi.textProvider).toBe('kimi');
    expect(kimi.textModels.kimi).toBe('kimi-k3');
  });

  it('Flash grátis antigo vai para o padrão novo', () => {
    expect(normalizeAISettings({ textProvider: 'zai', textModels: { zai: 'glm-4.7-flash' } }).textModels.zai).toBe('glm-5.2');
  });

  it('em sobrecarga a cascata cai do 5.2 para glm-4.7 e depois flashx', () => {
    const preferred = DEFAULT_AI_SETTINGS.textModels.zai;
    const chain = [preferred, ...ZAI_FALLBACK_MODELS.filter(m => m !== preferred)];
    expect(chain).toEqual(['glm-5.2', 'glm-4.7', 'glm-4.7-flashx']);
  });
});
