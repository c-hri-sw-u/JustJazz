import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, Setlist, arrange } from '../src/tune.js';
import { KEY_STEPS, noteAt, stepOf, isOdd, reharmonise, voicing } from '../src/music.js';
import { Band, INTRO } from '../src/band.js';

const seeded = (s) => () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; };
const RANGE = { bass: [24, 64], piano: [48, 91], horn: [52, 91] };
const ids = Object.keys(SONGS);

function run(band, from, to, act = () => {}) {
  const played = [];
  for (let t = from; t < to; t += 0.1) {
    act(t);
    band.advance(t, t + 0.25);
    for (const tag of band.takeCuts()) for (let i = played.length - 1; i >= 0; i--) if (played[i].tag === tag && played[i].beat > t) played.splice(i, 1);
    played.push(...band.take(t, t + 0.25));
  }
  return played;
}

test('every tune, in every key it is called in, is well formed', () => {
  for (const id of ids) for (const key of SONGS[id].keys) {
    const t = arrange(id, { key });
    assert.equal(t.rows.reduce((s, r) => s + r.bars, 0) * 4, t.beats);
    assert.equal(t.beats % t.part, 0, `${id}: solos fill the form`);
    const end = t.ending(t.beats);
    const chords = [...Array.from({ length: t.beats }, (_, b) => t.at(b).chord), ...Array.from({ length: 12 }, (_, b) => end(t.beats + b).chord)];
    for (const c of chords) {
      const v = voicing(c, null, 69);
      assert.ok(v[0] >= 48 && v[3] <= 80, `${c.symbol} ${v}`);
      for (let s = 0; s < KEY_STEPS; s++) assert.equal(stepOf(c, noteAt(c, s)), s);
      for (let m = 53; m < 84; m++) if (isOdd(c, m)) assert.notEqual(reharmonise(c, m).symbol, c.symbol);
    }
    assert.equal(end(t.beats + 8).start, t.beats + 8);
  }
});

test('moved to another key, a tune is the same tune', () => {
  const [a, b] = [arrange('blues', { key: 'F' }), arrange('blues', { key: 'Bb' })];
  assert.equal(b.title, 'Blues in B♭');
  for (let i = 0; i < a.beats; i++) assert.equal((b.at(i).chord.root - a.at(i).chord.root + 12) % 12, 5);
});

test('the set goes through every tune before it repeats, and never plays one twice running', () => {
  for (let seed = 1; seed < 40; seed++) {
    const set = new Setlist({ rng: seeded(seed), first: 'blues' });
    const order = Array.from({ length: 12 }, () => set.next().id);
    assert.equal(order[0], 'blues');
    for (let i = 0; i < 12; i += 4) assert.equal(new Set(order.slice(i, i + 4)).size, 4, order.join());
    for (let i = 1; i < 12; i++) assert.notEqual(order[i], order[i - 1]);
  }
  assert.ok(ids.includes(new Setlist({ first: 'no such tune' }).next().id));
});

test('a tune is counted in, played, ended and then silent, whatever the tune', () => {
  for (const id of ids) for (let seed = 1; seed < 16; seed++) {
    const tune = arrange(id);
    const band = new Band({ tune, rng: seeded(seed) });
    const from = band.play(tune, 0);
    assert.equal(band.outroAt, tune.beats * (tune.times + 1));
    const p = run(band, from, band.over + 20);
    for (const e of p) {
      assert.ok(Number.isFinite(e.beat) && e.dur > 0 && e.vel > 0 && e.vel <= 1, JSON.stringify(e));
      for (const m of e.midis ?? []) assert.ok(Number.isInteger(m) && m >= RANGE[e.inst][0] && m <= RANGE[e.inst][1], `${id} ${e.inst} ${m}`);
    }
    assert.ok(p.filter((e) => e.beat < from + 3.9).every((e) => e.hit === 'click'));
    for (let b = from; b < band.lastHit; b += 4) assert.ok(p.some((e) => e.beat >= b && e.beat < b + 4), `${id}: nothing from ${b}`);
    for (const inst of ['horn', 'piano', 'bass', 'drums']) assert.ok(p.some((e) => e.tag === 'end' && e.inst === inst), `${id}: ${inst} at the end`);
    assert.ok(Math.max(...p.map((e) => e.beat)) < band.over, `${id} plays on`);
    assert.equal(band.leader(band.over + 10), null);
  }
});

test('where it is', () => {
  const tune = arrange('blues');
  const band = new Band({ tune });
  const from = band.play(tune, 0);
  assert.deepEqual(band.where(from), { in: 'intro', done: 0 });
  assert.deepEqual(band.where(from + INTRO), { in: 'tune', time: 1, times: 6, done: 0 });
  assert.deepEqual(band.where(from + INTRO + 48 * 5 + 24), { in: 'tune', time: 6, times: 6, done: 0.5 });
  assert.equal(band.where(band.outroAt).in, 'outro');
  assert.equal(band.where(band.over).in, 'over');
});

test('playing into the ending is not answered, and cannot take the last chord away', () => {
  for (const mine of ['horn', 'piano', 'bass', 'drums']) {
    const tune = arrange('rhythm');
    const band = new Band({ tune, rng: seeded(3) });
    band.play(tune, 0);
    band.sit(mine);
    const { outroAt, over } = band;
    let n = 0;
    const p = run(band, outroAt - 1, over + 12, (t) => { if (++n % 8 === 0) band.userOn(t, 9); else if (n % 8 === 4) band.userOff(t); });
    assert.equal(p.filter((e) => e.tag === 'reply').length, 0);
    assert.ok(p.some((e) => e.tag === 'end' && e.inst === 'bass'));
    assert.ok(p.every((e) => e.beat < over));
  }
});

test('the next tune starts clean, and remembers the visitor', () => {
  const band = new Band({ tune: arrange('rhythm'), rng: seeded(5) });
  band.play(band.tune, 0);
  for (const [t, s] of [[200, 5], [200.5, 7], [201, 9]]) { band.userOn(t, s); band.userOff(t + 0.4); }
  run(band, 201.4, 206);
  assert.equal(band.heard.length, 1);
  const quiet = 300 - band.lastOn;
  const top = band.play(arrange('ballad'), 300);
  assert.equal(top - band.lastOn, quiet, 'as long ago as before');
  assert.equal(band.heard.length, 1);
  assert.equal(band.playing, false);
  assert.ok(run(band, top, top + 60).some((e) => e.tag === 'solo'));
});

test('applause lifts the band, and wears off', () => {
  const mean = (claps) => {
    const tune = arrange('rhythm');
    const band = new Band({ tune, rng: seeded(8) });
    const at = [];
    run(band, 0, 90, (t) => { if (claps && t > 30 && t < 32) band.cheer(0.1); if (Math.abs(t - 40) < 0.05 || Math.abs(t - 88) < 0.05) at.push(band.energy); });
    return at;
  };
  const [loud, later] = mean(true), [plain, same] = mean(false);
  assert.ok(loud > plain + 0.15, `${loud} against ${plain}`);
  assert.ok(Math.abs(later - same) < 0.15);
});

test('ending early keeps to the four-bar phrases', () => {
  const tune = arrange('bossa');
  const band = new Band({ tune });
  band.play(tune, 0);
  band.finish(151);
  assert.equal(band.outroAt, 160);
  band.finish(158);
  assert.equal(band.outroAt, 160, 'once is enough');
});
