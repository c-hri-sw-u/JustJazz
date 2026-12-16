// What somebody in the band plays when they solo. A solo is not a row of separate lines:
// one small idea is said, then said again another way, and then left for a new one; and
// the whole of it climbs, gets busier and louder, and comes down before the next player.
// Lines come in pairs, a question and its answer: the first may hang in the air, but the
// second comes to rest, and so does the last one of a turn. Without that a melody sounds
// as if somebody had been cut off.
//
// A line is a list of notes { t, dur, step, even }: `t` in straight beats from its start,
// `step` in keys, so that it fits any chord, and `src` when it was a note of the visitor's.
// An `even` note is not swung: a triplet is even already. Nothing here knows about sound or the clock.

import { nearestChordStep, isOdd, noteAt } from './music.js';

const T = 1 / 3;
// What can happen in one beat, [where the notes are, its weight when calm, and when hot].
const CELLS = {
  swing: [[[], 0.8, 0.15], [[0], 1.2, 0.5], [[0, 0.5], 1.2, 2.6], [[0.5], 0.7, 0.5], [[0, T, 2 * T], 0.08, 0.4]],
  modal: [[[], 1.3, 0.25], [[0], 1.2, 0.6], [[0, 0.5], 0.8, 2.4], [[0.5], 0.7, 0.6], [[0, T, 2 * T], 0.05, 0.4]],
  ballad: [[[], 1.5, 0.6], [[0], 1.3, 0.9], [[0, 0.5], 0.8, 1.6], [[0.5], 0.5, 0.4], [[0, T, 2 * T], 0.25, 0.8]],
  bossa: [[[], 1.3, 0.1], [[0], 1.1, 0.5], [[0, 0.5], 0.8, 2.6], [[0.5], 1.1, 0.8]],
  funk: [[[], 1, 0.3], [[0], 0.7, 0.3], [[0, 0.5], 0.8, 0.8], [[0, 0.75], 0.5, 0.7], [[0.5, 0.75], 0.5, 0.9], [[0.25, 0.5], 0.4, 0.7], [[0, 0.25, 0.5], 0.15, 0.8], [[0, 0.5, 0.75], 0.15, 0.9]],
  waltz: [[[], 0.9, 0.2], [[0], 1.4, 0.8], [[0, 0.5], 1, 2.2], [[0.5], 0.5, 0.4], [[0, T, 2 * T], 0.08, 0.35]],
};
const STARTS = [[0, 1], [0.5, 1.2], [1, 0.9], [1.5, 0.8], [2, 0.4]]; // how far into the bar a line begins
// The singing kinds of tune never get as busy as the others.
const MELLOW = { bossa: 0.6, ballad: 0.7, modal: 0.75, blues: 0.65 };
const LONGEST = { ballad: 3, modal: 2.5, funk: 1 }; // beats; elsewhere 1.8

const LOW = 2, HIGH = 16; // the keys a solo keeps to
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mean = (notes) => notes.reduce((s, n) => s + n.step, 0) / notes.length;
const any = (list, rng) => list[Math.floor(rng() * list.length)];
function draw(weighted, rng) {
  let r = rng() * weighted.reduce((s, [, w]) => s + w, 0);
  for (const [x, w] of weighted) if ((r -= w) < 0) return x;
  return weighted.at(-1)[0];
}

/**
 * How hot a solo is, 0 to 1: how lively the band is, and how far into their turn the player
 * is (`done`, 0 to 1). It climbs for three quarters of it, and then comes down.
 */
export function heatAt(lively, done, id) {
  const arc = done < 0.75 ? done / 0.75 : 1 - (done - 0.75) * 2;
  return clamp(0.55 * lively + 0.75 * arc - 0.2, 0, 1) * (MELLOW[id] ?? 1);
}
/** The key a solo moves around: higher as it gets hotter. */
const middle = (heat) => 6.5 + 5 * heat;

function rhythm(feel, heat, room, rng) {
  const cells = CELLS[feel].map(([at, calm, hot]) => [at, calm + (hot - calm) * heat]);
  for (let tries = 0; ; tries++) {
    const from = Math.min(draw(STARTS, rng), Math.max(0, room - 3));
    const until = Math.min(room - 1, from + 2 + rng() * 2 + heat * (1 + rng() * 5));
    const times = [from];
    let empty = false;
    for (let b = Math.floor(from); b < until; b++) {
      const cell = draw(empty ? cells.filter(([at]) => at.length) : cells, rng);
      empty = !cell.length;
      for (const f of cell) if (b + f > from + 0.2 && b + f <= until) times.push(b + f);
    }
    if (times.length >= 3 || tries > 20) return times;
  }
}

/** Keys for so many notes: the line has somewhere to go, and after a leap it turns back. */
function contour(count, from, goal, rng) {
  const steps = [from];
  let leaps = 0, dir = Math.sign(goal - from) || (rng() < 0.5 ? 1 : -1);
  while (steps.length < count) {
    const now = steps.at(-1), left = count - steps.length;
    const leapt = steps.length > 1 && Math.abs(now - steps.at(-2)) > 2;
    if (leapt) dir = -Math.sign(now - steps.at(-2));
    else if (Math.abs(goal - now) > left * 1.3) dir = Math.sign(goal - now);
    else if (rng() < 0.28) dir = -dir;
    const by = leapt ? 1 : draw(leaps ? [[1, 7], [2, 2]] : [[1, 7], [2, 2], [3, 0.3], [4, 0.3]], rng); // one leap is enough
    if (by > 2) leaps++;
    if (now + dir * by > HIGH || now + dir * by < LOW) dir = -dir;
    steps.push(now + dir * by);
  }
  return steps;
}

/** How long each note lasts: until the next, some of them cut short. */
function lengths(line, feel, rng) {
  const longest = LONGEST[feel] ?? 1.8;
  return line.map((n, i) => {
    const gap = i < line.length - 1 ? line[i + 1].t - n.t : longest;
    return { ...n, dur: Math.min(longest, gap * (gap >= 0.9 && rng() < 0.3 ? 0.5 : 0.95)) };
  });
}
const even = (t) => Math.abs((t * 4) % 1) > 0.01 && Math.abs((t * 4) % 1) < 0.99;

/** A new idea. `room` is how many beats there are, and `from` the key they were last on. */
export function invent({ feel, heat, room, from, rng }) {
  const times = rhythm(feel, heat, room, rng);
  const start = clamp(Math.round(from + (middle(heat) - from) * 0.6 + (rng() - 0.5) * 4), LOW, HIGH);
  const goal = clamp(Math.round(middle(heat) + (rng() - 0.5) * 9), LOW, HIGH);
  const steps = contour(times.length, start, goal, rng);
  return lengths(times.map((t, i) => ({ t, step: steps[i], even: even(t) })), feel, rng);
}

/** A melody everybody knows, as a player says it who makes it their own: some of it comes early, before the beat. */
export function quote(notes, { feel, heat, room, rng }) {
  const line = notes.filter((n) => n.t <= room - 1).map(({ t, step }) => ({ t, step, even: even(t) }));
  return lengths(line.map((n, i) => {
    const early = i && n.t % 1 === 0 && n.t - line[i - 1].t >= 1 && rng() < 0.25 + 0.3 * heat;
    return early ? { ...n, t: n.t - 0.5 } : n;
  }), feel, rng);
}

/** The part of a line that people remember: its beginning, as far as a breath or six notes. */
function kernel(line) {
  const cut = line.findIndex((n, i) => i >= 2 && i < line.length - 1 && line[i + 1].t - n.t >= 1.4);
  return line.slice(0, Math.min(6, cut < 0 ? line.length : cut + 1));
}

/** With more notes, as a player does who says it again and warms to it. */
function filled(line, heat, rng) {
  return line.flatMap((n, i) => {
    const next = line[i + 1];
    if (!next || next.t - n.t < 0.9 || next.t - n.t > 1.6 || rng() > heat * 0.8) return [n];
    return [n, { t: next.t - 0.5, step: next.step + (next.step > n.step ? -1 : 1), even: false }];
  });
}

export const WAYS = ['moved', 'ending', 'turned', 'later', 'twice'];

/** The same idea another way, so that one still hears where it came from. */
export function develop(idea, way, { feel, heat, room, rng }) {
  const toward = middle(heat) - mean(idea);
  const by = Math.abs(toward) > 1.5 ? Math.sign(toward) * any([1, 2, 2], rng) : any([-2, -1, 1, 2], rng);
  const moved = (notes, d, later = 0) => notes.map((n) => ({ ...n, t: n.t + later, step: n.step + d }));
  const head = kernel(idea), first = head[0].t;
  let line;
  if (way === 'ending') { // it begins the same, and goes on differently
    const at = head.at(-1).t, tail = invent({ feel, heat, room: Math.max(3, room - at - 0.5), from: head.at(-1).step, rng });
    const shift = Math.ceil(at + 0.5) - Math.floor(tail[0].t);
    line = [...head, ...moved(tail, 0, shift)];
  } else if (way === 'turned') { // what went up comes down
    line = idea.map((n) => ({ ...n, step: 2 * idea[0].step - n.step }));
  } else if (way === 'later') { // pushed over the beat
    line = moved(idea, by, idea[0].t >= 1 ? -1 : 1);
  } else if (way === 'twice') { // only the beginning, and at once again from another note
    const every = Math.ceil(head.at(-1).t - first + 1);
    line = [...head, ...moved(head, by, every), ...(heat > 0.5 ? moved(head, 2 * by, 2 * every) : [])];
  } else line = moved(idea, by);
  line = filled(line, heat, rng).filter((n) => n.t >= 0 && n.t <= room - 1);
  if (line.length < 3) line = moved(idea, by).filter((n) => n.t <= room - 1);
  // Moved as a whole, so that its shape stays.
  const high = Math.max(...line.map((n) => n.step)) - HIGH, low = LOW - Math.min(...line.map((n) => n.step));
  const back = high > 0 ? -high : low > 0 ? low : 0;
  return lengths(line.map((n) => ({ ...n, step: clamp(n.step + back, LOW, HIGH) })), feel, rng);
}

/**
 * The line, brought to rest: on a beat, the first of a bar if it can be, where the chord is
 * not pulling anywhere; on the root or the third, held, and reached by a step.
 */
export function close(line, { chordAt, room, bar, home, feel }) {
  const end = line.at(-1).t;
  let best = null;
  for (let t = Math.max(Math.ceil(line[1].t + 0.5), Math.ceil(end) - 3); t <= Math.min(room - 1, end + 3); t++) {
    const ch = chordAt(t), pulls = ch.quality === 'm7b5' || (ch.quality.startsWith('7') && ch.root !== home);
    const score = (t % bar === 0 ? 3 : bar === 4 && t % 4 === 2 ? 1 : 0) - (pulls ? 4 : 0) + (ch.root === home ? 1.5 : 0) - Math.abs(t - end) * 0.7;
    if (!best || score > best.score) best = { score, t, ch };
  }
  if (!best) return line;
  const { t, ch } = best, notes = line.filter((n) => n.t <= t - 0.45).map((n) => ({ ...n }));
  const from = notes.at(-1).step, rests = [];
  for (let s = LOW; s <= HIGH; s++) if ([0, 3, 4].includes((noteAt(ch, s) - ch.root + 120) % 12)) rests.push(s);
  const step = rests.reduce((a, s) => (Math.abs(s - from) < Math.abs(a - from) || (Math.abs(s - from) === Math.abs(a - from) && s < a) ? s : a));
  const side = from > step ? 1 : from < step ? -1 : 1;
  const gap = t - notes.at(-1).t;
  if (gap > 1.6) notes.push({ t: t - 1, step: step + 2 * side, even: false });
  if (gap > 1.1) notes.push({ t: t - 0.5, step: step + side, even: false });
  else if (notes.length > 2) notes.at(-1).step = step + side;
  const held = Math.min(room - t, feel === 'funk' ? 1.2 : feel === 'ballad' ? 3 : 2.2);
  return [...notes, { t, step, even: false, land: true }].map((n, i, all) => ({ ...n, dur: n.land ? held : Math.min(n.dur ?? 9, (all[i + 1].t - n.t) * 0.95) }));
}

/** The nearest key that belongs to the chord, and that there is. */
const settle = (ch, step) => nearestChordStep(ch, clamp(step, 2, 15));

/**
 * The notes of a line on the chords they fall on: { t, dur, even, midi, vel }. What falls on a
 * beat belongs to the chord. A short note before one may come from a semitone beside it,
 * from outside the scale: that is much of what makes it sound like jazz.
 */
export function voice(line, chordAt, { heat, rng }) {
  let before = null;
  const notes = line.map((n, i) => {
    const ch = chordAt(n.t), last = i === line.length - 1;
    let step = n.step;
    const rests = !n.land && (last || n.dur > 0.7 || (n.t % 1 === 0 && n.dur > 0.4));
    if (rests) {
      step = settle(ch, step);
      const dir = i ? Math.sign(n.step - line[i - 1].step) : 0;
      // Where the line moves, it goes on moving.
      if (before !== null && dir && noteAt(ch, step) === before) step = settle(ch, step + 2 * dir);
    }
    const midi = noteAt(ch, clamp(step, 0, 17)) + (n.odd && !rests && !n.land ? 1 : 0);
    before = midi;
    return { t: n.t, dur: n.dur, even: n.even, src: n.src, step, midi, ch };
  });
  const top = Math.max(...notes.map((n) => n.midi));
  // From the end, because each leads to the one after it.
  for (let i = notes.length - 2; i >= 0; i--) {
    const n = notes[i], next = notes[i + 1], last = notes[i - 1];
    if (i && next && n.t % 1 && n.dur < 0.6 && next.t - n.t < 0.6 && !isOdd(next.ch, next.midi) && next.midi !== n.midi
      && Math.abs(next.midi - n.midi) <= 3 && rng() < 0.2 + 0.3 * heat) {
      const beside = next.midi - Math.sign(next.midi - n.midi);
      if (beside !== last.midi) n.midi = beside;
    }
    if (isOdd(n.ch, n.midi) && (n.dur > 0.7 || Math.abs(next.midi - n.midi) > 2)) n.midi = noteAt(n.ch, settle(n.ch, n.step)); // it leads nowhere
  }
  return notes.map((n, i) => {
    const next = notes[i + 1];
    // Off the beat a little stronger, the highest note strongest, and some hardly there.
    let vel = 0.52 + 0.2 * heat + (n.t % 1 ? 0.07 : 0) + (n.midi === top ? 0.08 : 0) + (rng() - 0.5) * 0.1;
    if (i && next && n.dur < 0.6 && n.midi !== top && rng() < 0.12) vel -= 0.2;
    return { t: n.t, dur: n.dur, even: n.even, src: n.src, midi: n.midi, vel: clamp(vel, 0.3, 0.92) };
  });
}
