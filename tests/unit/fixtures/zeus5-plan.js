// Roteiro v3 de 15 slides no molde do ZEUS 5 (projeto 4yzqli1, 01/12): cenas
// genéricas ("Person ...") e seis cenas pessoa + mesa + notebook. As quatro
// primeiras cenas de pessoa e a de rede são as do projeto real.
import { PRESENTATION_PLAN_FREE_PROMPT_VERSION, PRESENTATION_PLAN_FREE_SCHEMA_VERSION } from '../../../src/utils/presentation-plan.js';

const design = (photo = 'half') => ({ family: 'editorial', ground: 'light', photo, block: 'none', emphasis: [], icons: [] });
const scene = fields => ({ subject: '', action: '', setting: '', shot: '', ...fields });

export const ZEUS5_SCENES = [
  scene({ subject: 'Person hesitating with hand hovering over phone', wardrobe: 'Business casual', action: 'Hesitating to tap phone screen', expression: 'Uncertain, cautious', setting: 'Desk with phone and documents', light: 'Dim blue with yellow accent', graphics: 'Yellow lock icon with question mark', shot: 'Close-up on hand and phone' }),
  scene({ subject: 'Person organizing files on laptop with labeled folders visible', wardrobe: 'Casual shirt', action: 'Dragging folders on laptop screen', expression: 'Focused', setting: 'Desk with laptop, blue background', light: 'Soft daylight', graphics: 'Yellow folder outlines', shot: 'Medium shot' }),
  scene({ subject: 'Diverse small business owners in their environments', wardrobe: 'Work clothes', action: 'Working in their own businesses', expression: 'Confident', setting: 'Shop, office, studio', light: 'Warm daylight', graphics: 'White outline frames', shot: 'Medium wide group' }),
  scene({ subject: 'Multiple provider nodes connected by lines to a central router', action: 'Lines converging on a hub', setting: 'Abstract network diagram on blue', light: 'Even blue', graphics: 'Yellow connection lines', shot: 'Wide overhead' }),
  scene({ subject: 'Person typing on laptop at office desk', action: 'Typing a request', expression: 'Concentrated', setting: 'Office desk with laptop', light: 'Cool office light', graphics: 'Speech bubble outline', shot: 'Medium shot' }),
  scene({ subject: 'Person reviewing reports on laptop', action: 'Scrolling a report', expression: 'Thoughtful', setting: 'Home office desk with laptop', light: 'Lamp light', graphics: 'Chart outline', shot: 'Medium shot' }),
  scene({ subject: 'Person smiling at laptop screen', action: 'Reading results', expression: 'Relieved', setting: 'Desk with laptop and coffee', light: 'Morning light', graphics: 'Check mark', shot: 'Medium shot' }),
  scene({ subject: 'Person on video call on laptop', action: 'Talking to a client', expression: 'Engaged', setting: 'Desk with laptop and headset', light: 'Screen glow', graphics: 'Video frame outline', shot: 'Medium shot' }),
  scene({ subject: 'Person checking calendar on computer', action: 'Clicking a date', expression: 'Calm', setting: 'Desk with computer monitor', light: 'Soft light', graphics: 'Calendar grid', shot: 'Over the shoulder' }),
  scene({ subject: 'Hands holding a phone with a notification', action: 'Tapping a notification', setting: 'Kitchen counter', light: 'Warm light', graphics: 'Notification dot', shot: 'Close-up' }),
  scene({ subject: 'Person presenting to a small team', action: 'Pointing at a whiteboard', expression: 'Confident', setting: 'Meeting room', light: 'Bright', graphics: 'Arrow', shot: 'Medium wide' }),
  scene({ subject: 'Person walking out of the office', action: 'Leaving early', expression: 'Happy', setting: 'Office door', light: 'Golden hour', graphics: 'Clock outline', shot: 'Wide shot' }),
  scene({ subject: 'Person looking at phone on the street', action: 'Reading a message', expression: 'Curious', setting: 'City street', light: 'Daylight', graphics: 'Message bubble', shot: 'Medium shot' }),
];

export function zeus5Plan() {
  const entries = [
    { visualRole: 'cover', purpose: 'introduction', question: 'O que é o ZEUS?', keyMessage: 'Um assistente que organiza a operação do pequeno negócio.', photo: 'full' },
    { purpose: 'problem', question: 'Por que travamos?', keyMessage: 'O dono hesita em delegar dados sensíveis.' },
    { purpose: 'context', question: 'Como está hoje?', keyMessage: 'Arquivos espalhados tomam horas da semana.' },
    { purpose: 'market', question: 'Para quem?', keyMessage: 'Pequenos negócios de serviço e comércio.' },
    { purpose: 'solution', question: 'Como funciona?', keyMessage: 'Um roteador conecta os provedores de IA.' },
    { purpose: 'process', question: 'Como pedir?', keyMessage: 'O dono escreve o pedido em linguagem comum.', photo: 'none' },
    { purpose: 'evidence', question: 'O que muda?', keyMessage: 'Relatórios prontos sem planilha.' },
    { purpose: 'evidence', question: 'Qual o efeito?', keyMessage: 'Menos retrabalho no fim do mês.' },
    { purpose: 'journey', question: 'E o cliente?', keyMessage: 'Atendimento com contexto em cada chamada.' },
    { purpose: 'process', question: 'E a agenda?', keyMessage: 'A agenda se organiza sozinha.' },
    { purpose: 'solution', question: 'E no celular?', keyMessage: 'Os avisos chegam no celular.' },
    { purpose: 'team', question: 'E a equipe?', keyMessage: 'A equipe vê a mesma informação.' },
    { purpose: 'vision', question: 'O que ganha?', keyMessage: 'Tempo de volta para o dono.' },
    { purpose: 'decision', question: 'Como começar?', keyMessage: 'Começar por um processo.', photo: 'none' },
    { visualRole: 'closing', purpose: 'summary', question: 'Qual o próximo passo?', keyMessage: 'Testar o ZEUS por 30 dias.' },
  ];
  let next = 0;
  const slides = entries.map((entry, position) => {
    const photo = entry.photo || 'half';
    const sceneValue = photo === 'none' ? null : ZEUS5_SCENES[next++];
    return {
      index: position + 1, visualRole: entry.visualRole || 'content', purpose: entry.purpose,
      question: entry.question, keyMessage: entry.keyMessage, evidenceIds: [],
      scene: sceneValue ? { ...sceneValue } : null, avoid: '', design: design(photo),
    };
  });
  return {
    schemaVersion: PRESENTATION_PLAN_FREE_SCHEMA_VERSION, promptVersion: PRESENTATION_PLAN_FREE_PROMPT_VERSION,
    objective: 'Apresentar o ZEUS', audience: 'Donos de pequenos negócios', thesis: 'O ZEUS devolve tempo ao dono do pequeno negócio.',
    evidence: [], gaps: [], rules: [], deckDesign: null, slides,
  };
}

// Leitura da referência do kit com a pessoa da foto (ZEUS 5).
export const ZEUS5_REFERENCE = {
  schemaVersion: 1,
  evidence: {
    medium: 'Fotografia com colagem gráfica', palette: 'Azul #1F4FFF dominante, amarelo #FFD400 de acento, branco',
    subjects: 'Mulher com cabelo cacheado, sorrindo, vestindo blazer verde oliva, camiseta branca e calça jeans; acessórios: relógio dourado, brincos dourados.',
    light: 'Luz de estúdio frontal', finish: 'Recorte com contorno branco, retícula de pontos', graphics: 'Raio amarelo, seta subindo, retícula',
    hierarchy: '', negativeSpace: '', typography: '',
  },
  interpretation: { atmosphere: 'Energia otimista' },
  briefingRelation: { supported: [], proposals: [] },
  direction: {
    invariants: ['Fotografia recortada com contorno branco sobre azul'],
    variables: ['sujeitos', 'cenas', 'gestos'],
    restrictions: ['Não copiar a pessoa da referência'],
    composition: '',
  },
  uncertainties: [],
  synthesis: 'Cut-out photography with thick white outlines on saturated blue #1F4FFF, yellow #FFD400 accents, halftone dots.',
};
