// The theme: a melody for every tune, and what the visitor can do with it.

import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, arrange } from '../src/tune.js';
import { isOdd } from '../src/music.js';
import { compose, fit, motifFrom, themeBars } from '../src/theme.js';
import { Band } from '../src/band.js';

const seeded = (s) => { const next = () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; next(); next(); return next; };
const ids = Object.keys(SONGS);
const tunes = ids.flatMap((id) => [0, 1, 2].map((way) => arrange(id, { way })));

/** Play one through, with `act` for the visitor. */
function music(id, seed, { inst = 'horn', act = () => {}, until } = {}) {
  const tune = arrange(id), band = new Band({ tune, rng: seeded(seed) }), p = [], news = [];
  band.sit(inst);
  const from = band.play(tune, 0);
  for (let t = from; t < (until?.(band) ?? band.over + 1); t += 0.1) {
    act(t, band, from);
    band.advance(t, t + 0.25);
    for (const tag of band.takeCuts()) for (let i = p.length - 1; i >= 0; i--) if (p[i].tag === tag && p[i].beat > t) p.splice(i, 1);
    p.push(...band.take(t, t + 0.25));
    news.push(...band.takeNews());
  }
  return { tune, band, from, news, p, theme: p.filter((e) => e.how === 'theme') };
}
/** Three notes in the introduction, from the second bar. */
const begins = (steps = [7, 9, 11]) => (t, band, from) => {
  steps.forEach((s, i) => {
    const at = from + band.bar + i;
    if (t >= at && t - 0.1 < at) band.userOn(t, s);
    if (t >= at + 0.5 && t - 0.1 < at + 0.5) band.userOff(t);
  });
};

test('a theme fills the form, fits its chords and says one thing more than once', () => {
  for (const tune of tunes) for (let seed = 1; seed < 40; seed++) {
    const { units } = compose(tune, seeded(seed)), size = 2 * tune.bar;
    assert.equal(units.length * size, tune.beats, tune.id);
    const rhythm = (u) => u.map((n) => n.t).join();
    const often = units.map(rhythm).filter((r, _, all) => r && all.filter((x) => x === r).length >= 2);
    assert.ok(often.length >= 2, `${tune.id}: the idea comes back`);
    units.forEach((u, i) => {
      const at = (t) => tune.at(i * size + t).chord, notes = fit(u, at);
      for (const [k, n] of notes.entries()) {
        assert.ok(n.t >= 0 && n.dur > 0 && n.t + n.dur < size + 0.01 && Number.isInteger(n.midi) && n.midi >= 53 && n.midi <= 84, JSON.stringify(n));
        assert.ok(n.dur <= 0.7 || !isOdd(at(n.t), n.midi), `${tune.id}: a long note that rubs`);
        if (k) assert.ok(n.t > notes[k - 1].t);
      }
    });
  }
});

test('every theme is another one, and none stands still', () => {
  for (const tune of tunes) {
    const seen = new Set();
    for (let seed = 1; seed < 60; seed++) {
      const first = fit(compose(tune, seeded(seed)).units[0], (t) => tune.at(t).chord);
      assert.ok(new Set(first.map((n) => n.midi)).size >= Math.min(3, first.length), `${tune.id} ${seed}`);
      seen.add(first.map((n) => `${n.t}:${n.midi}`).join());
    }
    assert.ok(seen.size > 45, `${tune.id}: ${seen.size} of 59`);
  }
});

test('what the visitor plays becomes a motif: their notes, in their order, in time', () => {
  const tune = arrange('rhythm'), n = (beat, step, i) => ({ beat, step, n: i + 1 });
  const m = motifFrom([[100.05, 7], [101, 9], [101.64, 10]].map(([b, s], i) => n(b, s, i)), tune, seeded(1));
  assert.deepEqual(m.map(({ t, step, src }) => [t, step, src]), [[0, 7, 1], [1, 9, 2], [1.5, 10, 3]]);
  const low = motifFrom([[100, 0], [101, 1], [102, 2]].map(([b, s], i) => n(b, s, i)), tune, seeded(1));
  assert.deepEqual(low.map((x) => x.step - low[0].step), [0, 1, 2], 'moved as a whole');
  for (let seed = 1; seed < 30; seed++) for (const one of [[[103.6, 9]], [[100, 4], [100.5, 4]], [[103, 5], [104, 6], [106, 7], [107, 9]], Array.from({ length: 20 }, (_, i) => [100 + i / 2, i % 12])]) for (const pitched of [true, false]) {
    const made = motifFrom(one.map(([b, s], i) => n(b, s, i)), tune, seeded(seed), pitched);
    assert.ok(made.length >= 3 && made.length <= 8 && made[0].src === 1);
    made.forEach((x, i) => assert.ok(x.t >= 0 && x.t < 8 && (!i || x.t > made[i - 1].t), JSON.stringify(made)));
  }
});

test('the band plays it at the start and at the end, and solos in between', () => {
  for (const id of ids) for (let seed = 1; seed < 6; seed++) {
    const { tune, band, p, theme, news } = music(id, seed), long = themeBars(tune) * tune.bar;
    const { introEnd, outroAt } = band;
    for (const e of theme) assert.ok(e.beat < introEnd + long || e.beat >= outroAt - long, `${id}: ${e.beat}`);
    assert.ok(theme.some((e) => e.beat < introEnd + 2 * tune.bar) && theme.some((e) => e.beat >= outroAt - long && e.beat < outroAt) && theme.some((e) => e.beat >= outroAt), id);
    const solos = p.filter((e) => e.tag === 'solo' && e.how !== 'theme' && e.beat >= introEnd);
    assert.ok(solos.length && solos.every((e) => e.beat >= introEnd + long && e.beat < outroAt - long), id);
    assert.equal(news.filter((x) => x === 'head').length, 1);
    assert.equal(news.filter((x) => x === 'head-out').length >= 1, true);
  }
});

test('begun in the introduction by the visitor, the tune is made of theirs, and comes back', () => {
  for (const id of ids) for (const inst of ['horn', 'piano']) for (let seed = 1; seed < 4; seed++) {
    const { band, p, theme } = music(id, seed, { inst, act: begins() });
    assert.ok(band.theme.seeded, id);
    const { introEnd, outroAt } = band;
    const first = theme.filter((e) => e.src !== undefined && e.inst === theme[0].inst).slice(0, 3);
    assert.deepEqual(first.map((e) => e.src), [1, 2, 3], `${id} ${inst}`);
    assert.ok(first[0].beat < introEnd + 1.01, `${id}: at once`);
    assert.ok(theme.filter((e) => e.beat < introEnd + 24).every((e) => e.inst !== inst), 'on another instrument than theirs');
    assert.ok(theme.some((e) => e.src === 1 && e.beat > outroAt - 70), 'at the end too');
    assert.equal(p.filter((e) => e.tag === 'reply').length, 0, 'the tune is the answer');
    assert.equal(band.heard.length, 1, 'and they remember it');
  }
});

/** Notes at `beats` from a place in the theme, each held for `dur`. */
const over = (from, beats, dur = 0.3) => (t, band) => beats.forEach((x, i) => {
  const at = band.introEnd + from + x;
  if (t >= at && t - 0.1 < at) band.userOn(t, 8 + (i % 3));
  if (t >= at + dur && t - 0.1 < at + dur) band.userOff(t);
});

test('a note or two over the theme, or a quick turn, is an ornament: it goes on, and nobody answers', () => {
  for (const id of ids) for (const inst of ['horn', 'piano']) for (let seed = 1; seed < 8; seed++) {
    const plain = music(id, seed, { inst }), { bar } = plain.band;
    for (const [beats, dur] of [[[0], 0.3], [[0], 2.5], [[0, 1], 0.5], [[0, 0.3, 0.6], 0.2]]) for (const from of [bar, 4 * bar - 1]) {
      const { band, p, theme, news } = music(id, seed, { inst, act: over(from, beats, dur), until: (b) => b.introEnd + b.themeBeats });
      const at = band.introEnd + from, what = `${id} ${inst} ${seed} ${beats} ${from}`;
      assert.equal(p.filter((e) => e.tag === 'reply').length, 0, what);
      assert.ok(!news.includes('comping'), what);
      const end = beats.length < 3 ? at + 4 : band.introEnd + Math.ceil((from + 0.01) / (2 * bar)) * 2 * bar - 0.01; // a whole turn may be taken up in the next two bars
      const near = (line) => [...new Set(line.filter((e) => e.beat < end).map((e) => e.beat.toFixed(2)))].sort().join();
      assert.equal(near(theme), near(plain.theme), `${what}: every note of it is there`);
      assert.ok(theme.every((e) => e.inst !== inst || e.beat < at + 0.5 || e.beat > at + 30), `${what}: their own instrument is theirs`);
    }
  }
});

test('a note at the end of a phrase turns the next one towards it, a little, and only this once', () => {
  let n = 0, nearer = 0, moved = 0;
  for (const id of ids) for (const step of [3, 15]) for (let seed = 1; seed < 12; seed++) {
    const run = (act) => music(id, seed, { inst: 'piano', act, until: (b) => b.introEnd + b.themeBeats });
    const plain = run(() => {}), { tune } = plain, size = 2 * tune.bar, from = plain.band.introEnd + size;
    let midi;
    const { band, theme, p } = run((t, b) => {
      const at = b.introEnd + size - 0.4;
      if (t >= at && t - 0.1 < at) midi = b.userOn(t, step);
      if (t >= at + 0.6 && t - 0.1 < at + 0.6) b.userOff(t);
    });
    const part = (line, a, z) => [...new Map(line.filter((e) => e.beat >= a - 0.01 && e.beat < z - 0.01).map((e) => [e.beat.toFixed(2), e.midis[0]]))]; // two may play it together
    assert.equal(p.filter((e) => e.tag === 'reply').length, 0);
    const now = part(theme, from, from + size), was = part(plain.theme, from, from + size);
    assert.deepEqual(now.map(([t]) => t), was.map(([t]) => t), `${id} ${seed}: the rhythm stays`);
    assert.deepEqual(part(theme, from + size, Infinity), part(plain.theme, from + size, Infinity), `${id} ${seed}: and the rest of the tune`);
    const unit = band.theme.units[1], leant = theme.some((e) => e.leant);
    assert.equal(leant, unit.length > 1 && unit.every((x) => x.land === undefined), id);
    if (!leant) { assert.deepEqual(now, was); continue; }
    n++;
    if (now[0][1] !== was[0][1]) moved++;
    assert.ok(Math.abs(now[0][1] - was[0][1]) <= 9, 'not far out of its way');
    if (Math.abs(now[0][1] - midi) < Math.abs(was[0][1] - midi)) nearer++;
    if (was.length > 5) assert.deepEqual(now.slice(3), was.slice(3), 'then it is the tune again');
  }
  assert.ok(n > 50 && nearer === moved && moved / n > 0.9, `${nearer} of ${moved} of ${n}`);
});

test('in the middle of a phrase it is only an ornament, and a carol stays what it is', () => {
  for (const id of ids) for (let seed = 1; seed < 6; seed++) {
    const early = music(id, seed, { inst: 'piano', act: over(0.3, [0]), until: (b) => b.introEnd + 20 });
    assert.ok(!early.theme.some((e) => e.leant));
    const tune = arrange(id), band = new Band({ tune, rng: seeded(seed) });
    band.sit('piano');
    band.christmas(true);
    const at = (t) => band.introEnd + 2 * tune.bar - 0.4 - t, got = [];
    for (let t = band.play(tune, 0); t < band.introEnd + 20; t += 0.1) {
      if (at(t) <= 0 && at(t - 0.1) > 0) band.userOn(t, 15);
      if (at(t - 0.5) <= 0 && at(t - 0.6) > 0) band.userOff(t);
      band.advance(t, t + 0.25);
      got.push(...band.take(t, t + 0.25));
    }
    assert.ok(got.some((e) => e.carol) && !got.some((e) => e.leant), id);
  }
});

test('a short ornament leaves the tune as it was, and one after another does too', () => {
  const { band, p } = music('rhythm', 3, { act: over(5, [0, 6, 12, 18]), until: (b) => b.introEnd + b.themeBeats });
  assert.equal(p.filter((e) => e.tag === 'reply').length, 0);
  assert.equal(band.yours, null);
  assert.equal(band.phrase.length, 0);
});

test('whoever goes on over the theme gets the floor, and all they played is answered', () => {
  for (const [beats, n] of [[[0, 1, 2], 3], [[0, 0.3, 0.6, 0.9, 1.2, 1.5], 6]]) {
    const { band, p } = music('rhythm', 3, { act: over(17, beats, 0.2), until: (b) => b.introEnd + 40 });
    assert.ok(p.some((e) => e.tag === 'reply'));
    assert.equal(band.heard[0].length, n, 'from the first note');
  }
});

test('coming in on the theme stops it; the visitor is answered, and it goes on after', () => {
  const { band, theme, p } = music('rhythm', 3, { act: (t, band) => {
    const at = band.introEnd + 17;
    for (const i of [0, 1, 2]) { if (t >= at + i && t - 0.1 < at + i) band.userOn(t, 8 + i); if (t >= at + i + 0.5 && t - 0.1 < at + i + 0.5) band.userOff(t); }
  } });
  const at = band.introEnd + 17;
  assert.equal(theme.filter((e) => e.beat > at + 2.3 && e.beat < at + 4).length, 0);
  assert.ok(p.some((e) => e.tag === 'reply' && e.beat > at));
  assert.ok(theme.some((e) => e.beat > at + 4 && e.beat < band.introEnd + 64));
  assert.equal(band.theme.seeded, false, 'too late to begin it');
});

/** Three notes from the beat that `when` says, and what came of them. */
const says = (when) => (t, band) => [8, 10, 9].forEach((step, i) => {
  const at = when(band) + i;
  if (t >= at && t - 0.1 < at) band.userOn(t, step);
  if (t >= at + 0.5 && t - 0.1 < at + 0.5) band.userOff(t);
});

test('what they play during the theme goes on in it, and the end of it stays', () => {
  let here = 0, n = 0;
  for (const id of ids) for (const inst of ['horn', 'piano', 'bass']) for (let seed = 1; seed < 6; seed++) {
    const { band, tune, theme } = music(id, seed, { inst, act: says((b) => b.introEnd + 3 * b.bar) });
    if (inst === 'bass') continue; // three notes of it back the others: nothing to take up, and nothing breaks
    n++;
    if (theme.some((e) => e.joined && e.beat < band.introEnd + band.themeBeats)) here++;
    assert.ok(theme.some((e) => e.src && e.beat >= band.outroAt - band.themeBeats), `${id} ${inst}`);
    assert.ok(theme.every((e) => !e.joined || e.inst !== inst || e.beat > band.lastOn + 30), 'not on their own instrument while they are about');
    const size = 2 * tune.bar, last = band.theme.units[band.themeBeats / size - 1];
    assert.ok(last.every((x) => x.src === undefined), 'it ends as it was');
  }
  assert.ok(here / n > 0.6, `${here} of ${n}`);
});

test('whenever it was, it is in the tune at the end, and the tune is still itself', () => {
  for (const id of ids) for (let seed = 1; seed < 6; seed++) for (const clap of [false, true]) {
    const say = says((b) => b.introEnd + b.themeBeats + 2 * b.bar);
    let done = false;
    const { band, theme } = music(id, seed, { act: (t, b) => {
      say(t, b);
      if (clap && !done && t > b.introEnd + b.themeBeats + 6 * b.bar + 8) done = !!b.praise(t);
    } });
    const back = theme.filter((e) => e.beat >= band.outroAt - band.themeBeats && e.beat < band.outroAt);
    const lead = back.filter((e) => e.inst === back[0].inst), yours = lead.filter((e) => e.joined).length;
    assert.ok(yours >= 3 && yours / lead.length < 0.6, `${id} ${seed} ${clap}: ${yours} of ${lead.length}`);
  }
});

test('a solo takes their idea further, and lets it go in the end', () => {
  const ways = new Set();
  let early = 0, late = 0;
  for (const id of ids) for (let seed = 1; seed < 8; seed++) {
    const { band, p } = music(id, seed, { act: says((b) => b.introEnd + b.themeBeats + 2 * b.bar) });
    const mine = p.filter((e) => e.how === 'recall' && e.tag === 'solo');
    for (const line of new Set(mine.map((e) => e.line))) ways.add(mine.filter((e) => e.line === line).map((e) => `${e.src ?? ''}`).join());
    if (mine.length) early++;
    const tune = arrange('rhythm'), from = band.over + 1; // they have left: an hour later it is not still the same three notes
    let top = band.play(tune, from);
    for (let k = 0; k < 8; k++, top = band.play(tune, band.over)) for (let t = top; t < band.over; t += 0.5) { band.advance(t, t + 0.5); const e = band.take(t, t + 0.5); if (k === 7 && e.some((x) => x.how === 'recall')) late++; }
  }
  assert.ok(early > 35 && ways.size > 10, `${early} ${ways.size}`);
  assert.ok(late < 25, `${late}`);
});

test('a tune ended early still says it once more', () => {
  const { band, theme } = music('funk', 2, { act: (t, band) => { if (Math.abs(t - band.introEnd - 70) < 0.06) band.finish(t); } });
  assert.ok(theme.some((e) => e.beat >= band.outroAt), 'on the last chords');
});

test('one note of it is over before the next begins, however it swings', () => {
  for (const id of ids) for (let seed = 1; seed < 8; seed++) {
    const { theme } = music(id, seed), by = {};
    for (const e of theme) {
      const last = by[e.inst];
      if (last) assert.ok(last.beat + last.dur <= e.beat + 1e-6, `${id}: ${last.beat} + ${last.dur} over ${e.beat}`);
      by[e.inst] = e;
    }
  }
});
