// The angel at the start of the line: the decision model, as somebody to look at. After
// the pictures in docs/angel-ref: a line and no colour, but for her halo. She leans on her
// arms and listens with her eyes closed. When there is something to decide she looks up,
// chin in hand, her wings open and her halo shines.
// Drawn 100 high, up from her elbows at 0.

import { curve, line, oval } from './crayon.js';

const LINE = 3;
const BODY = curve([[-12, -38], [-22, -31], [-28, -16], [-27, -4], [-17, 0], [0, -1], [17, 0], [27, -4], [28, -16], [22, -31], [12, -38]]);
// Out along the top, and back from feather to feather.
const WING = [
  ...curve([[0, 0], [8, -13], [20, -20], [31, -27], [36, -25]]),
  ...curve([[36, -25], [37, -20], [31, -17]]), ...curve([[31, -17], [37, -15], [34, -10], [27, -9]]),
  ...curve([[27, -9], [31, -6], [27, -2], [20, -2]]), ...curve([[20, -2], [21, 3], [12, 5], [2, 4]]),
];
const ARM = curve([[11, -1], [8, -14], [9, -30], [12, -41], [18, -43], [20, -36], [20, -22], [27, -8], [24, -1], [17, 1]], true);
// One line that curls all the way round, from ear to ear.
const HAIR = Array.from({ length: 150 }, (_, i) => {
  const t = i / 149, a = Math.PI * (1.07 - 1.14 * t) , turn = t * Math.PI * 2 * 9 + Math.PI;
  return [Math.cos(a) * 20.5 + Math.cos(a + turn) * 4.6, -57 - Math.sin(a) * 18.5 - Math.sin(a + turn) * 4.6];
});
const FRINGE = curve([[-18, -60], [-13, -66], [-9, -63], [-5, -69], [0, -65], [5, -70], [9, -64], [14, -67], [18, -60]]);

/** Her halo. Over a note, it says that she is thinking about it, or that she chose it. */
export function ring(crayon, ink, halo, x, y, rx, ry) {
  const round = oval(x, y, rx, ry);
  crayon.draw([...round, round[0]], Math.max(4, ry * 1.5), ink);
  crayon.draw([...round, round[0]], Math.max(2.2, ry * 0.8), halo);
}

/** `think` goes from 0, at rest, to 1. `beat` keeps her in time. */
export function angel(g, crayon, { ink, paper, halo }, { x, y, size }, { think = 0, beat = 0, calm = false }) {
  const rest = 1 - think;
  const sway = calm ? 0 : Math.sin(beat * Math.PI) * rest;
  const nod = calm ? 0 : Math.abs(Math.sin(beat * Math.PI)) * 1.6 * rest;
  const flap = calm ? 0 : Math.sin(beat * Math.PI * 2) * (0.04 + think * 0.1);
  const dot = (px, py, r) => { g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); };
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);

  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    g.translate(13, -27);
    g.rotate(0.42 * rest - 0.12 * think - flap);
    crayon.fill(WING, paper, [0, 0]);
    crayon.draw(WING, LINE, ink);
    crayon.draw(curve([[14, -10], [20, -13], [25, -18]]), LINE * 0.75, ink);
    g.restore();
  }
  crayon.fill(BODY, paper, [0, 0]);
  crayon.draw(BODY, LINE, ink);

  // At rest her head lies to one side, low on her arms.
  g.save();
  g.translate(think * 2, 8 * rest + nod - think * 2);
  g.translate(0, -40);
  g.rotate(-0.2 * rest + sway * 0.06 + think * 0.1);
  g.translate(0, 40);
  crayon.fill(HAIR, paper, [0, 0]);
  crayon.fill(oval(0, -56, 20, 18), paper, [0, 0]);
  crayon.draw(curve([[-20, -59], [-19, -49], [-12, -41], [0, -38], [12, -41], [19, -49], [20, -59]]), LINE, ink);
  crayon.draw(HAIR, LINE * 0.85, ink);
  crayon.draw(FRINGE, LINE * 0.85, ink);
  g.fillStyle = ink;
  if (think > 0.5) {
    for (const side of [-1, 1]) dot(side * 7.5 + 1, -56, 2.1);
    dot(1, -51.5, 1);
    dot(1, -46.5, 1.7);
  } else {
    for (const side of [-1, 1]) crayon.draw(curve([[side * 8 - 3.8, -55], [side * 8, -52.4], [side * 8 + 3.8, -55]]), 2.5, ink);
    dot(0, -50, 1);
    crayon.draw(curve([[-2.8, -46.4], [0, -44.8], [2.8, -46.4]]), 2.2, ink);
  }
  const up = calm ? 0 : Math.sin(beat * Math.PI * 2) * 1.5 * think;
  ring(crayon, ink, halo, 0, -90 - think * 2 - up, 14 + think * 2, 3.8 + think * 0.5);
  if (think > 0.05) {
    g.globalAlpha *= think;
    for (const a of [-1.25, -0.62, 0, 0.62, 1.25]) {
      const c = Math.sin(a), d = Math.cos(a);
      crayon.draw(line([[c * 22, -93 - up - d * 8], [c * 28, -93 - up - d * 14]]), 3, halo);
    }
    g.globalAlpha /= think;
  }
  g.restore();

  // Her arms: one over the other, or one up to her chin.
  const over = curve([[-24, -13], [-10, -17], [6, -15], [15, -9], [12, -3], [0, -1], [-18, 0], [-27, -5]]);
  crayon.fill(over, paper, [0, 0]);
  crayon.draw(over.slice(0, -4), LINE, ink);
  if (think > 0.5) {
    crayon.fill(ARM, paper, [0, 0]);
    crayon.draw([...ARM, ARM[0]], LINE, ink);
  } else crayon.draw(curve([[24, -13], [18, -15], [13, -13]]), LINE, ink);
  g.restore();
}
