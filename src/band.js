// The band: what each player does next, and how they listen. Time is counted in
// beats and nothing here makes a sound, so all of it can be tested.
//
// An event is { beat, dur, inst, tag, vel } with `midis` (pitched) or `hit` (drums).
// Tags say what can be dropped when the visitor comes in:
//   time  = the drums keeping time
//   walk  = the bass line
//   comp  = the piano's chords
//   reply = an answer to the visitor
//   solo  = the band playing by itself: the theme of the tune (theme.js), or a solo
//   fill  = what they say to each other around a solo, in a tune that has `jump`
//   hand  = what the visitor's own player goes on with while they hold a key
//   end   = the last chord, which nobody can take away
//
// What came from the visitor says so, for drawing: every note of theirs has a number, and
// an event made from one carries it as `src` (or `bends`, for the chord put under it).
// `line` is the same for all the notes of one answer, and `by` says whether a model or the
// rules chose it. The first note of a part that a model gave to somebody says so too.
//
// Leading and backing are roles, not instruments. The visitor sits at one of the four
// (`mine`), and how they play says which role they want:
//   horn   always leads
//   piano  single notes lead, chords back
//   bass   backs, until they play fast and for long
//   drums  the same
//
// The bass and the drums are hard to play alone, so there a key that is held down goes on
// by itself, in time: the bass walks from that note, and the drum keeps its place in the beat.

import { noteAt, nearestChordStep, stepOf, isOdd, reharmonise, voicing, chord, transpose } from './music.js';
import { PARTS, possible } from './moves.js';
import { answerSlip, partSlip } from './slip.js';
import { pick } from './carols.js';
import { compose, leanTo, motifFrom, unitFrom, unitOf, fit, themeBars } from './theme.js';
import { WAYS, close, develop, heatAt, invent, quote, voice } from './solo.js';

const PHRASE_GAP = 0.9; // beats of quiet that end a phrase
const IDLE_BEATS = 12; // quiet for this long and the band takes over
const HELD_ODD = 0.6; // an odd note held this long gets a new chord
const BACKING_FOR = { horn: 0, piano: 8, bass: 2.5, drums: 2.5 }; // quiet that ends backing

const GRACE = { notes: 5, few: 3, beats: 1.5 }; // over the theme: so many notes, or a few over so long, and they want the floor
const THINK = 0.25; // beats of quiet after which it is worth asking a model
const FRESH = 128; // beats, about a minute: after that the visitor is only listening, and the rules will do
const TIMES = 3; // how often a line they clapped for is used again, before it gets old; once more may come late
const MEMORY = 12; // how many of the visitor's phrases are kept

// The band on its own, when no model says otherwise: a part from PARTS, and how lively.
const SET = [
  { id: 'horn', energy: 0.4 },
  { id: 'piano', energy: 0.5 },
  { id: 'bass', energy: 0.15 },
  { id: 'piano-drums', energy: 0.6 },
  { id: 'horn-drums', energy: 0.7 },
  { id: 'horn', energy: 0.85 }, // everybody back in
];

// The same for music to work or eat by: no drum solos, the bass once in a long while, and nobody gets loud.
const SOFT = [
  { id: 'horn', energy: 0.3 }, { id: 'piano', energy: 0.4 }, { id: 'horn', energy: 0.45 }, { id: 'piano', energy: 0.3 },
  { id: 'horn', energy: 0.4 }, { id: 'piano', energy: 0.45 }, { id: 'bass', energy: 0.15 }, { id: 'piano', energy: 0.4 },
  { id: 'horn', energy: 0.45 }, { id: 'piano', energy: 0.35 }, { id: 'horn', energy: 0.4 }, { id: 'piano', energy: 0.4 },
];
const LONGER = 2; // times as often round the chords

/** Bars of introduction: one counted in, and three more in which the players enter. */
export const INTRO = 4;

// Who plays from which bar of it, counting from 0. Where the drums are missing, they play alone.
const INTROS = {
  band: { bass: 1, drums: 1, piano: 2 },
  bass: { bass: 1, piano: 3, drums: 3 },
  piano: { piano: 1, bass: 2, drums: 3 },
  drums: {},
};
const OPENERS = [0, 1, 5]; // places in SET to begin at: the trumpet, the piano, or everybody at once

// Ways to land on the last chord, and on which of its beats the last thing happens.
const ENDINGS = { ring: 0, stop: 0, plink: 4.5 };

/**
 * What the visitor's keys are at the drums, low to high. They come in pairs, like two
 * hands: the same drum struck two ways, so that two fingers can roll on it.
 */
export const KIT = [
  'kick', 'feather', 'floor', 'lowtom', 'tom', 'hightom', 'snare', 'tap', 'rim', 'click',
  'sweep', 'swish', 'hat', 'open', 'ride', 'bell', 'crash', 'splash',
];

// Where in a bar each drum belongs. Hold a few keys, and they make a beat together.
const GROOVE = {
  kick: [0, 2], feather: [0, 1, 2, 3], floor: [0, 1.5, 3], lowtom: [0.5, 2, 3.5], tom: [0, 1.5, 2.5], hightom: [1, 2, 3.5],
  snare: [1, 3], tap: [1.5, 2.5, 3.5], rim: [0, 1.5, 3], click: [1, 2.5], sweep: [0, 1, 2, 3], swish: [1, 3],
  hat: [1, 3], open: [1.5, 3.5], ride: [0, 1, 1.5, 2, 3, 3.5], bell: [0, 1, 2, 3], crash: [0], splash: [2],
};
const GROOVE3 = { // in a waltz
  kick: [0], feather: [0, 1, 2], floor: [0, 1.5], lowtom: [0.5, 2], tom: [0, 2], hightom: [1, 2.5],
  snare: [2], tap: [1.5, 2.5], rim: [0, 1.5], click: [1, 2.5], sweep: [0, 1, 2], swish: [1, 2],
  hat: [1], open: [1.5], ride: [0, 1, 1.5, 2], bell: [0, 1, 2], crash: [0], splash: [1],
};
const HOLD = 0.4; // beats after it is struck before a held key goes on: less, and a tap would count

const COMP = [[0, 1.5], [1.5, 3], [0.5, 2.5], [1, 2.5], [0, 2.5], [1.5], [3.5]];
// Bossa nova: the piano over two bars, and the click on the side of the drum.
const BOSSA_COMP = [[0, 1.5, 3, 4.5, 6, 7], [0.5, 1.5, 3, 4, 5.5, 7], [0, 2.5, 3.5, 5, 6.5]];
const CLAVE = [0, 1.5, 3, 5, 6.5];
const FUNK_COMP = [[0.75, 1.5, 3.5], [1.5, 1.75, 3.25], [0.5, 1.75, 2.5], [0.75, 2.5, 2.75], [1.5, 3.5]]; // short stabs
const WALTZ_COMP = [[0, 1.5], [1, 2], [1.5], [1, 2.5], [0]];
// Funk: a line for the bass over two bars, as [beat, semitones above the root, length]. The
// band picks one for each tune and stays on it. `null` leads into the next chord.
const RIFFS = [
  [[0, 0, 0.6], [0.75, 0, 0.2], [1.5, 10, 0.4], [2.5, 12, 0.4], [3.5, 7, 0.4], [4, 0, 0.6], [5.5, 5, 0.4], [6, 7, 0.4], [6.75, 10, 0.2], [7.5, null, 0.4]],
  [[0, 0, 1.2], [1.5, 0, 0.2], [1.75, 12, 0.4], [3, 10, 0.4], [3.5, 12, 0.4], [4, 0, 1.2], [5.75, 7, 0.4], [6.5, 10, 0.4], [7, 7, 0.4], [7.5, null, 0.4]],
  [[0, 0, 0.4], [0.5, 12, 0.2], [1.75, 10, 0.4], [2.5, 7, 0.9], [4, 0, 0.4], [4.5, 12, 0.2], [5.75, 10, 0.4], [6.5, 7, 0.4], [7.25, 5, 0.2], [7.5, null, 0.4]],
];
const KICKS = [[0, 2.5, 4, 5.5, 6.5], [0, 0.75, 2.5, 4, 6.5], [0, 1.75, 2.5, 4, 5.75, 6.5]]; // and the foot under it
// Modal: the bass over two bars, while it is quiet: hardly more than the one note.
const PEDAL = [[0, 0, 2.3], [2.5, 7, 0.4], [3, 12, 0.9], [4, 0, 2.3], [6.5, 10, 0.4], [7, 7, 0.9]];
const BEATS = [ // one bar of rhythm for a drum solo
  [0, 0.5, 1.5, 2, 3, 3.5],
  [0, 1, 1.5, 2.5, 3],
  [0.5, 1, 2, 2.5, 3.5],
  [0, 0.5, 1, 2, 2.5, 3],
];
const BEATS3 = [[0, 0.5, 1.5, 2], [0, 1, 1.5, 2.5], [0.5, 1, 2], [0, 1.5, 2, 2.5]];
// In a tune that jumps: the piano in the gap after a line, as [beat, keys above the first];
// and the last bar of a part, where everybody hits the same beats.
const PLINKS = [[[0.5, 0], [1, 0]], [[0, 2], [0.5, 0]], [[0.5, 0], [1, 2], [1.5, 0]], [[0.5, 2], [1.5, 0]], [[0, 0], [0.5, 2], [1.5, 2]]];
const SHOUTS = [[0, 1.5], [1.5, 3.5], [0, 1.5, 3], [0.5, 1.5, 2.5], [2.5, 3.5], [1, 2.5]];

const CLOSES = [ // rhythms that finish somebody else's line
  [0, 0.5, 1, 1.5, 2],
  [0, 0.5, 1, 2, 2.5, 3],
  [0.5, 1, 1.5, 2, 3],
];

export class Band {
  constructor({ tune, rng = Math.random }) {
    this.tune = tune;
    this.rng = rng;
    this.queue = [];
    this.cuts = [];
    this.news = []; // what just happened, for the captions
    this.nextBeat = 0;
    this.introEnd = -Infinity; // the beat on which the tune proper starts
    this.outroAt = Infinity; // and on which its ending does
    this.over = Infinity; // the last chord has rung, and nobody plays any more
    this.intro = INTROS.band;
    this.theme = null; // the melody of this tune: { units, seeded }
    this.singers = ['horn']; // who plays it
    this.carols = false; // is it Christmas? Then the theme is a carol, and the solos are made of carols
    this.background = false; // is this only to be heard in the background?
    this.times = tune.times; // how often they go round the chords, this time
    this.turning = false; // it has just become so, or stopped, in the middle of the theme
    this.fresh = false; // it has just been made from something of the visitor's, and not been heard yet
    this.themeLine = null; // its number among the lines, this time
    this.said = []; // the last lines the band played: { inst, kind, notes, root }, for when somebody claps
    this.liked = []; // those the visitor clapped for in this tune: the same, with `times` they have been used again
    this.more = null; // what to go on with now: { liked, left }
    this.encore = null; // who may play on, and until when: { inst, until }
    this.quoted = false; // was the last solo line one of those?
    this.opener = 0; // the place in SET this tune begins at
    this.heat = 0; // what applause has done to them: 0 to 1
    this.energy = 0.4;
    this.lastVoicing = null;
    this.lastBass = 36;
    this.compBar = [];
    this.riff = 0; // which of RIFFS and KICKS a funk tune is on
    this.override = null; // a chord standing in for the written one: { chord, until }
    this.mine = 'horn'; // the instrument the visitor sits at
    this.role = null; // what they are doing with it: 'lead' or 'back', or 'grace': a note or two over the theme, which goes on
    this.down = new Map(); // the visitor's notes sounding now
    this.count = 0; // of the visitor's notes
    this.lines = 0; // of those the band made from them
    this.walking = null; // the key whose note the bass goes on from
    this.onsets = []; // when their last few notes began
    this.singles = 0; // notes since their last chord, at the piano
    this.section = -1; // where the band is in SET
    this.soloNow = null; // who is soloing, when the band plays by itself
    this.wasAlone = false; // were the drums alone on the last beat?
    this.phrase = []; // the visitor's phrase so far
    this.remembered = null; // their last phrase, kept for the solos
    this.recalled = 0; // how often they have come back to it
    this.yours = null; // the same as a part of the theme of this tune, if they began it or not
    this.heard = []; // their last few phrases
    this.phrases = 0;
    this.answers = []; // how the band answered: { move, by, end, came }
    this.parts = []; // who soloed, as ids from PARTS
    this.praised = []; // what the visitor clapped for, also in the tunes before: { inst, kind, how, beat, times }
    this.planned = null; // the part a model asked for: { id, energy }
    this.quiet = null; // the band has dropped out: { from, until }
    this.asked = null; // the last thing a model was asked about
    this.advice = null; // what it said: { key, weights, energy }
    this.lastOff = -Infinity;
    this.graceOff = -Infinity; // the same for a note over the theme
    this.landed = Infinity; // when the last note of these two bars of the theme begins
    this.hint = null; // what the visitor put after it: { step, n }
    this.reply = null; // { start, end, move, inst }
    this.lastMove = null;
    this.replies = 0;
    this.turns = 0;
    this.shouts = { last: -Infinity, bar: -Infinity }; // when all of them last hit together
    this.gap = null; // where the piano says something in between: { from, to }
    this.idea = null; // what the soloist is working on: { inst, line, left, asked }, and whether it hangs in the air
    this.soloFrom = 0; // the next solo line starts no sooner
  }

  // ---- harmony

  /** Beats in a bar of this tune, in four bars, and in the introduction. */
  get bar() { return this.tune.bar; }
  get four() { return 4 * this.tune.bar; }
  get intros() { return INTRO * this.tune.bar; }

  /** What the tune says at a beat: its form, or its ending. */
  written(beat) {
    if (beat >= this.outroAt - 1e-6) return this.ending(beat);
    if (!this.theme?.at || !this.inTheme(beat)) return this.tune.at(beat);
    const from = this.themeFrom(beat), got = this.theme.at(beat - from); // a carol brings its own chords
    return { ...got, start: got.start + from };
  }

  chordAt(beat) {
    if (this.override && beat < this.override.until) return this.override.chord;
    return this.written(beat).chord;
  }

  swing(beat) {
    const whole = Math.floor(beat + 1e-6);
    const f = beat - whole;
    const s = this.tune.swing;
    return whole + (f <= 0.5 ? f * 2 * s : s + (f - 0.5) * 2 * (1 - s));
  }

  /** Where a soloist puts it: late on the beat, and between the beats together with the drums. With no swing, late on all of it. */
  lean(straight) {
    const { swing, late, bpm } = this.tune, f = straight - Math.floor(straight + 1e-6);
    return this.swing(straight) + (f < 0.2 || swing === 0.5 ? (late * bpm) / 60 : 0);
  }

  // ---- who has the floor

  /** The visitor has the floor. Backing somebody does not count. */
  get playing() { return this.role === 'lead' && (this.down.size > 0 || this.phrase.length > 0); }
  get held() { return [...this.down.values()].at(-1) ?? null; }
  get lastOn() { return this.onsets.at(-1) ?? -Infinity; }
  backing(beat) {
    return this.role === 'back' && (this.down.size > 0 || beat - this.lastOn < BACKING_FOR[this.mine]);
  }
  replying(beat) { return !!this.reply && beat < this.reply.end; }
  idle(beat) {
    return !this.playing && !this.replying(beat) && (this.backing(beat) || beat - this.lastOff > IDLE_BEATS);
  }
  leader(beat) {
    if (this.playing) return this.mine;
    if (this.replying(beat)) return this.reply.inst;
    if (this.idle(beat) || this.inTheme(beat)) return this.soloNow;
    return null; // the floor is open: the visitor's to take
  }
  get part() {
    const set = this.background ? SOFT : SET;
    return this.planned ?? set[(this.opener + Math.max(0, this.section)) % set.length];
  }
  /** Who may solo. */
  get soloists() { return this.background ? { horn: PARTS.horn, piano: PARTS.piano } : PARTS; }

  // ---- the theme, at the start and at the end

  get themeBeats() { return themeBars(this.tune) * this.bar; }
  /** Is this where it is played? */
  inTheme(beat) {
    if (!this.theme || beat < this.introEnd || beat >= this.outroAt) return false;
    return beat < this.introEnd + this.themeBeats || beat >= this.outroAt - this.themeBeats;
  }
  /** Where it began, this time. */
  themeFrom(beat) { return beat >= this.outroAt - this.themeBeats ? this.outroAt - this.themeBeats : this.introEnd; }
  /** A theme for this tune: made up, or at Christmas a carol. */
  newTheme() {
    this.theme = this.carols ? pick(this.tune, this.rng, this.lastCarol) : compose(this.tune, this.rng);
    this.lastCarol = this.theme.carol ?? this.lastCarol;
    this.themeLine = null;
    this.turning = false;
  }
  /** Christmas, or not. At once, but a theme that is being played goes on to the end of its two bars. */
  christmas(on) {
    if (on === this.carols) return;
    this.carols = on;
    this.idea = null;
    if (!this.theme) return;
    if (this.inTheme(this.nextBeat)) this.turning = true;
    else this.newTheme();
  }
  /** Can the visitor still begin the tune? A phrase that ends by now becomes its theme. A carol is one already. */
  open(beat) { return !!this.theme && !this.carols && beat < this.introEnd + 2 * this.bar; }
  /** Who plays it now: not on the visitor's own instrument, if they are about. */
  get themeFor() {
    const others = this.singers.filter((i) => i !== this.mine || this.nextBeat - this.lastOn > 32);
    return others.length ? others : [this.mine === 'horn' ? 'piano' : 'horn'];
  }
  /** The visitor's phrase is the beginning of the tune. */
  takeUp(phrase) {
    this.theme = compose(this.tune, this.rng, motifFrom(phrase, this.tune, this.rng, this.mine !== 'drums'));
    this.fresh = true;
    this.themeLine = null;
  }
  /**
   * Something they played later than that. If the band is still at the theme, it goes on
   * with it, and it is in there again at the end. What ends a part stays as it was.
   */
  weave(phrase, now = this.lastOff + 4.01) {
    if (!this.theme || phrase.length < 3) return;
    this.yours = unitOf(phrase, this.tune, this.rng);
    if (this.theme.carol) return; // everybody knows how it goes: theirs waits until it comes back
    const size = 2 * this.bar, { units } = this.theme;
    const from = Math.ceil((Math.max(this.reply?.end ?? 0, now) - this.introEnd) / size);
    const free = units.map((u, i) => i).filter((i) => i >= from && i < this.themeBeats / size && !units[i].some((n) => n.land !== undefined));
    const here = free.filter((i) => i === free[0] || i === free[0] + 2);
    this.theme = { ...this.theme, units: units.map((u, i) => (here.includes(i) ? this.yours : u)) };
  }
  /** Two bars of it, from `b`. */
  playTheme(b, unit, last = false) {
    if (this.themeLine === null) {
      this.themeLine = this.theme.seeded ? ++this.lines : -(b + 1);
      if (!this.theme.carol) this.news.push(last ? 'head-out' : 'head'); // a carol is called by its name
    }
    this.fresh = false;
    const joined = unit === this.yours, carol = !joined && this.theme.carol;
    // A note of theirs at the end of the last two bars: these begin nearer to it. What everybody knows stays, and so does an end.
    const leant = !!this.hint && !joined && !carol && unit.length > 1 && this.theme.units.includes(unit) && !unit.some((n) => n.land !== undefined);
    if (leant) unit = leanTo(unit, this.hint, this.bar);
    this.hint = null;
    this.landed = unit.length ? this.swing(b + unit.at(-1).t) : b;
    const who = this.themeFor, line = carol && this.inTheme(b) ? unit : fit(unit, (t) => this.chordAt(this.swing(b + t))); // a carol as it is written, on its own chords
    const number = joined || leant ? ++this.lines : this.themeLine;
    this.keep(who[0], 'theme', line.map((n) => ({ ...n, beat: this.swing(b + n.t) })));
    for (const { t, dur, midi, src } of line) {
      who.forEach((inst, i) => this.queue.push({
        beat: this.lean(b + t), dur: this.swing(b + t + dur) - this.lean(b + t), inst, tag: 'solo', vel: i ? 0.55 : 0.8, midis: [midi], line: number, how: 'theme', by: 'rules', ...(joined ? { joined } : {}), ...(leant ? { leant } : {}), ...(carol ? { carol } : {}), ...(src === undefined ? {} : { src }),
      }));
    }
  }

  // ---- applause: more of that

  /** Remember a line the band is about to play. `root` is the one it was made from, if somebody liked that. */
  keep(inst, kind, notes, root = null, how = null) {
    const line = notes.map(({ beat, dur, midi }) => ({ beat, dur, step: midi === undefined ? null : stepOf(this.chordAt(beat), midi) }));
    if (line.length) this.said = [...this.said, { inst, kind, root, how, notes: kind === 'drums' ? line : line.filter((n) => n.step !== null) }].slice(-6);
  }
  /** The visitor came in: the rest of it was never heard. */
  stopped(beat) {
    this.said = this.said.map((s) => ({ ...s, notes: s.notes.filter((n) => n.beat <= beat) })).filter((s) => s.notes.length);
  }

  /**
   * The visitor claps. It is for the line they have just heard, or are hearing: whoever
   * played it goes on with it, and it comes back later in the tune. It may be their own:
   * then the band answers as always, and keeps it. Returns that line, or null when there
   * was none.
   */
  praise(now) {
    const own = this.ownLine();
    const heard = [...this.said, ...(own ? [own] : [])].sort((a, b) => a.notes[0]?.beat - b.notes[0]?.beat).filter((s) => s.notes.length && s.notes[0].beat <= now && s.notes.at(-1).beat + s.notes.at(-1).dur > now - 8);
    // It takes people a moment: a line that has only just begun is not what they mean.
    const line = heard.findLast((s) => s.notes[0].beat <= now - (s === own ? 0 : 1.5)) ?? heard.at(-1);
    if (!line) return null;
    this.remember(line, now);
    let liked = line.root;
    if (!liked && line.kind !== 'drums' && line.notes.length > (line === own ? 1 : 2)) {
      const start = line.notes[0].beat;
      liked = { ...line, times: 0, notes: line.notes.map((n) => ({ ...n, beat: n.beat - Math.floor(start) })) };
      line.root = liked;
      this.liked = [...this.liked, liked].slice(-3);
    }
    const goesOn = line !== own && !this.playing && line.inst !== null && !this.inTheme(now) && now < this.outroAt - this.themeBeats - this.bar;
    if (liked && liked.times < TIMES) this.more = { liked, left: 2 };
    if (goesOn) {
      const turn = PARTS[this.part.id].trade || line.kind === 'reply' ? this.four : this.tune.part;
      // However long they clap, somebody else gets a turn after that.
      const from = this.encore?.inst === line.inst ? this.encore.from : now;
      this.encore = { inst: line.inst, from, until: Math.min((Math.floor(now / turn) + 1) * turn + this.four, Math.ceil(from / this.four) * this.four + 4 * this.four) };
      if (line.kind === 'reply') { // nobody is waiting for the visitor now: they have said it with their hands
        this.lastOff = -Infinity;
        this.soloFrom = 0;
      }
    }
    return { inst: line.inst, kind: line.kind, goesOn, notes: line.notes };
  }

  /** For the model to know them by: what they clapped for. Again for the same line is once more, not another one. */
  remember({ inst, kind, how, notes }, now) {
    let what = { inst, kind, how: how ?? null, beat: notes[0].beat, times: 1 };
    // An answer without a tune is no line, but if it is what they have just heard, it is what they mean.
    const r = this.reply;
    if (r && kind !== 'yours' && ['pad', 'space', 'hush'].includes(r.move) && r.start > what.beat && r.start <= now - 1 && r.end > now - 4) what = { inst: r.inst, kind: 'reply', how: r.move, beat: r.start, times: 1 };
    const same = this.praised.at(-1);
    if (same && same.beat === what.beat && same.kind === what.kind) same.times++;
    else this.praised = [...this.praised, what].slice(-4);
  }

  /** What the visitor is playing, or played last, as a line. At the drums it is no melody. */
  ownLine() {
    const notes = this.phrase.length ? this.melody() : this.remembered;
    if (!notes?.length || notes[0].midi === null) return null;
    const { n } = notes[0];
    return { inst: this.mine, kind: 'yours', n, notes: notes.map(({ beat, dur, step }) => ({ beat, dur, step })), root: this.liked.find((l) => l.kind === 'yours' && l.n === n) ?? null };
  }

  /** A line they liked, another way each time. */
  again(liked, b) {
    const first = liked.notes[0].beat, way = liked.times++ % 3;
    const phrase = way === 1 ? this.adorned(liked.notes) : liked.notes;
    return this.shape(phrase, ['lift', 'echo', 'answer'][way], b + (first % 1));
  }

  soloist(beat) {
    if (this.encore && beat >= this.encore.until) this.encore = null;
    if (this.encore && !(this.backing(beat) && this.encore.inst === this.mine)) return this.encore.inst;
    const at = Math.max(0, this.section);
    if (this.backing(beat)) { // somebody they can back
      const others = ['horn', 'piano'].filter((i) => i !== this.mine);
      return others[at % others.length];
    }
    const part = PARTS[this.part.id];
    return part.trade && Math.floor((beat % this.tune.part) / this.four) % 2 ? 'drums' : part.who;
  }

  // ---- the visitor

  /** Sit down at another instrument. Whoever played it steps back when the first note comes. */
  sit(inst) {
    this.mine = inst;
    this.role = null;
    this.userOff(this.nextBeat);
    this.phrase = [];
    this.onsets = [];
    this.singles = 0;
    this.turns = 0;
  }

  /** Returns the note to sound (nothing at the drums). `odd` pushes it a semitone off the scale. */
  userOn(beat, step, odd = false, id = 'one') {
    const one = this.mine === 'horn' || this.mine === 'bass';
    if (one) this.userOff(beat);
    const backed = this.backing(beat);
    const led = this.playing;
    const said = this.role === 'grace' ? this.phrase : []; // over the theme, until now
    let role = this.judge(beat, backed, led);
    if (role === 'lead' && !led && this.gracing(beat, said)) role = 'grace';
    this.onsets = [...this.onsets.slice(-15), beat];
    this.role = role;
    if (role === 'back' && !backed) this.startBacking();
    if (role === 'lead' && !led) { this.startLeading(beat); this.phrase = said; }
    if (role === 'grace') this.makeRoom();
    const before = this.phrase.at(-1);
    const ch = this.chordAt(beat);
    // A wrong note is worst in the bass, and on a strong beat: there it lands on the chord.
    const near = Math.round(beat);
    const safe = this.mine === 'bass' && !odd && near % (this.bar === 3 ? 3 : 2) === 0 && Math.abs(beat - near) < 0.25;
    const midi = this.mine === 'drums' ? null : noteAt(ch, safe ? nearestChordStep(ch, step) : step) + (odd ? 1 : 0);
    const note = { beat, step, odd, midi, n: ++this.count };
    this.down.set(id, note);
    this.hint = role === 'grace' && beat > this.landed - 0.1 ? note : null;
    if (this.mine === 'drums') this.keepGoing(this.nextBeat - 1, id, note); // what is left of this beat
    // A leap up: the drummer catches it on the next off-beat.
    if (role === 'lead' && this.mine !== 'drums' && before && step - before.step >= 4) {
      const at = this.swing(Math.floor(beat) + 0.5);
      this.drum(at > beat + 0.05 ? at : Math.floor(beat) + 1, 'snare', 0.55).src = note.n;
    }
    return this.mine === 'bass' ? midi - 24 : midi;
  }

  /** Let go of one note, or of all of them. */
  userOff(beat, id) {
    for (const [key, n] of this.down) {
      if (id !== undefined && key !== id) continue;
      this.down.delete(key);
      this.queue = this.queue.filter((e) => e.by !== key);
      if (this.walking === key) { this.cut('hand'); this.walking = null; }
      if (this.role !== 'lead' && this.role !== 'grace') continue;
      this.phrase.push({ beat: n.beat, dur: Math.max(0.1, beat - n.beat), step: n.step, odd: n.odd, midi: n.midi, n: n.n });
      if (this.role === 'lead') this.lastOff = beat; else this.graceOff = beat;
    }
  }

  /** Is this note only an ornament to the theme the band is playing? `said` is what came just before it. */
  gracing(beat, said) {
    if (!this.inTheme(beat) || !this.soloNow || this.replying(beat) || (this.mine !== 'horn' && this.mine !== 'piano')) return false;
    const notes = this.role === 'grace' ? [...said, ...this.down.values()] : [], many = notes.length + 1;
    const long = beat - Math.min(beat, ...notes.map((n) => n.beat));
    return many < GRACE.notes && (many < GRACE.few || long < GRACE.beats);
  }
  /** The theme goes on, but not on the visitor's own instrument. */
  makeRoom() {
    const who = this.themeFor, mine = (e) => e.tag === 'solo' && e.how === 'theme' && e.inst === this.mine;
    if (this.soloNow !== this.mine) { this.queue = this.queue.filter((e) => !mine(e)); return; }
    const taken = this.queue.some((e) => e.tag === 'solo' && e.inst === who[0]);
    this.queue = taken ? this.queue.filter((e) => !mine(e)) : this.queue.map((e) => (mine(e) ? { ...e, inst: who[0] } : e));
    this.soloNow = who[0];
  }
  /** They have said it. There is no answer to it; a whole figure goes into the theme. */
  graced(now) {
    const phrase = this.melody();
    this.phrase = [];
    this.role = null;
    if (phrase.length < 3) return;
    this.remembered = phrase;
    this.recalled = 0;
    this.heard = [...this.heard, phrase].slice(-MEMORY);
    this.weave(phrase, now);
  }

  /** Is the visitor leading or backing, now that one more note has come? */
  judge(beat, backed, led) {
    const all = [...this.onsets, beat];
    const gaps = all.slice(1).map((t, i) => t - all[i]);
    if (this.mine === 'piano') {
      const isChord = this.down.size > 0 && gaps.at(-1) <= 0.2;
      this.singles = isChord ? 0 : this.singles + 1;
      return isChord || (backed && this.singles < 4) ? 'back' : 'lead';
    }
    if (this.mine === 'bass') {
      return led || (gaps.length >= 7 && gaps.slice(-7).every((g) => g < 0.7)) ? 'lead' : 'back';
    }
    if (this.mine === 'drums') {
      // Two drums struck together are one hit.
      const hits = all.filter((t, i) => beat - t < 4 && (i === 0 || t - all[i - 1] > 0.15)).length;
      return led || hits >= 14 ? 'lead' : 'back';
    }
    return 'lead';
  }

  startLeading(beat) {
    if (this.replying(beat)) this.news.push('cut-in');
    else if (this.reply && beat - this.reply.end < 8) this.turns++;
    else this.turns = 0;
    if (this.turns >= 2) this.news.push('trading');
    if (this.mine === 'horn') this.news.push('comping');
    this.cut('reply');
    this.cut('solo');
    this.cut('fill');
    this.gap = null;
    this.cut('comp', beat + 1);
    if (this.mine === 'bass') this.cut('walk');
    if (this.mine === 'drums') this.cut('time');
    const last = this.answers.at(-1);
    if (last && last.came === null) last.came = beat - last.end;
    this.reply = null;
    this.quiet = null;
    this.phrase = [];
    this.section = -1;
    this.planned = this.idea = null;
    this.soloFrom = 0;
    this.more = this.encore = null;
    this.stopped(beat);
  }

  startBacking() {
    this.phrase = [];
    this.lastOff = -Infinity; // no waiting: somebody can solo over this at once
    this.cut({ piano: 'comp', bass: 'walk', drums: 'time' }[this.mine]);
    if (this.mine !== 'bass') this.cut('fill');
    if (this.reply?.inst === this.mine) { this.cut('reply'); this.reply = null; }
    if (this.soloNow && this.soloNow !== 'horn' && this.soloNow !== 'piano' || this.soloNow === this.mine || (this.inTheme(this.nextBeat) && this.singers.includes(this.mine))) {
      this.cut('solo');
      this.soloFrom = 0;
      this.stopped(this.nextBeat);
    }
    this.news.push(`backing-${this.mine}`);
  }

  // ---- time passing

  /** Start with an introduction, so that the tune's top falls where it ends. */
  begin({ intro = 'band', opener = 0, ending = 'ring' } = {}) {
    this.intro = INTROS[intro];
    this.opener = opener;
    this.introEnd = this.tune.beats;
    this.nextBeat = this.introEnd - this.intros;
    this.times = this.tune.times * (this.background ? LONGER : 1);
    this.setEnding(this.introEnd + this.times * this.tune.beats, ending);
    return this.nextBeat;
  }

  /** The next tune, opened and closed in a way of its own. What they know of the visitor stays. */
  play(tune, now) {
    const any = (list) => list[Math.floor(this.rng() * list.length)];
    const slow = tune.feel === 'ballad';
    this.tune = tune;
    this.compBar = [];
    if (tune.feel === 'funk') this.riff = Math.floor(this.rng() * RIFFS.length);
    this.queue = [];
    this.override = this.advice = this.asked = this.quiet = this.reply = this.soloNow = this.planned = this.role = null;
    this.wasAlone = false;
    this.section = -1;
    this.soloFrom = this.turns = this.heat = 0;
    this.singers = any(slow ? [['horn'], ['piano']] : [['horn'], ['piano'], ['horn', 'piano'], ['horn', 'piano']]);
    this.fresh = this.quoted = false;
    this.more = this.encore = this.idea = this.yours = this.gap = null;
    this.shouts = { last: -Infinity, bar: -Infinity };
    this.landed = Infinity;
    this.hint = null;
    this.newTheme();
    this.said = [];
    this.liked = [];
    this.recalled += 6; // and they begin to forget it
    this.remembered &&= this.remembered.map((n) => ({ ...n, beat: n.beat - 1e4 * this.bar })); // long ago: not what they clap for now
    this.down.clear();
    this.walking = null;
    this.phrase = [];
    const top = this.begin({
      intro: any(slow ? ['bass', 'piano'] : Object.keys(INTROS).filter((i) => i !== 'drums' || !this.background)),
      opener: any(slow || this.background ? [0, 1] : OPENERS),
      ending: any(slow || this.background ? ['ring'] : tune.feel === 'swing' ? ['ring', 'stop', 'plink'] : ['ring', 'stop']),
    });
    // The clock starts again, and what they remember moves with it.
    this.onsets = this.onsets.map((t) => t + top - now);
    for (const a of this.answers) { a.end += top - now; a.came ??= undefined; }
    this.lastOff = -Infinity;
    return top;
  }

  setEnding(from, how) {
    this.outroAt = from;
    this.ending = this.tune.ending(from);
    this.endingKind = how;
    this.lastHit = from + 2 * this.bar + ENDINGS[how];
    this.over = this.lastHit + (this.tune.feel === 'ballad' ? 4 : how === 'ring' ? 4 : 2);
  }

  /** End soon: at the next four bars, whatever is left of the tune. */
  finish(now) {
    const from = Math.max(this.introEnd + this.four, Math.ceil((now + 1) / this.four) * this.four);
    if (from < this.outroAt) this.setEnding(from, this.endingKind);
  }

  /** Applause in the middle of it. They like that, and play up. */
  cheer(much = 0.1) { this.heat = Math.min(1, this.heat + much); }

  /**
   * How exciting it is just now, from 0 to 1, for whoever hears it from outside: how lively
   * they play, how much they and the visitor have had to say to each other, and applause.
   */
  thrill(beat) {
    const lively = (this.energy / (this.tune.feel === 'ballad' ? 0.6 : 1) - 0.2) / 0.65; // a ballad is quiet, and can be as good
    const talk = this.answers.filter((a) => beat - a.end < 40).length / 3;
    const part = (x) => Math.max(0, Math.min(1, x));
    return part(0.5 * part(lively) + 0.35 * part(talk) + 0.4 * this.heat);
  }

  /** Where in the evening this is, for showing. `time` counts from 1; `done` goes from 0 to 1. */
  where(beat) {
    const { introEnd, outroAt, over, tune } = this;
    if (beat < introEnd) return { in: 'intro', done: Math.max(0, 1 - (introEnd - beat) / this.intros) };
    if (beat >= over) return { in: 'over', done: 1 };
    if (beat >= outroAt) return { in: 'outro', done: (beat - outroAt) / (over - outroAt) };
    const at = (beat - introEnd) / tune.beats;
    return { in: 'tune', time: Math.floor(at) + 1, times: Math.ceil((outroAt - introEnd) / tune.beats), done: at % 1 };
  }

  /** Bring the band up to `now`, with its playing decided as far as `until`. */
  advance(now, until) {
    if (this.nextBeat < now - 4) this.nextBeat = Math.floor(now); // the page slept
    if (this.held?.odd && this.mine === 'bass') this.bendHarmony(now);
    else if (this.playing && this.held) { if (this.mine !== 'drums') this.bendHarmony(now); }
    else if (this.playing && now - this.lastOff > PHRASE_GAP) {
      if (now < this.outroAt - 2) this.answer(now);
      else this.phrase = []; // no new conversation while they are ending
    }
    if (this.role === 'grace' && !this.down.size && now - this.graceOff > PHRASE_GAP) this.graced(now);
    while (this.nextBeat < until) this.beat(this.nextBeat++);
  }

  take(now, until) {
    const due = this.queue.filter((e) => e.beat < until);
    this.queue = this.queue.filter((e) => e.beat >= until);
    return due.filter((e) => e.beat > now - 0.15).sort((a, b) => a.beat - b.beat);
  }

  takeCuts() { return this.cuts.splice(0); }
  takeNews() { return this.news.splice(0); }

  cut(tag, before = Infinity) {
    this.queue = this.queue.filter((e) => e.tag !== tag || e.beat >= before);
    this.cuts.push(tag);
  }

  bendHarmony(now) {
    const held = this.held;
    const { midi, beat } = held;
    if (now - beat < HELD_ODD) return;
    const at = Math.max(now + 0.1, this.swing(Math.ceil(now * 2) / 2));
    const under = this.chordAt(at);
    if (held.bent === this.written(at).start || !isOdd(under, midi)) return;
    const written = this.written(at);
    held.bent = written.start;
    const chord = reharmonise(under, midi);
    this.override = { chord, until: written.start + written.length };
    this.cut('comp');
    Object.assign(this.comp(at, 1.5, 0.75, 'comp'), { bends: held.n, until: this.override.until });
    this.news.push('reharmonise');
  }

  // ---- the answer

  /** In order, and of notes struck together only the top one: that is the tune. */
  melody() {
    return [...this.phrase].sort((a, b) => a.beat - b.beat || a.step - b.step).reduce((line, n) => {
      const last = line.at(-1);
      if (!last || this.mine === 'drums' || n.beat - last.beat > 0.12) line.push(n);
      else if (n.step > last.step) line[line.length - 1] = n;
      return line;
    }, []);
  }

  answer(now) {
    const phrase = this.melody();
    this.remembered = phrase;
    this.recalled = 0;
    this.phrases++;
    if (this.open(now) && !(this.theme.seeded && phrase.length < 3)) { // a note or two more do not change it again
      this.takeUp(phrase);
      this.heard = [...this.heard, phrase].slice(-MEMORY);
      this.phrase = [];
      return;
    }
    const move = this.choose(phrase);
    this.phrase = [];
    this.heard = [...this.heard, phrase].slice(-MEMORY);
    // Same place in the beat as they started, on the next beat there is time for.
    const inBeat = phrase[0].beat - Math.floor(phrase[0].beat);
    const start = Math.ceil(now + 0.15 - inBeat) + inBeat;
    const bar = Math.ceil(start); // for what starts on a beat
    const low = phrase.reduce((s, n) => s + n.step, 0) / phrase.length < 4;
    const inst = this.answerer(low);
    this.cut('comp');
    this.reply = { start: now, end: start + 2, move, inst };
    const from = { line: ++this.lines, src: phrase.at(-1).n, how: move, by: this.chosenBy }; // an answer without a tune is to where they stopped
    if (move === 'pad') {
      this.reply.inst = 'piano';
      for (const d of [0, this.bar]) Object.assign(this.comp(this.swing(bar + d), this.bar - 0.4, 0.6, 'reply'), from);
      this.reply.end = bar + 2 * this.bar - 1;
    } else if (move === 'space') {
      this.reply.inst = 'drums';
      for (const e of this.fill(bar, this.bar, 'reply')) Object.assign(e, from);
      this.reply.end = bar + this.bar;
    } else if (move === 'hush') {
      const quiet = Math.ceil(now);
      this.quiet = { from: quiet, until: quiet + this.bar };
      this.reply.inst = null;
      this.reply.end = quiet + this.bar;
      this.news.push('hush');
    } else {
      const notes = this.compose(phrase, move, now, start, inst);
      for (const n of notes) {
        this.queue.push({
          beat: n.beat, dur: n.dur, inst: n.inst, tag: 'reply', vel: move === 'pounce' || move === 'unison' ? 0.95 : 0.85,
          midis: [n.inst === 'bass' ? n.midi - 24 : n.midi], line: from.line, src: n.src, how: move, by: from.by,
        });
      }
      const lead = notes.filter((n) => n.inst === notes[0].inst);
      this.keep(notes[0].inst, 'reply', lead, null, move);
      this.reply.end = Math.max(...notes.map((n) => n.beat + n.dur));
      if (inst === 'piano' && move !== 'unison') this.comp(notes[0].beat, 0.8, 0.4, 'reply');
      if (this.mine !== 'drums') this.fill(Math.ceil(this.reply.end), move === 'lift' ? 2 : 1, 'reply');
      if (move === 'lift' || move === 'unison') this.energy = Math.min(1, this.energy + 0.3);
      if (move === 'unison') this.news.push('unison');
      if (move === 'recall') this.news.push('remembered');
    }
    this.weave(phrase);
    this.lastMove = move;
    this.replies++;
    this.answers = [...this.answers, { move, by: this.chosenBy, end: this.reply.end, came: null }].slice(-MEMORY);
  }

  /** The notes of an answer: { beat, dur, midi, inst }. */
  compose(phrase, move, now, start, inst) {
    const by = (notes, who = inst) => notes.map((n) => ({ ...n, inst: who }));
    const others = ['horn', 'piano', 'bass'].filter((i) => i !== this.mine);
    const last = phrase.at(-1);
    if (move === 'tail') {
      const bit = phrase.slice(-3);
      const span = last.beat - bit[0].beat;
      const every = Math.max(1, Math.ceil(span * 2 + 1) / 2); // beats from one time to the next
      const dir = last.step > 9 ? -1 : 1;
      const times = every * 3 <= 8 ? 3 : 2;
      return by(this.place(Array.from({ length: times }, (_, k) => bit.map((n) => ({
        beat: start + k * every + n.beat - bit[0].beat, dur: Math.min(n.dur, 1), step: n.step + dir * k, odd: n.odd, src: n.n,
      }))).flat()));
    }
    if (move === 'finish') {
      const from = Math.ceil(now + 0.15);
      const rhythm = CLOSES[Math.floor(this.rng() * CLOSES.length)];
      const dir = last.step > 9 ? -1 : last.step < 5 ? 1 : last.step > phrase[0].step ? -1 : 1;
      return by(this.place(rhythm.map((t, i) => {
        const beat = this.swing(from + t);
        const dur = i === rhythm.length - 1 ? 1.6 : (this.swing(from + rhythm[i + 1]) - beat) * 0.95;
        return { beat, dur, step: last.step + dir * (i + 1), src: i ? undefined : last.n }; // it goes on from there
      })));
    }
    if (move === 'pounce') return by(this.shape(phrase.slice(-4), 'echo', this.swing(Math.ceil((now + 0.15) * 2) / 2)));
    if (move === 'voices') {
      const notes = this.shape(phrase, 'echo', start);
      const half = Math.ceil(notes.length / 2);
      const second = others.filter((i) => i !== inst)[0];
      return [...by(notes.slice(0, half)), ...by(notes.slice(half), second)];
    }
    if (move === 'bones') {
      const main = phrase.filter((n, i) => i === 0 || Math.floor(n.beat) !== Math.floor(phrase[i - 1].beat));
      return by(this.shape(main.map((n, i) => ({ ...n, dur: ((main[i + 1]?.beat ?? n.beat + 2) - n.beat) * 0.95 })), 'echo', start));
    }
    if (move === 'adorn') {
      return by(this.shape(this.adorned(phrase), 'echo', start));
    }
    if (move === 'recall') {
      const old = this.heard.slice(0, -2); // not what they have just played: something from before
      return by(this.shape(old[Math.floor(this.rng() * old.length)], 'echo', start));
    }
    if (move === 'unison') {
      const notes = this.shape(phrase, 'echo', start);
      if (this.mine !== 'drums') notes.forEach((n, i) => this.drum(n.beat, i === notes.length - 1 ? 'crash' : i % 2 ? 'snare' : 'kick', 0.6, 'reply'));
      return others.flatMap((who) => by(notes, who));
    }
    return by(this.shape(phrase, move, start));
  }

  /** With a note slipped in wherever there is room. */
  adorned(phrase) {
    return phrase.flatMap((n, i) => {
      const next = phrase[i + 1];
      const gap = next ? next.beat - n.beat : 0;
      if (gap < 0.7) return [n];
      const step = n.step + (next.step > n.step ? 1 : -1);
      return [{ ...n, dur: gap * 0.45 }, { beat: n.beat + gap / 2, dur: gap * 0.45, step, odd: false }];
    });
  }

  /** Who answers: never the visitor's own instrument, and a low line may get a low answer. */
  answerer(low) {
    if (this.mine === 'bass') return this.rng() < 0.7 ? 'horn' : 'piano';
    if (this.mine === 'drums') return 'horn'; // their rhythm, turned into a tune
    if (low && this.rng() < 0.6) return 'bass';
    return this.mine === 'piano' ? 'horn' : 'piano';
  }

  /** Was this one of the last `n` answers? */
  lately(move, n) { return this.answers.slice(-n).some((a) => a.move === move); }

  /** The decision: how to answer this phrase. A model's advice if it came in time, else the rules. */
  choose(phrase) {
    this.chosenBy = 'rules';
    if (this.replies === 0) return 'echo'; // the first time, be unmistakable
    const rules = possible(phrase, this, this.chordAt(phrase.at(-1).beat));
    const said = this.advised(`answer ${this.lastOff}`, rules);
    if (said) this.chosenBy = 'model';
    // Squared, so that what fits best comes up most.
    const weights = Object.fromEntries(Object.entries(said ?? rules).map(([k, v]) => [k, v * v]));
    if (weights[this.lastMove]) weights[this.lastMove] *= 0.25;
    return this.draw(weights) ?? 'echo';
  }

  /** One of these by chance, as often as it weighs. The same choice every time would get old. */
  draw(weights) {
    const entries = Object.entries(weights);
    let r = this.rng() * entries.reduce((s, [, v]) => s + v, 0);
    for (const [k, v] of entries) if ((r -= v) < 0) return k;
    return entries.at(-1)?.[0];
  }

  nextPart(b) {
    this.section++;
    const said = this.advised(`part ${b / this.tune.part}`, this.soloists);
    this.chosen = !!said; // and nothing of it has been played yet
    this.planned = said ? { id: this.draw(said), energy: this.advice.energy ?? 0.5 } : null;
    if (!said && this.parts.at(-1) === this.part.id) this.section++; // a model has just had this one
    this.parts = [...this.parts, this.part.id].slice(-MEMORY);
  }

  // ---- a model's advice
  //
  // It is asked in the short quiet before a phrase counts as over, so that the answer is
  // there when it is needed. The band never waits for it.

  /** Something to ask a model now: { key, state, questions }, or null. Each thing once. */
  wants(now) {
    const { part } = this.tune;
    if (now >= this.outroAt - 2) return null;
    let key = null, slip;
    if (this.playing && !this.down.size && now - this.lastOff >= THINK && this.replies > 0 && !this.open(now)) {
      key = `answer ${this.lastOff}`;
      slip = () => answerSlip(this, this.melody(), now);
    } else if (this.soloNow && this.idle(now) && !this.backing(now) && now % part >= part - 2 * this.bar && now + part / 2 < this.outroAt && !this.inTheme((Math.floor(now / part) + 1) * part) && now - this.lastOn < FRESH) {
      key = `part ${Math.floor(now / part) + 1}`;
      slip = () => partSlip(this, now);
    }
    if (!key || key === this.asked) return null;
    this.asked = key;
    return { key, ...slip() };
  }

  /** What it said: `weights` by option, and for a part the energy from 0 to 1. */
  advise(key, weights, energy) { if (key === this.asked) this.advice = { key, weights, energy }; }

  /** The advice on this, kept to what is possible; null when there is none to use. */
  advised(key, allowed) {
    if (this.advice?.key !== key) return null;
    const ok = Object.entries(this.advice.weights).filter(([k, v]) => k in allowed && v > 0);
    return ok.length ? Object.fromEntries(ok) : null;
  }

  /** Their rhythm, with the pitches changed the way `move` asks. */
  shape(phrase, move, start) {
    const tail = phrase.slice(-10).filter((n) => phrase.at(-1).beat - n.beat < 7);
    const first = tail[0];
    const high = tail.reduce((s, n) => s + n.step, 0) / tail.length > 11;
    const move2 = move === 'lift' ? 2 : 0;
    return this.place(tail.map((n, i) => ({
      beat: start + n.beat - first.beat,
      dur: Math.min(n.dur, 3),
      step: (move === 'answer' ? 2 * first.step - n.step : n.step + move2) - (high ? 3 : 0) - (move === 'echo' && i === tail.length - 1 ? 1 : 0),
      odd: n.odd,
      src: n.n,
    })));
  }

  /** Steps on the keyboard turned into notes of the chords they fall on, coming to rest on the last. */
  place(line) {
    return line.map((n, i) => {
      const ch = this.chordAt(n.beat);
      const end = i === line.length - 1;
      const step = Math.max(0, Math.min(17, end ? nearestChordStep(ch, n.step) : n.step));
      // An odd note that passes by is kept; one to land on is not.
      return { beat: n.beat, dur: n.dur, src: n.src, midi: noteAt(ch, step) + (n.odd && !end ? 1 : 0) };
    });
  }

  // ---- one beat of everybody

  beat(b) {
    if (b >= this.over) { this.soloNow = null; return; }
    for (const [id, n] of this.down) this.keepGoing(b, id, n);
    if (b >= this.outroAt) return this.playOutro(b, b - this.outroAt);
    if (b < this.introEnd) return this.playIntro(b, this.intros - (this.introEnd - b));
    if (b === this.introEnd && this.tune.feel !== 'ballad') this.drum(b, 'crash', 0.6);
    const idle = this.idle(b);
    const theme = this.inTheme(b);
    if (this.turning && (!theme || (b - this.themeFrom(b)) % (2 * this.bar) === 0)) this.newTheme();
    if (theme && b === Math.max(this.introEnd + this.themeBeats, this.outroAt - this.themeBeats)) this.themeLine = null; // it comes back
    // It goes on soon after the visitor, and at once with what they began.
    const sung = theme && !this.playing && !this.replying(b) && (idle || this.fresh || b - this.lastOff > 4);
    if (idle && !theme && b % this.tune.part === 0) this.nextPart(b);
    const half = sung && this.soloNow && (b - this.themeFrom(b)) % (2 * this.bar) !== 0; // whoever is in the middle of two bars of it plays them out
    const solo = half ? this.soloNow : sung ? this.themeFor[0] : idle && !theme ? this.soloist(b) : null;
    if (solo !== this.soloNow && (solo === 'bass' || solo === 'drums')) this.news.push(`${solo}-solo`);
    // Their lines are made some bars ahead: what is left of them ends with their turn.
    if (solo !== this.soloNow) {
      this.queue = this.queue.filter((e) => (e.tag !== 'solo' && e.tag !== 'fill') || e.beat < b);
      this.soloFrom = Math.min(this.soloFrom, b);
    }
    this.soloNow = solo;
    const who = this.leader(b);
    const alone = who === 'drums' && !this.replying(b) && !this.playing; // a drum solo by the band: the others count, and wait

    const form = (b % this.tune.beats) / this.tune.beats;
    let goal = 0.35 + 0.2 * Math.sin(form * Math.PI);
    if (this.playing) goal = Math.min(1, 0.35 + this.phrase.length * 0.05);
    else if (this.backing(b)) goal = Math.min(1, 0.3 + this.onsets.filter((t) => b - t < 4).length * 0.05);
    else if (theme) goal = b >= this.outroAt - this.themeBeats ? 0.65 : 0.45;
    else if (idle) goal = this.part.energy;
    if (this.tune.feel === 'ballad') goal *= 0.6;
    if (this.background && !this.playing) goal *= 0.8;
    goal = Math.min(1, goal + this.heat * 0.5);
    this.heat *= 0.97;
    this.energy += (goal - this.energy) * 0.15;

    if (this.wasAlone && !alone) { this.drum(b, 'crash', 0.75); this.drum(b, 'kick', 0.7); } // together again
    this.wasAlone = alone;
    this.shout(b, who);
    if (!alone) {
      this.playBass(b, who);
      this.playComp(b, who);
    }
    this.playDrums(b, who, alone);
    if (theme) {
      const { carol } = this.theme, unit = 2 * this.bar;
      const at = carol ? b - this.themeFrom(b) : (b - this.introEnd) % this.tune.beats;
      const back = b >= this.outroAt - this.themeBeats;
      // Near the end of it, what the visitor liked best is in it too.
      const left = back ? (this.outroAt - b) / unit : 0;
      const loved = !carol && this.liked.findLast((l) => l.kind !== 'theme'), dear = left === 2 && loved;
      const long = this.themeBeats / unit >= 8;
      // And so is what they played, also without a clap: in a long one twice, unless they began the tune.
      const yours = left === (loved ? (long ? 6 : 3) : 2) || (left === 6 && long && !carol && !this.theme.seeded) ? this.yours : null;
      if (sung && at % unit === 0) this.playTheme(b, dear ? unitFrom(dear.notes, this.tune, this.rng) : yours ?? this.theme.units[at / unit], back);
    } else if (solo === 'drums') { if (b % this.four === 0) this.playDrumSolo(b); }
    else if (solo && b % this.bar === 0 && b >= this.soloFrom && this.turnEnds(b) - b >= 2 * this.bar) this.playSolo(b);
  }

  playIntro(b, count) {
    if (count < this.bar) return this.background ? this.lead(b, count) : this.drum(b, 'click', 0.9);
    const who = this.leader(b);
    const { bass, piano, drums } = this.intro;
    if (count >= bass * this.bar) this.playBass(b, who);
    if (count === piano * this.bar && piano < bass && !(this.mine === 'piano' && this.backing(b))) this.comp(b, this.bar - 0.6, 0.5, 'comp'); // alone, it says where the beat is
    else if (count >= piano * this.bar) this.playComp(b, who);
    if (count >= drums * this.bar) this.playDrums(b, who, false);
    if (this.intro === INTROS.drums && count === this.bar && !(this.mine === 'drums' && who)) this.playDrumIntro(b);
  }

  /** Instead of counting in: the piano finds its way to the key of this tune, softly, in two chords. */
  lead(b, count) {
    if ((count !== 0 && count !== 2) || (this.mine === 'piano' && (this.playing || this.backing(b)))) return;
    const { home, minor, bar } = this.tune;
    const ch = transpose(chord(count ? (minor ? 'G7b9' : 'G7') : minor ? 'Dm7b5' : 'Dm7'), home);
    const low = 43 + ((ch.root - 43 + 120) % 12), midis = voicing(ch, count ? this.lastVoicing : null, 74);
    this.lastVoicing = midis;
    // One finger after another, the lowest first.
    [low, ...midis.filter((m) => m > low)].forEach((m, i) => this.queue.push({ beat: b + i * 0.07, dur: (count ? bar - 2 : 2) - i * 0.07 + 0.1, inst: 'piano', tag: 'comp', vel: 0.42, midis: [m] }));
  }

  /** Three bars of drums: a bar said, said again lower, and a roll up to the band. */
  playDrumIntro(b) {
    const size = this.bar;
    const beats = size === 3 ? BEATS3 : BEATS;
    const rhythm = beats[Math.floor(this.rng() * beats.length)];
    for (const bar of [0, 1]) {
      rhythm.forEach((t, i) => this.drum(this.swing(b + bar * size + t), i % 3 === 2 ? 'kick' : ['snare', 'tom', 'floor'][bar + (i % 2)], 0.5 + 0.2 * this.rng(), 'solo'));
      for (const t of size === 3 ? [1] : [1, 3]) this.drum(b + bar * size + t, 'hat', 0.5, 'solo');
    }
    const { grid } = this, hits = size * grid;
    for (let i = 0; i < hits; i++) this.drum(b + 2 * size + i / grid, i < hits / 2 ? 'snare' : i < hits * 0.75 ? 'tom' : 'floor', 0.3 + i * (0.54 / hits), 'solo');
  }

  /** The last turn round the chords, and the last chord. */
  playOutro(b, i) {
    if (i === 0) {
      this.override = null;
      this.soloFrom = 0;
      this.news.push('tag');
    }
    this.soloNow = this.playing || i >= 2 * this.bar ? null : this.mine === 'horn' ? 'piano' : 'horn';
    if (i > 2 * this.bar) return;
    if (i === 2 * this.bar) return this.land(b);
    const who = this.leader(b);
    this.energy += ((this.tune.feel === 'ballad' ? 0.25 : 0.8) - this.energy) * 0.2;
    this.playBass(b, who);
    this.playComp(b, who);
    this.playDrums(b, who, false);
    if (i === 0 && this.soloNow) { // the first of the theme once more, or a line
      if (this.theme) this.playTheme(b, this.theme.units[0], true);
      else this.playSolo(b);
    }
    if (i === 2 * this.bar - 1 && this.tune.feel !== 'ballad') this.fill(b, 1, 'end');
  }

  /** Everybody on the last chord, together. */
  land(b) {
    const ch = this.written(b).chord;
    const push = (beat, dur, inst, midis, vel) => this.queue.push({ beat, dur, inst, tag: 'end', vel, midis });
    const low = this.near(ch.root);
    const chord = voicing(ch, this.lastVoicing, 74);
    const top = noteAt(ch, nearestChordStep(ch, 11));
    const slow = this.tune.feel === 'ballad';
    if (this.endingKind === 'plink') {
      // Three small chords up high, as Count Basie liked to end, and then the whole band once.
      push(b, 1.5, 'bass', [low], 0.8);
      this.drum(b, 'kick', 0.5, 'end');
      for (const t of [1, 2, 3]) push(b + t, 0.25, 'piano', voicing(ch, null, 74).map((m) => m + 12), 0.3);
    }
    const at = this.endingKind === 'plink' ? this.swing(this.lastHit) : b;
    const long = slow ? 5 : this.endingKind === 'ring' ? 4 : 0.35;
    if (slow) chord.forEach((m, i) => push(at + i * 0.14, long, 'piano', [m], 0.5)); // one finger after another
    else push(at, long, 'piano', chord, 0.85);
    push(at, long, 'bass', [low], 0.9);
    if (this.mine !== 'horn' || b - this.lastOn > 12) push(at + (slow ? 1 : 0), slow ? 3.5 : long, 'horn', [top], 0.75); // the last word is the visitor's, if they are there
    if (slow) { this.drum(at, 'swish', 0.6, 'end'); this.drum(at + 1, 'splash', 0.35, 'end'); return; }
    this.drum(at, 'kick', 0.9, 'end');
    this.drum(at, long > 1 ? 'crash' : 'snare', 0.8, 'end');
    if (long > 1 && !this.background) for (let i = 0; i < 8; i++) this.drum(at + 0.5 + i / 3, i % 2 ? 'floor' : 'snare', 0.35 - i * 0.03, 'end');
  }

  /** A key is still down: its player goes on by itself. Not when they solo, and not from a note played off on purpose. */
  keepGoing(b, id, held) {
    if (this.role !== 'back' || b < this.introEnd - this.intros + this.bar || b >= this.outroAt + 2 * this.bar) return; // not into the count, or the last chord
    if (this.mine === 'drums') {
      const hit = KIT[held.step];
      for (const t of (this.bar === 3 ? GROOVE3 : GROOVE)[hit]) {
        const beat = this.swing(b + (t % 1));
        if (Math.floor(t) !== b % this.bar || beat < held.beat + HOLD) continue;
        this.queue.push({ beat, dur: 0.2, inst: 'drums', tag: 'hand', by: id, hit, vel: (t % 1 ? 0.5 : 0.65) + (held.odd ? 0.25 : 0) });
      }
    } else if (this.mine === 'bass' && !held.odd && b >= held.beat + HOLD) {
      this.walking = id;
      this.walk(b, 'hand', held.midi - 24);
    }
  }

  playBass(b, who) {
    if (who === 'bass' || (this.mine === 'bass' && this.backing(b))) return;
    this.walk(b, 'walk');
  }

  /** One beat of a bass line. With `around`, it stays near that note. */
  walk(b, tag, around) {
    const near = (pc) => this.near(pc, around);
    const { start, length } = this.written(b);
    const ch = this.chordAt(b);
    const i = b - start;
    const { feel } = this.tune;
    const push = (beat, dur, m, vel) => this.queue.push({ beat, dur, inst: 'bass', tag, vel, midis: [m] });
    if (feel === 'funk' || (feel === 'modal' && this.energy < 0.5)) {
      // A line that comes round every two bars. The modal one starts to walk when things get going.
      const root = near(ch.root);
      const within = (m) => (m > 52 ? m - 12 : m);
      const line = feel === 'funk' ? RIFFS[this.riff] : PEDAL;
      for (const [t, above, dur] of line) {
        if (Math.floor(t) !== b % 8) continue;
        const note = above === null ? near(this.written(b + 1).chord.root) - 1 : within(root + above - (above > 7 && root > 36 ? 12 : 0));
        // Its fifth and seventh, as this chord has them.
        const fits = above === null || above === 12 || above === 0 ? note : note + ([0, -1, 1].find((d) => !isOdd(ch, note + d)) ?? 0);
        push(this.swing(b + (t % 1)), dur, fits, t % 4 ? 0.7 : 0.9);
      }
      this.lastBassChord = ch;
      if (!around) this.lastBass = Math.min(40, root);
      return;
    }
    if (feel === 'waltz' && this.energy < 0.5) {
      // In one: a long note to the bar, and now and then a step towards the next.
      if (i === 0) push(b, this.rng() < 0.6 ? 2.7 : 1.8, this.lastBass = near(ch.root), 0.85);
      else if (i === 2 && this.rng() < 0.45) push(b, 0.9, near(noteAt(ch, nearestChordStep(ch, 4)) % 12), 0.6);
      this.lastBassChord = ch;
      return;
    }
    if (feel === 'ballad' || feel === 'bossa') {
      // Half as many notes: the root and the fifth. In a bossa each is led into by a short one.
      if (b % 2) return;
      const midi = near(i === 0 || (this.override && this.lastBassChord !== ch) ? ch.root : noteAt(ch, nearestChordStep(ch, 4)) % 12);
      this.lastBassChord = ch;
      this.lastBass = midi;
      push(b, feel === 'bossa' ? 1.35 : 1.85, midi, 0.8);
      if (feel === 'bossa') push(b + 1.5, 0.45, near(this.written(b + 2).start === b + 2 ? this.written(b + 2).chord.root : midi % 12), 0.55);
      else if (this.rng() < 0.2) push(this.swing(b + 1.5), 0.4, midi, 0.45);
      return;
    }
    let midi;
    if (i === 0 || (this.override && this.lastBassChord !== ch)) {
      midi = near(ch.root);
    } else if (i === length - 1) {
      const next = near(this.written(b + 1).chord.root);
      midi = next + (this.rng() < 0.5 ? 1 : -1);
    } else {
      const step = nearestChordStep(ch, i === 1 ? 2 + Math.floor(this.rng() * 3) : 4);
      midi = near(noteAt(ch, step) % 12);
    }
    this.lastBassChord = ch;
    this.lastBass = midi;
    this.queue.push({ beat: b, dur: 0.9, inst: 'bass', tag, vel: 0.75 + 0.15 * this.rng(), midis: [midi] });
    if (this.rng() < 0.08) {
      this.queue.push({ beat: this.swing(b + 0.5), dur: 0.3, inst: 'bass', tag, vel: 0.45, midis: [midi] });
    }
  }

  near(pc, around = this.lastBass) {
    let best = 36;
    for (let m = 28; m <= (around > 50 ? 60 : 50); m++) {
      if (m % 12 === pc && (best % 12 !== pc || Math.abs(m - around) < Math.abs(best - around))) best = m;
    }
    return best;
  }

  /** Under a visitor at the drums: hardly heard, but it shows where the beat is. */
  keepPulse(b) {
    if (this.tune.feel === 'ballad') return this.drum(b, 'sweep', 0.35);
    this.drum(b, 'ride', 0.18);
    if (this.bar === 3 ? b % 3 === 1 : b % 2) this.drum(b, 'hat', 0.3);
  }

  playDrums(b, who, alone) {
    const e = this.energy;
    const back = this.bar === 3 ? b % 3 === 1 : b % 2 === 1; // where the foot closes the hi-hat
    if (this.quiet && b >= this.quiet.from) {
      if (b < this.quiet.until) return;
      this.quiet = null;
      this.drum(b, 'crash', 0.6);
      this.drum(b, 'kick', 0.6);
    }
    if (this.mine === 'drums' && (this.playing || this.backing(b))) return this.keepPulse(b);
    if (alone || who === 'bass') {
      // Only enough to keep the place.
      if (back) this.drum(b, 'hat', 0.45);
      if (who === 'bass' && (this.playing || b % this.bar === 0)) this.drum(b, 'ride', 0.25); // a visitor gets every beat
      return;
    }
    const { feel, part } = this.tune;
    if (b % part === part - 1 && feel !== 'ballad' && !this.shouting(b)) this.fill(b, 1, 'time');
    if (b % part === 0) this.drum(b, feel === 'ballad' ? 'splash' : 'crash', feel === 'ballad' ? 0.25 : 0.3 + 0.3 * e);
    if (feel === 'ballad') {
      this.drum(b, b % 2 ? 'swish' : 'sweep', 0.5 + 0.2 * e);
      if (back) this.drum(b, 'hat', 0.3);
      if (this.rng() < 0.25 + this.heat) this.drum(this.swing(b + 0.5), 'tap', 0.2);
      if (b % 4 === 0) this.drum(b, 'feather', 0.3);
      return;
    }
    if (feel === 'bossa') {
      for (const t of [0, 0.5]) this.drum(b + t, e > 0.6 ? 'ride' : 'hat', (t ? 0.22 : 0.36) + 0.12 * e);
      for (const t of CLAVE) if (Math.floor(t) === b % 8) this.drum(b + (t % 1), 'rim', 0.55);
      if (b % 2 === 0) this.drum(b, 'kick', 0.3 + 0.15 * e);
      else this.drum(b + 0.5, 'feather', 0.4);
      return;
    }
    if (feel === 'funk') {
      for (const t of e > 0.65 ? [0, 0.25, 0.5, 0.75] : [0, 0.5]) this.drum(b + t, t === 0.5 && b % 8 === 7 ? 'open' : 'hat', (t % 0.5 ? 0.2 : t ? 0.32 : 0.42) + 0.1 * e);
      for (const t of KICKS[this.riff]) if (Math.floor(t) === b % 8) this.drum(b + (t % 1), 'kick', (t % 4 ? 0.45 : 0.6) + 0.15 * e);
      if (back) this.drum(b, 'snare', 0.6 + 0.2 * e); // two and four
      else if (this.rng() < 0.25 + 0.4 * e) this.drum(b + 0.75, 'tap', 0.18); // and whispers in between
      return;
    }
    if (feel === 'waltz') {
      this.drum(b, 'ride', b % 3 ? 0.42 : 0.55);
      if (back) {
        this.drum(this.swing(b + 0.5), 'ride', 0.35);
        this.drum(b, 'hat', 0.5);
      }
      this.drum(b, 'sweep', 0.25 + 0.2 * e);
      if (b % 3 === 0) this.drum(b, 'feather', 0.35 + 0.2 * e);
      if (this.rng() < 0.08 + e * 0.25) this.drum(this.swing(b + 0.5), 'snare', 0.15 + 0.3 * e * this.rng());
      return;
    }
    this.drum(b, 'ride', back ? 0.6 : 0.45);
    if (back) {
      this.drum(this.swing(b + 0.5), 'ride', 0.35);
      this.drum(b, 'hat', 0.5);
    }
    if (this.tune.jump) { // the foot on all four, felt more than heard; what else there is, is said to the soloist
      this.drum(b, 'feather', 0.34 + 0.16 * e);
      this.drum(b, 'sweep', 0.2 + 0.1 * e);
      if (b % 4 === 0) this.drum(b, 'kick', 0.16 + 0.14 * e);
      if (this.rng() < 0.12 && !this.shouting(b)) this.drum(this.swing(b + 0.5), 'tap', 0.2);
      return;
    }
    this.drum(b, 'sweep', 0.35 + 0.2 * e);
    if (feel === 'modal' && e < 0.5) { // hardly more than the cymbal, and a click on four
      if (b % 4 === 3) this.drum(b, 'click', 0.3);
      return;
    }
    if (b % 4 === 0) this.drum(b, 'kick', 0.25 + 0.2 * e);
    if (this.rng() < 0.1 + e * 0.25) this.drum(this.swing(b + 0.5), 'snare', 0.15 + 0.3 * e * this.rng());
  }

  /** How many strokes the drummer rolls in a beat. */
  get grid() { return this.tune.feel === 'funk' ? 4 : 3; }

  drum(beat, hit, vel, tag = 'time') {
    if (this.background && tag !== 'hand' && tag !== 'reply') { // nothing in it makes anybody look up
      if (hit === 'crash' || hit === 'splash') [hit, vel] = ['ride', Math.min(0.35, vel)];
      else vel *= { ride: 0.7, snare: 0.6, kick: 0.7, click: 0.5 }[hit] ?? 0.8;
    }
    const e = { beat, dur: 0.2, inst: 'drums', tag, hit, vel };
    this.queue.push(e);
    return e;
  }

  fill(b, beats, tag) {
    const all = [];
    for (let i = 0; i < beats; i++) {
      for (let k = 0; k < this.grid; k++) {
        const f = k / this.grid;
        if (f === 0 || this.rng() < 0.7) all.push(this.drum(b + i + f, this.rng() < 0.75 ? 'snare' : 'kick', 0.3 + 0.3 * this.rng(), tag));
      }
    }
    return all;
  }

  playDrumSolo(b) {
    const hit = (t, what, vel) => this.drum(this.swing(b + t), what, vel, 'solo');
    const size = this.bar, { grid } = this;
    const beats = size === 3 ? BEATS3 : BEATS;
    const rhythm = beats[Math.floor(this.rng() * beats.length)];
    const drums = ['snare', 'tom', 'floor'];
    this.keep('drums', 'drums', Array.from({ length: 4 * size }, (_, i) => ({ beat: b + i, dur: 1 })));
    // Say something, say it again on other drums, get busy, then roll back to the band.
    for (const bar of [0, 1]) {
      rhythm.forEach((t, i) => hit(bar * size + t, i % 3 === 2 ? 'kick' : drums[(i + bar) % 2 + (this.rng() < 0.2 ? 1 : 0)], 0.6 + 0.2 * this.rng()));
    }
    for (let i = 0; i < size * grid; i++) {
      if (this.rng() < 0.85) this.drum(b + 2 * size + i / grid, drums[Math.floor((i * 3) / (size * grid))], 0.45 + 0.3 * this.rng(), 'solo');
    }
    for (const t of size === 3 ? [0] : [0, 1, 1.5]) hit(3 * size + t, 'kick', 0.7);
    for (let i = 0; i < 2 * grid; i++) this.drum(b + 4 * size - 2 + i / grid, i < grid * 4 / 3 ? 'snare' : 'tom', 0.4 + i * (0.54 / (2 * grid)), 'solo');
  }

  playComp(b, who) {
    const { feel } = this.tune;
    const patterns = { bossa: BOSSA_COMP, funk: FUNK_COMP, waltz: WALTZ_COMP }[feel] ?? COMP;
    const pos = b % (feel === 'bossa' ? 8 : this.bar);
    if (pos === 0 || !this.compBar.length) this.compBar = patterns[Math.floor(this.rng() * patterns.length)];
    if (this.mine === 'piano' && this.backing(b)) return;
    if (this.shouting(b) || (this.gap && b >= this.gap.from && b < this.gap.to)) return;
    if (this.replying(b) && (who !== 'horn')) return;
    if (this.playing && who === 'drums') { // short chords, always in the same places, with room around them
      for (const t of [0, 1.5, 2 * this.bar - 1.5]) if (Math.floor(t) === b % (2 * this.bar)) this.comp(this.swing(b + (t % 1)), 0.3, 0.5, 'comp');
      return;
    }
    if (who === 'piano' && !this.playing && this.rng() < 0.5) return; // the left hand, now and then
    const busy = this.playing;
    const chance = who === 'bass' && !busy ? 0.12 : busy ? 0.4 : 0.85;
    if (feel === 'ballad') { // long chords, one to each that is written
      if (b === this.written(b).start && this.rng() < chance + 0.15) this.comp(b, this.written(b).length * 0.9, busy ? 0.3 : 0.42, 'comp');
      return;
    }
    if (feel === 'modal') { // two chords, the first leaning on the second, every other bar
      if (b % 8 === 0 && this.rng() < chance) {
        const home = this.comp(this.swing(b + 1.5), this.energy < 0.5 ? 2.2 : 0.5, (busy ? 0.35 : 0.5) + 0.15 * this.energy, 'comp');
        const ch = this.chordAt(b);
        const below = (m) => [1, 2, 3].map((d) => m - d).find((x) => !isOdd(ch, x)) ?? m;
        this.queue.push({ ...home, beat: b, dur: 1.3, midis: home.midis.map(below) });
      } else if (b % 8 === 5 && this.rng() < chance * 0.4) this.comp(this.swing(b + 0.5), 0.35, busy ? 0.3 : 0.42, 'comp');
      return;
    }
    for (const p of this.compBar) {
      if (Math.floor(p) !== pos) continue;
      // Room for the visitor: fewer chords, and softer.
      if (this.rng() > chance) continue;
      const short = this.rng() < 0.6;
      this.comp(this.swing(b + p - pos), feel === 'funk' ? 0.22 : short ? 0.35 : 1.3, (busy ? 0.35 : 0.5) + 0.15 * this.energy, 'comp');
    }
  }

  comp(beat, dur, vel, tag) {
    // A chord pushed ahead of the bar belongs to the bar it is heading for.
    const ahead = beat - Math.floor(beat) > 0.45 && !this.override ? Math.ceil(beat) : beat;
    const midis = voicing(this.chordAt(ahead), this.lastVoicing, this.playing ? 69 : 74);
    this.lastVoicing = midis;
    const e = { beat, dur, inst: 'piano', tag, vel, midis };
    this.queue.push(e);
    return e;
  }

  /** Two bars of a carol that suits this tune, mostly of the one they are playing. */
  pieceOfCarol() {
    const units = (this.theme?.carol && this.rng() < 0.7 ? this.theme : pick(this.tune, this.rng)).units.filter((u) => u.length > 2);
    return units[Math.floor(this.rng() * units.length)];
  }

  /** Where the soloist's turn is over, as far as is known. */
  turnEnds(b) {
    const size = this.encore || this.backing(b) || PARTS[this.part.id].trade ? this.four : this.tune.part;
    return b - (b % size) + size;
  }

  /**
   * The others heard that line. The drummer catches its highest note, and when it is over
   * somebody says a word in the gap: the piano or the drums, not both, and not always.
   */
  listen({ b, made, heat, asks }) {
    const last = made.at(-1), inst = this.soloNow;
    const drums = !(this.mine === 'drums' && this.backing(this.nextBeat)), piano = inst !== 'piano' && !(this.mine === 'piano' && this.backing(this.nextBeat));
    const top = made.reduce((a, n) => (n.midi > a.midi ? n : a));
    if (inst === 'bass') return; // there everybody whispers
    if (drums && top !== made[0] && this.rng() < 0.45 + 0.4 * heat) {
      const beat = top.even ? b + top.t : this.swing(b + top.t); // the drummer is in time
      this.drum(beat, 'snare', 0.22 + 0.3 * heat, 'fill');
      if (heat > 0.55) this.drum(beat, 'kick', 0.4, 'fill');
    }
    const from = Math.ceil(last.beat + Math.min(last.dur, 1) - 0.1), room = this.soloFrom - from;
    if (room < 1.5 || from >= this.outroAt - 2) return;
    const who = this.rng();
    if (piano && who < (asks ? 0.35 : 0.65)) {
      const ch = this.chordAt(from), base = nearestChordStep(ch, 11 + Math.floor(this.rng() * 4));
      for (const [t, up] of PLINKS[Math.floor(this.rng() * PLINKS.length)]) {
        if (t > room - 0.5) continue;
        const beat = this.swing(from + t), at = this.chordAt(beat), step = nearestChordStep(at, base + up);
        this.queue.push({ beat, dur: 0.3, inst: 'piano', tag: 'fill', vel: 0.5 + 0.15 * heat, midis: [noteAt(at, step - 2), noteAt(at, step)] });
      }
      this.gap = { from, to: from + 2 };
    } else if (drums && who > 0.75) {
      this.drum(this.swing(from + 0.5), 'snare', 0.35 + 0.2 * heat, 'fill');
      this.drum(from + 1, 'kick', 0.45, 'fill');
      if (room > 2) this.drum(this.swing(from + 1.5), 'snare', 0.4 + 0.2 * heat, 'fill');
    }
  }

  shouting(b) { return b >= this.shouts.bar && b < this.shouts.bar + this.bar; }

  /** The last bar of a part: now and then everybody hits the same beats. */
  shout(b, who) {
    const { part, bar, jump } = this.tune;
    if (!jump || b % part !== part - bar || who === 'drums' || who === 'bass' || this.playing || this.replying(b) || b - this.shouts.last <= part || this.rng() > (this.background ? 0.15 : 0.7)) return;
    if (this.backing(b) && this.mine !== 'bass') return; // the visitor keeps time, or plays the chords
    this.shouts = { last: b, bar: b };
    const figure = SHOUTS[Math.floor(this.rng() * SHOUTS.length)];
    const loud = 0.6 + 0.2 * this.energy, horn = who !== 'horn' && (this.mine !== 'horn' || b - this.lastOn > 32);
    figure.forEach((t, i) => {
      const beat = this.swing(b + t), end = i === figure.length - 1;
      const { midis } = this.comp(beat, 0.3, loud, 'fill');
      if (horn) this.queue.push({ beat, dur: 0.3, inst: 'horn', tag: 'fill', vel: loud, midis: [midis.at(-1)] });
      this.drum(beat, 'kick', loud, 'fill');
      this.drum(beat, end ? 'crash' : 'snare', end ? loud * 0.6 : loud * 0.8, 'fill');
    });
  }

  playSolo(b) {
    const inst = this.soloNow;
    const lower = inst === 'bass' ? 24 : 0;
    const end = this.turnEnds(b); // the next player may come in here
    const line = -(b + 1); // below nothing, so that it is never the number of an answer
    const push = (beat, dur, midi, vel, from) => {
      if (beat < end) this.queue.push({ beat, dur, inst, tag: 'solo', vel, midis: [midi - lower], line, by: this.chosen ? 'model' : 'rules', ...from });
      this.chosen = false;
    };
    const { more } = this;
    const open = this.idea?.asked && this.idea.inst === inst; // a question, which wants its answer
    if (!more && !open && end - b > this.four && this.rng() < 0.12) { // breathe; at the bass, on a low note that holds the others up
      if (inst === 'bass') push(b, 2.5, this.near(this.chordAt(b).root) + lower, 0.8);
      return;
    }
    this.soloFrom = b + 2 * this.bar;
    // What they clapped for: at once, and now and then later, but not for ever.
    const dear = more ? more.liked : !this.quoted && this.rng() < 0.35 ? this.liked.filter((l) => l.times < TIMES + 1).at(-1) : null;
    if (more && --more.left <= 0) this.more = null;
    this.quoted = !!dear;
    if (dear && dear.times < TIMES + 1) {
      const notes = this.again(dear, b).filter((n) => n.beat < end);
      this.keep(inst, 'solo', notes, dear);
      for (const n of notes) push(n.beat, n.dur, n.midi, 0.75, { how: 'liked' });
      return;
    }
    // Something the visitor played becomes the idea, less often the more it has been heard.
    const theirs = !open && this.remembered?.length > 2 && this.rng() < 0.45 * 0.88 ** this.recalled;
    const { id, feel, part, bar, home } = this.tune;
    const heat = heatAt(Math.min(1, this.energy / (feel === 'ballad' ? 0.6 : 1)), (b % part) / part, id);
    const chordAt = (t) => this.chordAt(this.swing(b + t));
    const how = { feel, heat, room: Math.min(end - b, 4 * bar), rng: this.rng, chordAt, bar, home };
    const { idea } = this;
    let said;
    if (idea?.left > 0 && !theirs && (idea.inst === inst || this.rng() < 0.4)) { // the next player may take it up
      const ways = (open ? ['ending', 'moved', 'turned'] : WAYS).filter((w) => w !== idea.way);
      const way = ways[Math.floor(this.rng() * ways.length)];
      said = develop(idea.line, way, how);
      this.idea = { ...idea, inst, way, left: idea.left - 1 };
    } else if (theirs) {
      said = unitOf(this.remembered, this.tune, this.rng).filter((n) => n.t <= how.room - 1);
      this.idea = { inst, line: said, left: 2, theirs };
    } else {
      // At Christmas the idea is a piece of a carol, or only the way it goes up and down, to another rhythm.
      const piece = this.carols ? this.pieceOfCarol() : null, whole = !!piece && this.rng() < 0.7;
      said = whole ? quote(piece, how) : invent({ ...how, from: idea?.last ?? 8 });
      if (piece && !whole) said.forEach((n, i) => { n.step = piece[i % piece.length].step; });
      this.idea = { inst, line: said, left: 1 + Math.floor(this.rng() * 3), carol: !!piece };
    }
    const rest = (1 - heat) * 2.5 * this.rng();
    const next = (line) => b + bar * Math.max(1, Math.ceil((line.at(-1).t + 1 + rest) / bar));
    const asks = !open && end - next(said) >= 2 * bar && this.rng() < 0.75;
    if (!asks) said = close(said, how);
    this.idea.asked = asks;
    this.idea.left = Math.max(this.idea.left, asks ? 1 : 0);
    this.idea.last = said.at(-1).step;
    const at = (n, t) => (n.even ? b + t : this.lean(b + t));
    const made = voice(said, chordAt, how)
      .map((n) => ({ ...n, beat: at(n, n.t), dur: at(n, n.t + n.dur) - at(n, n.t) }))
      .map((n, i, all) => ({ ...n, dur: Math.min(n.dur, (all[i + 1]?.beat ?? end) - n.beat) })).filter((n) => n.beat < end);
    const from = this.idea.theirs && made.some((n) => n.src !== undefined) ? { line: ++this.lines, how: 'recall' } : this.idea.carol ? { how: 'carol' } : null;
    for (const n of made) push(n.beat, n.dur, n.midi, n.vel, from && { ...from, ...(n.src === undefined ? {} : { src: n.src }) });
    if (from?.how === 'recall') {
      this.recalled++;
      this.news.push('remembered');
    }
    this.keep(inst, 'solo', made);
    const talk = { b, made, heat, asks };
    // A breath, longer while it is calm; but a question is not left waiting.
    this.soloFrom = asks ? b + bar * Math.ceil((said.at(-1).t + 1) / bar) : Math.max(next(said), b + bar * Math.ceil((said.at(-1).t + said.at(-1).dur) / bar));
    if (this.tune.jump && made.length) this.listen(talk);
  }
}
