import test from 'node:test';
import assert from 'node:assert/strict';
import { Window, across, leap, passer, place, stops, visitor } from '../src/window.js';
import { evening } from '../src/captions.js';

test('there is a window only where the page has room for it', () => {
  assert.equal(place(1100, 1000, 500), null);
  for (const width of [1280, 1440, 1910, 2560]) {
    const from = width * 0.85, at = place(width, from, 600);
    assert.ok(at, `${width} wide`);
    assert.ok(at.right < width && at.right - at.w * 1.14 > from, 'it is on the page, and clear of the band');
    assert.ok(at.top + at.h < 600, 'it ends above the keys');
  }
});

test('what stands across the street is another every time, and never one thing alone', () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const { houses, trees } = across();
    seen.add(`${houses.length ? 'houses' : 'none'} ${trees.length}`);
    assert.ok(trees.length >= (houses.length ? 1 : 2));
    assert.ok(trees.filter((t) => t.kind === 'big').length < 2);
    for (const { at } of trees) assert.ok(at > 0.38, 'no trunk is behind the lamp');
  }
  assert.equal(seen.size, 5, 'houses with one or two trees, or two to four trees alone');
});

test('nobody wears two things of one colour, and umbrellas are for the rain', () => {
  for (let i = 0; i < 2000; i++) {
    const p = passer(false), wet = passer(true);
    assert.notEqual((p.bright + p.other) % 4, p.bright);
    assert.notEqual(p.with, 'umbrella');
    assert.ok(wet.with !== 'balloon', 'the balloons stay at home');
  }
});

test('the cat jumps up, sits, and jumps down again, and is not out in the rain', () => {
  const cat = { ...visitor(), stay: 12 };
  assert.ok(leap({ ...cat, age: 0 }).drop > 0.3, 'it comes from below the sill');
  assert.ok(leap({ ...cat, age: 0.4 }).drop < 0, 'up over the edge');
  for (const age of [0.6, 3, 12]) assert.equal(leap({ ...cat, age }).drop, 0, 'and on to it');
  assert.ok(leap({ ...cat, age: 12.55 + 0.54 }).drop > 0.3, 'and down');
  const window = new Window();
  let came = 0, was = false;
  for (let t = 0; t < 600; t += 0.05) { window.step(0.05, 0.1, false); if (window.cat && !was) came++; was = !!window.cat; }
  assert.ok(came >= 6 && came <= 15, `${came} times in ten minutes`);
  window.cat = visitor(); window.blue = true;
  for (let t = 0; t < 4; t += 0.05) window.step(0.05, 0.1, false);
  assert.equal(window.cat, null);
  for (let t = 0; t < 200; t += 0.05) window.step(0.05, 0.1, false);
  assert.equal(window.cat, null);
});

test('the more exciting the music, the more people stop, and the longer', () => {
  const evening = (thrill) => {
    const window = new Window(), seen = new Set();
    let still = 0;
    window.thrill = thrill;
    for (let t = 0; t < 20000; t += 0.05) {
      window.step(0.05, 0.1, false);
      for (const p of window.walkers) { seen.add(p); if (p.facing > 0.5) still += 0.05; }
    }
    const stopped = [...seen].filter((p) => p.stopped).length;
    return { share: stopped / seen.size, each: still / stopped };
  };
  const dull = evening(0), fair = evening(0.5), great = evening(1);
  assert.ok(dull.share < 0.17 && dull.share > 0.03, `${dull.share}`);
  assert.ok(Math.abs(fair.share - 0.5) < 0.1, `${fair.share}`);
  assert.ok(great.share > 0.8 && great.share < 1, `${great.share}`);
  assert.ok(dull.each < fair.each && fair.each < great.each, `${dull.each} ${fair.each} ${great.each}`);
  assert.ok(stops(-1) >= 0 && stops(9) <= 1);
});

test('whoever stops to listen is counted once', () => {
  const w = new Window();
  w.next = w.prowl = 1e9; // nobody else, and no cat
  w.thrill = 1;
  w.walkers = [{ ...passer(), to: 1, u: 0, stop: 0.2, speed: 0.2, hurry: 0.1 }, { ...passer(), to: 1, u: 0, stop: 0.2, speed: 0.2, hurry: 0.99 }];
  for (let i = 0; i < 2000; i++) w.step(0.05, 0.1, false);
  assert.equal(w.stopped, 1);
  assert.equal(w.walkers.length, 0);
});

test('the evening so far, in words', () => {
  assert.equal(evening({ minutes: 0, tunes: 1, listeners: 0 }), 'Just begun  ·  1 tune');
  assert.equal(evening({ minutes: 1, tunes: 2, listeners: 1 }), '1 minute  ·  2 tunes  ·  1 stopped to listen');
  assert.equal(evening({ minutes: 12, tunes: 4, listeners: 5 }), '12 minutes  ·  4 tunes  ·  5 stopped to listen');
});

test('the cat counts as well, once for each time it comes up', () => {
  const w = new Window();
  w.next = 1e9;
  w.cat = { ...visitor(), stay: 5 };
  for (let i = 0; i < 200; i++) w.step(0.05, 0.1, false);
  assert.equal(w.cat, null);
  assert.equal(w.stopped, 1);
});

test('the cat can be touched only while it sits, and stays to finish what it says', () => {
  const w = new Window();
  assert.equal(w.touches(10, 10), false, 'no cat');
  w.cat = { ...visitor(), stay: 5, box: [0, 0, 20, 20] };
  assert.equal(w.touches(10, 10), false, 'still in the air');
  w.cat.age = 4.5;
  assert.equal(w.touches(10, 10), true);
  assert.equal(w.touches(30, 10), false);
  w.meow(1.9);
  assert.ok(w.cat.stay > 4.5 + 1.9);
  w.cat.age = 9;
  assert.equal(w.touches(10, 10), false, 'off again');
});
