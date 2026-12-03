import { describe, expect, it } from 'vitest';
import { DEFAULT_AI_SETTINGS, ZAI_MODEL_REV, normalizeAISettings } from '../../src/config/ai-providers.js';
import { ZAI_FALLBACK_MODELS } from '../../shared/ai-models.js';

describe('modelo padrão de texto: GLM-4.7 (rev 3, 03/12/2026)', () => {
  it('conta nova começa no glm-4.7', () => {
    expect(DEFAULT_AI_SETTINGS.textModels.zai).toBe('glm-4.7');
    expect(normalizeAISettings({}).textModels.zai).toBe('glm-4.7');
    expect(ZAI_MODEL_REV).toBe(3);
  });

  it('quem foi promovido ao glm-5.2 na rev 2 volta uma vez ao glm-4.7', () => {
    const s = normalizeAISettings({ textProvider: 'zai', zaiModelRev: 2, textModels: { zai: 'glm-5.2' } });
    expect(s.textModels.zai).toBe('glm-4.7');
    expect(s.zaiModelRev).toBe(3);
  });

  it('escolha de Qualidade (glm-5.2) depois da rev 3 fica valendo', () => {
    const s = normalizeAISettings({ zaiModelRev: 3, textModels: { zai: 'glm-5.2' } });
    expect(s.textModels.zai).toBe('glm-5.2');
    expect(normalizeAISettings(JSON.parse(JSON.stringify(s))).textModels.zai).toBe('glm-5.2');
  });

  it('quem não passou pela rev 2 mantém a escolha (antes de 03/12 o glm-5.2 era escolha própria)', () => {
    expect(normalizeAISettings({ textModels: { zai: 'glm-5.2' } }).textModels.zai).toBe('glm-5.2');
    expect(normalizeAISettings({ textModels: { zai: 'glm-4.7' } }).textModels.zai).toBe('glm-4.7');
    expect(normalizeAISettings({ zaiModelRev: 2, textModels: { zai: 'glm-4.7-flashx' } }).textModels.zai).toBe('glm-4.7-flashx');
  });

  it('Flash grátis antigo vai para o padrão', () => {
    expect(normalizeAISettings({ textProvider: 'zai', textModels: { zai: 'glm-4.7-flash' } }).textModels.zai).toBe('glm-4.7');
  });

  it('cascata em sobrecarga continua glm-4.7 e depois flashx', () => {
    const preferred = DEFAULT_AI_SETTINGS.textModels.zai;
    expect([preferred, ...ZAI_FALLBACK_MODELS.filter(m => m !== preferred)]).toEqual(['glm-4.7', 'glm-4.7-flashx']);
  });
});
