// The conversation, drawn: a strip of paper that moves from right to left while they
// play. It shows what the visitor changed, and only what really happened:
//
//   the tune    their notes, and the band's. A line made from something they played is
//               tied to it by a dotted thread, and their notes light up as it goes by.
//   the chords  a note played off is crooked. When the piano changes the chord under it,
//               the piano's colour spreads around it, and from there it runs straight.
//   the time    at the bass and the drums, every note leaves a mark among the beats.
//
// The colour says which instrument, and the form whose idea it was, so that nobody has to
// compare shades: the visitor's notes are solid, the band's versions of them are as big but
// hollow, and what the band plays of its own is only a thin line. Words underneath name
// the first two.
//
// At its start stands the angel (angel.js), who is the decision model. While it is asked,
// she thinks, and a halo hangs over the note the question is about. When the band plays
// what it chose, the halo goes over to the first note of that, and stays.
//
// Places along it are in beats. What the band made of which note comes from band.js, as
// `src` on an event: the number of the visitor's note it was made from.

import { TAGS } from './captions.js';
import { angel, ring } from './angel.js';
import { HEART } from './crayon.js';

const LOW = 53, HIGH = 84; // the notes at the bottom and the top; the bass is drawn two octaves up
const KIT_ROWS = 17;
const KEEP = 40; // beats after which a note is forgotten
const MUSING = 1.6; // beats she is seen to think at least: it is often faster than the eye
const LATE = 3; // beats after which a thought that led to nothing is gone
const FADE = 90; // px
const NOW = 0.91; // where on the page the present is

/** How high on the strip, from 0 to 1. */
const height = (midi) => Math.max(0, Math.min(1, (midi - LOW) / (HIGH - LOW)));

export class Talk {
  constructor() {
    this.bar = 4; // beats in one, of the tune they are playing
    this.clear();
  }

  clear(from = 0) {
    this.from = from; // no beats are marked before this one
    this.notes = []; // { inst, highs, from, to, mine, voice, n, src, odd, straight, lit }
    this.threads = []; // { src, note }
    this.washes = []; // { note, from, until }
    this.marks = []; // { beat, inst }
    this.hearts = []; // { note, beat }: what the visitor clapped for
    this.labels = []; // { beat, text }
    this.ideas = []; // { note, origin, line }: what the model chose
    this.asked = null; // { beat, note, done }: what it is thinking about
    this.mind = 0; // how far the angel is from rest, for drawing
    this.tied = new Set();
    this.named = null; // the last line that was called the tune
  }

  /** The model is asked something: how to answer the visitor's last note, or who plays next. */
  think(beat, answer) {
    this.asked = { beat, note: answer ? this.notes.findLast((n) => n.mine) : null, done: null };
  }
  thought(beat, well) { if (this.asked) Object.assign(this.asked, { done: beat, well }); }
  /** Is she thinking? */
  musing(beat) {
    const { asked } = this;
    return !!asked && beat >= asked.beat && beat < Math.max(asked.beat + MUSING, asked.done ?? asked.beat + LATE);
  }

  /** They clapped for this line: a heart on its highest note so far. */
  love({ inst, kind, notes }, beat) {
    const there = this.notes.filter((n) => !!n.mine === (kind === 'yours') && n.inst === inst && n.from <= beat && notes.some((m) => Math.abs(m.beat - n.from) < 0.01));
    const note = there.reduce((a, b) => (a && a.highs[0] >= b.highs[0] ? a : b), null);
    if (note && !this.hearts.some((h) => there.includes(h.note))) this.hearts.push({ note, beat });
  }

  /** The visitor's own note. It goes on until `release`. */
  play({ inst, midi, row, beat, odd, n }) {
    if (inst !== 'horn' && inst !== 'piano') this.marks.push({ beat, inst });
    if (inst === 'horn' || inst === 'bass') this.release(beat); // one at a time
    const drum = inst === 'drums';
    if (this.asked) this.asked.note = null; // they went on: that was not the end of it
    if (!this.notes.some((o) => o.mine && o.to > beat - 2)) this.labels.push({ beat, text: 'You' });
    this.add({ inst, highs: [drum ? row / KIT_ROWS : height(inst === 'bass' ? midi + 24 : midi)], from: beat, to: drum ? beat + 0.1 : Infinity, mine: true, voice: 'visitor', n, odd: odd && !drum });
  }
  release(beat, n) {
    for (const note of this.notes) if (note.mine && note.to === Infinity && (n === undefined || note.n === n)) note.to = beat;
  }

  /** Something the band plays. `row` is the place of a drum. */
  hear(e, row = 0) {
    if (e.bends) this.bend(e);
    const hand = e.tag === 'hand';
    if (hand) { this.marks.push({ beat: e.beat, inst: e.inst }); this.release(e.beat); }
    if (!hand && e.tag !== 'solo' && e.tag !== 'reply' && e.src === undefined) return;
    if (e.tag === 'reply' && e.line === undefined) return; // it only holds the answer up
    const highs = e.inst === 'drums' ? [row / KIT_ROWS] : e.midis.map((m) => height(e.inst === 'bass' ? m + 24 : m));
    const note = { inst: e.inst, highs, from: e.beat, to: e.beat + (e.inst === 'drums' ? 0.1 : e.dur), tag: e.tag, mine: hand, voice: hand ? 'visitor' : `${e.line} ${e.inst}`, src: e.src };
    this.add(note);
    if (!hand && e.line !== undefined && e.line !== this.ideas.at(-1)?.line) {
      if (e.by === 'model') this.ideas.push({ note, line: e.line, origin: this.asked?.note ?? null });
      if (this.asked) this.asked.note = null; // it has become this, or came too late
    }
    if (e.how === 'theme' && e.src === undefined && !this.tied.has(e.line) && this.named !== e.line) {
      this.named = e.line;
      this.labels.push({ beat: e.beat, text: e.carol ? `🎄 ${e.carol}` : 'The tune' });
    }
    if (e.how === 'liked' && this.named !== e.line) {
      this.named = e.line;
      this.labels.push({ beat: e.beat, text: TAGS.liked });
      const loved = this.hearts.at(-1)?.note;
      if (loved && e.beat - loved.from < KEEP / 2) this.threads.push({ origin: loved, note });
    }
    if (e.src === undefined) return;
    const origin = this.notes.find((o) => o.mine && o.n === e.src);
    if (origin) origin.lit = e.beat;
    if (e.line !== undefined && !this.tied.has(e.line)) { // one thread to a line, from where it began
      this.tied.add(e.line);
      this.threads.push({ origin, note });
      this.labels.push({ beat: e.beat, text: TAGS[e.leant ? 'leant' : e.how] ?? 'Yours' });
    }
  }

  /** The piano has found a chord for a note that was off. */
  bend(e) {
    const note = this.notes.find((o) => o.mine && o.n === e.bends);
    if (!note) return;
    note.straight ??= e.beat;
    // Again, while they still hold it: the same colour goes on.
    const before = this.washes.find((w) => w.note === note);
    if (before) before.until = e.until;
    else this.washes.push({ note, from: e.beat, until: e.until });
  }

  /** The band stopped in the middle of something. */
  cut(tag, beat) {
    this.notes = this.notes.filter((n) => n.tag !== tag || n.from <= beat);
    for (const n of this.notes) if (n.tag === tag && n.to > beat) n.to = beat;
  }

  add(note) {
    const old = note.from - KEEP;
    this.notes = this.notes.filter((n) => n.to > old);
    this.threads = this.threads.filter((t) => t.note.to > old);
    this.washes = this.washes.filter((w) => w.until > old);
    this.ideas = this.ideas.filter((i) => i.note.to > old);
    this.hearts = this.hearts.filter((h) => h.note.to > old);
    this.labels = this.labels.filter((l) => l.beat > old);
    this.marks = this.marks.filter((m) => m.beat > old);
    // Two who play the same together are drawn side by side, the trumpet always on top. When
    // it is the visitor's line they play, it is one note with the colour of each around it.
    const line = (n) => n.voice.split(' ')[0];
    const mate = !note.mine && note.inst !== 'drums' && this.notes.find((n) => !n.mine && n.inst !== note.inst && n.from === note.from && line(n) === line(note) && n.highs[0] === note.highs[0]);
    if (mate) {
      (note.inst === 'horn' ? mate : note).beside = true;
      const first = mate.within ?? mate;
      note.within = first;
      first.all = ['horn', 'piano', 'bass'].filter((i) => i === note.inst || (first.all ?? [first.inst]).includes(i));
    }
    note.seed = this.notes.length ? this.notes.at(-1).seed + 3 : 400;
    // Joined to the one before in the same voice, unless they are a chord or far apart.
    const before = this.notes.findLast((n) => n.voice === note.voice && n.inst === note.inst);
    if (before && note.inst !== 'drums' && note.highs.length === 1 && before.highs.length === 1
      && note.from - before.from > 0.12 && note.from - before.to < 1) {
      note.before = before;
      if (!before.mine) before.to = Math.min(before.to, note.from); // one line: it cannot still be there
    }
    // The same player has gone on to something else: the last line ends there.
    if (!note.mine && note.inst !== 'drums') for (const n of this.notes) if (!n.mine && n.inst === note.inst && n.from < note.from) n.to = Math.min(n.to, note.from);
    this.notes.push(note);
  }

  /**
   * In an area { left, top, width, height, behind, bare } of the page, in pixels. `behind`
   * is for a low window, where it passes behind the band and has to be quieter; `bare` is
   * a piece of it to look at (guide.js), without the angel and without fading.
   */
  draw(g, crayon, { colour, ink, paper, love }, area, beat, dt = 0, calm = false) {
    const { left, top, width, height: tall, behind, bare } = area;
    const here = left + width * NOW;
    const per = Math.max(34, width / 17); // pixels to a beat
    const x = (b) => here - (beat - b) * per;
    const thick = Math.max(12, Math.min(15, tall / 10)); // of a note
    const floor = top + tall - 26; // the beats; the words are under them
    const y = (high) => floor - 14 - thick / 2 - high * (tall - 45 - thick);
    // She stands at the left; in a low window the name of the tune is there, and no room for her.
    const size = behind || bare ? 0 : Math.max(52, Math.min(112, tall - 22, width * 0.2));
    const margin = Math.min(24, width * 0.03);
    this.angel = size && { left: left + margin, top: top + tall - 12 - size, size }; // where she is, to be clicked
    const edge = left + (bare ? -FADE : behind ? 225 : margin + size * 1.05 + 6);
    // How strong a thing is, and whether it is still to be seen, which ends at `at`.
    const show = (at, much = 1) => { g.globalAlpha = Math.max(0, much) * (behind ? 0.75 : 1); return at > edge - 30 && much > 0.01; };
    const upTo = (note) => Math.min(note.to, beat);
    const count = crayon.count;
    g.save();

    // The beats, and the first of each bar a little taller.
    for (let b = Math.max(Math.ceil(this.from), Math.ceil(beat - (here - edge) / per)); b <= beat; b++) {
      if (!show(x(b))) continue;
      crayon.count = 100 + (b & 63);
      const up = b % this.bar ? 3 : 7;
      g.globalAlpha *= 0.3;
      const at = x(b) + thick / 2;
      crayon.draw([[at, floor - up], [at, floor + up]], 2.6, ink);
    }
    for (const m of this.marks) {
      if (m.beat > beat || !show(x(m.beat))) continue;
      crayon.count = 200;
      const fresh = Math.max(0, 1 - (beat - m.beat) * 1.5);
      const up = 9 + fresh * 7;
      const at = x(m.beat) + thick / 2;
      crayon.draw([[at, floor - up], [at, floor + 8]], 6 + fresh * 2, colour[m.inst]);
    }

    for (const { note, from, until } of this.washes) {
      const age = beat - from;
      if (age < 0) continue;
      const grown = 1 - Math.exp(-age * 2.2);
      const a = x(from + (note.from - from) * grown) - 16 * grown;
      const b = x(Math.min(beat, until, note.to + 0.4)) + 16 * grown;
      if (!show(b, 0.5)) continue;
      const mid = y(note.highs[0]), wide = Math.min(50, tall * 0.5) * grown;
      // One broad stroke, not quite straight.
      g.strokeStyle = colour.piano;
      g.lineWidth = wide;
      g.beginPath();
      for (let px = a + wide / 2, end = Math.max(px + 1, b - wide / 2); ; px += 8) {
        const at = Math.min(px, end);
        g.lineTo(at, mid + Math.sin((at - a) / 19 + note.seed) * 2.5 * grown);
        if (px >= end) break;
      }
      g.stroke();
    }

    g.setLineDash([2, 6]);
    const crowned = new Set(this.ideas.map((i) => i.note));
    for (const { origin, note } of this.threads) {
      const age = beat - note.from;
      if (age < 0 || !show(x(note.from), Math.min(0.75, age * 3))) continue;
      const to = [x(note.from) + 4, y(note.highs[0]) - thick - (crowned.has(note) ? 7 : 0)];
      // From before the page's edge, when that is where it was.
      const from = origin ? [x(origin.from) + 4, y(origin.highs[0]) - thick] : [edge, to[1] + 10];
      const peak = Math.max(top + 3, Math.min(from[1], to[1]) - 34);
      g.strokeStyle = ink;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(...from);
      g.bezierCurveTo(from[0] + 8, peak, to[0] - 8, peak, ...to);
      g.stroke();
    }
    g.setLineDash([]);

    // First what is the band's own, then the rest on top of it.
    const own = this.notes.filter((n) => !this.told(n)), told = this.notes.filter((n) => this.told(n));
    for (const note of own) {
      if (note.from > beat) continue;
      const a = x(note.from), b = Math.max(a + 2, x(upTo(note)) - 1);
      if (!show(b, 0.6)) continue;
      crayon.count = note.seed;
      const at = (high) => y(high) + (note.beside ? 5 : 0);
      for (const high of note.highs) {
        // From the one before it goes over in a soft bend, never straight up or down.
        const bend = [];
        let on = a;
        if (note.before) {
          const p = x(Math.min(note.before.to, note.from)), q = at(note.before.highs[0]);
          on = Math.min(b, Math.max(a, p + Math.min(16, (x(note.to) - a) * 0.6)));
          for (let i = 0; i < 8; i++) bend.push([p + (on - p) * (i / 8), q + (at(high) - q) * (1 - Math.cos((i / 8) * Math.PI)) / 2]);
        }
        crayon.draw([...bend, [on, at(high)], [b, at(high)]], note.inst === 'drums' ? 5 : 3, colour[note.inst]);
      }
    }

    for (const note of told) {
      if (note.from > beat || !note.before || note.within) continue;
      const a = x(Math.min(upTo(note.before), note.from)), b = x(note.from);
      if (!show(b)) continue;
      const p = y(note.before.highs[0]), q = y(note.highs[0]);
      crayon.count = note.seed + 1;
      crayon.draw([[a - 2, p], [a + (b - a) * 0.35, p + (q - p) * 0.2], [a + (b - a) * 0.65, p + (q - p) * 0.8], [b + 2, q]], note.mine ? 4 : 3, ink);
    }

    for (const note of told) {
      if (note.from > beat || note.within) continue;
      const a = x(note.from), b = Math.max(a + thick * 1.25, x(upTo(note)) - 2);
      if (!show(b)) continue;
      const glow = note.lit === undefined || beat < note.lit ? 0 : Math.max(0, 1 - (beat - note.lit) * 1.2);
      const all = note.all ?? [note.inst];
      const half = (thick / 2) * (1 + glow * 0.5) * (1 + (all.length - 1) * 0.25); // stouter, with more of them
      const turn = note.straight === undefined ? Infinity : x(note.straight);
      const off = (px) => (note.odd && px < turn ? Math.sin((px - a) / 4.2 + 1) * 3.6 : 0);
      const steps = Math.max(12, Math.ceil((b - a) / 4));
      for (const high of note.highs) {
        const mid = y(high);
        // A bar with round ends, `less` smaller all round.
        const bar = (less) => {
          const from = a + less, to = b - less, up = half - less;
          const side = (dir) => Array.from({ length: steps + 1 }, (_, i) => {
            const u = (1 - Math.cos((Math.PI * (dir < 0 ? i : steps - i)) / steps)) / 2, px = from + (to - from) * u; // closer together at the ends
            const r = Math.min(1, Math.min(px - from, to - px) / up);
            return [px, mid + off(px) + dir * up * Math.sqrt(1 - (1 - r) ** 2)];
          });
          return [...side(-1), ...side(1)];
        };
        crayon.count = note.seed;
        const shape = bar(0);
        if (all.length === 1) crayon.fill(shape, colour[note.inst], [0, 0]);
        else all.forEach((inst, i) => { // one above the other
          const high = (half * 2 + 8) / all.length;
          g.save();
          g.beginPath();
          g.rect(a - 4, mid - half - 4 + i * high, b - a + 8, high);
          g.clip();
          crayon.fill(shape, colour[inst], [0, 0]);
          g.restore();
        });
        crayon.draw([...shape, shape[0], shape[1]], 2.4 + glow, ink);
        if (note.mine) continue;
        const hole = bar(thick * (all.length > 1 ? 0.32 : 0.25));
        crayon.fill(hole, paper, [0, 0]);
      }
    }

    g.font = '600 13px ui-rounded, system-ui, sans-serif';
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.fillStyle = ink;
    let free = Infinity; // from the newest back: an older one gives way
    for (const { beat: at, text } of [...this.labels].sort((p, q) => q.beat - p.beat)) {
      if (at > beat) continue;
      const wide = g.measureText(text).width;
      const px = Math.min(x(at), left + width - wide - 10);
      if (px + wide + 8 > free || !show(px + wide, Math.min(1, (beat - at) * 3))) continue;
      g.fillText(text, px, floor + 22);
      free = px;
    }
    const over = (note) => y(Math.max(...note.highs)) - thick * 0.5 - 8;
    const halo = (px, py, big = 1) => ring(crayon, ink, colour.horn, px, py, 11 * big, 3.4 * big);
    for (const { note, origin } of this.ideas) {
      if (note.from > beat || !show(x(note.from))) continue;
      // It comes over from where it was asked for.
      const way = origin ? Math.min(1, (beat - note.from) * 1.6) : 1, ease = way * way * (3 - 2 * way);
      const from = origin ? [x(origin.from), over(origin)] : [0, 0], to = [x(note.from), over(note)];
      crayon.count = note.seed + 2;
      halo(thick * 0.9 + from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease - Math.sin(Math.PI * ease) * 14);
    }
    for (const { note, beat: at } of this.hearts) {
      if (!show(x(note.from))) continue;
      const age = Math.max(0, beat - at), r = 8.5 * Math.min(1, age * 3) * (1 + (calm ? 0 : 0.5 * Math.exp(-age * 2.5))); // it pops up
      // Drawn as the halo is: its colour, with ink around it. With a halo there, it floats above
      // that, or beside it where the strip ends.
      const halo = crowned.has(note), low = over(note) - 17 < top - 4;
      const up = halo && !low ? 17 : 3, side = halo && low ? 22 : 0;
      const shape = HEART.map(([px, py]) => [x(note.from) + thick * 0.9 + side + px * r, Math.max(top - 4, over(note) - up) + py * r]);
      crayon.count = note.seed + 3;
      crayon.fill(shape, love, [0, 0]);
      crayon.draw([...shape, shape[0], shape[1]], 2.4, ink);
    }
    const asking = this.asked?.note && beat - this.asked.beat < LATE && this.asked.well !== false ? this.asked : null;
    if (asking && show(x(asking.note.from), Math.min(1, (beat - asking.beat) * 5))) {
      crayon.count = 300;
      halo(x(asking.note.from) + thick * 0.9, over(asking.note) - (calm ? 0 : Math.abs(Math.sin(beat * Math.PI * 2)) * 4));
    }

    this.mind += ((this.musing(beat) ? 1 : 0) - this.mind) * (calm ? 1 : 1 - Math.exp(-14 * dt));

    // It all fades out towards the left, the long things bit by bit. Nothing else is on the
    // canvas yet, so what is there can simply be rubbed out.
    const fade = g.createLinearGradient(edge, 0, edge + FADE, 0);
    for (let i = 0; i <= 6; i++) fade.addColorStop(i / 6, `rgba(0,0,0,${(1 + Math.cos((i / 6) * Math.PI)) / 2})`);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = fade;
    g.fillRect(-50, 0, edge + FADE + 50, top + tall + 10);
    g.restore();
    if (size) {
      g.globalAlpha = 1;
      crayon.count = 500;
      angel(g, crayon, { ink, paper, halo: colour.horn }, { x: left + margin + size * 0.525, y: top + tall - 12, size: size * 0.92 }, { think: this.mind, beat, calm });
    }
    crayon.count = count;
  }

  /** Is this the visitor's, or made from something of theirs? The rest is drawn fainter. */
  told(note) { return note.mine || note.src !== undefined || this.tied.has(+note.voice.split(' ')[0]); }
}
