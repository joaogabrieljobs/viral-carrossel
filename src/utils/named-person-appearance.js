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
  { pt: 'alun[oa]s?', en: ['student'] },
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
const NAME_THEN_ROLE = new RegExp(`(${NAME})\\s*(?:,|\\(|–|—|-|é(?![\\p{L}])|\\bis\\b|\\bwas\\b|\\bfoi\\b)\\s*(?:(a|o|the|our|nossa|nosso|sua|seu|its|their)\\s+)?(?:[\\p{L}-]+\\s+)?(${ROLE_ANY})(?![\\p{L}])`, 'gu');
// "fundadora Marta Sales" · "a fundadora da padaria, Marta Sales" · "founder Marta Sales".
const ROLE_THEN_NAME = new RegExp(`(?<![\\p{L}])(?:([AaOo]|[Nn]oss[ao]|[Ss]u[ao]|[Ss]eu)\\s+)?(${ROLE_ANY})(?:\\s+(?:d[aeo]s?|of|at)\\s+(?:[\\p{L}-]+\\s+){0,3}?[\\p{L}-]+)?\\s*,?\\s+(${NAME})`, 'gu');
const APPEARANCE_WORDS = /\b(?:pele|cabel\p{L}*|olhos|barba|loir\p{L}*|ruiv\p{L}*|moren\p{L}*|negr[oa]|branc[oa]|pard[oa]|asi[áa]tic\p{L}*|ind[íi]gena|alt[oa]|baix[oa]|magr[oa]|gord[oa]|\d{2}\s+anos|anos\s+de\s+idade|skin|hair|eyes|beard|blond\p{L}*|years?\s+old|tall|slim)\b/iu;
const STOP_NAMES = new Set(['O', 'A', 'Os', 'As', 'The', 'Nossa', 'Nosso', 'Our']);

const groupOf = role => ROLE_GROUPS.find(group => new RegExp(`^(?:${group.pt}|${group.en.map(word => word.replace(/-/g, '[-\\s]?')).join('|')})$`, 'iu').test(role));
const sentencesOf = text => String(text || '').split(/(?<=[.!?…\n])\s+/u);

// Reteste 21d1877 (M4): "Marina Souza, fundadora" saiu como foto de um homem.
// O papel em português costuma dizer o gênero (fundadora, sócio, aluna); os
// invariáveis (CEO, gerente, chef) só dizem pelo artigo ("a CEO"). Plural
// masculino é genérico em português e não decide.
const INVARIANT_ROLE = /^(?:ceo|gerente|chef|presidente|nutricionista|designer)$/u;
const FEMININE_ARTICLE = /^(?:a|nossa|sua)$/u;
const MASCULINE_ARTICLE = /^(?:o|nosso|seu)$/u;
function roleGender(role, article) {
  const word = String(role || '').trim().toLowerCase().split(/[\s-]+/).pop();
  const art = String(article || '').trim().toLowerCase();
  const portuguese = ROLE_GROUPS.some(group => new RegExp(`^(?:${group.pt})$`, 'u').test(word));
  if (portuguese && !INVARIANT_ROLE.test(word)) {
    if (/as?$/u.test(word)) return 'woman';
    if (/(?:es|os)$/u.test(word)) return '';
    if (/(?:o|or)$/u.test(word)) return 'man';
  }
  // Revisão 04/12 (P2): "a"/"o" só são artigo de gênero em português; em
  // "John Smith, a founder" o "a" é artigo indefinido do inglês.
  if (!portuguese) return '';
  if (FEMININE_ARTICLE.test(art)) return 'woman';
  if (MASCULINE_ARTICLE.test(art)) return 'man';
  return '';
}

/** Pessoas nomeadas no material: { name, firstName, roles, described }. */
export function materialNamedPeople(text) {
  const source = String(text || '');
  const found = new Map();
  const add = (rawName, role, article) => {
    const name = String(rawName || '').trim();
    const words = name.split(/\s+/);
    if (!name || STOP_NAMES.has(words[0])) return;
    const group = groupOf(String(role || '').trim());
    if (!group) return;
    const entry = found.get(name) || { name, firstName: words[0], groups: new Set(), genders: new Set() };
    entry.groups.add(group);
    entry.genders.add(roleGender(role, article));
    found.set(name, entry);
  };
  for (const match of source.matchAll(NAME_THEN_ROLE)) add(match[1], match[3], match[2]);
  for (const match of source.matchAll(ROLE_THEN_NAME)) add(match[3], match[2], match[1]);
  return [...found.values()].map((entry) => {
    const mentions = sentencesOf(source).filter(sentence => sentence.includes(entry.firstName));
    const genders = [...entry.genders].filter(Boolean);
    return {
      name: entry.name, firstName: entry.firstName,
      // Reteste 21d1877 (M4): gênero só do papel em português ou do artigo
      // ("fundadora", "a CEO"); nunca do nome. Conflito ou nada explícito: ''.
      gender: genders.length === 1 ? genders[0] : '',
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

// Reteste 21d1877 (M4): sujeito de cena que é a pessoa do slide (dono,
// fundadora, barista...), mesmo sem citar o nome.
const HOST_NOUN = /\b(?:woman|man|person|founder|co-?founder|owner|host|hostess|barista|baker|chef|cook|entrepreneur|manager|proprietor|partner|director|ceo|student|teacher|instructor)\b/iu;
const GENDER_WORDS = {
  woman: { own: /\b(?:woman|women|female|lady|girl|she)\b/iu, swap: [[/\bgentleman\b/giu, 'woman'], [/\bman\b/giu, 'woman'], [/\bmale\b/giu, 'female'], [/\bboy\b/giu, 'girl'], [/\bhe\b/giu, 'she']] },
  man: { own: /\b(?:man|men|male|gentleman|boy|he)\b/iu, swap: [[/\blady\b/giu, 'man'], [/\bwoman\b/giu, 'man'], [/\bfemale\b/giu, 'male'], [/\bgirl\b/giu, 'boy'], [/\bshe\b/giu, 'he']] },
};
const keepCase = (from, to) => (/^\p{Lu}/u.test(from) ? to.charAt(0).toUpperCase() + to.slice(1) : to);
const NO_FACE_NOTE = 'only through hands, tools, the place or the product; no face or full figure in frame';

/**
 * Gênero do papel no sujeito: troca o gênero oposto e, sem palavra de gênero,
 * abre com "A woman," / "A man,". Sem gênero explícito no material, a cena não
 * mostra a pessoa (mãos, lugar, produto): o gerador não escolhe por conta.
 */
export function withNamedPersonGender(subject, gender, role = 'person') {
  const value = String(subject || '').trim();
  if (!value) return subject;
  const words = GENDER_WORDS[gender];
  if (!words) return value.includes(NO_FACE_NOTE) ? value : `${value.replace(/[.\s]+$/, '')}. Show the ${role} ${NO_FACE_NOTE}`;
  let next = value;
  for (const [pattern, to] of words.swap) next = next.replace(pattern, match => keepCase(match, to));
  if (words.own.test(next)) return next;
  const head = /^(?:The|A|An)\b/u.test(next) ? next.charAt(0).toLowerCase() + next.slice(1) : next;
  return `A ${gender}, ${head}`;
}

/**
 * Plano com as cenas e o elenco sem aparência inventada para as pessoas
 * nomeadas no material, e com o gênero que o papel diz (M4, 04/12). `slides`
 * (opcional) traz o texto escrito de cada posição: o slide que nomeia a pessoa
 * vale como referência à pessoa quando a cena mostra alguém nesse papel.
 * Devolve o mesmo objeto quando nada muda.
 */
export function withoutNamedPersonAppearance(plan, materialText, { slides: written = null } = {}) {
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
  const castList = (Array.isArray(cast) ? cast : []).filter(isObject);
  const slideText = (entry, position) => {
    const page = Array.isArray(written) ? written[position] : null;
    return [entry?.title, entry?.keyMessage, entry?.question, page?.eyebrow, page?.title, page?.subtitle, page?.bodyAfterImage]
      .filter(value => typeof value === 'string').join('\n');
  };
  const slides = plan.slides.map((entry, position) => {
    const scene = entry?.scene;
    if (!isObject(scene) || typeof scene.subject !== 'string') return entry;
    const sceneCast = Array.isArray(scene.cast) ? castList.filter(item => scene.cast.includes(item.id)) : [];
    const text = slideText(entry, position);
    const about = people.filter(person => refersToPerson(scene.subject, person)
      || sceneCast.some(item => refersToPerson(item.role, person))
      || (text.includes(person.name) && HOST_NOUN.test(scene.subject)));
    if (!about.length) return entry;
    let subject = withoutAppearance(scene.subject);
    const genders = new Set(about.map(person => person.gender));
    if (genders.size === 1) {
      const role = about[0].roles[0] || 'person';
      subject = withNamedPersonGender(subject, [...genders][0], role);
    }
    if (subject === scene.subject) return entry;
    changed = true;
    return { ...entry, scene: { ...scene, subject } };
  });
  return changed ? { ...plan, slides, ...(Array.isArray(plan.cast) ? { cast } : {}) } : plan;
}
