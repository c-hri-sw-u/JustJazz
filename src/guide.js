// The pictures in the window that explains the page. They are drawn by the same code as
// the page itself, so that they cannot show anything else: a small stage, pieces of the
// line with a few notes played into them, the angel. Only the keyboard is made for here.

import { Crayon, curve, line } from './crayon.js';
import { Stage, COLOUR, LOOK } from './stage.js';
import { Talk } from './talk.js';
import { angel } from './angel.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const FONT = 'ui-rounded, system-ui, sans-serif';

const TUNE = [60, 63, 65, 68, 67];
const mine = (n, beat, midi, odd = false) => (t) => t.play({ inst: 'horn', midi, row: 0, beat, odd, n });
const band = (beat, midi, more = {}) => (t) => t.hear({ inst: 'piano', tag: 'reply', beat, dur: 0.6, midis: [midi], ...more });
const own = (beat, midi, dur = 0.6) => (t) => t.hear({ inst: 'piano', tag: 'solo', line: -1, beat, dur, midis: [midi] });
/** What you play, and what the band makes of it: [beat, what happens]. */
function talkOver(from, { model = false, gap = 1.6 } = {}) {
  const script = TUNE.map((m, i) => [from + i * 0.75, mine(i + 1, from + i * 0.75, m)]);
  const stop = from + 4 * 0.75 + 0.6, again = stop + gap;
  script.push([stop, (t) => t.release(stop)]);
  if (model) script.push([stop + 0.2, (t) => t.think(stop + 0.2, true)], [stop + 0.6, (t) => t.thought(stop + 0.6, true)]);
  [67, 65, 63, 60, 58].forEach((m, i) => script.push([again + i * 0.75, band(again + i * 0.75, m, { line: 1, how: 'answer', by: model ? 'model' : 'rules', ...(i ? {} : { src: 1 }) })]));
  return script;
}

// The small ones stand still: a script, and the beat to look at it.
const PIECES = {
  solid: { at: 5, script: [...talkOver(1).slice(0, 5), [4.6, (t) => t.release(4.6)]] },
  hollow: { at: 4.9, script: [...[60, 63].map((m, i) => [i * 0.75, mine(i + 1, i * 0.75, m)]), [1.4, (t) => t.release(1.4)],
    ...[63, 60, 58].map((m, i) => [2.6 + i * 0.75, band(2.6 + i * 0.75, m, { line: 1, how: 'answer', ...(i ? {} : { src: 1 }) })])] },
  thin: { at: 5, script: [60, 65, 63, 68, 65].map((m, i) => [0.6 + i * 0.85, own(0.6 + i * 0.85, m)]) },
  halo: { at: 4.9, script: [63, 67, 65, 70].map((m, i) => [1.2 + i * 0.85, band(1.2 + i * 0.85, m, { line: 1, how: 'lift', by: 'model', ...(i ? {} : { src: 1 }) })]) },
  crooked: { at: 4.9, script: [[0.6, mine(1, 0.6, 66, true)], [2.4, (t) => t.bend({ bends: 1, beat: 2.4, until: 4.6 })], [4.6, (t) => t.release(4.6)]] },
  marks: { at: 5, script: [1, 2, 2.5, 3, 4].map((b, i) => [b, (t) => t.play({ inst: 'drums', midi: 0, row: [3, 8, 8, 3, 8][i], beat: b, n: i + 1 })]) },
};
const LOOP = 14; // beats of the large one
const SCRIPT = talkOver(2, { model: true });

/** A canvas as large as its place on the page, or null while it is not to be seen. */
function ready(canvas) {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return null;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  g.lineCap = g.lineJoin = 'round';
  return { g, w, h };
}
function crayonOf(canvas, g, seconds) {
  canvas.crayon ??= new Crayon(g, LOOK.ink);
  canvas.crayon.ink = LOOK.ink;
  canvas.crayon.begin(seconds, calm);
  return canvas.crayon;
}
const paper = () => ({ colour: COLOUR, ink: LOOK.ink, paper: LOOK.card });

/** The large piece of line: the same few bars, over and over. */
function conversation(canvas, seconds, dt) {
  const at = ready(canvas);
  if (!at) return;
  const beat = calm ? LOOP - 2 : (seconds * 1.5) % LOOP;
  if (!canvas.talk || beat < canvas.beat) { canvas.talk = new Talk(); canvas.next = 0; }
  canvas.beat = beat;
  while (canvas.next < SCRIPT.length && SCRIPT[canvas.next][0] <= beat) SCRIPT[canvas.next++][1](canvas.talk);
  canvas.talk.draw(at.g, crayonOf(canvas, at.g, seconds), paper(), { left: 0, top: 0, width: at.w, height: at.h }, beat, dt, calm);
}

function piece(canvas, seconds) {
  const at = ready(canvas);
  if (!at) return;
  const { script, at: beat } = PIECES[canvas.dataset.piece];
  if (!canvas.talk) { canvas.talk = new Talk(); for (const [, happen] of script) happen(canvas.talk); }
  canvas.talk.draw(at.g, crayonOf(canvas, at.g, seconds), paper(), { left: -60, top: 0, width: 250, height: at.h, bare: true }, beat, 0, true);
}

function portrait(canvas, seconds) {
  const at = ready(canvas);
  if (!at) return;
  angel(at.g, crayonOf(canvas, at.g, seconds), { ink: LOOK.ink, paper: LOOK.card, halo: COLOUR.horn },
    { x: at.w / 2, y: at.h - 4, size: at.h * 0.84 }, { think: +canvas.dataset.angel, beat: seconds * 1.5, calm });
}

const NAMES = { horn: 'trumpet', bass: 'bass', piano: 'piano', drums: 'drums' };
/** The band, each stepping to the front in turn. */
function stage(canvas, seconds, dt) {
  if (!canvas.clientWidth) return;
  canvas.stage ??= new Stage(canvas);
  if (!canvas.width || !canvas.height) return; // shown again, and not measured yet
  canvas.stage.crayon.ink = LOOK.ink;
  const turn = canvas.dataset.band === 'solo';
  const who = turn ? Object.keys(NAMES)[Math.floor(seconds / 3) % 4] : null;
  canvas.stage.frame(seconds, dt, who, seconds * 1.5);
  if (turn && canvas.who !== who) {
    canvas.who = who;
    canvas.nextElementSibling.textContent = `Now the ${NAMES[who]} ${who === 'drums' ? 'have' : 'has'} the solo.`;
  }
}

const arrow = (crayon, a, b) => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]), [u, v] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  crayon.draw(line([a, b]), 3);
  crayon.draw(line([[b[0] - u * 10 - v * 6, b[1] - v * 10 + u * 6], b, [b[0] - u * 10 + v * 6, b[1] - v * 10 - u * 6]]), 3);
};
/**
 * Which keys are higher. On a computer, two rows of a keyboard; on a phone, the keys of the
 * page. The darker a key, the higher, and one after another goes down from low to high.
 */
function keyboard(canvas, seconds) {
  const at = ready(canvas);
  if (!at) return;
  const { g, w, h } = at, crayon = crayonOf(canvas, g, seconds);
  const step = calm ? -1 : Math.floor((seconds * 5) % 23); // a short rest at the end
  const key = (x, y, wide, tall, pitch, name) => {
    const down = pitch === step, r = Math.min(wide, 40) * 0.18;
    const box = curve([[x + r, y], [x + wide - r, y], [x + wide, y + r], [x + wide, y + r * 2.5], [x + wide, y + tall - r * 2.5], [x + wide, y + tall - r], [x + wide - r, y + tall], [x + r, y + tall], [x, y + tall - r], [x, y + tall - r * 2.5], [x, y + r * 2.5], [x, y + r]].map(([a, b]) => [a, b + (down ? 3 : 0)]), true);
    crayon.fill(box, down ? COLOUR.horn : LOOK.card, [0, 0]);
    if (!down) { g.globalAlpha = 0.03 + 0.4 * (pitch / 17) ** 1.4; crayon.fill(box, LOOK.ink, [0, 0]); g.globalAlpha = 1; }
    crayon.draw([...box, box[0]], 2.2);
    if (!name) return;
    g.fillStyle = down ? LOOK.onColour : LOOK.ink;
    g.fillText(name, x + wide / 2, y + tall / 2 + 1 + (down ? 3 : 0));
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 15px ${FONT}`;
  if (touch) {
    const wide = Math.min(30, (w - 8) / 18), from = (w - wide * 18) / 2;
    for (let i = 0; i < 18; i++) { const tall = 46 + i * 3; key(from + i * wide + 1.5, h - 32 - tall, wide - 3, tall, i); }
    arrow(crayon, [from + 44, h - 13], [from + wide * 18 - 50, h - 13]);
    g.fillStyle = LOOK.ink;
    g.fillText('low', from + 16, h - 13);
    g.fillText('high', from + wide * 18 - 20, h - 13);
    return;
  }
  const pitch = Math.min(56, (w - 60) / 10.4), size = pitch - 7, from = (w - pitch * 10.35 + 44) / 2;
  const rows = [[1, 'ASDFGHJKL;', 0, 0.35], [0, 'QWERTYUIOP', 8, 0]];
  for (const [row, names, low, shift] of rows) [...names].forEach((n, i) => key(from + (i + shift) * pitch, 6 + row * pitch, size, size, low + i, n));
  const y = pitch * 2 + 18, right = from + pitch * 10.35 - 7;
  arrow(crayon, [from + pitch * 0.35 + 42, y], [right - 48, y]);
  arrow(crayon, [from - 24, pitch * 2 - 6], [from - 24, 14]);
  g.fillStyle = LOOK.ink;
  g.fillText('low', from + pitch * 0.35 + 16, y);
  g.fillText('high', right - 20, y);
}

const PAINTERS = [['[data-band]', stage], ['[data-line]', conversation], ['[data-piece]', piece], ['[data-angel]', portrait], ['[data-keyboard]', keyboard]];

/** Once a frame, while the window is open: `page` is the one that is turned to. */
export function paint(page, seconds, dt) {
  for (const [which, draw] of PAINTERS) for (const canvas of page.querySelectorAll(which)) draw(canvas, seconds, dt);
}
