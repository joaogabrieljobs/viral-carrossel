/**
 * Reteste real 03/12 (GLM-4.7, "Vender uma solução — Proposta"): o pedido de
 * imagem descreveu a fundadora citada no material, Marta Sales, como "A woman
 * in her 40s with warm brown skin". O material não descreve a aparência dela.
 *
 * Regra geral: pessoa nomeada no material (nome junto de um papel: fundadora,
 * dono, sócio, chef...) que o material não descreve fisicamente não ganha
 * idade, etnia, tom de pele, cabelo nem corpo no pedido de imagem. Fica o
 * papel, a ação e a roupa de trabalho. O pedido ao roteiro e ao diretor
 * criativo já diz isso; aqui o código confere a cena que voltou.
 *
 * Conservador: só mexe na cena (sujeito) que se refere a essa pessoa (pelo
 * nome, pelo primeiro nome ou pelo papel dela) e só tira trechos de
 * aparência; com o material descrevendo a pessoa, nada muda.
 */

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

const ROLE_GROUPS = Object.freeze([
  { pt: 'fundador(?:a|es|as)?|co-?fundador(?:a|es|as)?', en: ['founder', 'co-founder', 'cofounder'] },
  { pt: 'don[oa]s?|propriet[áa]ri[oa]s?', en: ['owner', 'proprietor'] },
  { pt: 's[óo]ci[oa]s?', en: ['partner', 'co-owner'] },
  { pt: 'ceo', en: ['ceo'] },
  { pt: 'diretor(?:a|es|as)?', en: ['director'] },
  { pt: 'gerente|gestor(?:a)?', en: ['manager'] },
  { pt: 'padeir[oa]s?', en: ['baker'] },
  { pt: 'confeiteir[oa]s?', en: ['confectioner', 'pastry chef'] },
  { pt: 'chef|cozinheir[oa]s?', en: ['chef', 'cook'] },
  { pt: 'consultor(?:a)?', en: ['consultant'] },
  { pt: 'professor(?:a)?|instrutor(?:a)?', en: ['teacher', 'professor', 'instructor'] },
  { pt: 'nutricionista', en: ['nutritionist'] },
  { pt: 'm[ée]dic[oa]', en: ['doctor', 'physician'] },
  { pt: 'advogad[oa]', en: ['lawyer', 'attorney'] },
  { pt: 'fot[óo]graf[oa]', en: ['photographer'] },
  { pt: 'coordenador(?:a)?', en: ['coordinator'] },
  { pt: 'presidente', en: ['president'] },
  { pt: 'designer', en: ['designer'] },
]);
// O nome precisa de maiúscula (regex sem /i) e o papel não: "Fundadora", "CEO".
// Cada letra do papel vira classe com as duas caixas.
function caseless(pattern) {
  let out = '';
  let inClass = false;
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    if (char === '\\') { out += char + (pattern[i + 1] || ''); i += 1; continue; }
    if (char === '[') inClass = true;
    if (char === ']') inClass = false;
    const upper = char.toUpperCase();
    if (upper !== char.toLowerCase() && /\p{L}/u.test(char)) {
      const both = `${char.toLowerCase()}${upper}`;
      out += inClass ? both : `[${both}]`;
    } else out += char;
  }
  return out;
}
const ROLE_ANY = caseless(ROLE_GROUPS.map(group => `${group.pt}|${group.en.map(word => word.replace(/-/g, '[-\\s]?')).join('|')}`).join('|'));
const NAME = "\\p{Lu}[\\p{Ll}'’]+(?:\\s+(?:d[aeo]s?\\s+)?\\p{Lu}[\\p{Ll}'’]+){0,3}";
// "Marta Sales, fundadora" · "Marta Sales (fundadora)" · "Marta Sales é a fundadora" · "Marta Sales, our founder".
const NAME_THEN_ROLE = new RegExp(`(${NAME})\\s*(?:,|\\(|–|—|-|é(?![\\p{L}])|\\bis\\b|\\bwas\\b|\\bfoi\\b)\\s*(?:(?:a|o|the|our|nossa|nosso|sua|seu|its|their)\\s+)?(?:[\\p{L}-]+\\s+)?(${ROLE_ANY})(?![\\p{L}])`, 'gu');
// "fundadora Marta Sales" · "a fundadora da padaria, Marta Sales" · "founder Marta Sales".
const ROLE_THEN_NAME = new RegExp(`(?<![\\p{L}])(${ROLE_ANY})(?:\\s+(?:d[aeo]s?|of|at)\\s+(?:[\\p{L}-]+\\s+){0,3}?[\\p{L}-]+)?\\s*,?\\s+(${NAME})`, 'gu');
const APPEARANCE_WORDS = /\b(?:pele|cabel\p{L}*|olhos|barba|loir\p{L}*|ruiv\p{L}*|moren\p{L}*|negr[oa]|branc[oa]|pard[oa]|asi[áa]tic\p{L}*|ind[íi]gena|alt[oa]|baix[oa]|magr[oa]|gord[oa]|\d{2}\s+anos|anos\s+de\s+idade|skin|hair|eyes|beard|blond\p{L}*|years?\s+old|tall|slim)\b/iu;
const STOP_NAMES = new Set(['O', 'A', 'Os', 'As', 'The', 'Nossa', 'Nosso', 'Our']);

const groupOf = role => ROLE_GROUPS.find(group => new RegExp(`^(?:${group.pt}|${group.en.map(word => word.replace(/-/g, '[-\\s]?')).join('|')})$`, 'iu').test(role));
const sentencesOf = text => String(text || '').split(/(?<=[.!?…\n])\s+/u);

/** Pessoas nomeadas no material: { name, firstName, roles, described }. */
export function materialNamedPeople(text) {
  const source = String(text || '');
  const found = new Map();
  const add = (rawName, role) => {
    const name = String(rawName || '').trim();
    const words = name.split(/\s+/);
    if (!name || STOP_NAMES.has(words[0])) return;
    const group = groupOf(String(role || '').trim());
    if (!group) return;
    const entry = found.get(name) || { name, firstName: words[0], groups: new Set() };
    entry.groups.add(group);
    found.set(name, entry);
  };
  for (const match of source.matchAll(NAME_THEN_ROLE)) add(match[1], match[2]);
  for (const match of source.matchAll(ROLE_THEN_NAME)) add(match[2], match[1]);
  return [...found.values()].map((entry) => {
    const mentions = sentencesOf(source).filter(sentence => sentence.includes(entry.firstName));
    return {
      name: entry.name, firstName: entry.firstName,
      roles: [...entry.groups].flatMap(group => group.en),
      rolePatterns: [...entry.groups].map(group => group.pt),
      described: mentions.some(sentence => APPEARANCE_WORDS.test(sentence)),
    };
  });
}

const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** O texto (sujeito da cena, papel do elenco) se refere à pessoa pelo nome ou pelo papel. */
export function refersToPerson(text, person) {
  const value = String(text || '');
  if (!value || !person) return false;
  if (value.includes(person.name) || new RegExp(`\\b${escape(person.firstName)}\\b`, 'u').test(value)) return true;
  if (person.roles.some(role => new RegExp(`\\b${escape(role).replace(/-/g, '[-\\s]?')}s?\\b`, 'iu').test(value))) return true;
  return person.rolePatterns.some(pattern => new RegExp(`\\b(?:${pattern})\\b`, 'iu').test(value));
}

const PERSON_NOUN = '(?:woman|women|man|men|person|lady|gentleman|founder|co-founder|owner|baker|chef|entrepreneur|professional|worker|manager|partner|mulher|homem)';
const NOT_CLOTHING = '(?!\\s+(?:jacket|coat|hat|uniform|apron|whites|shirt|cap)\\b)';
const PERSON_AHEAD = `(?=(?:[\\p{L}-]+\\s+)?${PERSON_NOUN}\\b${NOT_CLOTHING})`;
const ADJECTIVES = [
  'young', 'middle[-\\s]aged', 'elderly', 'older', 'mature', 'youthful',
  'Black', 'White', 'Asian', 'East\\s+Asian', 'South\\s+Asian', 'Latina', 'Latino', 'Latinx', 'Hispanic', 'African', 'Afro[-\\s]Brazilian',
  'African[-\\s]Brazilian', 'Caucasian', 'Indigenous', 'Middle[-\\s]Eastern', 'mixed[-\\s]race', 'biracial', 'brown',
  '(?:dark|light|fair|olive|brown|tan|tanned|pale|deep|warm|medium)[-\\s]skinned',
  '(?:curly|straight|wavy|braided|gray|grey|silver|blonde?|brunette|red|dark|black|brown|short|long)[-\\s]haired', 'blonde?', 'brunette', 'redheaded',
  'slim', 'slender', 'curvy', 'plus[-\\s]size', 'heavyset', 'stocky', 'athletic', 'petite', 'tall', 'muscular', 'chubby', 'thin',
  '(?:(?:early|mid|late)[-\\s]?)?\\d0s', '\\d{2}[-\\s]?years?[-\\s]old',
];
const ADJECTIVE_BEFORE_PERSON = new RegExp(`\\b(?:${ADJECTIVES.join('|')})\\s*,?\\s+${PERSON_AHEAD}`, 'giu');
const APPEARANCE_PATTERNS = [
  /\s*,?\s*\bin\s+(?:her|his|their)\s+(?:early\s+|mid[-\s]?|late\s+)?(?:\d0s|twenties|thirties|forties|fifties|sixties|seventies)\b/giu,
  /\s*,?\s*\b(?:aged|age)\s+(?:about\s+|around\s+)?\d{2}s?\b/giu,
  /\s*,?\s*\b(?:about\s+|around\s+)?\d{2}[-\s]?years?[-\s]old\b/giu,
  /,\s*(?:early\s+|mid[-\s]?|late\s+)?\d0s\b/giu,
  /\s*,?\s*\b(?:and\s+)?with\s+(?:(?:a|an)\s+)?(?:[\p{L}-]+\s+){0,3}?(?:skin(?:\s+tone)?|complexion|beard|moustache|mustache|eyes|freckles|build|frame|figure)\b/giu,
  /\s*,?\s*\b(?:and\s+)?with\s+(?:(?:a|an)\s+)?(?:[\p{L}-]+\s+){0,3}?hair\b(?!\s*(?:net|cover|covering|cap|tie)\b)(?:\s+(?:tied|pulled|in|up|back|styled|worn)\b[^,.;:]*)?/giu,
  /\s*,?\s*\b(?:(?:dark|light|fair|olive|brown|tan|tanned|pale|deep|warm|medium|golden)\s+){1,2}(?:brown\s+)?skin(?:ned)?(?:\s+tone)?\b/giu,
  /\s*,?\s*\b(?:de|com)\s+pele\s+\p{L}+(?:\s+\p{L}+)?/giu,
  /\s*,?\s*\bcom\s+cabelos?\s+[\p{L}\s]{0,24}?(?=[,.;:]|$)/giu,
  /\s*,?\s*\b(?:de\s+)?\d{2}\s+anos\b/giu,
];

/** Tira do texto da cena idade, etnia, tom de pele, cabelo e corpo; o resto fica. */
export function withoutAppearance(text) {
  if (typeof text !== 'string' || !text.trim()) return text;
  let value = text;
  for (const pattern of APPEARANCE_PATTERNS) value = value.replace(pattern, '');
  for (let i = 0; i < 4; i += 1) {
    const next = value.replace(ADJECTIVE_BEFORE_PERSON, '');
    if (next === value) break;
    value = next;
  }
  value = value.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').replace(/,\s*,/g, ',').replace(/^[\s,;:]+/, '')
    .replace(/\b([Aa])n\s+(?=[b-df-hj-np-tv-z])/gu, '$1 ').replace(/[\s,;]+$/, '').trim();
  if (!value) return text;
  return /^\p{Lu}/u.test(text.trim()) ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/**
 * Plano com as cenas e o elenco sem aparência inventada para as pessoas
 * nomeadas no material. Devolve o mesmo objeto quando nada muda.
 */
export function withoutNamedPersonAppearance(plan, materialText) {
  if (!isObject(plan) || !Array.isArray(plan.slides)) return plan;
  const people = materialNamedPeople(materialText).filter(person => !person.described);
  if (!people.length) return plan;
  const refers = text => people.some(person => refersToPerson(text, person));
  let changed = false;
  const cast = Array.isArray(plan.cast) ? plan.cast.map((item) => {
    if (!isObject(item) || !refers(item.role)) return item;
    if (!item.age && !item.look) return item;
    changed = true;
    return { ...item, age: '', look: '' };
  }) : plan.cast;
  const namedCast = new Set((Array.isArray(cast) ? cast : []).filter(item => isObject(item) && refers(item.role)).map(item => item.id));
  const slides = plan.slides.map((entry) => {
    const scene = entry?.scene;
    if (!isObject(scene) || typeof scene.subject !== 'string') return entry;
    const aboutPerson = refers(scene.subject) || (Array.isArray(scene.cast) && scene.cast.some(id => namedCast.has(id)));
    if (!aboutPerson) return entry;
    const subject = withoutAppearance(scene.subject);
    if (subject === scene.subject) return entry;
    changed = true;
    return { ...entry, scene: { ...scene, subject } };
  });
  return changed ? { ...plan, slides, ...(Array.isArray(plan.cast) ? { cast } : {}) } : plan;
}
