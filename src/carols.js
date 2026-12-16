// Christmas: old carols for the band to play, and to make its solos from. All of these
// melodies are in the public domain, the youngest from 1857. The chords are our own.
//
// A melody is written in C major or A minor, a bar between two |. Each note is a letter,
// from the C in the middle: `G` is below `c`, and `c'` above it; ^ is a sharp and _ a flat,
// z is silence, and the number is how many beats it lasts. A carol is as long as the part
// of the form it is played over, or half as long, and then it is played twice.

import { chord, stepOf, transpose } from './music.js';
import { reader } from './tune.js';
import { themeBars } from './theme.js';

const JINGLE = 'e1 e1 e2 | e1 e1 e2 | e1 g1 c1.5 d.5 | e4';

export const CAROLS = {
  jingle: {
    name: 'Jingle Bells', // James Lord Pierpont, 1857
    tune: `${JINGLE} | f1 f1 f1.5 f.5 | f1 e1 e1 e.5 e.5 | e1 d1 d1 e1 | d2 g2 | ${JINGLE} | f1 f1 f1.5 f.5 | f1 e1 e1 e.5 e.5 | g1 g1 f1 d1 | c4`,
    chords: 'Cmaj7 | Cmaj7 | Cmaj7 | C7 | Fmaj7 | Cmaj7 | D7 | Dm7 G7 | Cmaj7 | Cmaj7 | Cmaj7 | C7 | Fmaj7 | Cmaj7 | G7 | Cmaj7',
  },
  // The same over a blues: the second line is the first again, a little blue.
  jingleBlues: {
    name: 'Jingle Bells',
    tune: `${JINGLE} | _e1 _e1 _e2 | _e1 _e1 _e2 | e1 g1 c1.5 d.5 | e4 | f1 f1 f1.5 f.5 | f1 e1 e1 e.5 e.5 | g1 g1 f1 d1 | c4`,
    chords: 'C7 | C7 | C7 | C7 | F7 | F7 | C7 | A7b9 | Dm7 | G7 | G7 | C7',
  },
  wenceslas: {
    name: 'Good King Wenceslas', // a spring song, printed in Finland in 1582
    tune: 'c1 c1 c1 d1 | c1 c1 G2 | A1 G1 A1 _B1 | c2 c2 | c1 c1 c1 d1 | c1 c1 G2 | A1 G1 A1 _B1 | c2 c2 | g1 f1 e1 d1 | e1 d1 c2 | A1 G1 A1 B1 | c4',
    chords: 'C7 | C7 | F7 | C7 | F7 | F7 | C7 | C7 | Dm7 | C7 | G7 | C7',
  },
  deck: {
    name: 'Deck the Halls', // Welsh, 18th century
    tune: 'g1.5 f.5 e1 d1 | c1 d1 e1 c1 | d.5 e.5 f.5 d.5 e1.5 d.5 | c1 B1 c2 | g1.5 f.5 e1 d1 | c1 d1 e1 c1 | d.5 e.5 f.5 d.5 e1.5 d.5 | c1 B1 c2 | '
      + "d1.5 e.5 f1 d1 | e1.5 f.5 g1 d1 | e.5 ^f.5 g1 a.5 b.5 c'1 | b1 a1 g2 | g1.5 f.5 e1 d1 | c1 d1 e1 c1 | a.5 a.5 a.5 a.5 g1.5 f.5 | e1 d1 c2",
    chords: 'Cmaj7 | Am7 | Dm7 Cmaj7 | G7 Cmaj7 | Cmaj7 | Am7 | Dm7 Cmaj7 | G7 Cmaj7 | G7 | Cmaj7 | Em7 D7 | Gmaj7 | Cmaj7 | Am7 | Fmaj7 Cmaj7 | G7 Cmaj7',
  },
  hark: {
    name: 'Hark! The Herald Angels Sing', // Felix Mendelssohn, 1840
    tune: 'G1 c1 c1.5 B.5 | c1 e1 e1 d1 | g1 g1 g1.5 f.5 | e1 d1 e2 | G1 c1 c1.5 B.5 | c1 e1 e1 d1 | g1 d1 d1.5 c.5 | B1 A1 G2',
    chords: 'Cmaj7 | Am7 G7 | Cmaj7 | G7 Cmaj7 | Cmaj7 | Am7 D7 | Gmaj7 D7 | D7 Gmaj7',
  },
  silent: {
    name: 'Silent Night', // Franz Xaver Gruber, 1818
    tune: "g1.5 a.5 g1 | e3 | g1.5 a.5 g1 | e3 | d'2 d'1 | b3 | c'2 c'1 | g3 | a2 a1 | c'1.5 b.5 a1 | g1.5 a.5 g1 | e3 | a2 a1 | c'1.5 b.5 a1 | g1.5 a.5 g1 | e3",
    chords: 'Cmaj7 | Am7 | Em7 | A7b9 | Dm7 | G7 | Cmaj7 | C7 | Fmaj7 | Fmaj7 | Cmaj7 | A7b9 | Fmaj7 | Fmaj7 | Cmaj7 | Am7',
  },
  // In four, with room in it.
  silentSlow: {
    name: 'Silent Night',
    tune: "g1.5 a.5 g2 | e4 | g1.5 a.5 g2 | e4 | d'3 d'1 | b4 | c'3 c'1 | g4",
    chords: 'Cmaj7 | Am7 | Em7 | A7b9 | Dm7 | G7 | Cmaj7 | Gm7 C7',
  },
  faithful: {
    name: 'O Come, All Ye Faithful', // John Francis Wade, about 1743
    tune: 'c2 G1 c1 | d2 G2 | e1 d1 e1 f1 | e2 d1 c1 | c2 B1 A1 | B1 c1 d1 e1 | B2 A1.5 G.5 | G4',
    chords: 'Cmaj7 | G7 | Cmaj7 | Cmaj7 G7 | Am7 D7 | Gmaj7 | Gmaj7 D7 | Gmaj7 G7',
  },
  wish: {
    name: 'We Wish You a Merry Christmas', // English, old
    tune: 'c1 c.5 d.5 c.5 B.5 | A1 A1 A1 | d1 d.5 e.5 d.5 c.5 | B1 G1 G1 | e1 e.5 f.5 e.5 d.5 | c1 A1 G.5 G.5 | A1 d1 B1 | c2 G1 | '
      + 'c1 c1 c1 | B2 B1 | c1 B1 A1 | G2 d1 | e1 d1 c1 | g1 G1 G.5 G.5 | A1 d1 B1 | c3',
    chords: 'Cmaj7 | Fmaj7 | D7 | G7 | E7b9 | Am7 | G7 | Cmaj7 | Cmaj7 | Em7 | Am7 | G7 | Cmaj7 | Em7 | G7 | Cmaj7',
  },
  tannenbaum: {
    name: 'O Christmas Tree', // German, 16th century
    tune: 'c.5 c.5 c1 d1 | e.5 e.5 e1.5 e.5 | d.5 e.5 f1 B1 | d1 c1 G1 | c.5 c.5 c1 d1 | e.5 e.5 e1.5 e.5 | d.5 e.5 f1 B1 | d1 c1 z.5 g.5 | '
      + 'g.5 e.5 a1.5 g.5 | g.5 f.5 f1.5 f.5 | f.5 d.5 g1.5 f.5 | f.5 e.5 e1 G1 | c.5 c.5 c1 d1 | e.5 e.5 e1.5 e.5 | d.5 e.5 f1 B1 | d1 c2',
    chords: 'Cmaj7 | Am7 | G7 | Cmaj7 | Cmaj7 | Am7 | G7 | Cmaj7 | Cmaj7 | Dm7 | G7 | Cmaj7 | Cmaj7 | Am7 | G7 | Cmaj7',
  },
  kings: {
    name: 'We Three Kings', minor: true, // John Henry Hopkins Jr., 1857
    tune: 'e2 d1 | c2 A1 | B1 c1 B1 | A3 | e2 d1 | c2 A1 | B1 c1 B1 | A3 | c2 c1 | d2 d1 | e2 e1 | g1 f1 e1 | d1 e1 d1 | c2 B1 | A3 | z3',
    chords: 'Am7 | Am7 | E7b9 | Am7 | Am7 | Am7 | E7b9 | Am7 | Cmaj7 | G7 | Cmaj7 | Am7 | Dm7 | E7b9 | Am7 | Am7',
  },
  greensleeves: {
    name: 'What Child Is This?', minor: true, // Greensleeves, English, 16th century
    tune: 'c2 d1 | e1.5 ^f.5 e1 | d2 B1 | G1.5 A.5 B1 | c2 A1 | A1.5 ^G.5 A1 | B2 ^G1 | E2 A1 | c2 d1 | e1.5 ^f.5 e1 | d2 B1 | G1.5 A.5 B1 | c1.5 B.5 A1 | ^G1.5 ^F.5 ^G1 | A3 | z3',
    chords: 'Am7 | Am7 | G7 | G7 | Fmaj7 | Fmaj7 | E7b9 | E7b9 | Am7 | Am7 | G7 | G7 | Am7 | E7b9 | Am7 | Am7',
  },
  merry: {
    name: 'God Rest Ye Merry, Gentlemen', minor: true, // English, 16th century
    tune: 'A1 e1 e1 d1 | c1 B1 A1 G1 | A1 B1 c1 d1 | e3 A1 | A1 e1 e1 d1 | c1 B1 A1 G1 | A1 B1 c1 d1 | e3 e1 | '
      + 'f1 d1 e1 f1 | g1 a1 e1 d1 | c1 A1 B1 c1 | d2 c1 d1 | e1 f1 g1 a1 | e1 d1 c1 B1 | A4 | z4',
    chords: 'Am7 | Am7 G7 | Fmaj7 | E7b9 | Am7 | Am7 G7 | Fmaj7 | E7b9 | Dm7 | Cmaj7 | Am7 | Bm7b5 E7b9 | Am7 | Bm7b5 E7b9 | Am7 | Am7',
  },
  emmanuel: {
    name: 'O Come, O Come, Emmanuel', minor: true, // French, 15th century
    tune: 'c1 e1 e1 e1 | d1 f1 e1 d1 | c4 | z3 d1 | e1 c1 A1 c1 | d1 B1 A1 G1 | A4 | z3 d1 | d1 A1 A1 B1 | c2 B1 A1 | G4 | z3 c1 | d1 e1 e1 e1 | d1 f1 e1 d1 | c4 | z4',
    chords: 'Am7 | Dm7 | Am7 | Am7 | Am7 | Em7 | Am7 | Am7 | Dm7 | Am7 | Em7 | Em7 | Am7 | Dm7 | Am7 | Am7',
  },
};

/** Which of them suit a kind of tune. */
export const FOR = {
  rhythm: ['jingle', 'deck', 'hark'],
  blues: ['jingleBlues', 'wenceslas'],
  ballad: ['silentSlow', 'faithful'],
  bossa: ['merry', 'emmanuel'],
  modal: ['emmanuel', 'merry'],
  funk: ['merry', 'deck', 'jingle'],
  waltz: ['silent', 'wish', 'tannenbaum', 'kings', 'greensleeves'],
};

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mod12 = (n) => ((n % 12) + 12) % 12;

/** The notes of a melody as { t, dur, midi }, and how many beats each bar has. */
export function read(text) {
  const notes = [], bars = [];
  let t = 0;
  for (const bar of text.split('|')) {
    const from = t;
    for (const word of bar.trim().split(/\s+/)) {
      const [, sign, letter, up, beats] = /^([\^_]?)([A-Ga-gz])('?)([\d.]+)$/.exec(word);
      if (letter !== 'z') {
        const octave = letter < 'a' ? 48 : up ? 72 : 60; // a capital is below middle C
        notes.push({ t, dur: +beats, midi: octave + LETTER[letter.toUpperCase()] + ({ '^': 1, _: -1 }[sign] ?? 0) });
      }
      t += +beats;
    }
    bars.push(t - from);
  }
  return { notes, bars };
}

/**
 * A carol as the theme of this tune, in its key, or in the minor or major that shares its
 * notes. Its units have the melody as it is written, in `midi`, and `step` for when it is
 * played on other chords. `at` gives the chords that belong to it, counted from its start.
 */
export function carol(id, tune) {
  const { name, minor = false, tune: text, chords } = CAROLS[id];
  const home = tune.home + (minor === tune.minor ? 0 : minor ? 9 : 3);
  const by = mod12(home - (minor ? 9 : 0));
  const { notes } = read(text), size = 2 * tune.bar;
  const mean = notes.reduce((s, n) => s + n.midi, 0) / notes.length + by;
  const shift = by - 12 * Math.round((mean - 69) / 12); // in the middle of the keyboard
  const bars = chords.split('|').map((b) => b.trim().split(/\s+/).map((c) => transpose(chord(c), by)));
  const at = reader(bars, tune.bar);
  const units = Array.from({ length: bars.length / 2 }, () => []);
  notes.forEach((n) => {
    const midi = n.midi + shift;
    units[Math.floor(n.t / size)].push({ t: n.t % size, dur: n.dur * 0.92, midi, step: stepOf(at(n.t).chord, midi) ?? stepOf(at(0).chord, midi) ?? 9 });
  });
  while (units.length < themeBars(tune) / 2) units.push(...units);
  return { units, at, seeded: false, carol: name };
}

/** One of those that suit it, and not the last one again. */
export function pick(tune, rng, last = null) {
  const all = FOR[tune.id].map((id) => [id, CAROLS[id].name]), others = all.filter(([, name]) => name !== last);
  const from = others.length ? others : all;
  return carol(from[Math.floor(rng() * from.length)][0], tune);
}
