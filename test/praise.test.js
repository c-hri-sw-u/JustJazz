// Applause as an answer: what the visitor claps for is what the band does more of.

import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, arrange } from '../src/tune.js';
import { themeBars } from '../src/theme.js';
import { Band } from '../src/band.js';
import { Talk } from '../src/talk.js';
import { answerSlip, partSlip } from '../src/slip.js';
import { PRAISED } from '../src/captions.js';

const seeded = (s) => { const next = () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; next(); next(); return next; };
const ids = Object.keys(SONGS);
const RANGE = { bass: [24, 64], piano: [48, 91], horn: [52, 91] };

function music(id, seed, act = () => {}) {
  const tune = arrange(id), band = new Band({ tune, rng: seeded(seed) }), p = [], who = [];
  const from = band.play(tune, 0);
  for (let t = from; t < band.over + 1; t += 0.1) {
    act(t, band);
    band.advance(t, t + 0.25);
    for (const tag of band.takeCuts()) for (let i = p.length - 1; i >= 0; i--) if (p[i].tag === tag && p[i].beat > t) p.splice(i, 1);
    p.push(...band.take(t, t + 0.25));
    who.push([t, band.soloNow]);
  }
  return { tune, band, p, who, liked: p.filter((e) => e.how === 'liked') };
}
const once = (after, then) => { let done = false; return (t, band) => { if (!done && t >= band.introEnd + after(band)) { const r = band.praise(t); if (r) { done = true; then?.(r, t, band); } } }; };
const solos = (band) => themeBars(band.tune) * band.bar + band.bar * 3; // in the first of them

test('clapping for a solo: that player goes on, and with that line', () => {
  let soon = 0, n = 0;
  for (const id of ids) for (let seed = 1; seed < 8; seed++) {
    let r, at, until;
    const { band, liked, who, p } = music(id, seed, once(solos, (line, t, b) => { r = line; at = t; until = b.encore?.until; }));
    assert.ok(r, `${id} ${seed}: something was playing`);
    if (!r.goesOn || r.inst === 'drums') continue;
    n++;
    if (liked.some((e) => e.inst === r.inst && e.beat < at + 2.5 * band.four)) soon++;
    for (const [t, w] of who) if (t > at + 1 && t < until - 1) assert.equal(w, r.inst, `${id} ${seed}: still their turn at ${t}, until ${until}`);
    assert.ok(who.some(([t, w]) => t > until && w && w !== r.inst), 'and then somebody else has one');
    for (const e of p) for (const m of e.midis ?? []) assert.ok(Number.isInteger(m) && m >= RANGE[e.inst][0] && m <= RANGE[e.inst][1], `${id} ${e.inst} ${m}`);
  }
  assert.ok(n > 15 && soon / n > 0.95, `${soon} of ${n}`);
});

test('what they liked comes back, a little different each time, and not for ever', () => {
  let most = 0, later = 0;
  for (let seed = 1; seed < 30; seed++) {
    let at;
    const { band, liked } = music('blues', seed, once(solos, (_, t) => { at = t; }));
    const lines = new Map();
    for (const e of liked) lines.set(e.line, [...(lines.get(e.line) ?? []), e.midis[0]]);
    most = Math.max(most, lines.size);
    if ([...lines.keys()].length && Math.max(...liked.map((e) => e.beat)) > at + 60) later++;
    assert.ok(band.liked.every((l) => l.times <= 4));
    const said = [...lines.values()].map(String);
    for (let i = 1; i < said.length; i++) assert.notEqual(said[i], said[i - 1]);
  }
  assert.ok(most >= 3 && most <= 4, `${most} times at most`);
  assert.ok(later > 3, `${later} of 29 long after`);
});

test('however long they clap, others get their turn and the tune ends on time', () => {
  for (const id of ids) {
    const { band, who, tune } = music(id, 4, (t, b) => { if (Math.round(t * 10) % 30 === 0 && t > b.introEnd && t < b.over) { b.cheer(0.5); b.praise(t); } });
    assert.ok(new Set(who.filter(([t, w]) => w && t > band.introEnd && t < band.outroAt).map(([, w]) => w)).size >= 2, id);
    assert.equal(band.outroAt, tune.beats * (tune.times + 1));
    assert.ok(band.liked.length <= 3);
  }
});

test('clapping for an answer lets whoever gave it go on; nobody is waiting for a note', () => {
  let t0, r;
  const { p } = music('rhythm', 5, (t, band) => {
    const at = band.introEnd + 70;
    for (const i of [0, 1, 2, 3]) { if (t >= at + i && t - 0.1 < at + i) band.userOn(t, 7 + i); if (t >= at + i + 0.5 && t - 0.1 < at + i + 0.5) band.userOff(t); }
    if (!r && band.reply && band.said.at(-1)?.kind === 'reply' && t > band.reply.end) { r = band.praise(t); t0 = t; }
  });
  assert.equal(r.kind, 'reply');
  assert.ok(p.some((e) => e.how === 'liked' && e.inst === r.inst && e.beat < t0 + 10));
});

test('playing again takes the floor, and silence is never praised', () => {
  const band = new Band({ tune: arrange('rhythm'), rng: seeded(3) });
  assert.equal(band.praise(10), null);
  band.play(band.tune, 0);
  const a = solos(band) + band.introEnd;
  for (let t = band.introEnd - 16; t < a; t += 0.1) { band.advance(t, t + 0.25); band.take(t, t + 0.25); }
  assert.ok(band.praise(a));
  band.userOn(a + 1, 8);
  assert.equal(band.encore, null);
  assert.equal(band.more, null);
  assert.ok(band.said.every((s) => s.notes.every((n) => n.beat <= a + 1)), 'what was cut off was not heard');
  assert.equal(band.liked.length, 1, 'but it is not forgotten');
  band.play(arrange('blues'), a + 2);
  assert.equal(band.liked.length, 0, 'until the next tune');
});

test('a heart on the line, once, and a thread to what is made of it', () => {
  const talk = new Talk(), hear = (beat, midi, more) => talk.hear({ beat, dur: 0.9, inst: 'piano', tag: 'solo', midis: [midi], line: -5, ...more });
  hear(4, 70); hear(5, 75); hear(6, 72);
  const line = { inst: 'piano', notes: [{ beat: 4 }, { beat: 5 }, { beat: 6 }] };
  talk.love(line, 6.5); talk.love(line, 8);
  assert.equal(talk.hearts.length, 1);
  assert.equal(talk.hearts[0].note.from, 5, 'on its highest note');
  hear(8.5, 70, { line: -5 }); hear(9, 72, { line: -10, how: 'liked' }); hear(10, 77, { line: -10, how: 'liked' });
  assert.equal(talk.threads.length, 1);
  assert.equal(talk.notes.find((n) => n.from === 8.5).to, 9, 'the line before is over');
  assert.equal(talk.labels.filter((l) => l.text === 'You liked this').length, 1);
  talk.love({ inst: 'horn', notes: [{ beat: 4 }] }, 10);
  assert.equal(talk.hearts.length, 1, 'nothing there to put it on');
  for (const inst of ['horn', 'piano', 'bass', 'drums']) for (const on of [true, false]) assert.ok(PRAISED(inst, on).length < 75);
});

/** Four notes from `at` on, each half a beat long. */
const line = (at, steps = [7, 9, 10, 12]) => (t, band) => steps.forEach((s, i) => {
  if (t >= at + i && t - 0.1 < at + i) band.userOn(t, s);
  if (t >= at + i + 0.5 && t - 0.1 < at + i + 0.5) band.userOff(t);
});

test('clapping for a line of their own: the band answers all the same, and keeps it', () => {
  let back = 0;
  for (const id of ids) for (let seed = 1; seed < 5; seed++) {
    let r, at;
    const { band, p, liked } = music(id, seed, (t, b) => {
      at ??= b.introEnd + solos(b) + 1;
      line(at)(t, b);
      if (!r && t > at + 3.7) r = b.praise(t);
    });
    assert.equal(r.kind, 'yours', `${id} ${seed}`);
    assert.equal(r.goesOn, false);
    assert.equal(r.notes.length, 4);
    assert.ok(band.answers.length >= 1 && p.some((e) => e.beat > at + 3.7 && e.beat < at + 12), 'answered');
    if (liked.length) back++;
    for (const e of p) for (const m of e.midis ?? []) assert.ok(Number.isInteger(m) && m >= RANGE[e.inst][0] && m <= RANGE[e.inst][1]);
  }
  assert.ok(back > 24, `${back} of 28 came back`);
});

test('whose line it was: the last one they heard', () => {
  const tune = arrange('rhythm'), band = new Band({ tune, rng: seeded(2) });
  band.play(tune, 0);
  const n = (beat, step, i) => ({ beat, dur: 0.5, step, midi: 70, n: i });
  band.remembered = [n(200, 7, 1), n(201, 9, 2), n(202, 8, 3)];
  const said = (from) => [{ inst: 'piano', kind: 'reply', root: null, notes: [0, 1, 2].map((i) => ({ beat: from + i, dur: 0.9, step: 8 + i })) }];
  band.said = said(203.5);
  assert.equal(band.praise(204).kind, 'yours', 'the answer has hardly begun');
  assert.equal(band.praise(206).kind, 'reply');
  assert.equal(band.praise(204).kind, 'yours');
  assert.equal(band.liked.length, 2, 'the same line is kept once');
  band.said = said(190);
  assert.equal(band.praise(203).kind, 'yours');
  assert.equal(band.praise(220), null, 'long ago');
  band.remembered = [{ ...n(230, 4, 9), midi: null }, { ...n(231, 4, 10), midi: null }];
  assert.equal(band.praise(232), null, 'a rhythm is no melody');
});

test('the heart goes on the notes of whoever it was', () => {
  const talk = new Talk();
  talk.play({ inst: 'horn', midi: 70, beat: 4, n: 1 }); talk.release(4.8);
  talk.play({ inst: 'horn', midi: 74, beat: 5, n: 2 }); talk.release(5.8);
  talk.love({ inst: 'horn', kind: 'yours', notes: [{ beat: 4 }, { beat: 5 }] }, 6);
  assert.equal(talk.hearts[0].note.n, 2);
  assert.match(PRAISED('horn', false, true), /your own/);
});

test('the same note from several players is one note with all of their colours', () => {
  const talk = new Talk(), hear = (inst, beat, midi) => talk.hear({ beat, dur: 0.9, inst, tag: 'reply', midis: [midi - (inst === 'bass' ? 24 : 0)], line: 4, src: 1, how: 'unison' });
  for (const inst of ['bass', 'piano', 'horn']) for (const [b, m] of [[4, 70], [5, 72]]) hear(inst, b, m);
  const drawn = talk.notes.filter((n) => !n.within);
  assert.equal(drawn.length, 2);
  for (const n of drawn) assert.deepEqual(n.all, ['horn', 'piano', 'bass']);
  const turns = new Talk(); // one after the other is another thing
  turns.hear({ beat: 4, dur: 0.9, inst: 'piano', tag: 'reply', midis: [70], line: 4, src: 1, how: 'voices' });
  turns.hear({ beat: 5, dur: 0.9, inst: 'horn', tag: 'reply', midis: [70], line: 4, src: 1, how: 'voices' });
  assert.ok(turns.notes.every((n) => !n.within && !n.all));
});

test('a model is told what they clapped for, and it still fits through the worker', () => {
  const slips = (band, t) => [answerSlip(band, [{ beat: t - 2, dur: 1, step: 7, midi: 70 }, { beat: t - 1, dur: 0.5, step: 8, midi: 72 }], t), partSlip(band, t)].map((s) => s.state);
  for (const id of ids) {
    let first;
    const { band } = music(id, 3, once(solos, (r, t, b) => {
      assert.equal(b.praised.length, 1);
      first = b.praised[0];
      b.praise(t);
      assert.equal(b.praised.length, 1, 'the same line again is not another');
      assert.equal(first.times, 2);
      for (const s of slips(b, t)) assert.match(s, /They clapped for these, oldest first: .* \(2 times\)/);
    }));
    assert.equal(first.inst, band.praised[0].inst);
    band.play(arrange('waltz'), band.over + 1);
    assert.equal(band.praised[0], first, 'and it is not forgotten with the next tune');
  }
  const band = new Band({ tune: arrange('rhythm') });
  for (const s of slips(band, 40)) assert.match(s, /have not clapped yet/);
  band.praised = ['unison', 'voices', 'recall', 'pounce'].map((how) => ({ inst: 'horn', kind: 'reply', how, beat: 1, times: 12 }));
  band.answers = Array.from({ length: 4 }, () => ({ move: 'unison', came: 20 }));
  for (const s of slips(band, 40)) assert.ok(s.length < 1800, `${s.length} characters`);
});

test('clapping for an answer is for that kind of answer, also one without a tune', () => {
  const band = new Band({ tune: arrange('rhythm') });
  const notes = [{ beat: 40, dur: 1, step: 5 }, { beat: 41, dur: 1, step: 6 }, { beat: 42, dur: 1, step: 7 }];
  band.said = [{ inst: 'piano', kind: 'reply', how: 'lift', root: null, notes }];
  band.reply = { start: 39, end: 43, move: 'lift', inst: 'piano' };
  band.praise(43);
  assert.deepEqual(band.praised.map((p) => [p.kind, p.how, p.inst]), [['reply', 'lift', 'piano']]);
  band.reply = { start: 44, end: 48, move: 'hush', inst: null };
  band.praise(46);
  assert.deepEqual(band.praised.map((p) => p.how), ['lift', 'hush']);
  assert.match(partSlip(band, 46).state, /the answer "lift" from the piano, then the answer "hush"\./);
});
