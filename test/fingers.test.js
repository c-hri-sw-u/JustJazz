// A finger that misses the keys by a little still plays.

import test from 'node:test';
import assert from 'node:assert/strict';
import { nearest } from '../src/fingers.js';

// As on a phone: two rows of nine, the higher notes above.
const keys = Array.from({ length: 18 }, (_, i) => {
  const left = 10 + (i % 9) * 40, top = i < 9 ? 70 : 0;
  return { left, right: left + 35, top, bottom: top + 62 };
});

test('every point belongs to a key: the one it is on, or the nearest', () => {
  keys.forEach((k, i) => assert.equal(nearest(keys, (k.left + k.right) / 2, k.top + 5), i));
  assert.equal(nearest(keys, 46, 100), 0, 'just right of the first');
  assert.equal(nearest(keys, 49, 100), 1, 'just left of the second');
  assert.equal(nearest(keys, 2, 100), 0, 'at the edge of the page');
  assert.equal(nearest(keys, 60, 145), 1, 'below');
  assert.equal(nearest(keys, 60, 64), 10, 'between the rows, nearer the upper one');
  assert.equal(nearest(keys, 60, 68), 1);
});

test('a finger slides from key to key, without fluttering, and can leave', () => {
  assert.equal(nearest(keys, 47.6, 100, 0), 0, 'on the line between two it stays');
  assert.equal(nearest(keys, 47.4, 100, 1), 1);
  assert.equal(nearest(keys, 52, 100, 0), 1, 'on the next key it moves on');
  assert.equal(nearest(keys, 100, -80, 3), 3, 'far above it plays nothing new');
});
