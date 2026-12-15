// The tunes. Only chord changes, which musicians share and play freely; the melodies are
// made up as they go. Each is written in one key, and moved to another when it is called.

import { chord, transpose } from './music.js';

const RHYTHM = 'Bbmaj7 G7b9 | Cm7 F7 | Dm7 G7b9 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Ab7';

/**
 * `rows` is the form, a line of the map each: [its letter, its bars]. `feel` is how the
 * bass, drums and piano go about it. `part` is how many bars a soloist gets, and `times`
 * how often the band goes round.
 */
export const SONGS = {
  rhythm: {
    name: 'Rhythm changes', style: 'Swing', feel: 'swing', swing: 0.64, bpm: [120, 144], keys: ['Bb', 'Ab', 'C', 'Eb'], part: 8, times: 3,
    rows: [
      ['A', `${RHYTHM} | Dm7 G7b9 | Cm7 F7`],
      ['A', `${RHYTHM} | Cm7 F7 | Bbmaj7`],
      ['B', 'D7 | D7 | G7 | G7 | C7 | C7 | F7 | F7'],
      ['A', `${RHYTHM} | Cm7 F7 | Bbmaj7`],
    ],
    tag: 'Dm7 G7b9 | Cm7 F7 | Bbmaj7',
    about: 'The shape is A A B A: one part, nearly the same again, something different, then home. These are the chords of Gershwin’s “I Got Rhythm” from 1930. Musicians have written so many tunes on them that they just say “rhythm changes”.',
  },
  blues: {
    name: 'Blues', style: 'Slow swing', feel: 'swing', swing: 0.66, bpm: [96, 116], keys: ['F', 'Bb', 'C', 'Eb'], part: 12, times: 6,
    rows: [['1', 'F7 | Bb7 | F7 | F7'], ['2', 'Bb7 | Bb7 | F7 | D7b9'], ['3', 'Gm7 | C7 | F7 D7b9 | Gm7 C7']],
    tag: 'F7 D7b9 | Gm7 C7 | F7',
    about: 'A blues is twelve bars, in three lines. Think of somebody talking: they say something, say it again, and then say how it ends. Every jazz player knows it, so it is what strangers often play first.',
  },
  ballad: {
    name: 'Ballad', style: 'Slow, with brushes', feel: 'ballad', swing: 0.6, bpm: [66, 74], keys: ['Eb', 'Db', 'F', 'Bb'], part: 8, times: 2,
    rows: [
      ['A', 'Ebmaj7 | Cm7 | Fm7 | Bb7 | Gm7 | C7b9 | Fm7 | Bb7'],
      ['B', 'Bbm7 Eb7 | Abmaj7 | Abm7 | Db7 | Ebmaj7 C7b9 | Fm7 Bb7 | Ebmaj7 C7b9 | Fm7 Bb7'],
    ],
    tag: 'Gm7 C7b9 | Fm7 Bb7 | Ebmaj7',
    about: 'A ballad is slow, so every note has time to be heard. The bass plays half as often, and the drummer stirs with brushes. Play little, and let it ring.',
  },
  bossa: {
    name: 'Bossa nova', style: 'Straight, not swung', feel: 'bossa', swing: 0.5, bpm: [124, 138], keys: ['D', 'C', 'G', 'F'], minor: true, part: 8, times: 4,
    rows: [
      ['A', 'Dm7 | Dm7 | Gm7 | C7 | Fmaj7 | Bbmaj7 | Em7b5 | A7b9'],
      ['B', 'Dm7 | Dm7 | Gm7 | C7 | Fmaj7 Bbmaj7 | Em7b5 A7b9 | Dm7 | Em7b5 A7b9'],
    ],
    tag: 'Em7b5 A7b9 | Em7b5 A7b9 | Dm7',
    about: 'Bossa nova came out of Rio de Janeiro in the late 1950s, where samba met jazz. Two notes in a beat are even here: no swing. Listen for the click on the side of the drum, and how it never quite lands where you expect.',
  },
};

/** Reads bars by the beat, round and round: { chord, start, length } sounding at a beat. */
function reader(bars, from = 0) {
  return (beat) => {
    const b = Math.floor(beat + 1e-6) - from;
    const inBar = ((b % 4) + 4) % 4;
    const bar = bars[(((b - inBar) / 4) % bars.length + bars.length) % bars.length];
    const length = 4 / bar.length;
    return { chord: bar[Math.floor(inBar / length)], start: from + b - (inBar % length), length };
  };
}

/** A song made ready to play, in this key and at this speed. */
export function arrange(id, { key = SONGS[id].keys[0], bpm = Math.round((SONGS[id].bpm[0] + SONGS[id].bpm[1]) / 2) } = {}) {
  const song = SONGS[id];
  const by = chord(`${key}7`).root - chord(`${song.keys[0]}7`).root;
  const read = (text) => text.split('|').map((b) => b.trim().split(/\s+/).map((c) => transpose(chord(c), by)));
  const rows = song.rows.map(([letter, text]) => ({ letter, bars: read(text) }));
  const bars = rows.flatMap((r) => r.bars);
  const tag = read(song.tag);
  return {
    id,
    title: `${song.name} in ${key.replace('b', '♭')}${song.minor ? ' minor' : ''}`,
    style: song.style,
    feel: song.feel,
    about: song.about,
    bpm,
    swing: song.swing, // where the off-beat falls inside a beat; 0.5 is straight
    rows: rows.map((r) => ({ letter: r.letter, bars: r.bars.length })),
    beats: bars.length * 4,
    part: song.part * 4,
    times: song.times,
    at: reader(bars),
    /** The chords of the ending, which begins at `from`: two bars, and then home for good. */
    ending: (from) => { const at = reader([tag[0], tag[1]], from), home = { chord: tag[2][0], length: 16 }; return (beat) => (beat < from + 8 ? at(beat) : { ...home, start: from + 8 }); },
  };
}

/** Every song once, in no fixed order, and then again: never the same one twice running. */
export class Setlist {
  constructor({ rng = Math.random, first } = {}) { Object.assign(this, { rng, first, left: [], last: null }); }
  next() {
    if (!this.left.length) this.left = Object.keys(SONGS);
    let choice = this.left.filter((id) => id !== this.last);
    if (this.first in SONGS) choice = [this.first];
    this.first = null;
    const pick = (list) => list[Math.floor(this.rng() * list.length)];
    const id = pick(choice);
    this.left = this.left.filter((x) => x !== id);
    this.last = id;
    const [slow, fast] = SONGS[id].bpm;
    return arrange(id, { key: pick(SONGS[id].keys), bpm: Math.round(slow + this.rng() * (fast - slow)) });
  }
}
