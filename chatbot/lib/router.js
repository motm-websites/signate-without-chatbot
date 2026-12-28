/* Router (API.md 3.10). Mode "answers": rank() scores every ready-written answer against a question, verdict() says what to
   do with the result: show it, ask the model for a second vote, suggest the 3 closest questions, or say nothing is close.
   Modes "pick" and "write": when no example of answers.json matches a question exactly, the examples nearest to it name up to
   3 ready-written answers, and one short model call picks one of those topics or "none". An answer is shown only when the
   model picks the nearest one: neither nearness nor the model alone is enough.
     const examples = await loadExamples(cfg.answers, cfg.nearMisses, { model, prefix, embedOpts });   [{ id, vector }]
     const near = nearestAnswers(questionVector, examples, 3);                         [{ id, cos }], best first
   The example vectors are kept in data/answers-vectors.json; only new or changed examples are embedded at start. */
'use strict';

const fs = require('fs');
const path = require('path');
const { normalize } = require('./normalize');
const { embed, dot, terms } = require('./retrieve');
const { hasNegation } = require('./answers');

const FILE = path.join(__dirname, '..', 'data', 'answers-vectors.json');
const BATCH = 16;
const MARGIN = 0.12; // the nearest example must beat the nearest near miss by this much
// mode "answers", tuned on 370 questions (2026-12-28)
const SURE = 0.35; // score
const LEAD = 0.06; // over the second answer: shown without a model call; less: shown when the model names it too
const NEGATED = 0.1; // the lead needed when the visitor's own situation has a negation ("we can't stop the line")
const CLOSE = 0.3; // nothing scores this much: not a question about these topics
const OWN = 0.06; // added to an answer when the question has one of its own words
const TIE = 0.03; // the two nearest answers closer than this: not clear which one is meant

async function loadExamples(answers, nearMisses, { model, prefix, embedOpts, file = FILE }) {
  const all = [...answers.flatMap((a) => a.questions.map((q) => [a.id, q])), ...nearMisses.map((q) => ['none', q]), ...answers.map((a) => [a.id, `${a.questions[0]} ${a.reply}`, true])];
  const inputs = all.map(([, q, isReply]) => (isReply ? '' : prefix) + normalize(q).trim()); // examples are embedded like a question, replies like a page
  let have = {};
  try { const f = JSON.parse(fs.readFileSync(file, 'utf8')); if (f.model === model) have = f.vectors; } catch (e) { /* first start or unreadable: embed all */ }
  const todo = [...new Set(inputs)].filter((x) => !have[x]);
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    const { embeddings } = await embed(model, batch, { ...embedOpts, timeoutMs: 120000 });
    embeddings.forEach((v, n) => { have[batch[n]] = v.map((x) => Math.round(x * 1e6) / 1e6); });
  }
  if (todo.length) {
    const tmp = `${file}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify({ model, vectors: Object.fromEntries(inputs.map((x) => [x, have[x]])) }));
      fs.renameSync(tmp, file);
    } catch (e) { /* read-only folder: they are embedded again at the next start */ }
  }
  return all.map(([id, q, isReply], n) => ({ id, vector: have[inputs[n]], ...(isReply ? { isReply } : { negated: hasNegation(q) }) }));
}

function nearestAnswers(vector, examples, k) {
  const best = new Map();
  for (const e of examples) { if (e.isReply) continue; const cos = dot(vector, e.vector); if (!(best.get(e.id) >= cos)) best.set(e.id, cos); }
  return [...best].map(([id, cos]) => ({ id, cos })).sort((a, b) => b.cos - a.cos).slice(0, k);
}

// words that belong to one answer: in 3 or more of its examples, and 8 of 10 uses are there ("warranty", "kiln"). Returns
// question -> the ids whose words it has: "what warranty comes with the edge device" is about the warranty
function ownWords(answers, rewrite = (s) => s) {
  const uses = new Map();
  for (const a of answers) for (const q of a.questions) for (const w of new Set(terms(rewrite(q)))) {
    if (!uses.has(w)) uses.set(w, new Map());
    uses.get(w).set(a.id, (uses.get(w).get(a.id) || 0) + 1);
  }
  const owner = new Map();
  for (const [w, by] of uses) {
    const [id, n] = [...by].sort((x, y) => y[1] - x[1])[0];
    if (n >= 3 && n / [...by.values()].reduce((s, x) => s + x, 0) >= 0.8) owner.set(w, id);
  }
  return (question) => new Set(terms(question).map((w) => owner.get(w)).filter(Boolean));
}

// every answer, best first: [{ id, score, max, negated }] and the nearest off-topic example. score = nearest example, mean of
// the 3 nearest, and the reply itself: together they put the right answer first more often than the nearest example alone
function rank(vector, examples, own = new Set()) {
  const by = new Map();
  for (const e of examples) {
    const cos = dot(vector, e.vector);
    if (!by.has(e.id)) by.set(e.id, { id: e.id, cos: [], reply: 0, max: -1 });
    const r = by.get(e.id);
    if (e.isReply) { r.reply = cos; continue; }
    r.cos.push(cos);
    if (cos > r.max) { r.max = cos; r.negated = e.negated; }
  }
  const near = [...by.values()].map(({ id, cos, reply, max, negated }) => {
    const top = cos.sort((a, b) => b - a).slice(0, 3);
    return { id, score: 0.3 * max + 0.4 * (top.reduce((s, x) => s + x, 0) / top.length) + 0.3 * reply + (own.has(id) ? OWN : 0), max, negated };
  }).sort((a, b) => b.score - a.score);
  return { near: near.filter((x) => x.id !== 'none'), none: (near.find((x) => x.id === 'none') || { max: 0 }).max };
}

// a question that asks for the opposite: "which faults can it not find", "does it not work with SAP", "why don't you ..."
const OPPOSITE = /\b(which|what|where|when|who|why|how)\b[^.,;?!]*\b(not|cannot|cant|never|no|\w+n['’]?t)\b|\b(can|does|do|is|are|will|would|should)\s+(it|you|this|signate|we|there)\s+(not|never|no)\b/i;

// 'sure' | 'vote' (the model decides whether the best one is shown) | 'unsure' | 'nothing'
function verdict(question, { near, none }) {
  const [a, b] = near;
  if (!a || a.score < CLOSE || none >= a.max) return 'nothing';
  const lead = b ? a.score - b.score : 1;
  if (a.score < SURE) return 'unsure';
  // "which faults can it not find" is not "which faults can it find": a negation needs an example with one
  if (hasNegation(question) && !a.negated) return OPPOSITE.test(question) ? 'unsure' : lead < NEGATED ? 'vote' : 'sure';
  return lead >= LEAD ? 'sure' : 'vote';
}

// which answers the model may choose from; [] = skip the router
function candidates(question, vector, examples, { minCos }) {
  if (hasNegation(question)) return []; // "which faults can it not find": the AI answers it from the site
  const all = nearestAnswers(vector, examples, Infinity);
  const near = all.filter((x) => x.id !== 'none').slice(0, 3);
  const miss = all.find((x) => x.id === 'none');
  if (!near.length || near[0].cos < minCos || (miss && near[0].cos - miss.cos < MARGIN)) return [];
  return near[1] && near[0].cos - near[1].cos < TIE ? [] : near;
}

// the model's reply counts only when it names the nearest answer: two independent votes (2026-12-28: every wrong pick on the
// tuning questions was the model naming the second or third nearest)
function chosen(raw, near) {
  return JSON.parse(raw).topic === near[0].id ? near[0].id : null;
}

module.exports = { loadExamples, ownWords, rank, verdict, nearestAnswers, candidates, chosen };

if (require.main === module) { // self-check: node chatbot/lib/router.js
  const assert = require('assert');
  const ex = [{ id: 'a', vector: [1, 0] }, { id: 'a', vector: [0.8, 0.6] }, { id: 'b', vector: [0, 1] }];
  const miss = [...ex, { id: 'none', vector: [0.6, 0.8] }];
  assert.deepStrictEqual(candidates('what is it', [0.6, 0.8], miss, { minCos: 0.5 }), [], 'a near miss is nearest');
  assert.deepStrictEqual(candidates('what is it', [1, 0], miss, { minCos: 0.5 }).map((x) => x.id), ['a', 'b'], 'none is never a topic');
  assert.deepStrictEqual(candidates('what is it', [1, 1], [{ id: 'a', vector: [0.5, 0.3] }, { id: 'b', vector: [0.3, 0.49] }], { minCos: 0.5 }), [], 'a tie');
  assert.deepStrictEqual(nearestAnswers([1, 0], ex, 3), [{ id: 'a', cos: 1 }, { id: 'b', cos: 0 }], 'one entry per answer, its nearest example');
  assert.strictEqual(candidates('what is it', [1, 0], ex, { minCos: 0.5 })[0].id, 'a');
  assert.deepStrictEqual(candidates('what is it', [0.4, 0.3], ex, { minCos: 0.6 }), [], 'nothing close');
  assert.deepStrictEqual(candidates("what isn't it", [1, 0], ex, { minCos: 0.5 }), [], 'negation');
  assert.strictEqual(chosen('{"topic":"a"}', [{ id: 'a' }, { id: 'b' }]), 'a');
  for (const t of ['b', 'none']) assert.strictEqual(chosen(`{"topic":"${t}"}`, [{ id: 'a' }, { id: 'b' }]), null, t);
  { // rank and verdict
    const r = rank([1, 0], [...ex, { id: 'a', vector: [0.6, 0.8], isReply: true }, { id: 'none', vector: [0, 1] }]);
    assert.deepStrictEqual([r.near.map((x) => x.id), r.none, r.near[0].max], [['a', 'b'], 0, 1]);
    assert.ok(Math.abs(r.near[0].score - (0.3 + 0.4 * 0.9 + 0.3 * 0.6)) < 1e-9);
    const own = ownWords([{ id: 'w', questions: ['is there a warranty', 'warranty length', 'what warranty', 'edge device'] }, { id: 'e', questions: ['edge device', 'the edge device', 'edge device use'] }]);
    assert.deepStrictEqual([...own('what warranty has the edge device')], ['w'], 'edge and device are used by both');
    const v = (a, b, none = 0, q = 'what is it', negated = false) => verdict(q, { near: [{ id: 'a', score: a, max: a, negated }, { id: 'b', score: b, max: b }], none });
    assert.deepStrictEqual([v(0.7, 0.5), v(0.7, 0.66), v(0.7, 0.69), v(0.32, 0.1), v(0.2, 0.1), v(0.7, 0.5, 0.8)], ['sure', 'vote', 'vote', 'unsure', 'nothing', 'nothing']);
    assert.deepStrictEqual([v(0.7, 0.5, 0, 'what can it not do'), v(0.7, 0.5, 0, 'what can it not do', true)], ['unsure', 'sure'], 'negation');
    assert.deepStrictEqual([v(0.7, 0.5, 0, "we can't stop the line, is that a problem?"), v(0.7, 0.62, 0, "we can't stop the line"), v(0.7, 0.5, 0, 'does it not work with SAP'), v(0.7, 0.5, 0, "why don't you publish prices")], ['sure', 'vote', 'unsure', 'unsure'], 'a negation about the visitor');
  }
  console.log('router: ok');
}
