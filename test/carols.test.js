// Christmas: the carols are written down right, the band plays them as they are, and its
// solos are made of them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { CAROLS, FOR, carol, pick, read } from '../src/carols.js';
import { SONGS, arrange } from '../src/tune.js';
import { themeBars } from '../src/theme.js';
import { Band } from '../src/band.js';
import { Window } from '../src/window.js';

const seeded = (s) => { const next = () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; next(); next(); return next; };
const ids = Object.keys(SONGS);
function music(id, seed, act = () => {}, on = true) {
  const tune = arrange(id, { key: SONGS[id].keys[seed % 4] }), band = new Band({ tune, rng: seeded(seed) }), p = [], news = [];
  band.christmas(on);
  for (let t = band.play(tune, 0); t < band.over + 1; t += 0.1) {
    act(t, band);
    band.advance(t, t + 0.25);
    for (const tag of band.takeCuts()) for (let i = p.length - 1; i >= 0; i--) if (p[i].tag === tag && p[i].beat > t) p.splice(i, 1);
    p.push(...band.take(t, t + 0.25));
    news.push(...band.takeNews());
  }
  return { tune, band, p, news, theme: p.filter((e) => e.how === 'theme') };
}

test('every bar of every carol is full, and each suits its tunes in every key', () => {
  const used = new Set();
  for (const id of ids) for (const key of SONGS[id].keys) for (const name of FOR[id]) {
    used.add(name);
    const tune = arrange(id, { key }), { bars } = read(CAROLS[name].tune), c = carol(name, tune);
    assert.ok(bars.every((b) => b === tune.bar), `${name}: ${bars}`);
    assert.equal(bars.length, CAROLS[name].chords.split('|').length, name);
    assert.ok(c.units.length * 2 >= themeBars(tune), `${name} fills the part of ${id}`);
    for (const { midi, step } of c.units.flat()) assert.ok(midi >= 53 && midi <= 84 && step >= 0 && step <= 17, `${name} in ${key}: ${midi}`);
  }
  assert.deepEqual([...used].sort(), Object.keys(CAROLS).sort(), 'none is left out');
});

test('the band plays them as they are written: the same steps up and down', () => {
  for (const id of ids) for (let seed = 1; seed < 6; seed++) {
    const { band, theme, news, tune } = music(id, seed);
    const one = theme.filter((e) => e.inst === theme[0].inst && e.beat < band.introEnd + band.themeBeats);
    const written = Object.values(CAROLS).filter((c) => c.name === one[0].carol).map((c) => read(c.tune).notes.map((n) => n.midi));
    const moves = (m) => m.slice(1).map((x, i) => x - m[i]).join();
    const heard = moves(one.map((e) => e.midis[0]));
    assert.ok(written.some((w) => heard === moves(w) || heard === moves([...w, ...w])), `${id} ${seed} ${one[0].carol}`);
    assert.ok(theme.some((e) => e.beat >= band.outroAt - band.themeBeats && e.beat < band.outroAt), 'and again at the end');
    assert.ok(!news.includes('head'), 'nobody says it was made up just now');
    assert.ok(tune);
  }
});

test('solos are made of carols, on notes the instruments have', () => {
  for (const id of ids) {
    const { p } = music(id, 3);
    assert.ok(p.some((e) => e.how === 'carol'), id);
    for (const e of p) for (const m of e.midis ?? []) assert.ok(Number.isInteger(m) && m >= 24 && m <= 96, `${id} ${e.inst} ${m}`);
  }
  assert.ok(!music('rhythm', 3, undefined, false).p.some((e) => e.how === 'carol' || e.carol), 'and only at Christmas');
});

test('it can begin and stop in the middle', () => {
  for (const at of [-5, 3, 40, 90]) for (const first of [true, false]) {
    const { band, theme } = music('rhythm', 5, (t, b) => { if (t > b.introEnd + at) b.christmas(!first); }, first);
    assert.equal(!!theme.at(-1).carol, !first, `${first} at ${at}`);
    assert.equal(band.turning, false);
    const during = theme.filter((e) => e.beat < band.introEnd + band.themeBeats);
    if (at === 3) assert.equal(new Set(during.map((e) => e.carol)).size, 2, 'after two bars');
  }
});

test('a phrase of the visitor is answered, and is in the carol once when it comes back', () => {
  for (const id of ids) for (let seed = 1; seed < 5; seed++) {
    const { tune, theme, band } = music(id, seed, (t, b) => {
      for (const i of [0, 1, 2]) { const at = b.introEnd + b.bar + i; if (t >= at && t - 0.1 < at) b.userOn(t, 7 + i); if (t >= at + 0.5 && t - 0.1 < at + 0.5) b.userOff(t); }
    });
    assert.ok(band.replies > 0);
    const yours = theme.filter((e) => e.joined), size = 2 * tune.bar;
    assert.ok(theme.filter((e) => e.beat < band.outroAt - band.themeBeats).every((e) => e.carol && e.src === undefined), `${id}: the first time as everybody knows it`);
    assert.ok(yours.some((e) => e.src === 1), id);
    assert.ok(yours.every((e) => !e.carol && e.beat >= band.outroAt - 2 * size && e.beat < band.outroAt - size + 0.01), `${id}: and the end of it is its own`);
  }
});

test('in a solo a piece of a carol is an idea: it is taken further, and comes to rest', () => {
  let lines = 0, rest = 0;
  for (const id of ids) for (let seed = 1; seed < 8; seed++) {
    const { p, tune, band } = music(id, seed), by = {};
    for (const e of p) if (e.how === 'carol' && e.beat < band.outroAt - band.themeBeats) (by[e.line] ??= []).push(e);
    const all = Object.values(by).filter((l) => l.length > 2).sort((a, b) => a[0].beat - b[0].beat);
    all.forEach((l, i) => {
      if (all[i + 1] && all[i + 1][0].inst === l[0].inst) return; // only the last of a turn
      lines++;
      const { chord } = tune.at(l.at(-1).beat);
      if ([0, 3, 4].includes((l.at(-1).midis[0] - chord.root + 120) % 12)) rest++;
    });
  }
  assert.ok(lines > 50 && rest / lines > 0.8, `${rest} of ${lines}`);
});

test('two tunes running do not have the same carol, where there is another', () => {
  for (const id of ids) {
    const rng = seeded(7), tune = arrange(id);
    let last = null;
    for (let i = 0; i < 20; i++) { const c = pick(tune, rng, last); if (FOR[id].length > 1) assert.notEqual(c.carol, last); last = c.carol; }
  }
});

test('at Christmas it snows, even on a blues', () => {
  const w = new Window();
  w.blue = true;
  assert.equal(w.rain, true);
  w.christmas = true;
  assert.equal(w.rain, false);
});
