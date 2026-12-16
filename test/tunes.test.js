// The kinds of tune: each has to sound like what it is called.

import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, arrange } from '../src/tune.js';
import { isOdd } from '../src/music.js';
import { Band } from '../src/band.js';

const seeded = (s) => { const next = () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; next(); next(); return next; }; // the first are all small
const RANGE = { bass: [24, 64], piano: [48, 91], horn: [52, 91] };
const ids = Object.keys(SONGS);

/** A whole tune, or as far as `until`, with `act` for the visitor. */
function music(id, seed = 3, { inst = 'horn', act = () => {}, until, way = 0 } = {}) {
  const tune = arrange(id, { way, key: SONGS[id].keys[seed % 4] }), band = new Band({ tune, rng: seeded(seed) });
  band.sit(inst);
  const from = band.play(tune, 0), p = [];
  for (let t = from; t < (until?.(band) ?? band.over + 4); t += 0.1) {
    act(t, band);
    band.advance(t, t + 0.25);
    for (const tag of band.takeCuts()) for (let i = p.length - 1; i >= 0; i--) if (p[i].tag === tag && p[i].beat > t) p.splice(i, 1);
    p.push(...band.take(t, t + 0.25));
  }
  const during = (inst, tag) => p.filter((e) => e.inst === inst && e.tag === tag && e.beat >= band.introEnd && e.beat < band.outroAt);
  return { tune, band, from, p, during };
}

test('a waltz goes in threes, from the count to the last chord', () => {
  for (let seed = 1; seed < 12; seed++) {
    const { tune, band, from, p, during } = music('waltz', seed);
    assert.equal(band.introEnd - from, 12);
    assert.deepEqual(p.filter((e) => e.hit === 'click').slice(0, 3).map((e) => e.beat - from), [0, 1, 2]);
    assert.equal(band.lastHit, band.outroAt + 6);
    const first = during('bass', 'walk').filter((e) => e.beat % 3 === 0);
    assert.ok(first.length > 60);
    for (const e of first) assert.equal(e.midis[0] % 12, tune.at(e.beat).chord.root, `bar ${e.beat / 3}`);
    for (const e of during('drums', 'time')) if (e.hit === 'feather') assert.equal(e.beat % 3, 0);
  }
});

test('funk keeps to one bass line and a backbeat, and does not swing', () => {
  const lines = new Set();
  for (let seed = 1; seed < 16; seed++) {
    const { during } = music('funk', seed);
    const bass = during('bass', 'walk');
    for (const e of bass) assert.equal((e.beat * 4) % 1, 0, 'on a quarter of a beat');
    const places = [...new Set(bass.map((e) => e.beat % 8))].sort((a, b) => a - b);
    assert.ok(places.length <= 10, 'the same line all the way');
    lines.add(places.join());
    const snare = during('drums', 'time').filter((e) => e.hit === 'snare' && e.vel > 0.6);
    assert.ok(snare.length > 30 && snare.every((e) => e.beat % 2 === 1), 'two and four');
  }
  assert.equal(lines.size, 3, 'and another line in another tune');
});

test('a modal tune stays on one chord, and the bass stands still before it walks', () => {
  const { tune, band, during } = music('modal');
  for (let b = 0; b < 32; b++) assert.equal(tune.at(b).chord.symbol, tune.at(0).chord.symbol);
  const bass = during('bass', 'walk');
  const perBar = Array.from({ length: (band.outroAt - band.introEnd) / 32 }, (_, i) => bass.filter((e) => Math.floor((e.beat - band.introEnd) / 32) === i).length / 8).filter((n) => n);
  assert.ok(Math.min(...perBar) < 3.5 && Math.max(...perBar) > 3.6, perBar.join());
});

test('the bass and the chords fit what is written', () => {
  for (const id of ids) for (let seed = 1; seed < 10; seed++) {
    const { tune, during } = music(id, seed, { way: seed % 3 });
    const held = [...during('bass', 'walk'), ...during('piano', 'comp')].filter((e) => e.dur > 0.95 && e.beat % 1 < 0.4);
    const off = held.filter((e) => e.midis.some((m) => isOdd(tune.at(e.beat).chord, m)));
    assert.equal(off.length, 0, `${id}: ${JSON.stringify(off[0])} on ${off[0] && tune.at(off[0].beat).chord.symbol}`);
  }
});

test('in every kind of tune, every seat can be played and is answered', () => {
  for (const id of ids) for (const inst of ['horn', 'bass', 'piano', 'drums']) for (let seed = 1; seed < 4; seed++) {
    let n = 0;
    const act = (t, band) => {
      if (t < band.introEnd) return;
      const k = n++ % 150;
      const every = inst === 'drums' ? 2 : 4; // a drummer has to be busy to lead
      if (k < 60 && k % every === 0) band.userOn(t, inst === 'drums' ? 6 + (k / 2) % 2 : 5 + (k / 4) % 6);
      if (k < 60 && k % every === every / 2) band.userOff(t);
      if (k === 100 && seed === 2) band.userOn(t, 2); // and one held down
      if (k === 140) band.userOff(t);
    };
    const { band, p } = music(id, seed, { inst, act, way: seed % 3, until: (b) => b.introEnd + 90 });
    for (const e of p) {
      assert.ok(Number.isFinite(e.beat) && e.dur > 0 && e.vel > 0 && e.vel <= 1, `${id} ${JSON.stringify(e)}`);
      for (const m of e.midis ?? []) assert.ok(Number.isInteger(m) && m >= RANGE[e.inst][0] && m <= RANGE[e.inst][1], `${id} ${e.inst} ${m}`);
    }
    assert.ok(band.answers.length > 1, `${id} ${inst}`);
  }
});
