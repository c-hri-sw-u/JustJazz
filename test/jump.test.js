// The swing tune and the blues: a longer beat, a soloist who leans back, and a band that answers itself.

import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, arrange } from '../src/tune.js';
import { Band } from '../src/band.js';

const seeded = (s) => { const next = () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; next(); next(); return next; };

function music(id, seed, act = () => {}, inst = 'horn') {
  const tune = arrange(id), band = new Band({ tune, rng: seeded(seed) }), p = [];
  band.sit(inst);
  for (let t = band.play(tune, 0); t < band.over + 1; t += 0.1) {
    act(t, band);
    band.advance(t, t + 0.25);
    for (const tag of band.takeCuts()) for (let i = p.length - 1; i >= 0; i--) if (p[i].tag === tag && p[i].beat > t) p.splice(i, 1);
    p.push(...band.take(t, t + 0.25));
  }
  return { tune, band, p };
}

const JUMPS = ['rhythm', 'blues'];

test('only the swing tune and the blues do this', () => {
  for (const id of Object.keys(SONGS)) {
    const { tune, p } = music(id, 3);
    assert.equal(tune.jump, JUMPS.includes(id), id);
    assert.equal(p.some((e) => e.tag === 'fill'), JUMPS.includes(id), id);
  }
});

for (const id of JUMPS) test(`${id}: the beat is about twice as long as the off-beat, and the soloist is late on it but not off it`, () => {
  const { tune, band, p } = music(id, 2);
  assert.ok(tune.swing >= 0.64 && tune.swing <= 0.72, `${tune.swing}`);
  const f = (b) => b - Math.floor(b + 1e-6);
  const late = p.filter((e) => e.tag === 'solo' && e.inst !== 'drums' && e.beat > band.introEnd).map((e) => f(e.beat)).filter((x) => x > 0.01 && x < 0.2);
  assert.ok(late.length > 30);
  for (const x of late) assert.ok((x * 60) / tune.bpm < 0.04, `${x}`);
  assert.ok(p.filter((e) => e.hit === 'feather').every((e) => f(e.beat) < 1e-6), 'the foot keeps time');
});

for (const id of JUMPS) test(`${id}: the piano speaks in the gaps of the soloist, not over them`, () => {
  let gaps = 0, over = 0;
  for (let seed = 1; seed < 12; seed++) {
    const { band, p } = music(id, seed);
    const solo = p.filter((e) => e.tag === 'solo' && e.inst !== 'drums');
    for (const e of p) if (e.tag === 'fill' && e.inst === 'piano' && e.midis.length === 2 && e.beat < band.outroAt) {
      gaps++;
      if (solo.some((s) => s.inst === 'horn' && s.beat > e.beat - 0.1 && s.beat < e.beat + 0.4)) over++; // a last note may still ring
    }
  }
  assert.ok(gaps > 30, `${gaps}`);
  assert.ok(over / gaps < 0.15, `${over} of ${gaps}`);
});

for (const id of JUMPS) test(`${id}: now and then all of them hit the same beats, at the end of a part`, () => {
  let shouts = 0;
  for (let seed = 1; seed < 12; seed++) {
    const { tune, band, p } = music(id, seed);
    for (const c of p.filter((e) => e.tag === 'fill' && e.hit === 'crash')) {
      shouts++;
      assert.ok((((c.beat - band.introEnd) % tune.part) + tune.part) % tune.part >= tune.part - tune.bar, `${c.beat}`);
      for (const inst of ['piano', 'drums']) assert.ok(p.some((e) => e.tag === 'fill' && e.inst === inst && Math.abs(e.beat - c.beat) < 1e-6 && e.hit !== 'crash'), inst);
    }
  }
  assert.ok(shouts >= 11 && shouts < 70, `${shouts}`);
});

for (const id of JUMPS) test(`${id}: when the visitor comes in, they stop`, () => {
  for (let seed = 1; seed < 8; seed++) {
    let at;
    const { p } = music(id, seed, (t, band) => {
      at ??= band.introEnd + band.themeBeats + 10;
      for (let i = 0; i < 12; i++) {
        if (t >= at + i / 2 && t - 0.1 < at + i / 2) band.userOn(t, 7 + (i % 4));
        if (t >= at + i / 2 + 0.3 && t - 0.1 < at + i / 2 + 0.3) band.userOff(t);
      }
    });
    assert.deepEqual(p.filter((e) => e.tag === 'fill' && e.beat > at + 0.4 && e.beat < at + 6), [], `${seed}`);
  }
});
