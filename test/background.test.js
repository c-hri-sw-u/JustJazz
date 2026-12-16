// Music to work or eat by; and how the time feels, in every kind of tune.

import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, Setlist, arrange } from '../src/tune.js';
import { Band } from '../src/band.js';

const seeded = (s) => { const next = () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; next(); next(); return next; };
const ids = Object.keys(SONGS);
function music(id, seed, { on = true, act = () => {}, carols = false } = {}) {
  const tune = arrange(id), band = new Band({ tune, rng: seeded(seed) }), p = [], news = [];
  band.background = on;
  band.christmas(carols);
  for (let t = band.play(tune, 0); t < band.over + 1; t += 0.1) {
    act(t, band);
    band.advance(t, t + 0.25);
    for (const tag of band.takeCuts()) for (let i = p.length - 1; i >= 0; i--) if (p[i].tag === tag && p[i].beat > t) p.splice(i, 1);
    p.push(...band.take(t, t + 0.25));
    news.push(...band.takeNews());
  }
  return { tune, band, p, news };
}
const loud = (p) => p.filter((e) => e.inst === 'drums').reduce((s, e) => s + e.vel ** 2, 0) / p.at(-1).beat;

test('in the background nobody crashes, the drums never solo, and a tune lasts twice as long', () => {
  for (const id of ids) for (let seed = 1; seed < 5; seed++) for (const carols of [false, true]) {
    const { tune, band, p, news } = music(id, seed, { carols });
    assert.ok(!p.some((e) => e.hit === 'crash' || e.hit === 'splash'), id);
    assert.ok(!p.some((e) => e.inst === 'drums' && e.tag === 'solo') && !news.includes('drums-solo'), id);
    assert.ok(news.filter((n) => n === 'bass-solo').length <= 2, `${id}: the bass now and then`);
    assert.equal(band.outroAt - band.introEnd, 2 * tune.times * tune.beats);
    assert.equal(band.times, 2 * tune.times);
    for (let b = band.introEnd; b < band.lastHit; b += tune.bar) assert.ok(p.some((e) => e.beat >= b && e.beat < b + tune.bar), `${id}: nothing from ${b}`);
  }
});

test('its drums are softer, and on stage all is as it was', () => {
  for (const id of ids) {
    const soft = music(id, 2).p, stage = music(id, 2, { on: false });
    assert.ok(loud(soft) < loud(stage.p) * 0.75, `${id}: ${loud(soft)} and ${loud(stage.p)}`);
    assert.equal(stage.band.times, stage.tune.times);
  }
  assert.ok(music('rhythm', 2, { on: false }).p.some((e) => e.hit === 'crash'));
});

test('the visitor can still play along in it, and a model does not bring the drum solos back', () => {
  const { band, p } = music('rhythm', 3, { act: (t, b) => {
    const at = b.introEnd + b.themeBeats + 8;
    for (const i of [0, 1, 2, 3]) { if (t >= at + i && t - 0.1 < at + i) b.userOn(t, 7 + i); if (t >= at + i + 0.5 && t - 0.1 < at + i + 0.5) b.userOff(t); }
    for (let k = 3; k < 20; k++) if (Math.abs(t - k * b.tune.part + 2) < 0.06) { b.asked = `part ${k}`; b.advise(`part ${k}`, { 'horn-drums': 1 }, 1); }
  } });
  assert.ok(band.replies > 0 && p.some((e) => e.tag === 'reply'));
  assert.ok(!p.some((e) => e.inst === 'drums' && e.tag === 'solo'));
});

test('it can be turned on and off in the middle', () => {
  for (const first of [true, false]) {
    const { band, p } = music('rhythm', 4, { on: first, act: (t, b) => { if (t > b.introEnd + 100) b.background = !first; } });
    const after = p.filter((e) => e.beat > band.introEnd + 101);
    assert.equal(after.some((e) => e.hit === 'crash'), first);
  }
});

test('the slower it is, the longer the beat against the off-beat; what is straight stays so', () => {
  for (const id of ids) {
    const [slow, fast] = SONGS[id].bpm.map((bpm) => arrange(id, { bpm }).swing);
    if (['bossa', 'funk'].includes(id)) assert.ok(slow === 0.5 && fast === 0.5, id);
    else assert.ok(slow > fast && fast > 0.6 && slow < 0.73, `${id}: ${slow} ${fast}`);
  }
});

test('a soloist leans back, by as much as suits the tune, and never gets out of order', () => {
  for (const id of ids) {
    const { tune, band, p } = music(id, 2, { on: false });
    const theme = p.filter((e) => e.how === 'theme' && e.inst === band.singers[0]).map((e) => ((e.beat - Math.floor(e.beat + 1e-6)) * 60) / tune.bpm);
    assert.ok(theme.some((x) => Math.abs(x - tune.late) < 1e-6), `${id} ${tune.late}`);
    for (let t = 0; t < 8; t += 0.25) assert.ok(band.lean(t + 0.25) > band.lean(t), id);
  }
  assert.equal(arrange('funk').late, 0);
  assert.ok(arrange('ballad').late > arrange('rhythm').late);
});

test('between tunes nobody counts: the piano leads into the key of the next, and the last chord rings out', () => {
  for (const id of ids) for (let seed = 1; seed < 4; seed++) {
    const { tune, band, p } = music(id, seed), top = p.filter((e) => e.beat < band.introEnd - 3 * tune.bar);
    assert.ok(top.length >= 6 && top.every((e) => e.inst === 'piano' && e.vel < 0.5), id);
    const roots = [0, 2].map((t) => (top.find((e) => e.beat - (band.introEnd - 4 * tune.bar) === t).midis[0] - tune.home + 120) % 12);
    assert.deepEqual(roots, [2, 7], id);
    assert.equal(band.endingKind, 'ring');
    assert.ok(p.some((e) => e.tag === 'end' && e.inst === 'piano' && e.dur >= 4));
  }
});

test('one tune leads to the next: near in speed and key, and still all of them in turn', () => {
  const far = { true: 0, false: 0 }, leap = { true: 0, false: 0 };
  for (const smooth of [true, false]) for (let seed = 1; seed < 20; seed++) {
    const set = new Setlist({ rng: seeded(seed) }), all = [];
    for (let i = 0; i < 28; i++) all.push(set.next({ smooth }));
    for (let i = 0; i < 28; i += 7) assert.equal(new Set(all.slice(i, i + 7).map((t) => t.id)).size, 7);
    all.slice(1).forEach((t, i) => {
      const key = (x) => x.home + (x.minor ? 3 : 0), d = ((key(t) - key(all[i])) * 7 + 120) % 12;
      far[smooth] += Math.min(d, 12 - d);
      leap[smooth] += Math.abs(t.bpm - all[i].bpm);
    });
  }
  assert.ok(far.true < far.false * 0.6, `${far.true} ${far.false}`);
  assert.ok(leap.true < leap.false * 0.95, `${leap.true} ${leap.false}`);
});
