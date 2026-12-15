// Harmony, with no sound and no clock: chords, the notes that fit them, and
// what a chord can turn into so that an odd note sounds meant.

const PC = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const NAMES = Object.keys(PC);

// Each scale has seven notes, so a key keeps about the same height on every chord.
// Degrees 0, 2, 4 and 6 are the chord tones.
const QUALITIES = {
  maj7: { scale: [0, 2, 4, 5, 7, 9, 11], avoid: [5], voicings: [[4, 7, 11, 14], [11, 14, 16, 19]] },
  m7: { scale: [0, 2, 3, 5, 7, 9, 10], avoid: [], voicings: [[3, 7, 10, 14], [10, 14, 15, 19]] },
  7: { scale: [0, 2, 4, 5, 7, 9, 10], avoid: [5], voicings: [[4, 9, 10, 14], [10, 14, 16, 21]] },
  m7b5: { scale: [0, 1, 3, 5, 6, 8, 10], avoid: [1], voicings: [[3, 6, 10, 12], [6, 10, 12, 15]] },
  '7b9': { scale: [0, 1, 4, 5, 7, 8, 10], avoid: [5], voicings: [[4, 8, 10, 13], [10, 13, 16, 20]] },
};

// Where a held note sounds good above a root, best first by weight.
const COLOURS = {
  maj7: { 2: 3, 4: 3, 6: 2, 7: 2, 9: 3, 11: 3 },
  m7: { 2: 3, 3: 3, 5: 2, 7: 2, 10: 3 },
  7: { 2: 3, 4: 3, 6: 3, 8: 1, 9: 3, 10: 3 },
};

export const LOWEST = 53; // F3: the bottom key
export const KEY_STEPS = 18;

const mod12 = (n) => ((n % 12) + 12) % 12;

export function chord(symbol) {
  const m = /^([A-G]b?)(maj7|m7b5|m7|7b9|7)$/.exec(symbol);
  if (!m || !(m[1] in PC)) throw new Error(`Unknown chord: ${symbol}`);
  return { symbol, root: PC[m[1]], quality: m[2] };
}

/** The same chord, so many semitones up. */
export function transpose(ch, by) {
  const root = mod12(ch.root + by);
  return { symbol: NAMES[root] + ch.quality, root, quality: ch.quality };
}

/** The n-th playable note, counted up from the bottom key, on this chord. */
export function noteAt(ch, step) {
  const pcs = QUALITIES[ch.quality].scale.map((i) => mod12(ch.root + i));
  const notes = [];
  for (let m = LOWEST; notes.length < 7; m++) if (pcs.includes(mod12(m))) notes.push(m);
  const s = Math.round(step);
  const oct = Math.floor(s / 7);
  return notes[s - oct * 7] + oct * 12;
}

/** The key that plays this note on this chord, or the nearest one; null when it is off the keyboard. */
export function stepOf(ch, midi) {
  let best = 0;
  for (let s = 1; s < KEY_STEPS; s++) {
    if (Math.abs(noteAt(ch, s) - midi) < Math.abs(noteAt(ch, best) - midi)) best = s;
  }
  return Math.abs(noteAt(ch, best) - midi) <= 1 ? best : null;
}

/** The note's name as this chord spells it: the same key is F♯ on D7 and G♭ on A♭7. */
export function noteName(ch, midi) {
  const pc = mod12(midi);
  const degree = QUALITIES[ch.quality].scale.indexOf(mod12(midi - ch.root));
  const plain = NAMES[pc].replace('b', '♭');
  if (degree < 0) return plain;
  const letter = 'CDEFGAB'[('CDEFGAB'.indexOf(ch.symbol[0]) + degree) % 7];
  const shift = mod12(pc - PC[letter] + 6) - 6;
  return Math.abs(shift) > 1 ? plain : letter + ['♭', '', '♯'][shift + 1];
}

export function isChordTone(ch, midi) {
  const i = QUALITIES[ch.quality].scale.indexOf(mod12(midi - ch.root));
  return i >= 0 && i % 2 === 0;
}

/** Would this note rub if it were held over the chord? */
export function isOdd(ch, midi) {
  const i = mod12(midi - ch.root);
  const q = QUALITIES[ch.quality];
  return !q.scale.includes(i) || q.avoid.includes(i);
}

export function nearestChordStep(ch, step) {
  for (const d of [0, -1, 1, -2, 2]) if (isChordTone(ch, noteAt(ch, step + d))) return step + d;
  return step;
}

/** The chord that makes a held odd note sound meant, staying close to the one it replaces. */
export function reharmonise(from, midi) {
  const tones = (c) => [0, 2, 4, 6].map((d) => mod12(c.root + QUALITIES[c.quality].scale[d]));
  const old = tones(from);
  let best = null;
  for (let root = 0; root < 12; root++) {
    for (const quality of Object.keys(COLOURS)) {
      const c = { symbol: NAMES[root] + quality, root, quality };
      if (c.symbol === from.symbol) continue;
      const colour = COLOURS[quality][mod12(midi - root)];
      if (!colour || isOdd(c, midi) && mod12(midi - root) !== 6 && mod12(midi - root) !== 8) continue;
      const shared = tones(c).filter((t) => old.includes(t)).length;
      const move = mod12(root - from.root);
      const near = move === 0 ? 2 : move === 6 && quality === '7' ? 2 : move === 5 || move === 7 ? 1 : 0;
      const score = colour + shared * 1.5 + near;
      if (!best || score > best.score) best = { score, c };
    }
  }
  return best.c;
}

/** A chord without its root (the bass has that), as near as possible to the last one played. */
export function voicing(ch, previous, ceiling = 74) {
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  const goal = previous ? mean(previous) : 59;
  let best = null;
  for (const shape of QUALITIES[ch.quality].voicings) {
    for (const base of [36, 48, 60]) {
      const v = shape.map((i) => base + ch.root + i);
      if (v[0] < 48 || v[3] > ceiling) continue;
      const d = Math.abs(mean(v) - goal);
      if (!best || d < best.d) best = { d, v };
    }
  }
  return best ? best.v : voicing(ch, previous, 80);
}
