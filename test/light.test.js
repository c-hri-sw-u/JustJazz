// The light falls on whoever has the floor, and there is none before the band is on stage.

import test from 'node:test';
import assert from 'node:assert/strict';

// A canvas that only remembers how it was asked to draw.
const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : /Gradient|Pattern/.test(k) ? () => ({ addColorStop() {} }) : k === 'createImageData' ? () => ({ data: new Uint8Array(4) }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.ResizeObserver = class { observe() {} };
globalThis.OffscreenCanvas = class { getContext() { return g; } };
globalThis.devicePixelRatio = 1;
const { Light } = await import('../src/light.js');

const COLOURS = { lit: '#fff', card: '#fff' };
function room(state) {
  const light = new Light({ getContext: () => g, clientWidth: 1200, clientHeight: 800 }), seen = { spots: [], lamps: 0, pine: 0 };
  light.spot = (c, x, y, s, on) => seen.spots.push([x, on]);
  light.lamp = () => seen.lamps++;
  light.pine = () => seen.pine++;
  for (let t = 0; t < 4; t += 0.05) { seen.spots = []; light.frame(t, 0.05, { fit: { scale: 0.5, left: 0, top: 0 }, room: 1, leader: null, look: 'dark', ink: '#fff', colours: COLOURS, christmas: false, background: false, calm: false, ...state }); }
  return seen;
}

test('it falls on whoever has the floor, and a little on everyone when nobody has', () => {
  ['horn', 'bass', 'piano', 'drums'].forEach((leader, i) => {
    const { spots } = room({ leader });
    assert.deepEqual(spots.map(([x]) => x), [100 + i * 200], leader);
    assert.ok(spots[0][1] > 0.95);
  });
  const { spots } = room({});
  assert.equal(spots.length, 4);
  assert.ok(spots.every(([, on]) => on > 0.2 && on < 0.4));
});

test('the lamps are for the background and the garland is for Christmas, and neither is there before the band', () => {
  for (const background of [false, true]) for (const christmas of [false, true]) {
    const seen = room({ background, christmas });
    assert.equal(seen.lamps > 0, background);
    assert.equal(seen.pine > 0, christmas);
    const before = room({ background, christmas, room: 0, leader: 'horn' });
    assert.deepEqual([before.lamps, before.pine, before.spots.every(([, on]) => on === 0)], [0, 0, true]);
  }
});
