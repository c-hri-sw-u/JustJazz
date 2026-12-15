import test from 'node:test';
import assert from 'node:assert/strict';
import { Band, KIT } from '../src/band.js';
import { MOVES, PARTS } from '../src/moves.js';
import { Decider, read } from '../src/decider.js';
import { arrange } from '../src/tune.js';
import { noteAt } from '../src/music.js';
import { answerSlip } from '../src/slip.js';

const tune = arrange('rhythm');
function seeded(s) {
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Play `keys` to the band, one phrase every `every` beats, with `advise` standing in for the model. */
function session(band, { phrases = 1, every = 12, keys = [5, 6, 7, 8, 9], gap = 0.5, until = phrases * every + 8, advise } = {}) {
  const hits = [];
  for (let p = 0; p < phrases; p++) keys.forEach((k, i) => hits.push([4 + p * every + i * gap, k]));
  const played = [], asked = [];
  let off = null;
  for (let t = 0; t < until; t += 0.05) {
    if (off && t >= off) { band.userOff(t); off = null; }
    while (hits.length && hits[0][0] <= t) { band.userOn(t, hits.shift()[1]); off = t + gap * 0.7; }
    band.advance(t, t + 0.25);
    const cuts = band.takeCuts();
    for (let i = played.length - 1; i >= 0; i--) if (cuts.includes(played[i].tag) && played[i].beat > t) played.splice(i, 1);
    played.push(...band.take(t, t + 0.25));
    const q = band.wants(t);
    if (q) { asked.push({ t, ...q }); advise?.(q, band, t); }
  }
  return { played, asked };
}
const always = (move) => (q, band) => band.advise(q.key, { [move]: 1 });

test('every answer can be played, from every seat, and never on the visitor\'s own instrument', () => {
  const range = { bass: [24, 64], piano: [48, 90], horn: [52, 90] };
  const seen = new Set();
  for (const inst of ['horn', 'bass', 'piano', 'drums']) for (const move of Object.keys(MOVES)) for (let seed = 0; seed < 6; seed++) {
    const band = new Band({ tune, rng: seeded(seed) });
    band.sit(inst);
    const keys = inst === 'drums' ? [6, 7, 6, 4, 2, 6, 7, 6, 6] : seed % 2 ? [5, 7, 9, 11, 13] : [17, 1, 16, 0, 17];
    const { played } = session(band, { phrases: 7, keys, gap: inst === 'drums' ? 0.22 : 0.9, advise: always(move) });
    for (const a of band.answers) if (a.by === 'model') { assert.equal(a.move, move); seen.add(`${inst} ${move}`); }
    for (const e of played) {
      assert.ok(Number.isFinite(e.beat) && e.dur > 0 && e.vel > 0 && e.vel <= 1, `${inst} ${move} ${JSON.stringify(e)}`);
      if (e.tag === 'reply' && e.midis?.length === 1) assert.notEqual(e.inst, inst, move);
      for (const m of e.midis ?? []) assert.ok(Number.isInteger(m) && m >= range[e.inst][0] && m <= range[e.inst][1], `${move} ${e.inst} ${m}`);
    }
  }
  for (const move of Object.keys(MOVES)) assert.ok([...seen].some((s) => s.endsWith(` ${move}`)), `${move} was never played`);
});

test('the rules find their way to nearly all the answers', () => {
  const used = new Set();
  for (let seed = 0; seed < 60; seed++) {
    const band = new Band({ tune, rng: seeded(seed) });
    session(band, { phrases: 8, keys: [[5, 7], [4, 6, 8, 10], [9, 8, 7, 6, 5, 4, 3, 2], [6]][seed % 4], gap: [1.2, 0.5, 0.3, 2][seed % 4] });
    band.answers.forEach((a) => { assert.equal(a.by, 'rules'); used.add(a.move); });
  }
  assert.ok(used.size >= Object.keys(MOVES).length - 1, [...used].join());
});

test('the question comes before the phrase counts as over, once, and not for the first phrase', () => {
  const band = new Band({ tune, rng: seeded(1) });
  const { asked } = session(band, { phrases: 3 });
  const answers = asked.filter((q) => q.key.startsWith('answer'));
  assert.equal(answers.length, 2);
  for (const q of answers) {
    const since = q.t - Number(q.key.split(' ')[1]);
    assert.ok(since >= 0.25 && since < 0.4, `${since}`);
    assert.match(q.state, /5 notes over .* beats, .*climbing/);
    assert.deepEqual(Object.keys(q.questions.answer.criteria).filter((id) => !(id in MOVES)), []);
  }
});

test('advice that is late, about something else, or impossible leaves the choice to the rules', () => {
  const by = (advise) => { const b = new Band({ tune, rng: seeded(2) }); session(b, { phrases: 3, advise }); return b.answers.map((a) => a.by); };
  assert.deepEqual(by(always('lift')), ['rules', 'model', 'model']);
  assert.deepEqual(by(() => {}), ['rules', 'rules', 'rules']);
  assert.deepEqual(by((q, b) => b.advise('answer 1', { lift: 1 })), ['rules', 'rules', 'rules']);
  assert.deepEqual(by(always('kazoo')), ['rules', 'rules', 'rules']);
  assert.deepEqual(by(always('unison')), ['rules', 'rules', 'rules']); // too soon for that
  let last = null;
  assert.deepEqual(by((q, b) => { if (last) b.advise(last, { lift: 1 }); last = q.key; }), ['rules', 'rules', 'rules']);
});

test('in a hush only the bass goes on, and the band returns by itself', () => {
  const band = new Band({ tune, rng: seeded(3) });
  const { played } = session(band, { phrases: 3, advise: (q, b) => b.advise(q.key, { [b.replies === 2 ? 'hush' : 'echo']: 1 }) });
  const { end } = band.answers.find((a) => a.move === 'hush');
  const during = played.filter((e) => e.beat >= end - 4 && e.beat < end - 0.01);
  assert.ok(during.length >= 4 && during.every((e) => e.inst === 'bass'), JSON.stringify(during.filter((e) => e.inst !== 'bass')));
  assert.ok(played.some((e) => e.beat === end && e.hit === 'crash'));
});

test('alone, a model can choose who solos and how lively; without one the set goes on', () => {
  const band = new Band({ tune, rng: seeded(4) });
  const order = ['bass', 'horn-drums', 'piano'];
  const { played, asked } = session(band, { phrases: 1, until: 128, advise: (q, b) => { if (q.key.startsWith('part')) b.advise(q.key, { [order.shift()]: 1 }, 0.9); } });
  assert.deepEqual(band.parts.slice(0, 4), ['horn', 'bass', 'horn-drums', 'piano']);
  assert.ok(played.some((e) => e.tag === 'solo' && e.inst === 'bass' && e.beat >= 32 && e.beat < 64));
  assert.ok(!('horn' in asked[0].questions.part.criteria), 'not the same again');
  const alone = new Band({ tune, rng: seeded(4) });
  session(alone, { phrases: 0, until: 290 });
  assert.ok(alone.parts.length >= 8 && alone.parts.every((p, i) => p in PARTS && p !== alone.parts[i - 1]), alone.parts.join());
});

test('left on in the background, nothing is asked', () => {
  const asked = (phrases) => session(new Band({ tune, rng: seeded(6) }), { phrases, until: 900 }).asked.map((q) => q.t);
  assert.deepEqual(asked(0), []);
  const after = asked(1);
  assert.ok(after.length >= 3 && Math.max(...after) < 6 + 128, after.join());
});

test('at the drums the slip says nothing about pitch', () => {
  const band = new Band({ tune, rng: seeded(5) });
  band.sit('drums');
  const { asked } = session(band, { phrases: 3, keys: Array(18).fill(KIT.indexOf('snare')), gap: 0.22 });
  const q = asked.find((a) => a.key.startsWith('answer'));
  assert.doesNotMatch(q.state, /tense|restful|climbing|high notes/);
  assert.ok(!('space' in q.questions.answer.criteria));
});

test('a phrase is described as it was', () => {
  const words = (notes) => {
    const band = new Band({ tune });
    band.phrase = notes.map(([beat, dur, step, odd = false]) => ({ beat, dur, step, odd, midi: noteAt(tune.at(beat).chord, step) + (odd ? 1 : 0) }));
    return answerSlip(band, band.melody(), notes.at(-1)[0] + 1).state.split('\n')[1];
  };
  // An F sharp on D minor rubs, though the chord has moved on to G by the time of asking.
  assert.match(words([[8, 0.5, 4], [8.5, 0.5, 5], [9.5, 0.4, 5, true]]), /tense/);
  assert.match(words([[8, 0.5, 4], [8.5, 0.5, 5], [9.5, 0.4, 5]]), /restful/);
  const slow = words([[8, 2.5, 7], [11, 3, 9]]);
  assert.match(slow, /slow, long notes/);
  assert.doesNotMatch(slow, /short|question/);
  const scale = [0, 1, 2, 3, 4, 3, 2, 1, 0].map((s, i) => [8 + i / 4, 0.2, s]);
  assert.doesNotMatch(words(scale), /repeats/);
  assert.match(words([7, 8, 5, 7, 8, 5].map((s, i) => [8 + i / 2, 0.4, s])), /repeats/);
});

// ---- asking

const question = { key: 'answer 1', state: 's', questions: { answer: { criteria: { echo: '', lift: '' } } } };
const ok = (data) => ({ ok: true, json: async () => data });

test('only a ready server is asked', async () => {
  const on = async (fetch) => new Decider({ fetch, now: () => 0 }).connect();
  assert.equal(await on(async () => ok({ ready: true, model: 'm' })), true);
  assert.equal(await on(async () => ok({ ready: false })), false);
  assert.equal(await on(async () => { throw new Error('offline'); }), false);
  assert.equal(await on(async () => ({ ok: false, json: async () => { throw new Error('not json'); } })), false);
  assert.equal(await new Decider({ fetch: () => assert.fail() }).ask(question), null);
});

test('failures are no answer, and after three in a row it is left alone for a while', async () => {
  let calls = 0, time = 0;
  const d = new Decider({ now: () => time, fetch: async () => { calls++; return { ok: false, json: async () => ({ error: 'refused' }) }; } });
  d.on = true;
  for (let i = 0; i < 6; i++) assert.equal(await d.ask(question), null);
  assert.equal(calls, 3);
  assert.equal(d.log.at(-1).error, 'refused');
  time = 31000;
  d.fetch = async () => ok({ answers: { answer: { type: 'choice', choice: 'lift' } } });
  assert.deepEqual((await d.ask(question)).weights, { lift: 1 });
});

test('answers are read as the API writes them, and refusals are not', () => {
  assert.deepEqual(read({ answer: { type: 'choice', choice: 'a', probabilities: { a: 0.7, b: 0.3 } } }).weights, { a: 0.7, b: 0.3 });
  const part = read({ part: { type: 'choice', choice: 'bass' }, energy: { type: 'score', score: 3 } });
  assert.deepEqual(part, { weights: { bass: 1 }, energy: 0.9 });
  for (const bad of [null, {}, { answer: { type: 'refusal' } }, { answer: { type: 'choice', probabilities: { a: 0 } } }]) assert.equal(read(bad), null);
});
