/* Ready-written answers (config/answers.json): a question whose important words are exactly those of an example gets
   the written reply, with no model call. Word sets only, never embedding similarity (API.md 3.8 measured why).
     const match = createMatcher(cfg.answers, rewrite);   match('How long to install it??')  ->  the answer | null
     validateAnswers(list, rewrite)  ->  list of problems ([] = ok)
   rewrite = the synonym rewriter (lib/normalize.js), so examples and questions use the site's words.
   Ignored: case, punctuation, word order, filler words, plurals (stem() of retrieve.js) and one typo per word.
   "you", "your company", "it" and "this" mean SignaTE. Any extra important word or a negation -> null (the AI answers). */
'use strict';

const { normalize } = require('./normalize');
const { stem } = require('./retrieve');

const set = (s) => new Set(s.split(/\s+/));
// words that never change what is asked. Kept as important on purpose: how, why, who, when, where, with, more, only
const FILLER = set(`a an the is are am was were be been being do does did can could would should will shall may might i we us me my our
  to of for in on at and or so then also ok okay well please pls plz kindly hi hello hey there tell explain describe know
  understand want like get give show let about any some just really actually exactly basically currently what whats which
  have has had guys regarding details detail information info thanks signate kind kinds type types sort all there still
  possible id im ive during`);
const SIGNATE = set('you your yours u ur it its this');
const NEGATION = set(`no not without never none nothing nor neither non cannot except dont doesnt didnt isnt arent wasnt
  cant couldnt wont wouldnt shouldnt hasnt havent mustnt neednt`);
// real words one edit away from a word used in the examples: never "corrected" (contract is not contact)
const REAL_WORDS = set(`contract contrast content defect defend change charger charged clover convection covert
  excerpt extensive factor healthy identity installer newer noting plan plane planet prime pride prize prince produce provider quite
  quota react roach rage ranger senior series server sneak specialist steak programmer torch tough wound world wording`);

// one edit or one swap of neighbours apart, same first letter
function oneTypo(a, b) {
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

const singular = (w) => (w.length <= 3 || !w.endsWith('s') || w.endsWith('ss') ? w : w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.slice(0, -1));
const PHRASES = [
  [/\b(shut|switch|switched|turn|turned|power|powered)( signate)? (down|off)\b/g, 'shutdown'],
  [/\b(set|setting)( signate)? up\b|\bsetup\b/g, 'install'],
  [/\bthat signate\b/g, 'signate'],
  [/\bhow (long|much|many)\b/g, 'how$1'],
  [/\bhow (to|(do|can|could|would|should) (i|we))\b/g, ' '], // "how do I contact you" = "contact you"
  [/\b(needs|needed|require|requires|required|necessary|have to|has to)\b/g, 'need'],
  [/\byour (company|firm|organisation|organization|business|team)\b/g, 'signate'],
  [/\b(your|the|this|signate) (product|system|solution|platform|technology)\b/g, 'signate']
];
const tokens = (text, rewrite) => {
  const plain = normalize(text).toLowerCase().replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\bwi fi\b/g, 'wifi').replace(/\b(phone|mobile|contact|telephone) no\b/g, '$1 number');
  return rewrite(plain).toLowerCase().trim().split(/\s+/).filter(Boolean);
};

// text -> its important words as one key; '' = none; null = it has a negation
function keyOf(text, rewrite, fix = (w) => w) {
  let s = tokens(text, rewrite).map((w) => { const f = fix(w); return SIGNATE.has(f) ? (f.startsWith('y') || f === 'ur' ? 'your' : 'signate') : f; }).join(' ');
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  const words = s.split(/\s+/).map((w) => (w === 'your' ? 'signate' : w)).filter(Boolean);
  if (words.some((w) => NEGATION.has(w))) return null;
  // "what do you do": the main verb "do" right after SignaTE is what is asked, any other "do" is filler
  const kept = words.filter((w) => w === 'signate' || w === 'do' || !FILLER.has(w));
  const key = kept.map((w, i) => (w === 'do' && kept[i - 1] === 'signate' ? '=do' : w)).filter((w) => w !== 'do' && w !== 'signate').map(stem);
  return [...new Set(key)].sort().join(' ');
}

const hasNegation = (text) => tokens(text, (s) => s).some((w) => NEGATION.has(w));

function createMatcher(answers, rewrite = (s) => s) {
  const examples = answers.flatMap((a) => a.questions.map((q) => [q, a]));
  // a word of one example only, one typo away from a word of several, is a misspelled example: corrected like a visitor's
  const uses = new Map();
  for (const [q] of examples) for (const w of new Set(tokens(q, rewrite).map(singular))) uses.set(w, (uses.get(w) || 0) + 1);
  const common = [...uses].filter(([w, n]) => n > 1 && w.length >= 5).map(([w]) => w);
  const misspelled = (w) => uses.get(w) === 1 && w.length >= 4 && !REAL_WORDS.has(w) && common.some((c) => oneTypo(w, c));
  const known = new Set([...[...uses.keys()].filter((w) => !misspelled(w)), ...NEGATION, 'signate', 'company']);
  const targets = [...known].filter((w) => w.length >= 5 && !/\d/.test(w) && !FILLER.has(w)).concat('signate');
  const fix = (w) => {
    const one = singular(w);
    if (w.length < 4 || /\d/.test(w) || known.has(one) || FILLER.has(w) || SIGNATE.has(w) || REAL_WORDS.has(one) || REAL_WORDS.has(w)) return w;
    const near = targets.filter((t) => oneTypo(one, t) || oneTypo(w, t));
    return near.length === 1 ? near[0] : w; // two candidates: not clear what was meant
  };
  const byKey = new Map(examples.map(([q, a]) => [keyOf(q, rewrite, fix), a]));
  const plain = (s) => tokens(s, (x) => x).join(' ');
  const byText = new Map(examples.map(([q, a]) => [plain(q), a])); // word for word: also examples with a negation, and suggestion buttons
  byKey.delete(null);
  return (message) => byText.get(plain(message)) || byKey.get(keyOf(message, rewrite, fix) || null) || null;
}

function validateAnswers(list, rewrite = (s) => s) {
  if (!Array.isArray(list) || !list.length) return ['"answers" must be a non-empty list'];
  const bad = [];
  const ids = new Set();
  const owner = new Map(); // important words -> id
  const text = (s, max) => typeof s === 'string' && s.trim() && s.length <= max && !/<[a-z/!]|\*\*|\]\(|https?:\/\//i.test(s);
  list.forEach((a, i) => {
    const at = `answers[${i}]`;
    if (!a || typeof a !== 'object') { bad.push(`${at}: must be an object`); return; }
    if (typeof a.id !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(a.id)) bad.push(`${at}: "id" must be 1-40 lower-case letters, digits or hyphens`);
    else if (a.id === 'none') bad.push(`${at}: the id "none" is reserved`);
    else if (ids.has(a.id)) bad.push(`${at}: id "${a.id}" is used twice`);
    ids.add(a.id);
    if (!text(a.topic, 120)) bad.push(`${at}: "topic" must be a description of 1-120 characters`);
    if (a.source !== undefined && !text(a.source, 300)) bad.push(`${at}: "source" must be 1-300 characters of plain text`);
    if (!text(a.reply, 800)) bad.push(`${at}: "reply" must be 1-800 characters of plain text (no HTML, markdown or URLs)`);
    // the widget shows at most 3 links and only these kinds of address
    if (!Array.isArray(a.links) || a.links.length > 3 || !a.links.every((l) => l && text(l.label, 100) && typeof l.href === 'string' && (/^\/(?!\/)/.test(l.href) || /^mailto:[^\s@]+@[^\s@]+$/.test(l.href)))) {
      bad.push(`${at}: "links" must be a list of at most 3 { "label", "href" }, href starting with / or mailto:`);
    }
    if (!Array.isArray(a.questions) || !a.questions.length || a.questions.length > 80) { bad.push(`${at}: "questions" must be a list of 1-80 example questions`); return; }
    for (const q of a.questions) {
      if (!text(q, 200)) { bad.push(`${at}: every question must be 1-200 characters of plain text`); continue; }
      const key = keyOf(q, rewrite);
      if (!key) continue; // a negation or only filler words: matched as the same text or by the router, never by its words
      if (owner.has(key) && owner.get(key) !== a.id) bad.push(`${at}: "${q}" means the same as an example of "${owner.get(key)}"`);
      else owner.set(key, a.id);
    }
  });
  return bad;
}

module.exports = { createMatcher, validateAnswers, hasNegation, keyOf, oneTypo };

if (require.main === module) { // self-check: node chatbot/lib/answers.js (the real answers are tested by api/selftest.js)
  const assert = require('assert');
  const link = { label: 'Contact', href: '/#contact' };
  const list = [
    { id: 'offer', topic: 't', reply: 'O.', links: [link], questions: ['What do you do?'] },
    { id: 'price', topic: 't', reply: 'P.', links: [], questions: ['What is the price?', 'How much does it cost?'] },
    { id: 'contact', topic: 't', reply: 'C.', links: [], questions: ['How do I contact you?'] }
  ];
  assert.deepStrictEqual(validateAnswers(list), []);
  const m = createMatcher(list);
  const id = (q) => (m(q) || {}).id;
  for (const q of ['what does your company do', 'What can you do??', 'so what does SignaTE actually do']) assert.strictEqual(id(q), 'offer', q);
  for (const q of ['PRICES', 'your price please', 'whats the pirce', 'cost, how much?']) assert.strictEqual(id(q), 'price', q);
  for (const q of ['contact', 'conatct you', 'how can we contact your company']) assert.strictEqual(id(q), 'contact', q);
  for (const q of ['what can I do', 'do you do repairs', 'price of a motor', 'what does it not do', "why don't you show a price", 'contract', 'hello', '']) assert.strictEqual(id(q), undefined, q);
  assert.ok(oneTypo('instalation', 'installation') && oneTypo('pirce', 'price') && !oneTypo('rotor', 'motor') && !oneTypo('fall', 'fault'));
  const broken = (o) => validateAnswers([{ ...list[1], ...o }]).length;
  for (const o of [{ id: 'A b' }, { reply: '<b>x</b>' }, { reply: '' }, { links: [{ label: 'x', href: '//evil.example' }] }, { links: [link, link, link, link] }, { questions: [] }]) assert.strictEqual(broken(o), 1, JSON.stringify(o));
  assert.strictEqual(broken({ questions: ['what is it', 'no price?'] }), 0, 'matched word for word');
  assert.strictEqual((createMatcher([{ ...list[1], questions: ['Is there no price?'] }])('is there no price') || {}).id, 'price');
  assert.strictEqual(createMatcher([{ ...list[1], questions: ['Is there no price?'] }])('there is no price'), null);
  assert.strictEqual(validateAnswers([list[1], { ...list[1], id: 'other' }]).length, 2, 'the same question under two answers');
  assert.strictEqual(validateAnswers([list[1], list[1]]).length, 1, 'id used twice');
  console.log('answers: ok');
}
