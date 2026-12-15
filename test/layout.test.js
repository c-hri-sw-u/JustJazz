import test from 'node:test';
import assert from 'node:assert/strict';
import { layout } from '../src/stage.js';

test('in a window of any shape everything fits, and the signs can be read', () => {
  for (let w = 320; w <= 2600; w += 95) for (let h = 110; h <= 1400; h += 43) {
    const { scale, sign, seat, left, top } = layout(w, h);
    const at = `${w} by ${h}`;
    assert.ok(top - 46 * scale >= -0.5, `${at}: the bass is cut off`);
    assert.ok(top + (seat + 18 * sign) * scale <= h + 0.5, `${at}: the signs are cut off`);
    assert.ok(left >= -0.01 && left + 1600 * scale <= w + 0.01, at);
    assert.ok(18 * sign * scale >= 13.99, `${at}: the words are too small`);
    assert.ok(seat - 18 * sign > 662, `${at}: a sign covers the feet`);
  }
});
