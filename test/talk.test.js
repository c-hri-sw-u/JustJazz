import test from 'node:test';
import assert from 'node:assert/strict';
import { Talk } from '../src/talk.js';
import { Band, KIT } from '../src/band.js';
import { arrange } from '../src/tune.js';
import { beside, layout, strip } from '../src/stage.js';

const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

/** Play `keys` ([beat, length, step, odd]) to a band, with what happens drawn as on the page. */
function session({ mine = 'horn', keys, until = 24, seed = 5, replies = 0 }) {
  const band = new Band({ tune: arrange('rhythm'), rng: seeded(seed) });
  band.sit(mine);
  band.replies = replies;
  const talk = new Talk(), events = [];
  const todo = keys.flatMap(([beat, long, step, odd]) => [[beat, 'on', step, odd], [beat + long, 'off', step]]).sort((a, b) => a[0] - b[0]);
  for (let t = 0; t < until; t += 0.05) {
    while (todo.length && todo[0][0] <= t) {
      const [, what, step, odd] = todo.shift();
      const { n } = band.down.get(step) ?? {};
      if (what === 'off') { band.userOff(t, step); talk.release(t, n); continue; }
      const midi = band.userOn(t, step, odd, step);
      talk.play({ inst: mine, midi, row: step, beat: t, odd, n: band.down.get(step).n });
    }
    band.advance(t, t + 0.1);
    for (const tag of band.takeCuts()) talk.cut(tag, t);
    for (const e of band.take(t, t + 0.1)) { events.push(e); talk.hear(e, KIT.indexOf(e.hit)); }
  }
  return { talk, events, band };
}
const line = [4, 4.5, 5, 5.5, 6].map((t, i) => [t, 0.4, 5 + i]);

test('an answer is tied to the notes it was made from', () => {
  const { talk, events } = session({ keys: line, until: 14 });
  const reply = events.filter((e) => e.tag === 'reply' && e.inst !== 'drums' && e.src !== undefined);
  assert.deepEqual(reply.map((e) => e.src), [1, 2, 3, 4, 5], 'the first answer is an echo, note for note');
  const [thread] = talk.threads;
  assert.ok(thread.origin.mine && thread.origin.n === 1);
  assert.equal(thread.note.src, 1);
  assert.ok(talk.told(thread.note));
  assert.deepEqual(talk.labels.map((l) => l.text), ['You', 'Yours, again']);
  assert.ok(talk.notes.filter((n) => n.mine).every((n) => n.lit > n.from), 'each lights up as it comes by');
});

test('one thread to an answer, whatever kind it is', () => {
  for (let seed = 1; seed < 80; seed++) {
    const { talk, events } = session({ keys: line, until: 15, seed, replies: 4 });
    const lines = new Set(events.filter((e) => e.tag === 'reply' && e.line !== undefined).map((e) => e.line));
    assert.ok(talk.threads.length <= lines.size);
    for (const t of talk.threads) assert.ok(t.origin.mine && t.note.from > t.origin.from, `seed ${seed}`);
  }
});

test('with nobody there the band plays, and nothing is said to come from a visitor', () => {
  const { talk, events } = session({ keys: [], until: 80 });
  assert.ok(events.some((e) => e.tag === 'solo'));
  assert.ok(talk.notes.length > 0);
  assert.equal(talk.threads.length + talk.washes.length + talk.marks.length + talk.labels.length, 0);
  assert.ok(talk.notes.every((n) => !talk.told(n)));
});

test('a note played off runs straight from where the piano makes sense of it', () => {
  const { talk } = session({ keys: [[64.5, 3, 8, true]], until: 68 });
  const note = talk.notes.find((n) => n.mine);
  assert.equal(talk.washes[0].note, note);
  assert.equal(note.straight, talk.washes[0].from);
  assert.ok(note.straight > 65 && note.straight < note.to);
  assert.equal(talk.washes.length, 1, 'held on, it is still one');
});

test('a note that fits gets no colour', () => {
  const { talk } = session({ keys: [[64.5, 0.3, 8, false]], until: 66 });
  assert.equal(talk.washes.length, 0);
});

test('at the drums every hit leaves a mark, their own and those that go on by themselves', () => {
  const { talk, events } = session({ mine: 'drums', keys: [[8, 6, KIT.indexOf('snare')]], until: 16 });
  assert.equal(talk.marks.length, 1 + events.filter((e) => e.tag === 'hand').length);
  assert.ok(talk.marks.length >= 3);
});

test('what the band breaks off ends there', () => {
  const talk = new Talk();
  talk.hear({ beat: 4, dur: 3, inst: 'horn', tag: 'solo', midis: [70], line: -5 });
  talk.hear({ beat: 6, dur: 1, inst: 'horn', tag: 'solo', midis: [72], line: -5 });
  talk.cut('solo', 5);
  assert.deepEqual(talk.notes.map((n) => n.to), [5]);
});

test('the line has room of its own under the band, except on the lowest pages', () => {
  for (let w = 320; w <= 2600; w += 95) for (let h = 110; h <= 1400; h += 43) {
    const s = strip(w, h);
    if (s.behind) { assert.ok(h < 320); continue; }
    const { scale, sign, seat, top } = layout(w, h - s.above - s.height);
    assert.ok(s.above + top + (seat + 18 * sign) * scale <= s.top + 0.5, `${w} by ${h}`);
    assert.ok(s.height >= 70 && s.top + s.height === h, `${w} by ${h}`);
    assert.ok(scale > 0.15, `${w} by ${h}: the band is still worth looking at`);
  }
});

test('the trumpet stands clear of the words at the top left', () => {
  for (let w = 800; w <= 2600; w += 50) for (let h = 190; h <= 1300; h += 30) {
    const s = strip(w, h);
    const fit = beside(w, s.behind ? h : h - s.height), { left } = fit;
    assert.ok(left + 1600 * fit.scale <= w + 0.5, `${w} by ${h}: the drums are cut off`);
    const clear = fit.top + 249 * fit.scale > 190 || left + 30 * fit.scale >= 188;
    assert.ok(fit.top - 46 * fit.scale >= -0.5 && fit.scale > 0.1, `${w} by ${h}`);
    assert.ok(clear, `${w} by ${h}`);
  }
});

test('what a model chose is marked, and nothing else is', () => {
  const note = (beat, more) => ({ beat, dur: 0.4, inst: 'piano', tag: 'reply', midis: [66], ...more });
  const talk = new Talk();
  talk.play({ inst: 'horn', midi: 65, row: 5, beat: 4, n: 1 });
  talk.release(4.4, 1);
  talk.think(4.7, true);
  assert.ok(talk.musing(4.8) && talk.asked.note.n === 1);
  talk.thought(4.9, true);
  assert.ok(talk.musing(5.5), 'long enough to be seen');
  talk.hear(note(6, { line: 1, src: 1, by: 'model' }));
  talk.hear(note(6.5, { line: 1, by: 'model' }));
  assert.equal(talk.ideas.length, 1, 'once for the whole line');
  assert.equal(talk.ideas[0].origin.n, 1);
  assert.equal(talk.asked.note, null);
  assert.ok(!talk.musing(8));
  talk.hear(note(10, { line: 2, src: 1, by: 'rules' }));
  assert.equal(talk.ideas.length, 1);
});

test('a thought is dropped when they play on, and when no answer comes', () => {
  const talk = new Talk();
  talk.play({ inst: 'horn', midi: 65, row: 5, beat: 4, n: 1 });
  talk.release(4.4);
  talk.think(4.7, true);
  talk.play({ inst: 'horn', midi: 67, row: 6, beat: 4.9, n: 2 });
  assert.equal(talk.asked.note, null);
  talk.think(6, true);
  assert.ok(talk.musing(8.9) && !talk.musing(9.1));
});

test('the band says who chose: the first answer is by the rules', () => {
  const { events, talk } = session({ keys: line, until: 14 });
  assert.ok(events.filter((e) => e.tag === 'reply' && e.line).every((e) => e.by === 'rules'));
  assert.equal(talk.ideas.length, 0);
});

test('a line has no loose ends, and two who play the same are side by side', () => {
  const talk = new Talk();
  const own = (beat, dur, inst, midi) => talk.hear({ beat, dur, inst, tag: 'solo', midis: [midi], line: -9, how: 'theme' });
  own(4, 1.5, 'horn', 70); own(4, 1.5, 'piano', 70); own(5, 1, 'piano', 74); own(5, 1, 'horn', 74); own(6, 1, 'horn', 72);
  const horn = talk.notes.filter((n) => n.inst === 'horn');
  assert.deepEqual(horn.map((n) => n.to), [5, 6, 7], 'each is over when the next begins');
  assert.ok(talk.notes.every((n) => !!n.beside === (n.inst === 'piano')), 'whoever comes first');
  assert.equal(talk.labels.filter((l) => l.text === 'The tune').length, 1, 'and named once');
});
