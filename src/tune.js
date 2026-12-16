// The tunes. Only chord changes, which musicians share and play freely; the melodies are
// made up as they go (theme.js). Each is written in one key, and moved to another when it is called.

import { chord, transpose } from './music.js';

const RHYTHM = 'Bbmaj7 G7b9 | Cm7 F7 | Dm7 G7b9 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Ab7';

/**
 * `rows` is the form, a line of the map each: [its letter, its bars], and `others` are more
 * chords for the same kind of tune, so that it is not the same one every time. `bar` is the beats in
 * a bar, four unless it says otherwise. `feel` is how the
 * bass, drums and piano go about it. `part` is how many bars a soloist gets, and `times`
 * how often the band goes round. In those that have `jump` the players answer each other all
 * the time (band.js). `swing` is where the off-beat falls at a middling speed: the slower they
 * play, the later. `late` is how many seconds a soloist leans back; in funk nobody does.
 */
export const SONGS = {
  rhythm: {
    name: 'Rhythm changes', style: 'Swing', feel: 'swing', swing: 0.69, late: 0.028, jump: true, bpm: [120, 144], keys: ['Bb', 'Ab', 'C', 'Eb'], part: 8, times: 3,
    rows: [
      ['A', `${RHYTHM} | Dm7 G7b9 | Cm7 F7`],
      ['A', `${RHYTHM} | Cm7 F7 | Bbmaj7`],
      ['B', 'D7 | D7 | G7 | G7 | C7 | C7 | F7 | F7'],
      ['A', `${RHYTHM} | Cm7 F7 | Bbmaj7`],
    ],
    others: [
      [
        ['A', 'Bbmaj7 | Cm7 F7 | Bbmaj7 G7b9 | Cm7 F7 | Bb7 | Ebmaj7 Ab7 | Dm7 G7b9 | Cm7 F7'],
        ['A', 'Bbmaj7 | Cm7 F7 | Bbmaj7 G7b9 | Cm7 F7 | Bb7 | Ebmaj7 Ab7 | Cm7 F7 | Bbmaj7'],
        ['B', 'Am7 | D7 | Dm7 | G7 | Gm7 | C7 | Cm7 | F7'],
        ['A', 'Bbmaj7 | Cm7 F7 | Bbmaj7 G7b9 | Cm7 F7 | Bb7 | Ebmaj7 Ab7 | Cm7 F7 | Bbmaj7'],
      ],
      [
        ['A', 'Bbmaj7 G7b9 | Cm7 F7 | Dm7 Db7 | Cm7 B7 | Fm7 Bb7 | Ebmaj7 Ab7 | Dm7 Db7 | Cm7 B7'],
        ['A', 'Bbmaj7 G7b9 | Cm7 F7 | Dm7 Db7 | Cm7 B7 | Fm7 Bb7 | Ebmaj7 Ab7 | Cm7 B7 | Bbmaj7'],
        ['B', 'D7 | Ab7 | G7 | Db7 | C7 | Gb7 | F7 | F7'],
        ['A', 'Bbmaj7 G7b9 | Cm7 F7 | Dm7 Db7 | Cm7 B7 | Fm7 Bb7 | Ebmaj7 Ab7 | Cm7 B7 | Bbmaj7'],
      ],
    ],
    tag: 'Dm7 G7b9 | Cm7 F7 | Bbmaj7',
    about: 'From the dance halls of the 1930s and the small clubs of the 1940s: quick, and swinging. The chords go back to Gershwin’s “I Got Rhythm” from 1930. Musicians have put so many tunes of their own on top of them that they just say “rhythm changes”.',
    listen: 'The bass, one note to every beat, and the cymbal skipping along above it.',
    join: 'Short lines, with a stop after each. The band answers in the stops.',
    shape: 'This one goes A A B A: a part, nearly the same again, something different, and home.',
  },
  blues: {
    name: 'Blues', style: 'Slow swing', feel: 'swing', swing: 0.71, late: 0.028, jump: true, bpm: [96, 116], keys: ['F', 'Bb', 'C', 'Eb'], part: 12, times: 6,
    rows: [['1', 'F7 | Bb7 | F7 | F7'], ['2', 'Bb7 | Bb7 | F7 | D7b9'], ['3', 'Gm7 | C7 | F7 D7b9 | Gm7 C7']],
    others: [
      [
        ['1', 'F7 | F7 | F7 | F7'],
        ['2', 'Bb7 | Bb7 | F7 | F7'],
        ['3', 'C7 | Bb7 | F7 | C7'],
      ],
      [
        ['1', 'Fmaj7 | Em7b5 A7b9 | Dm7 G7 | Cm7 F7'],
        ['2', 'Bb7 | Bbm7 Eb7 | Am7 | Abm7 Db7'],
        ['3', 'Gm7 | C7 | Am7 D7b9 | Gm7 C7'],
      ],
    ],
    tag: 'F7 D7b9 | Gm7 C7 | F7',
    about: 'The blues came from Black musicians in the American South, and jazz grew out of it. Every jazz player knows this map, so it is what strangers often play first.',
    listen: 'The change at the start of the second line. Once you hear it, you always know where you are.',
    join: 'Like somebody talking: say something, say it again, and then say how it ends.',
    shape: 'A blues is twelve bars in three lines, and the numbers in front count them.',
  },
  ballad: {
    name: 'Ballad', style: 'Slow, with brushes', feel: 'ballad', swing: 0.62, late: 0.045, bpm: [66, 74], keys: ['Eb', 'Db', 'F', 'Bb'], part: 8, times: 2,
    rows: [
      ['A', 'Ebmaj7 | Cm7 | Fm7 | Bb7 | Gm7 | C7b9 | Fm7 | Bb7'],
      ['B', 'Bbm7 Eb7 | Abmaj7 | Abm7 | Db7 | Ebmaj7 C7b9 | Fm7 Bb7 | Ebmaj7 C7b9 | Fm7 Bb7'],
    ],
    others: [
      [
        ['A', 'Ebmaj7 | Abm7 Db7 | Ebmaj7 | Gm7 C7b9 | Fm7 | Abm7 Db7 | Gm7 C7b9 | Fm7 Bb7'],
        ['B', 'Cm7 | Am7b5 D7b9 | Gm7 | C7b9 | Fm7 | Abm7 Db7 | Ebmaj7 C7b9 | Fm7 Bb7'],
      ],
      [
        ['A', 'Ebmaj7 | Gm7 | Abmaj7 | Abm7 Db7 | Ebmaj7 | Cm7 | Fm7 | Bb7'],
        ['B', 'Abmaj7 | Abm7 Db7 | Gm7 | Cm7 | Fm7 | Dm7b5 G7b9 | Cm7 C7b9 | Fm7 Bb7'],
      ],
    ],
    tag: 'Gm7 C7b9 | Fm7 Bb7 | Ebmaj7',
    about: 'The slow one, often a love song without its words. There is time to hear every note.',
    listen: 'The brushes, stirring round on the drum, and the bass, playing half as often as in a quick tune.',
    join: 'Play little, hold your notes, and let them ring.',
    shape: 'This one has two halves: A, and B, which takes it somewhere else and back.',
  },
  bossa: {
    name: 'Bossa nova', style: 'Straight, not swung', feel: 'bossa', swing: 0.5, late: 0.02, bpm: [124, 138], keys: ['D', 'C', 'G', 'F'], minor: true, part: 8, times: 4,
    rows: [
      ['A', 'Dm7 | Dm7 | Gm7 | C7 | Fmaj7 | Bbmaj7 | Em7b5 | A7b9'],
      ['B', 'Dm7 | Dm7 | Gm7 | C7 | Fmaj7 Bbmaj7 | Em7b5 A7b9 | Dm7 | Em7b5 A7b9'],
    ],
    others: [
      [
        ['A', 'Dm7 | Bb7 | Em7b5 | A7b9 | Dm7 | D7b9 | Gm7 | C7'],
        ['B', 'Fmaj7 | Bbmaj7 | Em7b5 | A7b9 | Dm7 Bb7 | Em7b5 A7b9 | Dm7 | Em7b5 A7b9'],
      ],
      [
        ['A', 'Dm7 | Dm7 | Ebmaj7 | Ebmaj7 | Dm7 | Dm7 | Em7b5 | A7b9'],
        ['B', 'Gm7 | C7 | Fmaj7 | Bbmaj7 | Em7b5 | A7b9 | Dm7 | A7b9'],
      ],
    ],
    tag: 'Em7b5 A7b9 | Em7b5 A7b9 | Dm7',
    about: 'Bossa nova came out of Rio de Janeiro in the late 1950s, where samba met jazz. It does not swing: two notes in a beat are even here.',
    listen: 'The click on the side of the drum. It never quite lands where you expect.',
    join: 'Keep it light. Even notes fit, two to a beat, and so do long ones over the top.',
    shape: 'This one has two halves: A, and B, which takes it somewhere else and back.',
  },
  modal: {
    name: 'Modal', style: 'Few chords, lots of room', feel: 'modal', swing: 0.65, late: 0.028, bpm: [124, 138], keys: ['D', 'C', 'F', 'G'], minor: true, part: 8, times: 4,
    rows: [
      ['A', 'Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7'],
      ['B', 'Fm7 | Fm7 | Fm7 | Fm7 | Ebm7 | Ebm7 | Ebm7 | Ebm7'],
      ['A', 'Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7'],
    ],
    others: [
      [
        ['A', 'Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7'],
        ['B', 'Am7 | Am7 | Am7 | Am7 | Cm7 | Cm7 | Cm7 | Cm7'],
        ['A', 'Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7'],
      ],
      [
        ['A', 'Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7'],
        ['B', 'Gm7 | Gm7 | Gm7 | Gm7 | Gm7 | Gm7 | Gm7 | Gm7'],
        ['A', 'Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7'],
      ],
    ],
    tag: 'Fm7 | Ebm7 | Dm7',
    about: 'Around 1958, Miles Davis and others grew tired of racing through chords, and stayed on one for a long time instead. That leaves room to think.',
    listen: 'The bass, staying put while it is quiet, and walking off once things get going.',
    join: 'Take your time. The same keys keep working, so this is the easiest one to join. Gaps sound good in it.',
    shape: 'This one goes A B A: home for eight bars, away for eight, and home again.',
  },
  funk: {
    name: 'Funk', style: 'Straight, with a groove', feel: 'funk', swing: 0.5, bpm: [94, 104], keys: ['G', 'F', 'A', 'C'], minor: true, part: 8, times: 2,
    rows: [
      ['A', 'Gm7 | Gm7 | C7 | C7 | Gm7 | Gm7 | C7 | C7'],
      ['A', 'Gm7 | Gm7 | C7 | C7 | Gm7 | Gm7 | C7 | C7'],
      ['B', 'Cm7 | Cm7 | F7 | F7 | Ebmaj7 | Ebmaj7 | Am7b5 | D7b9'],
      ['A', 'Gm7 | Gm7 | C7 | C7 | Gm7 | Gm7 | C7 | C7'],
    ],
    others: [
      [
        ['A', 'Gm7 | Gm7 | Gm7 | Gm7 | Gm7 | Gm7 | Ebmaj7 | D7b9'],
        ['A', 'Gm7 | Gm7 | Gm7 | Gm7 | Gm7 | Gm7 | Ebmaj7 | D7b9'],
        ['B', 'Cm7 | Cm7 | Dm7 | Dm7 | Cm7 | Cm7 | Am7b5 | D7b9'],
        ['A', 'Gm7 | Gm7 | Gm7 | Gm7 | Gm7 | Gm7 | Ebmaj7 | D7b9'],
      ],
      [
        ['A', 'Gm7 | Bb7 | C7 | Eb7 | Gm7 | Bb7 | C7 | Eb7'],
        ['A', 'Gm7 | Bb7 | C7 | Eb7 | Gm7 | Bb7 | C7 | Eb7'],
        ['B', 'Fm7 | Fm7 | Bb7 | Bb7 | Ebmaj7 | Ebmaj7 | Am7b5 | D7b9'],
        ['A', 'Gm7 | Bb7 | C7 | Eb7 | Gm7 | Bb7 | C7 | Eb7'],
      ],
    ],
    tag: 'Am7b5 | D7b9 | Gm7',
    about: 'In the early 1970s jazz musicians heard what James Brown and Sly Stone were doing, and wanted some of it. It does not swing: it sits in a groove.',
    listen: 'The bass, with one short line over and over, and the snare, hard on two and four.',
    join: 'Little and short, and right on the beat or just off it.',
    shape: 'This one goes A A B A: a part, the same again, something different, and home.',
  },
  waltz: {
    name: 'Jazz waltz', style: 'Three beats in a bar', feel: 'waltz', bar: 3, swing: 0.65, late: 0.02, bpm: [132, 150], keys: ['G', 'F', 'Bb', 'C'], part: 8, times: 4,
    rows: [
      ['A', 'Gmaj7 | Am7 | Bm7 | Am7 | Gmaj7 | Em7 | Am7 | D7'],
      ['B', 'Bm7 | E7b9 | Am7 | D7 | Bm7 | Bb7 | Am7 | D7'],
      ['A', 'Gmaj7 | Am7 | Bm7 | Am7 | Gmaj7 | Em7 | Am7 | D7'],
      ['C', 'Dm7 | G7 | Cmaj7 | F7 | Bm7 | E7b9 | Am7 | D7'],
    ],
    others: [
      [
        ['A', 'Gmaj7 | Gmaj7 | Cmaj7 | Cmaj7 | Bm7 | E7b9 | Am7 | D7'],
        ['B', 'Em7 | Em7 | A7 | A7 | Am7 | Am7 | D7 | D7'],
        ['A', 'Gmaj7 | Gmaj7 | Cmaj7 | Cmaj7 | Bm7 | E7b9 | Am7 | D7'],
        ['C', 'Cmaj7 | Cm7 | Bm7 | E7b9 | Am7 | D7 | Gmaj7 | D7'],
      ],
      [
        ['A', 'Gmaj7 | F7 | Gmaj7 | F7 | Gmaj7 | E7b9 | Am7 | D7'],
        ['B', 'Cmaj7 | F7 | Bm7 | E7b9 | Am7 | D7 | Bm7 | D7'],
        ['A', 'Gmaj7 | F7 | Gmaj7 | F7 | Gmaj7 | E7b9 | Am7 | D7'],
        ['C', 'Dm7 | G7 | Cmaj7 | F7 | Bm7 | E7b9 | Am7 | D7'],
      ],
    ],
    tag: 'Am7 | D7 | Gmaj7',
    about: 'Nearly all jazz counts to four. This one counts to three, like the waltzes people used to dance to, and it swings as well. It feels as if it goes round and round.',
    listen: 'The bass, with one long note to a bar while it is calm.',
    join: 'Count one, two, three, and start your line on a one.',
    shape: 'This one goes A B A C: the first part comes twice, and goes on differently each time.',
  },
};

/** Reads bars of `size` beats, round and round: { chord, start, length } sounding at a beat. */
export function reader(bars, size, from = 0) {
  return (beat) => {
    const b = Math.floor(beat + 1e-6) - from;
    const inBar = ((b % size) + size) % size;
    const bar = bars[(((b - inBar) / size) % bars.length + bars.length) % bars.length];
    const length = size / bar.length;
    return { chord: bar[Math.floor(inBar / length)], start: from + b - (inBar % length), length };
  };
}

/** A song made ready to play, in this key and at this speed. */
export function arrange(id, { key = SONGS[id].keys[0], way = 0, bpm = Math.round((SONGS[id].bpm[0] + SONGS[id].bpm[1]) / 2) } = {}) {
  const song = SONGS[id];
  const by = chord(`${key}7`).root - chord(`${song.keys[0]}7`).root;
  const read = (text) => text.split('|').map((b) => b.trim().split(/\s+/).map((c) => transpose(chord(c), by)));
  const rows = (way ? song.others[way - 1] : song.rows).map(([letter, text]) => ({ letter, bars: read(text) }));
  const bars = rows.flatMap((r) => r.bars);
  const tag = read(song.tag);
  const size = song.bar ?? 4;
  return {
    id,
    key,
    home: chord(`${key}7`).root, // of its key, from 0 for C
    minor: !!song.minor,
    way,
    title: `${song.name} in ${key.replace('b', '♭')}${song.minor ? ' minor' : ''}`,
    style: song.style,
    feel: song.feel,
    about: song.about, // these four are for the manual
    listen: song.listen,
    join: song.join,
    shape: song.shape,
    bpm,
    bar: size, // beats
    jump: !!song.jump,
    late: song.late ?? 0,
    swing: song.swing === 0.5 ? 0.5 : song.swing + ((song.bpm[0] + song.bpm[1]) / 2 - bpm) * 0.0008, // where the off-beat falls inside a beat; 0.5 is straight
    rows: rows.map((r) => ({ letter: r.letter, bars: r.bars.length })),
    beats: bars.length * size,
    part: song.part * size,
    times: song.times,
    at: reader(bars, size),
    /** The chords of the ending, which begins at `from`: two bars, and then home for good. */
    ending: (from) => { const at = reader([tag[0], tag[1]], size, from), home = { chord: tag[2][0], length: 16 }; return (beat) => (beat < from + 2 * size ? at(beat) : { ...home, start: from + 2 * size }); },
  };
}

/**
 * Every kind of tune once, in no fixed order, and then again: never the same one twice
 * running, and when one comes back it is in another key, with other chords. `first` begins
 * the evening. With `only`, a list, there is nothing else all night.
 */
export class Setlist {
  constructor({ rng = Math.random, first, only = [] } = {}) {
    Object.assign(this, { rng, first, last: null, now: null, played: {} });
    this.choose(only);
  }
  /** From the next one on, only these kinds, or with none of them, all. */
  choose(only) {
    this.only = Object.keys(SONGS).filter((id) => only.includes(id));
    this.all = this.only.length ? this.only : Object.keys(SONGS);
    this.left = [];
  }
  /** `smooth`: one thing leads to another, so the next tune is not far off in speed and key. */
  next({ smooth = false } = {}) {
    if (!this.left.length) this.left = [...this.all];
    const others = this.left.filter((id) => id !== this.last);
    let choice = others.length ? others : this.left;
    if (this.first && Object.hasOwn(SONGS, this.first)) choice = [this.first];
    this.first = null;
    const pick = (list) => list[Math.floor(this.rng() * list.length)];
    const middle = (id) => SONGS[id].bpm[0] + SONGS[id].bpm[1], fifths = (a, b) => { const d = ((b - a) * 7 + 120) % 12; return Math.min(d, 12 - d); };
    const near = (list, by) => { const least = Math.min(...list.map(by)); return list.filter((x) => by(x) === least); };
    const from = smooth ? this.now : null;
    const id = pick(from ? near([pick(choice), pick(choice)], (x) => Math.abs(middle(x) - middle(from.id))) : choice);
    this.left = this.left.filter((x) => x !== id);
    this.last = id;
    const song = SONGS[id], before = this.played[id];
    const [slow, fast] = song.bpm;
    const keys = song.keys.filter((k) => k !== before?.key), sharps = (k, minor) => chord(`${k}7`).root + (minor ? 3 : 0); // a minor key is as near as the major that shares its notes
    const key = pick(from ? near(keys, (k) => fifths(sharps(from.key, SONGS[from.id].minor), sharps(k, song.minor))) : keys);
    const way = pick([0, ...song.others.map((_, i) => i + 1)].filter((w) => w !== before?.way));
    this.played[id] = { key, way };
    this.now = { id, key };
    return arrange(id, { key, way, bpm: Math.round(slow + this.rng() * (fast - slow)) });
  }
}
