// Diretor criativo (02/12): depois da redação e da revisão, o Livre de
// apresentação pede ao diretor as cenas das páginas com foto. O pedido
// declara os index; a resposta simulada segue as regras de variedade
// (elenco, lugares e enquadramentos diferentes, cenas sem pessoa).
export const isCreativeDirectorPrompt = prompt => typeof prompt === 'string' && prompt.startsWith('TAREFA: dirigir as imagens');

const SHOTS = ['close-up', 'medium shot', 'wide shot', 'overhead view', 'low angle', 'over the shoulder', 'profile view', 'high angle', 'macro detail', 'long shot', 'dutch angle', 'eye-level view'];
const SETTINGS = ['rehearsal hall', 'city square at dusk', 'costume workshop', 'samba school courtyard', 'street parade route', 'drum storage room', 'neighbourhood bar', 'rooftop terrace', 'subway platform', 'open-air market', 'riverside path', 'community kitchen'];
const CAST = [
  { id: 'c1', role: 'drummer', age: '50s', look: 'shaved head, white goatee', wardrobe: 'striped polo shirt' },
  { id: 'c2', role: 'seamstress', age: '60s', look: 'short silver bob, pearl earrings', wardrobe: 'floral apron' },
  { id: 'c3', role: 'dancer', age: '20s', look: 'long box braids', wardrobe: 'sequined leotard' },
  { id: 'c4', role: 'street vendor', age: '40s', look: 'thick moustache, straw hat', wardrobe: 'white tank top' },
  { id: 'c5', role: 'student', age: 'teens', look: 'buzz cut, braces', wardrobe: 'school hoodie' },
  { id: 'c6', role: 'architect', age: '30s', look: 'pixie cut, freckles', wardrobe: 'linen shirt' },
];

export function creativeDirectorReply(prompt) {
  const indexes = JSON.parse(prompt.match(/exatamente estes index: (\[[^\]]*\])/)?.[1] || '[]');
  return {
    centralIdea: 'A festa reúne gente diferente em torno da mesma música.',
    cast: CAST.map(item => ({ ...item })),
    scenes: indexes.map((index, order) => {
      const peopleless = order % 4 === 3;
      return {
        index, pageIdea: `Ideia da página ${index}`, visualMetaphor: peopleless ? 'an empty stage waiting for the crowd' : 'hands keeping the same rhythm',
        cast: peopleless ? [] : [CAST[order % CAST.length].id],
        subject: peopleless ? 'a row of drums under string lights' : 'preparing for the parade',
        wardrobe: '', action: peopleless ? 'lights flicker on one by one' : 'tightening a drum skin', expression: peopleless ? '' : 'focused',
        setting: SETTINGS[order % SETTINGS.length], keyElement: 'a hand-painted drum', light: 'warm evening light', graphics: '',
        shot: SHOTS[order % SHOTS.length],
      };
    }),
  };
}
