// The band: what each player does next, and how they listen. Time is counted in
// beats and nothing here makes a sound, so all of it can be tested.
//
// An event is { beat, dur, inst, tag, vel } with `midis` (pitched) or `hit` (drums).
// Tags say what can be dropped when the visitor comes in:
//   time  = the drums keeping time
//   walk  = the bass line
//   comp  = the piano's chords
//   reply = an answer to the visitor
//   solo  = the band playing by itself
//
// Leading and backing are roles, not instruments. The visitor sits at one of the four
// (`mine`), and how they play says which role they want:
//   horn   always leads
//   piano  single notes lead, chords back
//   bass   a steady note to the beat backs, anything else leads
//   drums  keeping time backs, a burst of hits leads

import { noteAt, nearestChordStep, isOdd, reharmonise, voicing } from './music.js';

const PHRASE_GAP = 0.9; // beats of quiet that end a phrase
const IDLE_BEATS = 12; // quiet for this long and the band takes over
const HELD_ODD = 0.6; // an odd note held this long gets a new chord
const BACKING_FOR = { horn: 0, piano: 8, bass: 2.5, drums: 2.5 }; // quiet that ends backing

// The band on its own: who solos, eight bars each, and how lively everyone is.
// A trade is four bars of one player, then four of drums alone.
const SET = [
  { who: 'horn', energy: 0.4 },
  { who: 'piano', energy: 0.5 },
  { who: 'bass', energy: 0.15 },
  { who: 'piano', trade: true, energy: 0.6 },
  { who: 'horn', trade: true, energy: 0.7 },
  { who: 'horn', energy: 0.85 }, // everybody back in
];

/** Beats of introduction: a bar counted in, then bass and drums, then the piano, then everyone. */
export const INTRO = 16;

/**
 * What the visitor's keys are at the drums, low to high. They come in pairs, like two
 * hands: the same drum struck two ways, so that two fingers can roll on it.
 */
export const KIT = [
  'kick', 'feather', 'floor', 'lowtom', 'tom', 'hightom', 'snare', 'tap', 'rim', 'click',
  'sweep', 'swish', 'hat', 'open', 'ride', 'bell', 'crash', 'splash',
];

const COMP = [[0, 1.5], [1.5, 3], [0.5, 2.5], [1, 2.5], [0, 2.5], [1.5], [3.5]];
const BEATS = [ // one bar of rhythm for a drum solo
  [0, 0.5, 1.5, 2, 3, 3.5],
  [0, 1, 1.5, 2.5, 3],
  [0.5, 1, 2, 2.5, 3.5],
  [0, 0.5, 1, 2, 2.5, 3],
];
const LINES = [ // two bars of rhythm for a solo, in straight eighths
  [0, 0.5, 1, 1.5, 2, 3.5, 4],
  [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5.5],
  [1.5, 2, 2.5, 3, 4, 4.5],
  [0, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5],
  [1, 2.5, 3, 3.5, 4.5],
  [0, 2, 2.5, 3, 5],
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
    this.energy = 0.4;
    this.lastVoicing = null;
    this.lastBass = 36;
    this.compBar = [];
    this.override = null; // a chord standing in for the written one: { chord, until }
    this.mine = 'horn'; // the instrument the visitor sits at
    this.role = null; // what they are doing with it: 'lead' or 'back'
    this.down = new Map(); // the visitor's notes sounding now
    this.onsets = []; // when their last few notes began
    this.singles = 0; // notes since their last chord, at the piano
    this.section = -1; // where the band is in SET
    this.soloNow = null; // who is soloing, when the band plays by itself
    this.wasAlone = false; // were the drums alone on the last beat?
    this.phrase = []; // the visitor's phrase so far
    this.remembered = null; // their last phrase, kept for the solos
    this.lastOff = -Infinity;
    this.reply = null; // { start, end, move, inst }
    this.lastMove = null;
    this.replies = 0;
    this.turns = 0;
    this.soloStep = 9;
    this.soloFrom = 0; // the next solo line starts no sooner
  }

  // ---- harmony

  chordAt(beat) {
    if (this.override && beat < this.override.until) return this.override.chord;
    return this.tune.at(beat).chord;
  }

  swing(beat) {
    const whole = Math.floor(beat + 1e-6);
    const f = beat - whole;
    const s = this.tune.swing;
    return whole + (f <= 0.5 ? f * 2 * s : s + (f - 0.5) * 2 * (1 - s));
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
    if (this.idle(beat)) return this.soloNow;
    return null; // the floor is open: the visitor's to take
  }
  soloist(beat) {
    const at = Math.max(0, this.section);
    if (this.backing(beat)) { // somebody they can back
      const others = ['horn', 'piano'].filter((i) => i !== this.mine);
      return others[at % others.length];
    }
    const part = SET[at % SET.length];
    return part.trade && beat % 32 >= 16 ? 'drums' : part.who;
  }

  // ---- the visitor

  /** Sit down at another instrument. Whoever played it steps back when the first note comes. */
  sit(inst) {
    this.mine = inst;
    this.role = null;
    this.down.clear();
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
    const role = this.judge(beat, backed, led);
    this.onsets = [...this.onsets.slice(-15), beat];
    this.role = role;
    if (role === 'back' && !backed) this.startBacking();
    if (role === 'lead' && !led) this.startLeading(beat);
    const before = this.phrase.at(-1);
    const midi = this.mine === 'drums' ? null : noteAt(this.chordAt(beat), step) + (odd ? 1 : 0);
    this.down.set(id, { beat, step, odd, midi });
    // A leap up: the drummer catches it on the next off-beat.
    if (role === 'lead' && this.mine !== 'drums' && before && step - before.step >= 4) {
      const at = this.swing(Math.floor(beat) + 0.5);
      this.drum(at > beat + 0.05 ? at : Math.floor(beat) + 1, 'snare', 0.55);
    }
    return this.mine === 'bass' ? midi - 24 : midi;
  }

  /** Let go of one note, or of all of them. */
  userOff(beat, id) {
    for (const [key, n] of this.down) {
      if (id !== undefined && key !== id) continue;
      this.down.delete(key);
      if (this.role !== 'lead') continue;
      this.phrase.push({ beat: n.beat, dur: Math.max(0.1, beat - n.beat), step: n.step, odd: n.odd, midi: n.midi });
      this.lastOff = beat;
    }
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
      if (backed) return gaps.slice(-3).filter((g) => g < 0.7).length >= 2 ? 'lead' : 'back';
      return gaps.length >= 4 && gaps.slice(-4).every((g) => g > 0.75 && g < 1.3) ? 'back' : 'lead';
    }
    if (this.mine === 'drums') {
      // Two drums struck together are one hit.
      const hits = all.filter((t, i) => beat - t < 2 && (i === 0 || t - all[i - 1] > 0.15)).length;
      return led || hits >= 7 ? 'lead' : 'back';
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
    this.cut('comp', this.mine === 'drums' ? Infinity : beat + 1);
    if (this.mine === 'bass' || this.mine === 'drums') this.cut('walk');
    if (this.mine === 'drums') this.cut('time');
    this.reply = null;
    this.phrase = [];
    this.section = -1;
    this.soloFrom = 0;
  }

  startBacking() {
    this.phrase = [];
    this.lastOff = -Infinity; // no waiting: somebody can solo over this at once
    this.cut({ piano: 'comp', bass: 'walk', drums: 'time' }[this.mine]);
    if (this.reply?.inst === this.mine) { this.cut('reply'); this.reply = null; }
    if (this.soloNow && this.soloNow !== 'horn' && this.soloNow !== 'piano' || this.soloNow === this.mine) {
      this.cut('solo');
      this.soloFrom = 0;
    }
    this.news.push(`backing-${this.mine}`);
  }

  // ---- time passing

  /** Start with an introduction, so that the tune's top falls where it ends. */
  begin() {
    this.introEnd = this.tune.beats;
    this.nextBeat = this.introEnd - INTRO;
    return this.nextBeat;
  }

  /** Bring the band up to `now`, with its playing decided as far as `until`. */
  advance(now, until) {
    if (this.nextBeat < now - 4) this.nextBeat = Math.floor(now); // the page slept
    if (this.playing && this.held) { if (this.mine !== 'drums') this.bendHarmony(now); }
    else if (this.playing && now - this.lastOff > PHRASE_GAP) this.answer(now);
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
    if (held.bent === this.tune.at(at).start || !isOdd(under, midi)) return;
    const written = this.tune.at(at);
    held.bent = written.start;
    const chord = reharmonise(under, midi);
    this.override = { chord, until: written.start + written.length };
    this.cut('comp');
    this.comp(at, 1.5, 0.75, 'comp');
    this.news.push('reharmonise');
  }

  // ---- the answer

  answer(now) {
    // In order, and of notes struck together only the top one: that is the tune.
    const phrase = this.phrase.sort((a, b) => a.beat - b.beat || a.step - b.step).reduce((line, n) => {
      const last = line.at(-1);
      if (!last || this.mine === 'drums' || n.beat - last.beat > 0.12) line.push(n);
      else if (n.step > last.step) line[line.length - 1] = n;
      return line;
    }, []);
    this.phrase = [];
    this.remembered = phrase;
    const move = this.choose(phrase);
    // Same place in the beat as they started, on the next beat there is time for.
    const inBeat = phrase[0].beat - Math.floor(phrase[0].beat);
    const start = Math.ceil(now + 0.15 - inBeat) + inBeat;
    const low = phrase.reduce((s, n) => s + n.step, 0) / phrase.length < 4;
    const inst = move === 'pad' ? 'piano' : this.answerer(low);
    const notes = this.shape(phrase, move, start);
    this.cut('comp');
    this.reply = { start: now, end: start + 2, move, inst };
    if (move === 'pad') {
      for (const d of [0, 4]) this.comp(this.swing(Math.ceil(start) + d), 3.6, 0.6, 'reply');
      this.reply.end = Math.ceil(start) + 7;
    } else if (move === 'space') {
      this.reply.inst = 'drums';
      this.fill(Math.ceil(start), 4, 'reply');
      this.reply.end = Math.ceil(start) + 4;
    } else {
      for (const n of notes) {
        this.queue.push({
          beat: n.beat, dur: n.dur, inst, tag: 'reply', vel: 0.85,
          midis: [inst === 'bass' ? n.midi - 24 : n.midi],
        });
      }
      const last = notes.at(-1);
      this.reply.end = last.beat + last.dur;
      if (inst === 'piano') this.comp(start, 0.8, 0.4, 'reply');
      if (this.mine !== 'drums') this.fill(Math.ceil(this.reply.end), move === 'lift' ? 2 : 1, 'reply');
      if (move === 'lift') this.energy = Math.min(1, this.energy + 0.3);
    }
    this.lastMove = move;
    this.replies++;
  }

  /** Who answers: never the visitor's own instrument, and a low line may get a low answer. */
  answerer(low) {
    if (this.mine === 'bass') return this.rng() < 0.7 ? 'horn' : 'piano';
    if (this.mine === 'drums') return 'horn'; // their rhythm, turned into a tune
    if (low && this.rng() < 0.6) return 'bass';
    return this.mine === 'piano' ? 'horn' : 'piano';
  }

  /** The decision: how to answer this phrase. A small model could take this over. */
  choose(phrase) {
    if (this.replies === 0) return 'echo'; // the first time, be unmistakable
    const n = phrase.length;
    const span = phrase.at(-1).beat + phrase.at(-1).dur - phrase[0].beat;
    const density = n / Math.max(1, span);
    const rising = n > 1 && phrase.at(-1).step > phrase.at(-2).step;
    const score = {
      echo: 1 + (n <= 6 ? 0.6 : 0),
      answer: 1 + (rising ? 0.9 : 0) + (this.turns ? 0.4 : 0),
      lift: 0.2 + (density > 2 ? 1.2 : 0) + (this.turns >= 2 ? 0.4 : 0),
      pad: 0.1 + (span / n > 1.5 ? 1.4 : 0),
      space: 0.1 + (n > 14 ? 0.9 : 0),
    };
    if (this.mine === 'piano') score.pad = 0; // chords would be theirs to play
    if (this.mine === 'drums') score.space = 0; // and so would a fill
    if (this.lastMove) score[this.lastMove] *= 0.5;
    const entries = Object.entries(score).map(([k, v]) => [k, v * v]);
    let r = this.rng() * entries.reduce((s, [, v]) => s + v, 0);
    for (const [k, v] of entries) if ((r -= v) <= 0) return k;
    return 'echo';
  }

  /** Their rhythm, with the pitches changed the way `move` asks. */
  shape(phrase, move, start) {
    const tail = phrase.slice(-10).filter((n) => phrase.at(-1).beat - n.beat < 7);
    const first = tail[0];
    const high = tail.reduce((s, n) => s + n.step, 0) / tail.length > 11;
    const move2 = move === 'lift' ? 2 : 0;
    return tail.map((n, i) => {
      const beat = start + n.beat - first.beat;
      const ch = this.chordAt(beat);
      let step = move === 'answer' ? 2 * first.step - n.step : n.step + move2;
      if (high) step -= 3;
      if (i === tail.length - 1) step = nearestChordStep(ch, step + (move === 'echo' ? -1 : 0));
      step = Math.max(0, Math.min(17, step));
      // An odd note that passes by is kept; one to land on is not.
      const bend = n.odd && i < tail.length - 1 ? 1 : 0;
      return { beat, dur: Math.min(n.dur, 3), midi: noteAt(ch, step) + bend };
    });
  }

  // ---- one beat of everybody

  beat(b) {
    if (b < this.introEnd) return this.playIntro(b, INTRO - (this.introEnd - b));
    if (b === this.introEnd) this.drum(b, 'crash', 0.6);
    const idle = this.idle(b);
    if (idle && b % 32 === 0) this.section++;
    const solo = idle ? this.soloist(b) : null;
    if (solo !== this.soloNow && (solo === 'bass' || solo === 'drums')) this.news.push(`${solo}-solo`);
    this.soloNow = solo;
    const who = this.leader(b);
    const alone = who === 'drums' && !this.replying(b); // a drum solo: the others count, and wait

    const form = (b % this.tune.beats) / this.tune.beats;
    let goal = 0.35 + 0.2 * Math.sin(form * Math.PI);
    if (this.playing) goal = Math.min(1, 0.35 + this.phrase.length * 0.05);
    else if (this.backing(b)) goal = Math.min(1, 0.3 + this.onsets.filter((t) => b - t < 4).length * 0.05);
    else if (idle) goal = SET[Math.max(0, this.section) % SET.length].energy;
    this.energy += (goal - this.energy) * 0.15;

    if (this.wasAlone && !alone) { this.drum(b, 'crash', 0.75); this.drum(b, 'kick', 0.7); } // together again
    this.wasAlone = alone;
    if (!alone) {
      this.playBass(b, who);
      this.playComp(b, who);
    }
    this.playDrums(b, who, alone);
    if (solo === 'drums') { if (b % 16 === 0) this.playDrumSolo(b); }
    else if (solo && b % 4 === 0 && b % 16 !== 12 && b >= this.soloFrom) this.playSolo(b);
  }

  playIntro(b, count) {
    if (count < 4) return this.drum(b, 'click', 0.9);
    const who = this.leader(b);
    this.playBass(b, who);
    this.playDrums(b, who, false);
    if (count >= 8) this.playComp(b, who);
  }

  playBass(b, who) {
    if (who === 'bass' || (this.mine === 'bass' && this.backing(b))) return;
    const { start, length } = this.tune.at(b);
    const ch = this.chordAt(b);
    const i = b - start;
    let midi;
    if (i === 0 || (this.override && this.lastBassChord !== ch)) {
      midi = this.near(ch.root);
    } else if (i === length - 1) {
      const next = this.near(this.tune.at(b + 1).chord.root);
      midi = next + (this.rng() < 0.5 ? 1 : -1);
    } else {
      const step = nearestChordStep(ch, i === 1 ? 2 + Math.floor(this.rng() * 3) : 4);
      midi = this.near(noteAt(ch, step) % 12);
    }
    this.lastBassChord = ch;
    this.lastBass = midi;
    this.queue.push({ beat: b, dur: 0.9, inst: 'bass', tag: 'walk', vel: 0.75 + 0.15 * this.rng(), midis: [midi] });
    if (this.rng() < 0.08) {
      this.queue.push({ beat: this.swing(b + 0.5), dur: 0.3, inst: 'bass', tag: 'walk', vel: 0.45, midis: [midi] });
    }
  }

  near(pc) {
    let best = 36;
    for (let m = 28; m <= 50; m++) {
      if (m % 12 === pc && (best % 12 !== pc || Math.abs(m - this.lastBass) < Math.abs(best - this.lastBass))) best = m;
    }
    return best;
  }

  playDrums(b, who, alone) {
    const e = this.energy;
    const back = b % 2 === 1;
    if (this.mine === 'drums' && (this.playing || this.backing(b))) return;
    if (alone || who === 'bass') {
      // Only enough to keep the place.
      if (back) this.drum(b, 'hat', 0.45);
      if (who === 'bass' && b % 4 === 0) this.drum(b, 'ride', 0.25);
      return;
    }
    this.drum(b, 'ride', back ? 0.6 : 0.45);
    if (back) {
      this.drum(this.swing(b + 0.5), 'ride', 0.35);
      this.drum(b, 'hat', 0.5);
    }
    this.drum(b, 'sweep', 0.35 + 0.2 * e);
    if (b % 4 === 0) this.drum(b, 'kick', 0.25 + 0.2 * e);
    if (this.rng() < 0.1 + e * 0.25) this.drum(this.swing(b + 0.5), 'snare', 0.15 + 0.3 * e * this.rng());
    if (b % 32 === 31) this.fill(b, 1, 'time');
    if (b % 32 === 0) this.drum(b, 'crash', 0.3 + 0.3 * e);
  }

  drum(beat, hit, vel, tag = 'time') { this.queue.push({ beat, dur: 0.2, inst: 'drums', tag, hit, vel }); }

  fill(b, beats, tag) {
    for (let i = 0; i < beats; i++) {
      for (const f of [0, 1 / 3, 2 / 3]) {
        if (f === 0 || this.rng() < 0.7) this.drum(b + i + f, this.rng() < 0.75 ? 'snare' : 'kick', 0.3 + 0.3 * this.rng(), tag);
      }
    }
  }

  playDrumSolo(b) {
    const hit = (t, what, vel) => this.drum(this.swing(b + t), what, vel, 'solo');
    const rhythm = BEATS[Math.floor(this.rng() * BEATS.length)];
    const drums = ['snare', 'tom', 'floor'];
    // Say something, say it again on other drums, get busy, then roll back to the band.
    for (const bar of [0, 1]) {
      rhythm.forEach((t, i) => hit(bar * 4 + t, i % 3 === 2 ? 'kick' : drums[(i + bar) % 2 + (this.rng() < 0.2 ? 1 : 0)], 0.6 + 0.2 * this.rng()));
    }
    for (let i = 0; i < 12; i++) {
      if (this.rng() < 0.85) this.drum(b + 8 + i / 3, drums[Math.floor(i / 4)], 0.45 + 0.3 * this.rng(), 'solo');
    }
    for (const t of [0, 1, 1.5]) hit(12 + t, 'kick', 0.7);
    for (let i = 0; i < 6; i++) this.drum(b + 14 + i / 3, i < 4 ? 'snare' : 'tom', 0.4 + i * 0.09, 'solo');
  }

  playComp(b, who) {
    const pos = b % 4;
    if (pos === 0 || !this.compBar.length) this.compBar = COMP[Math.floor(this.rng() * COMP.length)];
    if (this.mine === 'piano' && this.backing(b)) return;
    if (this.replying(b) && (who !== 'horn')) return;
    if (who === 'piano' && !this.playing && this.rng() < 0.5) return; // the left hand, now and then
    const busy = this.playing;
    const chance = who === 'bass' ? 0.12 : busy ? 0.4 : 0.85;
    for (const p of this.compBar) {
      if (Math.floor(p) !== pos) continue;
      // Room for the visitor: fewer chords, and softer.
      if (this.rng() > chance) continue;
      const short = this.rng() < 0.6;
      this.comp(this.swing(b + p - pos), short ? 0.35 : 1.3, (busy ? 0.35 : 0.5) + 0.15 * this.energy, 'comp');
    }
  }

  comp(beat, dur, vel, tag) {
    // A chord pushed ahead of the bar belongs to the bar it is heading for.
    const ahead = beat - Math.floor(beat) > 0.45 && !this.override ? Math.ceil(beat) : beat;
    const midis = voicing(this.chordAt(ahead), this.lastVoicing, this.playing ? 69 : 74);
    this.lastVoicing = midis;
    this.queue.push({ beat, dur, inst: 'piano', tag, vel, midis });
  }

  playSolo(b) {
    const inst = this.soloNow;
    const lower = inst === 'bass' ? 24 : 0;
    const end = b - (b % 16) + 16; // the next player may come in here
    const push = (beat, dur, midi, vel) => {
      if (beat < end) this.queue.push({ beat, dur, inst, tag: 'solo', vel, midis: [midi - lower] });
    };
    if (this.rng() < 0.15) { // breathe; at the bass, on a low note that holds the others up
      if (inst === 'bass') push(b, 2.5, this.near(this.chordAt(b).root) + lower, 0.8);
      return;
    }
    this.soloFrom = b + 8;
    if (this.remembered?.length > 2 && this.rng() < 0.4) {
      // Something the visitor played, turned over.
      const start = b + (this.remembered[0].beat % 1);
      for (const n of this.shape(this.remembered, this.rng() < 0.5 ? 'echo' : 'answer', start)) push(n.beat, n.dur, n.midi, 0.7);
      this.news.push('remembered');
      return;
    }
    const line = LINES[Math.floor(this.rng() * LINES.length)];
    let dir = this.rng() < 0.5 ? 1 : -1;
    let step = this.soloStep;
    line.forEach((t, i) => {
      if (step > 14) dir = -1;
      else if (step < 4) dir = 1;
      else if (this.rng() < 0.25) dir = -dir;
      step += dir * (this.rng() < 0.2 ? 2 : 1);
      const beat = this.swing(b + t);
      const ch = this.chordAt(beat);
      const last = i === line.length - 1;
      if (last || t % 1 === 0) step = nearestChordStep(ch, step);
      const gap = last ? 1.6 : this.swing(b + line[i + 1]) - beat;
      push(beat, Math.min(gap * 0.95, 1.8), noteAt(ch, step), t % 1 ? 0.75 : 0.6);
    });
    this.soloStep = step;
  }
}
