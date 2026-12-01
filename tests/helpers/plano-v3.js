/** Roteiro v3 mínimo e as fontes que ele cita (compartilhados pelos testes do modo Livre). */
export const SRC = [{ id: 's1', title: 'Fonte', text: 'O festival reúne 40 mil pessoas em 12 noites.' }];

/** Roteiro v3 mínimo e válido, com N posições. */
export const planoV3 = (n = 6, designOf = () => null, extra = {}) => ({
  schemaVersion: 3,
  promptVersion: 'presentation-plan-v3',
  objective: 'Apresentar o festival',
  audience: 'Patrocinadores',
  thesis: 'O festival move a cidade',
  rules: [],
  evidence: [{ id: 'e1', status: 'fact', sourceId: 's1', quote: 'O festival reúne 40 mil pessoas em 12 noites.', claim: '40 mil pessoas em 12 noites' }],
  gaps: [],
  deckDesign: {
    palette: { bg: '#F7F3EA', surface: '#E4DCCB', ink: '#1A1712', muted: '#4E4738', accent: '#B4235A', accent2: '#1F4E5F', inverse: '#1A1712', inverseInk: '#F7F3EA' },
    fonts: { display: 'Space Grotesk', text: 'IBM Plex Sans' },
    mood: 'Warm dusk light, saturated magenta accents, crowded streets with motion blur.',
  },
  slides: Array.from({ length: n }, (_, i) => ({
    index: i + 1,
    visualRole: i === 0 ? 'cover' : i === n - 1 ? 'closing' : 'content',
    purpose: i === 0 ? 'introduction' : i === n - 1 ? 'decision' : 'context',
    question: `Pergunta ${i + 1}?`,
    keyMessage: `Mensagem ${i + 1}.`,
    evidenceIds: i === 1 ? ['e1'] : [],
    scene: { subject: `crowd ${i}`, action: 'dancing', setting: 'street', shot: ['wide', 'medium', 'close-up', 'detail', 'overhead', 'aerial'][i % 6] },
    avoid: '',
    ...(designOf(i) ? { design: designOf(i) } : {}),
  })),
  ...extra,
});
