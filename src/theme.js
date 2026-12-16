// The theme: the melody a tune has of its own, which the band plays at the start and again
// at the end. It is made up for every tune, and like the tunes people remember it is mostly
// one small idea, the motif, said again in a few ways. The motif may come from the visitor.
//
// A theme is cut into units of two bars, as many as the form has. A unit is a list of notes
// { t, dur, step } with `src` when it was made from a note of the visitor's, where `t` is in
// straight beats from its start and `step` counts keys, so that it fits whatever chord it
// falls on. Nothing here knows about sound or time.

import { nearestChordStep, isOdd, noteAt } from './music.js';

// The rhythm of a motif: how its first bar goes, and how its second bar lands.
const RHYTHMS = {
  swing: { first: [[0, 1, 1.5, 2.5], [0.5, 1, 1.5, 3], [0, 1.5, 2], [0, 0.5, 1, 2.5], [1, 1.5, 2, 2.5], [0, 1.5, 2.5, 3.5]], then: [[0], [0.5], [0, 1], [0, 1.5], [-0.5]], longest: 2 },
  ballad: { first: [[0, 1.5, 2], [0, 2, 3], [0, 3], [1, 2, 3], [0, 1, 2]], then: [[0], [0, 1], [0.5]], longest: 3.5 },
  bossa: { first: [[0, 1.5, 3], [0, 1.5, 2.5], [0.5, 1.5, 2.5], [0, 1, 1.5, 3], [1, 1.5, 2.5, 3.5]], then: [[0], [0.5], [0, 1.5], [-0.5]], longest: 2.5 },
  modal: { first: [[0, 1.5], [0, 3, 3.5], [0, 0.5, 1.5], [0, 1.5, 3.5], [2, 2.5, 3]], then: [[0], [0.5], [0, 1.5]], longest: 3 },
  funk: { first: [[0, 0.75, 1.5, 2.5], [0, 0.5, 0.75, 1.5], [0.5, 0.75, 1.5, 2, 3.5], [0, 0.25, 0.75, 1.5, 2.5], [0, 1.5, 1.75, 2.5]], then: [[0], [0.5], [0, 0.75], [0.75, 1.5]], longest: 0.9 },
  waltz: { first: [[0, 1, 2], [0, 2], [0, 1.5, 2], [0, 0.5, 1, 2], [1, 2], [0, 1]], then: [[0], [0, 1], [0.5]], longest: 2.5 },
};
const TURNS = [1, 1, 1, -1, -1, -1, 2, -2, 0]; // from one note to the next, mostly to a neighbour
const LEAPS = [3, 4, -3, 4, 3];
const LEAN = 4; // keys, at most, that the tune goes out of its way for a note of the visitor's

const any = (list, rng) => list[Math.floor(rng() * list.length)];
const mean = (notes) => notes.reduce((s, n) => s + n.step, 0) / notes.length;

/** How many bars of the theme are played at once: not so long that nobody gets a turn. */
export const themeBars = (tune) => (tune.feel === 'ballad' ? 8 : Math.min(16, tune.beats / tune.bar));

/** Each note as long as the rhythm leaves it, up to the longest there is. */
function lengths(notes, size, longest) {
  return notes.map((n, i) => ({ ...n, dur: Math.max(0.15, Math.min(longest, ((notes[i + 1]?.t ?? 2 * size - 0.5) - n.t) * 0.92)) }));
}

/** A line of so many notes from `step`: small moves, one leap at most, and then back towards where it was. */
function contour(count, from, rng) {
  for (let tries = 0; ; tries++) {
    const steps = [from], leap = 1 + Math.floor(rng() * count * 1.4);
    for (let i = 1; i < count; i++) {
      const before = steps[i - 1] - (steps[i - 2] ?? steps[i - 1]);
      let by = i === leap ? any(LEAPS, rng) : any(TURNS, rng);
      if (Math.abs(before) > 2) by = -Math.sign(before);
      if (steps[i - 1] + by > 14 || steps[i - 1] + by < 5) by = -by;
      steps.push(steps[i - 1] + by);
    }
    if (new Set(steps).size >= Math.min(3, count) || tries > 20) return steps;
  }
}

function motif(tune, rng, from = 8 + Math.floor(rng() * 4)) {
  const { first, then } = RHYTHMS[tune.feel];
  const times = [...new Set([...any(first, rng), ...any(then, rng).map((t) => t + tune.bar)])].sort((a, b) => a - b);
  const steps = contour(times.length, from, rng);
  return times.map((t, i) => ({ t, step: steps[i] }));
}

/**
 * What the visitor played, as a motif: their notes, put on the beat or between two, as
 * much as fits in two bars. With fewer than three, the band goes on from there. `pitched`
 * is false at the drums, where only the rhythm is theirs.
 */
export function motifFrom(phrase, tune, rng, pitched = true) {
  const { bar, swing } = tune, grid = tune.feel === 'funk' ? 4 : 2;
  const even = (beat) => { // out of the swing, and on to the grid
    const whole = Math.floor(beat + 1e-6), f = beat - whole;
    const straight = f <= swing ? f / (2 * swing) : 0.5 + (f - swing) / (2 * (1 - swing));
    return Math.round((whole + straight) * grid) / grid;
  };
  let from = Math.floor(even(phrase[0].beat) / bar) * bar;
  // Begun late in the bar, it would be cut off: then it begins on the first beat.
  if (even(phrase.at(-1).beat) - from > 2 * bar - 1) from = Math.floor(even(phrase[0].beat));
  const notes = [];
  for (const n of phrase) {
    const t = even(n.beat) - from;
    if (t <= 2 * bar - 1 && t !== notes.at(-1)?.t && notes.length < 8) notes.push({ t, step: n.step, src: n.n, odd: n.odd });
  }
  const high = 7 * Math.round((mean(notes) - 8.5) / 7);
  for (const n of notes) n.step -= high;
  if (!pitched) contour(notes.length, 8, rng).forEach((step, i) => { notes[i].step = step; });
  if (notes.length < 3) {
    const after = notes.at(-1).t;
    const times = motif(tune, rng).map((n) => n.t).filter((t) => t >= after + 0.5);
    if (notes.length + times.length < 3) times.splice(0, Infinity, after + 1, Math.min(after + 2, 2 * bar - 0.5));
    const steps = contour(times.length + 1, notes.at(-1).step, rng);
    times.forEach((t, i) => notes.push({ t, step: steps[i + 1] }));
  }
  return notes;
}

/** A line somebody played, as a unit of a theme. */
export const unitFrom = (phrase, tune, rng) => lengths(motifFrom(phrase, tune, rng).map(({ t, step }) => ({ t, step })), tune.bar, RHYTHMS[tune.feel].longest);
/** The same for something of the visitor's, where every note still knows which of theirs it was. */
export const unitOf = (phrase, tune, rng) => lengths(motifFrom(phrase, tune, rng, phrase[0].midi !== null), tune.bar, RHYTHMS[tune.feel].longest);

// How eight bars are made of units: the motif, moved, something different, and an end.
const EIGHT = [['motif', 'moved', 'motif', 'end'], ['motif', 'motif', 'moved', 'end'], ['motif', 'moved', 'other', 'end'], ['motif', 'other', 'motif', 'end']];

/** The whole theme of a tune. `seed` is a motif to make it from. */
export function compose(tune, rng, seed = null) {
  const size = tune.bar, { longest } = RHYTHMS[tune.feel];
  /** Made up until it has some shape, on the chords it is first heard on. */
  const shaped = (from, at) => {
    for (let tries = 0; ; tries++) {
      const m = lengths(motif(tune, rng, from), size, longest), heard = fit(m, (t) => tune.at(at + t).chord).map((n) => n.midi);
      const still = heard.filter((x, i) => x === heard[i - 1]).length;
      if (tries > 30 || (still < 2 && new Set(heard).size >= Math.min(3, heard.length))) return m;
    }
  };
  const idea = seed ? lengths(seed, size, longest) : shaped(undefined, 0);
  const second = shaped(Math.min(12, Math.round(mean(idea)) + 2), (tune.rows[0].bars * size) % tune.beats);
  const by = any([1, -1, 2, -2, 1], rng);
  const shift = (notes, d) => notes.map((n) => ({ ...n, step: n.step + d }));
  /** The first bar of a motif, and then a long note: at home on the root, or left open on the fifth. */
  const end = (notes, home) => {
    const start = notes.filter((n) => n.t <= size - 0.5);
    return lengths([...start, { t: size, step: start.at(-1)?.step ?? notes[0].step, land: home ? 0 : 4 }], size, Math.max(longest, 1.8));
  };
  const parts = {
    motif: (m) => m,
    moved: (m) => shift(m, by),
    other: (m) => (m === idea ? second : idea),
    end,
  };
  // With something of theirs, say it twice, so that they know it again.
  const plan = seed ? EIGHT[1] : any(EIGHT, rng);
  const letters = tune.rows.map((r) => r.letter);
  const units = tune.rows.flatMap(({ letter, bars }, i) => {
    if (bars === 4) { // a blues: say it, say it again, and answer it
      const tail = idea.slice(-2);
      return letter === letters.at(-1) ? [second, end(idea, true)] : [idea, idea.length > 3 && tail[0].t >= size / 2 ? shift(tail, -1) : []];
    }
    const last = i === letters.length - 1 || letters[i + 1] !== letter;
    // The middle of A A B A is something else. Where there are only two halves, or only
    // another chord to go to, the same idea goes there too.
    const other = (letter === 'B' && letters.length > 2 && tune.feel !== 'modal');
    const mine = other ? second : idea;
    const how = letter === 'C' ? ['moved', 'other', 'motif', 'end'] : plan;
    return Array.from({ length: bars / 2 }, (_, k) => parts[how[k % 4]](mine, last && !other));
  });
  return { units, seeded: !!seed };
}

/**
 * The same two bars, begun nearer to a note of the visitor's: the first few lean towards it,
 * each less than the one before, and then it is the tune again. The rhythm stays.
 */
export function leanTo(unit, { step, n }, bar) {
  const by = Math.max(-LEAN, Math.min(LEAN, Math.round((step - unit[0].step) * 0.75)));
  const many = Math.min(3, Math.max(1, unit.filter((x) => x.t < bar).length), Math.ceil(unit.length * 0.6));
  const steps = unit.map((x, i) => x.step + (i < many ? Math.round(by * (1 - i / 3)) : 0));
  // Where the line moved it goes on moving.
  for (let i = many - 1; i >= 0; i--) {
    if (i + 1 < unit.length && steps[i] === steps[i + 1] && unit[i].step !== unit[i + 1].step) steps[i] += i ? Math.sign(unit[i].step - unit[i + 1].step) : Math.sign(by);
  }
  return unit.map((x, i) => ({ ...x, step: Math.max(0, Math.min(17, steps[i])), src: i < many ? n : undefined }));
}

/** The notes of a unit, for the chords they fall on: { t, dur, midi, src }. `chordAt` takes beats from its start. */
export function fit(unit, chordAt) {
  let before = null; // the one before: { step, at }, as it was written and as it came out
  return unit.map((n, i) => {
    const ch = chordAt(n.t);
    let step = n.step;
    if (n.land !== undefined) step = landing(ch, step, n.land);
    else if (isOdd(ch, noteAt(ch, step)) ? n.dur > 0.7 : n.src === undefined && (n.dur > 1.5 || i === unit.length - 1)) {
      // A long note has to sit well, and so has the last. Theirs stay, if they can.
      step = nearestChordStep(ch, step);
      // But where the line moves it goes on moving.
      if (before && step === before.at && n.step !== before.step) step = nearestChordStep(ch, step + 2 * Math.sign(n.step - before.step));
    }
    step = Math.max(0, Math.min(17, step));
    before = { step: n.step, at: step };
    return { t: n.t, dur: n.dur, src: n.src, midi: noteAt(ch, step) + (n.odd && n.dur <= 0.7 ? 1 : 0) };
  });
}

/** The nearest key to this one with that degree of the chord: 0 is its root, 4 its fifth. */
function landing(ch, step, degree) {
  const root = Array.from({ length: 7 }, (_, s) => s).find((s) => ((noteAt(ch, s) - ch.root) % 12 + 12) % 12 === 0);
  const at = (root + degree) % 7;
  return at + 7 * Math.max(0, Math.min(1, Math.round((step - at) / 7)));
}
