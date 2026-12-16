// The solos: an idea that is developed, a turn that climbs, and notes from outside that lead somewhere.

import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, arrange } from '../src/tune.js';
import { isChordTone, isOdd } from '../src/music.js';
import { WAYS, close, develop, heatAt, invent, voice } from '../src/solo.js';
import { Band } from '../src/band.js';

const seeded = (s) => { const next = () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; next(); next(); return next; };
const ids = Object.keys(SONGS);
const each = (n, f) => { for (const id of ids) for (let seed = 1; seed <= n; seed++) f(arrange(id), seeded(seed), `${id} ${seed}`); };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const rhythm = (line) => line.map((n) => n.t.toFixed(2)).join();
const fine = (line, room, what) => {
  assert.ok(line.length >= 2, what);
  line.forEach((n, i) => {
    assert.ok(n.t >= 0 && n.t <= room - 1 + 1e-6 && n.dur > 0, `${what}: ${n.t} of ${room}`);
    assert.ok(Number.isInteger(n.step) && n.step >= 0 && n.step <= 17, `${what}: key ${n.step}`);
    if (i) assert.ok(n.t > line[i - 1].t, `${what}: in order, ${rhythm(line)}`);
  });
};

test('every line, new or developed, can be played in the room there is', () => {
  each(60, (tune, rng, what) => {
    for (const room of [2 * tune.bar, 4 * tune.bar]) for (const heat of [0, 0.5, 1]) {
      const how = { feel: tune.feel, heat, room, rng };
      const idea = invent({ ...how, from: 8 });
      fine(idea, room, what);
      for (const way of WAYS) fine(develop(idea, way, { ...how, heat: rng() }), room, `${what} ${way}`);
    }
  });
});

test('rhythms do not run out', () => {
  for (const id of ids) {
    const rng = seeded(5), { feel, bar } = arrange(id);
    const all = Array.from({ length: 100 }, () => rhythm(invent({ feel, heat: rng(), room: 4 * bar, from: 8, rng })));
    assert.ok(new Set(all).size > 60, `${id}: ${new Set(all).size} of 100`);
  }
});

test('the hotter, the busier, the higher and the louder', () => {
  for (const id of ids) {
    const { feel, bar, at } = arrange(id);
    const [calm, hot] = [0.05, 0.95].map((heat) => {
      const rng = seeded(9), how = { feel, heat, room: 4 * bar, rng };
      const lines = Array.from({ length: 150 }, () => invent({ ...how, from: 8 }));
      const heard = lines.flatMap((l) => voice(l, (t) => at(t).chord, how));
      return { notes: mean(lines.map((l) => l.length / (l.at(-1).t - l[0].t + 1))), high: mean(lines.flat().map((n) => n.step)), loud: mean(heard.map((n) => n.vel)) };
    });
    assert.ok(hot.notes > calm.notes * 1.2 && hot.high > calm.high + 1.5 && hot.loud > calm.loud + 0.1, `${id} ${JSON.stringify([calm, hot])}`);
  }
  assert.ok(heatAt(0.5, 0.75) > heatAt(0.5, 0) && heatAt(0.5, 0.75) > heatAt(0.5, 1) && heatAt(0.9, 0.5) > heatAt(0.2, 0.5));
});

test('notes from outside are short and lead on by a step; a line rests on the chord', () => {
  let outside = 0, all = 0;
  each(40, (tune, rng, what) => {
    const how = { feel: tune.feel, heat: rng(), room: 4 * tune.bar, rng }, chordAt = (t) => tune.at(t).chord;
    const heard = voice(invent({ ...how, from: 8 }), chordAt, how);
    assert.ok(isChordTone(chordAt(heard.at(-1).t), heard.at(-1).midi), what);
    heard.forEach((n, i) => {
      all++;
      if (!isOdd(chordAt(n.t), n.midi)) return;
      outside++;
      assert.ok(n.dur <= 0.7 && i < heard.length - 1 && Math.abs(heard[i + 1].midi - n.midi) <= 2, `${what}: ${n.midi}`);
    });
  });
  assert.ok(outside / all > 0.03 && outside / all < 0.2, `${outside} of ${all}`);
});

test('a line that closes comes to rest: on a beat, on the root or the third, and held', () => {
  let one = 0, n = 0;
  each(40, (tune, rng, what) => {
    const chordAt = (t) => tune.at(t).chord, room = 4 * tune.bar;
    const how = { feel: tune.feel, heat: rng(), room, rng, chordAt, bar: tune.bar, home: tune.home };
    const line = close(invent({ ...how, from: 8 }), how);
    fine(line, room, what);
    const end = voice(line, chordAt, how).at(-1), above = (end.midi - chordAt(end.t).root + 120) % 12;
    assert.ok([0, 3, 4].includes(above) && end.t % 1 === 0 && end.dur >= 1, `${what}: ${JSON.stringify(end)}`);
    n++;
    if (end.t % tune.bar === 0) one++;
  });
  assert.ok(one / n > 0.5, `${one} of ${n} on the first beat`);
});

test('nobody leaves the stage in the middle of a sentence', () => {
  let rests = 0, n = 0;
  for (const id of ids) for (let seed = 1; seed < 9; seed++) {
    const tune = arrange(id), band = new Band({ tune, rng: seeded(seed) }), p = [];
    for (let t = band.play(tune, 0); t < band.over; t += 0.25) { band.advance(t, t + 0.25); p.push(...band.take(t, t + 0.25)); }
    const own = p.filter((e) => e.tag === 'solo' && e.midis && !e.how);
    own.forEach((e, i) => {
      const next = own[i + 1];
      if (next && next.inst === e.inst && next.beat - e.beat < 12) return;
      n++;
      if ([0, 3, 4].includes((e.midis[0] - tune.at(e.beat).chord.root + 120) % 12) && e.dur >= 1) rests++;
    });
  }
  assert.ok(rests / n > 0.9, `${rests} of ${n}`);
});

test('in a tune, ideas come back changed, and no line runs into the next player', () => {
  let again = 0, pairs = 0;
  for (const id of ids) for (let seed = 1; seed < 9; seed++) {
    const tune = arrange(id), band = new Band({ tune, rng: seeded(seed) }), p = [], turns = [];
    for (let t = band.play(tune, 0); t < band.over; t += 0.25) {
      band.advance(t, t + 0.25);
      p.push(...band.take(t, t + 0.25));
      turns.push([t, band.soloNow]);
    }
    const lines = new Map();
    for (const e of p) if (e.tag === 'solo' && e.midis && !e.how) lines.set(e.line, [...(lines.get(e.line) ?? []), e]);
    let before = null;
    for (const line of lines.values()) {
      for (const e of line) {
        assert.equal(turns.findLast(([t]) => t <= Math.floor(e.beat) + 0.25)[1], e.inst, `${id} ${seed}: ${e.inst} at ${e.beat}`);
        assert.ok(e.dur > 0);
      }
      const opening = line.slice(0, 4).map((e) => (e.beat - line[0].beat).toFixed(1)).join();
      if (before) { pairs++; if (opening === before) again++; }
      before = opening;
    }
  }
  assert.ok(again / pairs > 0.15 && again / pairs < 0.8, `${again} of ${pairs}`);
});
