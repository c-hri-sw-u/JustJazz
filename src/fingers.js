// Which key a finger means. Keys are narrow on a phone and fingers are not, so a touch
// between two keys, or a little above or below them, is for the nearest one.

const FAR = 40; // pixels from every key: a finger that slides this far off plays nothing more
const HOLD = 3; // and so much nearer another key has to be, so that a still finger does not flutter between two

const away = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));

/** The index in `rects` of the key for a finger at (x, y). `on` is the one it is on already, if it slides. */
export function nearest(rects, x, y, on = null) {
  let best = 0;
  rects.forEach((r, i) => { if (away(r, x, y) < away(rects[best], x, y)) best = i; });
  if (on === null) return best;
  const d = away(rects[best], x, y);
  return d > FAR || away(rects[on], x, y) - d < HOLD ? on : best;
}
