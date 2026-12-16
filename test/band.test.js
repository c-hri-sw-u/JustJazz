import test from 'node:test';
import assert from 'node:assert/strict';
import { chord, noteAt, isOdd, isChordTone, noteName, stepOf, reharmonise, voicing, KEY_STEPS } from '../src/music.js';
import { arrange } from '../src/tune.js';
import { Band, KIT, INTRO } from '../src/band.js';

const tune = arrange('rhythm');
function seeded(s) {
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const written = [...new Map(Array.from({ length: tune.beats }, (_, b) => tune.at(b).chord).map((c) => [c.symbol, c])).values()];

/** Run from beat to beat in small steps, collecting what is played. */
function run(band, from, to, at = {}) {
  const played = [];
  const keys = Object.keys(at).map(Number).sort((a, b) => a - b);
  for (let t = from; t < to; t += 0.05) {
    while (keys.length && keys[0] <= t) at[keys.shift()](band, t);
    band.advance(t, t + 0.25);
    const cuts = band.takeCuts();
    for (let i = played.length - 1; i >= 0; i--) if (cuts.includes(played[i].tag) && played[i].beat > t) played.splice(i, 1);
    played.push(...band.take(t, t + 0.25));
  }
  return played;
}
const note = (t, dur, step, odd) => ({ [t]: (b, n) => b.userOn(n, step, odd), [t + dur]: (b, n) => b.userOff(n) });

test('keys climb, and keep their height to within a tone, on every chord', () => {
  for (let s = 0; s < KEY_STEPS; s++) {
    const heights = written.map((c) => noteAt(c, s));
    assert.ok(Math.max(...heights) - Math.min(...heights) <= 2, `key ${s}: ${heights}`);
    for (const c of written) {
      assert.ok(noteAt(c, s + 1) > noteAt(c, s));
    }
  }
});

test('a note finds the key that plays it', () => {
  for (const c of written) for (let s = 0; s < KEY_STEPS; s++) assert.equal(stepOf(c, noteAt(c, s)), s);
  assert.equal(stepOf(chord('C7'), 48), null); // below the keyboard
  assert.equal(stepOf(chord('C7'), 96), null); // above it
  assert.ok(Math.abs(noteAt(chord('C7'), stepOf(chord('C7'), 61)) - 61) === 1); // between two keys
});

test('notes are spelled as the chord spells them', () => {
  assert.equal(noteName(chord('D7'), 66), 'F♯');
  assert.equal(noteName(chord('Ab7'), 66), 'G♭');
  assert.equal(noteName(chord('G7b9'), 68), 'A♭');
  assert.equal(noteName(chord('Bbmaj7'), 66), 'G♭'); // outside the scale
  assert.equal(noteName(chord('Gbm7'), 69), 'A'); // never a double flat
});

test('an unknown chord is refused', () => assert.throws(() => chord('H7'), /Unknown chord/));

test('every odd note finds a chord it belongs to', () => {
  for (const c of written) for (let m = 53; m < 84; m++) {
    if (!isOdd(c, m)) continue;
    const r = reharmonise(c, m);
    assert.notEqual(r.symbol, c.symbol);
    assert.ok(isChordTone(r, m) || [2, 5, 6, 8, 9].includes((m - r.root + 120) % 12), `${m} on ${c.symbol} became ${r.symbol}`);
  }
});

test('voicings stay in the middle of the piano', () => {
  for (const c of written) for (const top of [69, 74]) {
    const v = voicing(c, null, top);
    assert.ok(v[0] >= 48 && v[3] <= 80, `${c.symbol} ${v}`);
  }
});

test('the first phrase is answered with its own rhythm within two beats', () => {
  for (let seed = 0; seed < 40; seed++) {
    const band = new Band({ tune, rng: seeded(seed) });
    const played = run(band, 0, 20, { ...note(4, 0.4, 7), ...note(5, 0.4, 8), ...note(5.6, 0.9, 10) });
    const r = played.filter((e) => e.tag === 'reply' && e.midis?.length === 1);
    assert.equal(r.length, 3);
    assert.ok(r[0].beat > 6.5 + 0.9 && r[0].beat - 6.5 <= 2.2, `answered at ${r[0].beat}`);
    assert.ok(Math.abs(r[1].beat - r[0].beat - 1) < 0.11);
    assert.ok(Math.abs(r[2].beat - r[0].beat - 1.6) < 0.11);
  }
});

test('coming in over the answer silences it at once', () => {
  const band = new Band({ tune, rng: seeded(1) });
  const start = { ...note(4, 0.4, 7), ...note(5, 0.4, 8), ...note(6, 0.4, 9), ...note(7, 0.4, 10) };
  const played = run(band, 0, 14, { ...start, ...note(9.6, 3, 12) });
  assert.equal(played.filter((e) => e.tag === 'reply' && e.beat > 9.75 && e.beat < 12.6).length, 0); // after that, the new phrase has its own answer
  assert.ok(band.takeNews().includes('cut-in'));
});

test('nobody answers while a note is still held', () => {
  const band = new Band({ tune, rng: seeded(2) });
  const played = run(band, 0, 20, note(4, 15, 7));
  assert.equal(played.filter((e) => e.beat > 4.3 && (e.tag === 'reply' || e.tag === 'solo')).length, 0);
});

test('the piano plays less while the visitor does', () => {
  let alone = 0, along = 0;
  for (let seed = 0; seed < 20; seed++) {
    const comps = (at) => run(new Band({ tune, rng: seeded(seed) }), 0, 40, at).filter((e) => (e.tag === 'comp' || (e.tag === 'fill' && e.inst === 'piano')) && e.beat > 5).length;
    alone += comps({});
    const busy = {};
    for (let t = 4; t < 40; t += 0.7) Object.assign(busy, note(t, 0.5, 5 + (Math.round(t) % 5)));
    along += comps(busy);
  }
  assert.ok(along < alone * 0.7, `${along} against ${alone}`);
});

test('an odd note held gets a new chord; one passing by does not', () => {
  const held = new Band({ tune, rng: seeded(3) });
  run(held, 64, 68.5, note(64.5, 3, 8, true)); // bar 17: a whole bar of D7
  assert.ok(held.takeNews().includes('reharmonise'));
  const passing = new Band({ tune, rng: seeded(3) });
  run(passing, 64, 66, note(64.5, 0.3, 8, true));
  assert.ok(!passing.takeNews().includes('reharmonise'));
});

test('left alone, the band solos; three exchanges are trading', () => {
  const band = new Band({ tune, rng: seeded(4) });
  assert.ok(run(band, 0, 64).some((e) => e.tag === 'solo' && e.inst === 'horn'));
  const b2 = new Band({ tune, rng: seeded(5) });
  let t = 1;
  for (let i = 0; i < 3; i++) {
    run(b2, t, t + 3, { ...note(t, 0.4, 7), ...note(t + 0.5, 0.4, 8) });
    t += 3;
    while (b2.playing || b2.replying(t)) { run(b2, t, t + 0.5); t += 0.5; }
  }
  run(b2, t, t + 1, note(t, 0.4, 7));
  assert.ok(b2.takeNews().includes('trading'));
});

test('a long evening: every event is playable, for every seed', () => {
  const moves = new Set();
  for (let seed = 0; seed < 30; seed++) {
    const rng = seeded(seed);
    const at = {};
    for (let t = 2; t < 250; t += rng() < 0.12 ? 8 : rng() < 0.03 ? 40 : 0.6) Object.assign(at, note(t, 0.1 + rng() * 0.45, Math.floor(rng() * KEY_STEPS), rng() < 0.2));
    const band = new Band({ tune, rng });
    const choose = band.choose.bind(band);
    band.choose = (p) => { const m = choose(p); moves.add(m); return m; };
    const range = { bass: [24, 64], piano: [48, 90], horn: [52, 90] };
    for (const e of run(band, 0, 256, at)) {
      assert.ok(Number.isFinite(e.beat) && e.dur > 0 && e.vel > 0 && e.vel <= 1);
      if (e.inst === 'drums') continue;
      for (const m of e.midis) assert.ok(Number.isInteger(m) && m >= range[e.inst][0] && m <= range[e.inst][1], `${e.inst} ${m}`);
    }
  }
  assert.ok(moves.size >= 4, [...moves].join());
});

test('after the page has slept the band picks up without a burst', () => {
  const band = new Band({ tune, rng: seeded(6) });
  run(band, 0, 4);
  band.advance(400, 400.25);
  assert.ok(band.take(400, 400.25).length < 12);
});

test('the introduction: four counted, then one more player at a time, then the top', () => {
  for (let seed = 0; seed < 20; seed++) {
    const b = new Band({ tune, rng: seeded(seed) });
    const from = b.begin();
    const p = run(b, from, from + INTRO * 4 + 32);
    const first = (f) => p.find(f).beat - from;
    assert.deepEqual(p.filter((e) => e.beat < from + 3.9).map((e) => e.hit), ['click', 'click', 'click', 'click']);
    assert.equal(first((e) => e.inst === 'bass'), 4);
    assert.ok(first((e) => e.inst === 'piano') >= 8);
    assert.ok(first((e) => e.tag === 'solo') >= INTRO * 4);
    assert.equal((from + INTRO * 4) % tune.beats, 0);
    assert.equal(b.soloNow, 'piano'); // the horn had its eight bars
  }
});

test('coming in during the introduction is answered like any other time', () => {
  const b = new Band({ tune, rng: seeded(7) });
  const from = b.begin();
  const p = run(b, from, from + 14, { ...note(from + 5, 0.4, 7), ...note(from + 6, 0.4, 9) });
  assert.ok(p.some((e) => e.tag === 'reply'));
});

// ---- everybody solos

const solos = (played, inst, from, to) => played.filter((e) => e.tag === 'solo' && e.inst === inst && e.beat >= from && e.beat < to).length;
const count = (played, inst, tag, from, to) => played.filter((e) => e.inst === inst && e.tag === tag && e.beat >= from && e.beat < to).length;

test('left alone, all four solo in turn, and the rest make room in their own way', () => {
  let comps = 0, full = 0;
  for (let seed = 0; seed < 20; seed++) {
    const p = run(new Band({ tune, rng: seeded(seed) }), 0, 192);
    for (const [inst, from] of [['horn', 0], ['piano', 32], ['bass', 64], ['piano', 96], ['horn', 128], ['horn', 160]]) {
      assert.ok(solos(p, inst, from, from + (from === 96 || from === 128 ? 16 : 32)) > 0, `${inst} at ${from}, seed ${seed}`);
    }
    assert.equal(count(p, 'bass', 'walk', 64.5, 95.9), 0, 'no bass line under a bass solo');
    comps += count(p, 'piano', 'comp', 64, 95);
    full += count(p, 'piano', 'comp', 0, 31);
    for (const from of [112, 144]) {
      assert.ok(solos(p, 'drums', from, from + 16) > 20);
      assert.equal(p.filter((e) => e.inst !== 'drums' && e.beat >= from + 0.9 && e.beat < from + 15.9).length, 0, 'the others wait');
      assert.ok(p.some((e) => e.hit === 'crash' && e.beat === from + 16), 'and come back together');
      assert.ok(count(p, 'bass', 'walk', from + 16, from + 17) > 0);
    }
  }
  assert.ok(comps < full / 3, `${comps} chords under the bass, ${full} under the horn`);
});

// ---- sitting at the others

const at = (inst, seed = 1) => { const b = new Band({ tune, rng: seeded(seed) }); b.sit(inst); return b; };
const chordAt = (t, dur) => {
  const keys = [3, 5, 7];
  return Object.fromEntries(keys.flatMap((s, i) => [
    [t + i * 0.02, (b, n) => b.userOn(n, s, false, s)], [t + dur + i * 0.02, (b, n) => b.userOff(n, s)],
  ]));
};

test('piano: chords back a horn solo, and are not answered', () => {
  const b = at('piano');
  const hits = {};
  for (let t = 4; t < 60; t += 2) Object.assign(hits, chordAt(t, 0.5));
  const p = run(b, 0, 60, hits);
  assert.ok(b.backing(60));
  assert.equal(count(p, 'piano', 'comp', 5, 60), 0);
  assert.equal(p.filter((e) => e.tag === 'reply').length, 0);
  assert.ok(solos(p, 'horn', 8, 60) > 20);
  assert.ok(b.takeNews().includes('backing-piano'));
});

test('piano: single notes lead, and somebody else answers', () => {
  for (let seed = 0; seed < 20; seed++) {
    const p = run(at('piano', seed), 0, 16, { ...note(4, 0.4, 9), ...note(5, 0.4, 10), ...note(6, 0.4, 11) });
    const r = p.filter((e) => e.tag === 'reply' && e.midis);
    assert.ok(r.length && r.every((e) => e.inst === 'horn'));
  }
});

test('piano: after chords, a run of single notes takes the floor', () => {
  const b = at('piano');
  const hits = { ...chordAt(4, 0.5), ...chordAt(6, 0.5) };
  for (let i = 0; i < 5; i++) Object.assign(hits, note(8 + i * 0.6, 0.4, 8 + i));
  run(b, 0, 11, hits);
  assert.equal(b.leader(11), 'piano');
});

test('bass: steady beats walk under a solo, free playing leads, and the line comes back after', () => {
  const walk = {};
  for (let t = 4; t < 40; t++) Object.assign(walk, note(t, 0.8, t % 6));
  const b = at('bass');
  const p = run(b, 0, 40, walk);
  assert.ok(b.backing(40));
  assert.equal(count(p, 'bass', 'walk', 5, 40), 0);
  assert.ok(solos(p, 'horn', 10, 40) + solos(p, 'piano', 10, 40) > 10);

  // A few notes are not yet a solo: the others play on. Fast and for long, and it is.
  const few = at('bass');
  run(few, 0, 8, { ...note(4, 0.3, 2), ...note(4.5, 0.3, 4), ...note(5, 0.3, 5) });
  assert.equal(few.role, 'back');
  const fast = {};
  for (let i = 0; i < 14; i++) Object.assign(fast, note(4 + i / 2, 0.3, 2 + (i % 5)));
  let comps = 0;
  for (let seed = 0; seed < 40; seed++) {
    const free = at('bass', seed);
    const q = run(free, 0, 24, fast);
    assert.ok(q.some((e) => e.tag === 'reply' && e.inst !== 'bass'));
    assert.equal(count(q, 'bass', 'walk', 8.5, 10.5), 0);
    assert.ok(count(q, 'bass', 'walk', 16, 24) >= 6);
    assert.ok(count(q, 'drums', 'time', 8, 11) >= 3, 'a pulse under it');
    comps += count(q, 'piano', 'comp', 8, 12);
  }
  assert.ok(comps >= 14, `the piano stays: ${comps}`);
});

test('drums: keeping time backs the band; a burst stops it, and the horn answers', () => {
  const time = {};
  for (let t = 4; t < 40; t++) Object.assign(time, note(t, 0.1, KIT.indexOf('ride')));
  const b = at('drums');
  const p = run(b, 0, 40, time);
  assert.ok(b.backing(40));
  assert.ok(p.filter((e) => e.tag === 'time' && e.beat > 5).every((e) => e.vel <= 0.3), 'only a quiet pulse of their own');
  assert.ok(count(p, 'bass', 'walk', 5, 40) > 30);

  const burst = {};
  for (let t = 4; t < 14; t += 0.25) Object.assign(burst, note(t, 0.1, 6));
  const b2 = at('drums');
  const q = run(b2, 0, 24, burst);
  assert.ok(count(q, 'bass', 'walk', 8, 14) >= 5, 'the bass walks on under the solo');
  assert.ok(count(q, 'piano', 'comp', 8, 14) >= 2, 'and the piano marks the place');
  assert.equal(solos(q, 'horn', 9, 14), 0);
  assert.ok(q.some((e) => e.tag === 'reply' && e.inst === 'horn'));
});

const hand = (played, from, to) => played.filter((e) => e.tag === 'hand' && e.beat >= from && e.beat < to);

test('bass: a key held down walks on from there; a tap is one note; another key moves it', () => {
  let solo = 0;
  for (let seed = 0; seed < 20; seed++) {
    const p = run(at('bass', seed), 0, 24, { ...note(4, 0.3, 4), ...note(8, 6, 2), ...note(14.1, 5.9, 14) });
    assert.equal(hand(p, 0, 8.3).length, 0, 'a tap');
    const low = hand(p, 8, 14.1).filter((e) => e.beat % 1 < 0.01), high = hand(p, 15, 20).filter((e) => e.beat % 1 < 0.01);
    assert.equal(low.length, 6);
    assert.equal(high.length, 5);
    const mean = (l) => l.reduce((x, e) => x + e.midis[0], 0) / l.length;
    assert.ok(mean(high) > mean(low) + 8, `${mean(low)} and ${mean(high)}`);
    assert.equal(hand(p, 20.3, 24).length, 0, 'and stops with the key');
    assert.equal(count(p, 'bass', 'walk', 8.1, 20), 0, 'one bass, not two');
    solo += solos(p, 'horn', 8, 20) + solos(p, 'piano', 8, 20);
  }
  assert.ok(solo > 100, `somebody solos on it: ${solo}`);
});

test('bass: a note played off and held stays, and the piano makes sense of it', () => {
  const b = at('bass');
  const p = run(b, 64, 69, note(64.5, 3, 8, true));
  assert.equal(hand(p, 64, 69).length, 0);
  assert.ok(b.takeNews().includes('reharmonise'));
});

test('bass: on a strong beat the note is one of the chord', () => {
  for (let step = 0; step < KEY_STEPS; step++) {
    const b = at('bass');
    run(b, 0, 4);
    assert.ok(isChordTone(b.chordAt(4.1), b.userOn(4.1, step)));
    b.userOff(4.2);
    assert.equal(b.userOn(4.5, step), noteAt(b.chordAt(4.5), step) - 24, 'in between, as written on the key');
  }
});

test('drums: held keys keep their places, together, until they are let go', () => {
  const b = at('drums');
  const keys = ['kick', 'snare', 'ride'].map((h) => KIT.indexOf(h));
  const p = run(b, 0, 24, Object.fromEntries(keys.flatMap((k, i) => [[8 + i * 0.01, (x, n) => x.userOn(n, k, false, k)], [16.1 + i * 0.01, (x, n) => x.userOff(n, k)]])));
  const beats = (hit) => hand(p, 12, 16).filter((e) => e.hit === hit).map((e) => Math.floor(e.beat - 12 + 0.01));
  assert.deepEqual(beats('kick'), [0, 2]);
  assert.deepEqual(beats('snare'), [1, 3]);
  assert.deepEqual(beats('ride'), [0, 1, 1, 2, 3, 3]);
  assert.equal(hand(p, 16.4, 24).length, 0);
  assert.equal(b.leader(15) === 'drums', false);
});

test('no two drum keys are the same', () => {
  assert.equal(KIT.length, KEY_STEPS);
  assert.equal(new Set(KIT).size, KEY_STEPS);
});

test('a kick and a cymbal together are one hit, not the start of a solo', () => {
  const b = at('drums');
  const hits = {};
  for (let t = 4; t < 20; t += 0.5) Object.assign(hits, note(t, 0.05, 0), note(t + 0.06, 0.05, 14));
  run(b, 0, 20, hits);
  assert.equal(b.role, 'back');
});

test('wherever they sit, and however they play, everything stays playable', () => {
  const range = { bass: [24, 64], piano: [48, 90], horn: [52, 90] };
  for (const inst of ['horn', 'bass', 'piano', 'drums']) for (let seed = 0; seed < 25; seed++) {
    const rng = seeded(seed + 99);
    const hits = {};
    for (let t = 2; t < 200; t += rng() < 0.1 ? 9 : rng() < 0.4 ? 0.2 : 0.9) {
      if (inst === 'piano' && rng() < 0.4) Object.assign(hits, chordAt(t, 0.4));
      else Object.assign(hits, note(t, 0.05 + rng() * 0.5, Math.floor(rng() * KEY_STEPS), rng() < 0.2));
    }
    const b = new Band({ tune, rng });
    b.sit(inst);
    for (const e of run(b, 0, 210, hits)) {
      assert.ok(Number.isFinite(e.beat) && e.dur > 0 && e.vel > 0 && e.vel <= 1, JSON.stringify(e));
      if (e.tag === 'reply' && e.midis?.length === 1) assert.notEqual(e.inst, inst);
      for (const m of e.midis ?? []) assert.ok(Number.isInteger(m) && m >= range[e.inst][0] && m <= range[e.inst][1], `${e.inst} ${m}`);
    }
  }
});
