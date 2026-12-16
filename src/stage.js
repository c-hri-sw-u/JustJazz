// The stage: four instruments in crayon, no players. They are moved by the same
// events that make the sound, so what is seen is what is heard.

import { Crayon, curve, line, oval, hatch } from './crayon.js';

const W = 1600;
const SLOT = W / 4; // everyone has the same room, and fills about 330 of it
const FLOOR = 632;
// The most they take up: the bass's head when it steps forward, and the scribble on the floor.
const TOP = -46, BOTTOM = 662;
// Two papers. `ink` draws every line; `card` is bare paper inside a drawing, `ivory` the
// piano's keys, `solid` what is black on the instrument whatever the line is.
const PAPERS = {
  light: {
    paper: '#eaece3', ink: '#1f5147', card: '#f7f6ee', ivory: '#f7f6ee', solid: '#1f5147', lit: '#f7d56b', onColour: '#1f5147',
    horn: '#f7d56b', bass: '#ef9a76', piano: '#86c1c6', drums: '#f2b5b0', wood: '#d9a088', shadow: '#c9cfc1',
    // What flies out of them, and their colour on the keys:
    flying: { horn: '#f2cb62', bass: '#f2aa8d', piano: '#92c9ca', drums: '#f1b7b5' }, brush: '#d8683f',
    second: { horn: '#e9915a', bass: '#f7d56b', piano: '#f7f6ee', drums: '#e2806c' }, // in their flowers
    keys: { horn: '#f7d56b', bass: '#ef9a76', piano: '#86c1c6', drums: '#f2b5b0' },
  },
  dark: {
    paper: '#1c2927', ink: '#ece6d3', card: '#263936', ivory: '#ece6d3', solid: '#0f1a18', lit: '#f0bf48', onColour: '#14211f',
    horn: '#ab7c1c', bass: '#a24f35', piano: '#2c6a72', drums: '#9b555d', wood: '#704638', shadow: '#33473f',
    flying: { horn: '#f5dd9c', bass: '#f5bda4', piano: '#aedddd', drums: '#f3cacb' }, brush: '#ee8a5f',
    second: { horn: '#e08a3c', bass: '#d9643a', piano: '#3b858d', drums: '#c9606e' },
    keys: { horn: '#f0bf48', bass: '#ee8a5f', piano: '#74c3c6', drums: '#eb9ea1' },
  },
};
const C = { ...PAPERS.light };
// The second way to strike each drum moves the same part of the drawing.
const PART = { feather: 'kick', lowtom: 'floor', hightom: 'tom', tap: 'snare', click: 'rim', swish: 'sweep', open: 'hat', bell: 'ride', splash: 'crash' };
// What flies out of an instrument, drawn about 1 from middle to edge. Notes come most often.
const star = (points, inner) => line(Array.from({ length: points * 2 }, (_, i) => {
  const a = (i * Math.PI) / points, q = i % 2 ? inner : 1;
  return [Math.sin(a) * q, -Math.cos(a) * q];
}), true);
const SHAPES = {
  star: star(5, 0.48),
  // Four long points with hollow sides.
  sparkle: [0, 1, 2, 3].flatMap((k) => {
    const c = Math.cos((k * Math.PI) / 2), s = Math.sin((k * Math.PI) / 2);
    return [[0, -1.15], [0.1, -0.5], [0.22, -0.22], [0.5, -0.1]].map(([x, y]) => [x * c - y * s, x * s + y * c]);
  }),
  heart: [...curve([[0, -0.42], [0.28, -0.82], [0.72, -0.86], [0.98, -0.46], [0.82, 0.06], [0.42, 0.52], [0, 0.92]]),
    ...curve([[0, 0.92], [-0.42, 0.52], [-0.82, 0.06], [-0.98, -0.46], [-0.72, -0.86], [-0.28, -0.82], [0, -0.42]])],
};
// Flowers, for applause: even petals around a middle, and nothing else. `edge` is half of a
// petal, as [how far out, how far to the side].
const flower = (petals, edge, eye) => {
  const petal = [...edge.map(([o, w]) => [o, -w]), ...edge.slice(0, -1).reverse()];
  return {
    eye,
    petals: curve(Array.from({ length: petals }, (_, k) => {
      const a = (k / petals) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
      return petal.map(([out, side]) => [n * out + c * side, n * side - c * out]);
    }).flat(), true),
  };
};
const FLOWERS = {
  round: flower(5, [[0.3, 0.2], [0.55, 0.36], [0.85, 0.3], [1, 0]], 0.27),
  daisy: flower(8, [[0.36, 0.13], [0.62, 0.21], [0.88, 0.17], [1, 0]], 0.3),
};
// A hand. Two of them clap, placed as on the Applaud button.
const HAND = 'M4 20.5C2.6 17 2 13 2.2 8.800q.2-2 1.8-1.9 1.6.2 1.7 2.100l.3 1.5.2-5.500q.2-2 1.9-2 1.7.1 1.8 2.100l.1 4.6.6-4.900q.3-1.9 1.9-1.7 1.6.3 1.5 2.200l-.3 5.400q2.6-3.2 4.2-2 1.2 1.1-.4 3.3-1.9 3-3.5 6.6-1.6 3.2-5.2 3.2-3.2 0-4.6-2.100z';
// Everybody claps: the yellow of the button, and skin from light to dark.
// The hand behind is a shade darker, which is all that tells the two apart.
const SKINS = [['#f5cf62', '#e3b443'], ['#f6d3b3', '#e6b994'], ['#c48758', '#a96f43'], ['#7a4f38', '#5f3a27']];
let hand; // made when it is first drawn
const KINDS = ['note', 'note', 'note', 'star', 'star', 'sparkle', 'sparkle', 'heart'];
// Where a brush lands for each, and the hand that would rather play it. The kick is
// missing because a foot plays it.
const REACH = {
  snare: [-66, -194, 0], tap: [-84, -192, 0], rim: [-24, -190, 0], click: [-30, -194, 0], sweep: [-66, -194, 0], swish: [-60, -192, 0],
  hat: [-120, -250, 0], open: [-104, -250, 0],
  floor: [10, -254, 1], lowtom: [20, -256, 1], tom: [34, -256, 0], hightom: [52, -258, 1],
  ride: [100, -306, 1], bell: [112, -312, 1], crash: [140, -300, 1], splash: [76, -308, 1],
};
const REST = ['snare', 'ride'];
const SEAT = 36; // how tall the sign under each is, with words of 18
const SMALLEST = 14; // but never with words smaller than this, in pixels on the page

/** How large to draw on a page of this size, and where: everything fits, whoever steps forward. */
export function layout(width, height) {
  const tall = BOTTOM - TOP;
  let scale = Math.min(width / W, height / (tall + 34 + SEAT));
  let sign = 1, gap = 30;
  if (scale * 18 < SMALLEST) { // the sign stops shrinking, and the band makes room for it
    const fixed = (SEAT * SMALLEST) / 18 + 8;
    scale = Math.max(0.01, Math.min(width / W, (height - fixed) / tall));
    sign = SMALLEST / (18 * scale);
    gap = 4 / scale;
  }
  const all = (tall + gap + SEAT * sign + 4) * scale;
  return { scale, sign, seat: BOTTOM + gap + (SEAT * sign) / 2, left: (width - W * scale) / 2, top: (height - all) / 2 - TOP * scale };
}
/** The same, with the trumpet kept clear of the words at the top left: further right, or smaller. */
export function beside(width, height) {
  const fit = layout(width, height);
  if (width < 700 || fit.top + 249 * fit.scale > 205) return fit; // it is below them
  const left = Math.max(fit.left, Math.min(285 - 20 * fit.scale, width - W * fit.scale - 4));
  if (left + 30 * fit.scale >= 190) return { ...fit, left };
  const less = layout(width - 180, height);
  return { ...less, left: less.left + 180 };
}
/**
 * The strip of paper for the conversation (talk.js), along the bottom. A high page has room
 * to spare for it, the band gives up some on others, and on a low one it passes behind them.
 */
export function strip(width, height) {
  if (height < 320) return { left: 0, top: Math.min(120, height * 0.3), width, height: height * 0.86 - Math.min(120, height * 0.3), behind: true };
  // On a narrow page the band stands below the name of the tune, not beside it.
  const above = width < 700 ? Math.max(0, Math.min(184, (height - 230) * 0.74)) : 0;
  const spare = height - above - (width / W) * (BOTTOM - TOP + 34 + SEAT) - 30;
  const tall = Math.round(Math.max(Math.min(170, height * 0.25), Math.min(220, spare)));
  return { left: 0, top: height - tall, width, height: tall, above, behind: false };
}
/** Each player's colour, on the stage and on the keys. */
export const COLOUR = { ...C.keys };
/** The paper, the ink and the rest of it, as they are now. */
export const LOOK = C;
/** Where each stands: the middle of its slot, on the floor. */
export const PLACES = Object.fromEntries(['horn', 'bass', 'piano', 'drums'].map((inst, i) => [inst, [SLOT * (i + 0.5), FLOOR]]));
// Where notes come out of those without a bell.
const TOPS = { bass: 480, piano: 440, drums: 400 };

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.crayon = new Crayon(this.g, C.ink);
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.bits = [];
    this.size = { horn: 1, bass: 1, piano: 1, drums: 1 };
    this.horn = { amp: 0, stretch: 0, bend: 0, pitch: 66, until: 0, since: 0, user: false, spit: 0 };
    this.bass = { hit: 0, pitch: 36, at: 36 };
    this.piano = { hit: 0, keys: new Map() };
    this.drums = { ride: 0, snare: 0, kick: 0, hat: 0, crash: 0, sweep: 0, tom: 0, floor: 0, rim: 0 };
    this.brushes = REST.map((h) => ({ x: REACH[h][0], y: REACH[h][1], to: REACH[h], hit: 0, sweep: 0, at: -9 }));
    this.bounce = { horn: 0, bass: 0, piano: 0, drums: 0 }; // the floor under each
    this.talk = null; // the conversation, drawn along the bottom once there is one
    this.room = 0; // how far the band has moved up for it: 0 to 1
    this.seats = false; // shown once the music has started
    this.mine = 'horn';
    this.capped = matchMedia('(pointer: coarse)').matches === false; // number keys are only for keyboards
    const fit = () => {
      this.ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * this.ratio;
      canvas.height = canvas.clientHeight * this.ratio;
      this.arrange();
    };
    fit();
    new ResizeObserver(fit).observe(canvas);
  }

  arrange() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.strip = strip(w, h);
    const above = (this.strip.above ?? 0) * this.room;
    const tall = this.strip.behind ? h : h - above - this.strip.height * this.room;
    this.fit = layout(w, tall);
    if (this.room) { // slides there as the music starts
      const { left, scale, ...rest } = beside(w, tall), by = (a, b) => a + (b - a) * this.room;
      this.fit = { ...rest, left: by(this.fit.left, left), scale: by(this.fit.scale, scale) };
    }
    this.fit.top += above;
  }

  /** They played together with the visitor: the floor under them jumps, in the visitor's colour. */
  together(inst) { if (!this.calm) this.bounce[inst] = 1; }

  /** 'light' or 'dark': the paper, and everything drawn on it. */
  paper(name) {
    Object.assign(C, PAPERS[name]);
    Object.assign(COLOUR, C.keys);
    this.crayon.ink = C.ink;
    for (const b of this.bits) b.colour = C.flying[b.inst];
  }

  /** `now` and `seconds` are in the clock the frames use. */
  hit(e, now, seconds) {
    if (e.inst === 'drums') {
      const part = PART[e.hit] ?? e.hit;
      this.drums[part] = Math.max(this.drums[part], e.vel);
      this.reach(e, now);
      if (e.tag === 'user' || e.tag === 'solo' && e.vel > 0.6) this.spit('drums');
      return;
    }
    if (e.inst === 'horn') this.blow(e.midis[0], now, now + seconds, false);
    if (e.inst === 'bass') { this.bass.hit = 1; this.bass.pitch = e.midis[0]; }
    if (e.inst === 'piano') {
      this.piano.hit = Math.max(this.piano.hit, e.vel);
      for (const m of e.midis) this.piano.keys.set(m, now + Math.max(0.12, seconds));
    }
    if (e.inst !== 'horn' && (e.tag === 'reply' || e.tag === 'solo' || e.tag === 'user')) this.spit(e.inst);
  }
  /** Send a brush to the drum that is being played. */
  reach(e, now) {
    const to = REACH[e.hit];
    if (!to || (e.hit === 'hat' && e.tag === 'time')) return; // keeping time, the hi-hat is a foot's
    const sweep = e.hit === 'sweep' || e.hit === 'swish';
    let hand = this.brushes[to[2]];
    const other = this.brushes[1 - to[2]];
    // A hand that has just struck cannot be back yet: the other one takes it.
    if (now - hand.at < 0.17 && now - other.at > now - hand.at) {
      if (sweep && e.tag === 'time') return; // sweeping can wait
      hand = other;
    }
    hand.to = to;
    hand.at = now;
    if (sweep) hand.sweep = 1;
    else { hand.hit = 1; hand.sweep = 0; }
  }
  blow(midi, now, until, user) {
    Object.assign(this.horn, { pitch: midi, since: now, until, user, spit: 0 });
    this.spit('horn');
  }
  hush(now) { this.horn.until = now; }
  letGo(midi) { this.piano.keys.delete(midi); }

  /** The instrument at a point on the page, if there is one. */
  at(x, y) {
    const r = this.canvas.getBoundingClientRect();
    const { scale, sign, seat, left, top } = this.fit;
    const sx = (x - r.left - left) / scale, sy = (y - r.top - top) / scale;
    if (sy < 20 || sy > seat + SEAT * sign) return null;
    return Object.keys(PLACES)[Math.floor(sx / SLOT)] ?? null;
  }

  /** Something thrown to the band, from anywhere in the room: hearts, flowers and hands. */
  toss() {
    const all = Object.keys(C.flying);
    const flowers = Object.keys(FLOWERS);
    const kind = ['heart', 'hands', flowers[Math.floor(Math.random() * flowers.length)]][Math.floor(Math.random() * 3)];
    const inst = all[Math.floor(Math.random() * all.length)];
    const skin = SKINS[Math.floor(Math.random() * SKINS.length)];
    this.bits.push({
      x: Math.random() * W, y: FLOOR + 100, kind, life: 1, turn: Math.random() - 0.5,
      vx: (Math.random() - 0.5) * 120, vy: -170 - Math.random() * 190, size: (24 + Math.random() * 20) * ({ heart: 1, hands: 1.7 }[kind] ?? 1.25), inst, skin, colour: C.flying[inst],
    });
    if (this.bits.length > 80) this.bits.shift();
  }

  spit(inst) {
    const [x, y] = inst === 'horn' && this.bell ? this.bell : [PLACES[inst][0] + (Math.random() - 0.5) * 200, PLACES[inst][1] - TOPS[inst]];
    // Never the same shape twice running, unless it is a note.
    const kinds = KINDS.filter((k) => k === 'note' || k !== this.bits.at(-1)?.kind);
    this.bits.push({
      x, y, kind: kinds[Math.floor(Math.random() * kinds.length)], life: 1, turn: Math.random() - 0.5,
      vx: inst === 'horn' ? 150 + Math.random() * 120 : (Math.random() - 0.5) * 220,
      vy: -60 - Math.random() * 90, size: 24 + Math.random() * 18,
      inst, colour: C.flying[inst],
    });
    if (this.bits.length > 80) this.bits.shift();
  }

  frame(now, dt, leader, beat) {
    const { g, canvas, horn, calm } = this;
    const ease = (from, to, speed) => from + (to - from) * (1 - Math.exp(-speed * dt));
    const on = now < horn.until;
    const held = on ? now - horn.since : 0;
    horn.amp = ease(horn.amp, on ? 1 : 0, on ? 30 : 9);
    horn.stretch = ease(horn.stretch, on ? Math.min(1, held * 0.9) : 0, 8);
    horn.bend = ease(horn.bend, on ? (horn.pitch - 67) / 14 : 0, 12);
    if (on && (horn.spit += dt) > 0.28) { horn.spit = 0; this.spit('horn'); }
    this.bass.hit = ease(this.bass.hit, 0, 5);
    this.bass.at = ease(this.bass.at, this.bass.pitch, 16);
    this.piano.hit = ease(this.piano.hit, 0, 7);
    this.brushes.forEach((b, i) => {
      if (now - b.at > 1.3 || now < b.at) b.to = REACH[REST[i]];
      b.x = ease(b.x, b.to[0], b.hit > 0.5 ? 45 : 12);
      b.y = ease(b.y, b.to[1], b.hit > 0.5 ? 45 : 12);
      b.hit = ease(b.hit, 0, 8);
      b.sweep = ease(b.sweep, 0, 2.5);
    });
    for (const k in this.bounce) this.bounce[k] = ease(this.bounce[k], 0, 6);
    if (this.seats && this.room < 1) { this.room = this.calm || this.room > 0.995 ? 1 : ease(this.room, 1, 4); this.arrange(); }
    for (const k in this.drums) this.drums[k] = ease(this.drums[k], 0, k === 'crash' ? 2 : 9);
    for (const [m, until] of this.piano.keys) if (now > until) this.piano.keys.delete(m);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    this.crayon.begin(now, calm);
    g.lineCap = g.lineJoin = 'round';
    if (this.seats && this.talk) {
      g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
      this.talk.draw(g, this.crayon, { colour: COLOUR, ink: C.ink, paper: C.paper }, this.strip, beat, dt, this.calm);
    }
    const { scale, left, top } = this.fit, s = scale * this.ratio;
    g.setTransform(s, 0, 0, s, left * this.ratio, top * this.ratio);

    for (const inst of Object.keys(PLACES)) {
      // Whoever has the floor steps forward; with nobody, all stand level.
      const goal = leader === inst ? 1.12 : leader ? 0.9 : 1;
      this.size[inst] = ease(this.size[inst], goal, 4);
      const [x, y] = PLACES[inst];
      this.drawShadow(inst, x, y);
      g.save();
      g.translate(x, y);
      g.scale(this.size[inst], this.size[inst]);
      this[`draw_${inst}`](calm ? 0 : now);
      g.restore();
      if (this.seats) this.drawSeat(inst, x);
    }
    this.drawBits(dt);
  }

  /** A scribble on the floor, in their own colour for whoever steps forward. */
  drawShadow(inst, x, y) {
    const { g, size, crayon } = this;
    const front = Math.max(0, Math.min(1, (size[inst] - 1) * 9));
    const half = 165 * size[inst];
    const jump = this.bounce[inst];
    const zigzag = [];
    for (let i = 0; i <= 22; i++) {
      const u = (i / 22) * 2 - 1;
      const tall = Math.sqrt(1 - u * u * 0.92) * 17 * (1 + jump * 0.7);
      zigzag.push([x + u * half + (i % 2 ? 9 : -9), y + 4 + (i % 2 ? tall : -tall)]);
    }
    crayon.draw(line(zigzag), 8, C.shadow);
    if (jump > 0.03) {
      g.globalAlpha = Math.min(1, jump * 1.3);
      crayon.draw(line(zigzag.map(([a, b]) => [a - 3, b - 2])), 9, COLOUR[this.mine]);
      g.globalAlpha = 1;
    }
    if (front > 0.02) {
      g.globalAlpha = front;
      crayon.draw(line(zigzag.map(([a, b]) => [a + 5, b + 3])), 9, COLOUR[inst]);
      g.globalAlpha = 1;
    }
  }

  /** Under each instrument, the key that sits you at it; under yours, that it is yours. */
  drawSeat(inst, x) {
    const { g, crayon } = this;
    const mine = inst === this.mine;
    const text = mine ? 'You' : this.capped ? String(Object.keys(PLACES).indexOf(inst) + 1) : '';
    if (!text) return;
    const w = mine ? 37 : 20, h = 18;
    const { sign, seat } = this.fit;
    g.save();
    g.translate(x, seat);
    g.scale(sign, sign);
    const box = curve([[-w, -h + 5], [-w + 6, -h], [w - 6, -h - 1], [w, -h + 6], [w + 1, h - 5], [w - 6, h], [-w + 5, h + 1], [-w - 1, h - 6]], true);
    crayon.shape(box, mine ? COLOUR[inst] : C.card, 2.6, [1, 1]);
    g.fillStyle = mine ? C.onColour : C.ink;
    g.font = '600 18px ui-rounded, system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 0, 1);
    g.restore();
  }

  // Each is drawn from the middle of its slot, up from the floor at 0.

  draw_horn(t) {
    const { g, horn, crayon } = this;
    const { amp, stretch, bend } = horn;

    // A stool to play over.
    for (const [a, b] of [[-58, -86], [-18, -24], [22, 30], [58, 88]]) {
      const leg = line([[a, -158], [b, 0]]);
      crayon.draw(leg, 15, C.wood);
      crayon.draw(leg.map(([x, y]) => [x - 6, y]), 4.5);
      crayon.draw(leg.map(([x, y]) => [x + 6, y]), 4.5);
    }
    crayon.draw(line([[-70, -70], [72, -74]]), 5);
    crayon.shape(oval(0, -166, 84, 17), C.wood, 6);

    const tilt = -0.2;
    const up = -304 - amp * 6;
    g.save();
    g.translate(0, up);
    g.rotate(tilt);
    const open = 0.84 + amp * 0.56;
    const bob = ([x, y]) => [
      x + (x + 165) * stretch * 0.34,
      (x > 60 ? y * (1 + (open - 1) * Math.min(1, (x - 60) / 70)) : y)
        + Math.sin(x * 0.02 - t * 9) * (2 + amp * 8) - Math.max(0, x + 60) * bend * 0.3,
    ];
    const bent = (points) => points.map(bob);

    // The loop of tube underneath, then the long bell over it, then the valves over both.
    const loop = curve([[-70, 3], [-104, 11], [-117, 35], [-103, 60], [-62, 68], [0, 69], [56, 68], [90, 59], [103, 35], [90, 11], [56, 2]], true);
    const ring = (kx, ky) => bent(loop.map(([x, y]) => [-7 + (x + 7) * kx, 35 + (y - 35) * ky]));
    crayon.fill(ring(1.06, 1.18), C.horn, [3, 2]);
    g.save();
    g.globalCompositeOperation = 'destination-out'; // the paper shows through the loop
    crayon.fill(ring(0.92, 0.72), '#000', [1, 1]);
    g.restore();
    crayon.draw(ring(1.05, 1.16), 5.5);
    crayon.draw(ring(0.92, 0.72), 5);
    crayon.draw(bent(line([[-80, 44], [68, 42]])), 4.5);

    const top = [[-132, -9], [-60, -10], [20, -11], [80, -14], [112, -25], [136, -46], [150, -68]];
    const under = [[148, 60], [132, 38], [108, 20], [76, 9], [20, 5], [-60, 4], [-132, 3]];
    crayon.fill(bent([...curve(top), ...curve(under)]), C.horn, [4, 3]);
    crayon.draw(bent(curve(top)), 6);
    crayon.draw(bent(curve(under)), 6);
    crayon.shade(hatch([98, -14], [126, -28], 24, 5).map(bent), 4);
    crayon.shape(bent(oval(149, -4, 8 + amp * 6, 65)), C.horn, 6, [3, 2]);
    crayon.shape(bent(line([[-133, -10], [-146, -9], [-165, -17], [-166, 10], [-146, 3], [-133, 4]], true)), C.horn, 5, [2, 2]);

    for (let i = 0; i < 3; i++) {
      const x = -36 + i * 27;
      const down = amp * ((Math.round(horn.pitch) >> i) & 1) * 13;
      crayon.draw(bent(line([[x + 1, -44 + down], [x, -18]])), 5.5);
      crayon.shape(bent(oval(x + 1, -47 + down, 11, 5)), C.card, 4.5, [1, 1]);
      crayon.shape(bent(line([[x - 8, -20], [x + 9, -21], [x + 9, 80], [x - 7, 81]], true)), C.horn, 5, [3, 2]);
    }
    crayon.shade(hatch([-84, 69], [-104, 51], 13, 4).map(bent), 3.5);
    g.restore();

    const [bx, by] = bob([162, -4]);
    const size = this.size.horn;
    this.bell = [
      PLACES.horn[0] + (bx * Math.cos(tilt) - by * Math.sin(tilt)) * size,
      FLOOR + (up + bx * Math.sin(tilt) + by * Math.cos(tilt)) * size,
    ];
  }

  draw_bass(t) {
    const { g, bass, crayon } = this;
    const sway = Math.sin(t * 3) * 5 + (bass.at - 38) * 1.4;
    const fat = 1.12 + bass.hit * 0.05;

    g.save();
    g.translate(-8, -14);
    g.rotate(0.1);
    const half = [[0, -306], [50, -300], [92, -268], [96, -226], [72, -190], [84, -160], [126, -122], [140, -70], [112, -20], [56, 0]];
    const outline = curve([...half, ...half.slice(1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x * fat, y]), true);
    crayon.draw(line([[0, 0], [0, 18]]), 8);
    crayon.shape(outline, C.bass, 7, [6, 5]);
    crayon.shade(hatch([-122, -92], [-92, -22], -38, 9), 4.5);
    crayon.shade(hatch([88, -262], [66, -198], 26, 6), 4.5);

    const bend = (u) => sway * u * u; // none at the body, all of it at the scroll
    const neckAt = (x, y) => [x + bend(Math.max(0, (-y - 200) / 340)), y];
    const neck = [...line([[-12, -190], [-10, -500]]), ...line([[10, -500], [13, -190]])].map(([x, y]) => neckAt(x, y));
    crayon.shape(neck, C.wood, 5.5, [3, 2]);
    const [hx] = neckAt(0, -510);
    for (const [side, y] of [[-1, -512], [1, -520], [-1, -540], [1, -548]]) {
      crayon.draw(line([[hx, y], [hx + side * 24, y - 4]]), 5);
      crayon.shape(oval(hx + side * 30, y - 5, 9, 6), C.card, 4.5, [1, 1]);
    }
    crayon.shape(curve([[-12, -498], [-13, -540], [-10, -568], [10, -580], [26, -566], [20, -548], [10, -556], [12, -530], [12, -498]].map(([x, y]) => [x + hx, y]), true), C.wood, 5.5, [3, 2]);

    for (const side of [-1, 1]) {
      crayon.draw(curve([[side * 44, -178], [side * 54, -170], [side * 46, -140], [side * 56, -108], [side * 46, -100]]), 5);
    }
    crayon.shape(line([[-15, -84], [15, -84], [9, -18], [-9, -18]], true), C.solid, 4, [0, 0]);
    crayon.draw(curve([[-32, -118], [-16, -128], [0, -124], [16, -128], [32, -118]]), 6.5);
    for (const i of [-1.5, -0.5, 0.5, 1.5]) {
      const buzz = Math.sin(t * 60 + i * 2) * bass.hit * 9;
      crayon.draw(curve([[i * 6, -84], [i * 8, -124], [i * 6 + buzz, -220], neckAt(i * 5 - buzz, -350), neckAt(i * 4.5, -498)]), 2.4);
    }
    g.restore();
  }

  draw_piano(t) {
    const { piano, crayon } = this;
    const up = piano.hit * 20;
    const wave = (x) => Math.sin(x * 0.02 + t * 5) * (2 + piano.hit * 9);
    const lidAt = (x) => -378 - up + wave(x);
    const across = (from, to, y) => line([[from, 0], [to, 0]]).map(([x]) => [x, y(x)]);

    // A sheet of music on the lid.
    const sy = lidAt(-30);
    crayon.shape(line([[-84, sy - 4], [-92, sy - 84], [-28, sy - 92], [-20, sy - 6]], true), C.card, 5, [2, 2]);
    crayon.shape(line([[-20, sy - 6], [-28, sy - 92], [34, sy - 84], [40, sy - 4]], true), C.card, 5, [2, 2]);
    for (const [x, y] of [[-78, -66], [-76, -46], [-14, -68], [-12, -48]]) {
      crayon.draw(curve([[x, sy + y], [x + 12, sy + y - 7], [x + 22, sy + y + 4], [x + 36, sy + y - 4]]), 3.5);
    }

    crayon.shape([...across(-148, 148, lidAt), ...line([[148, -160], [150, 0], [120, 0], [118, -64], [-118, -62], [-120, 0], [-150, 0], [-148, -160]])], C.piano, 7, [6, 5]);
    crayon.draw(across(-158, 158, (x) => lidAt(x) - 4), 9);
    crayon.draw(across(-142, 142, (x) => lidAt(x) + 24), 4.5);
    crayon.shape(line([[-118, lidAt(0) + 48], [118, lidAt(0) + 46], [120, -226], [-119, -224]], true), C.piano, 4.5, [0, 0]);
    crayon.shade(hatch([62, -330 - up * 0.5], [110, -262], 40, 8), 4.5);
    crayon.shade(hatch([-140, -138], [-96, -84], 30, 7), 4.5);
    for (const x of [-14, 12]) crayon.shape(oval(x, -12, 9, 6), C.horn, 4.5, [2, 1]);

    // The keys. White ones are as wide as they can be, so the pressed one can be seen.
    crayon.shape(line([[-165, -204], [165, -206], [165, -144], [-165, -142]], true), C.solid, 6, [0, 0]);
    const white = [];
    for (let m = 48; white.length < 24; m++) if (![1, 3, 6, 8, 10].includes(m % 12)) white.push(m);
    const { g } = this;
    white.forEach((m, i) => {
      const sharp = !white.includes(m + 1);
      const down = piano.keys.has(m) || (sharp && piano.keys.has(m + 1));
      const x = -159 + i * 13.25;
      g.fillStyle = down ? C.lit : C.ivory;
      g.fillRect(x, -198 + (down ? 8 : 0), 11.6, 49);
      if (sharp && i < 23) { g.fillStyle = C.solid; g.fillRect(x + 9, -199, 7, 25); }
    });
  }

  draw_drums(t) {
    const { drums, crayon } = this;
    const lean = Math.sin(t * 3) * 4;

    const stand = (x, top, foot) => {
      crayon.draw(line([[x, -8], [x, top]]), 5);
      crayon.draw(line([[x - foot, 0], [x, -34], [x + foot, 0]]), 5);
    };
    const cymbal = (x, y, rx, ry, tilt) => {
      crayon.shape(oval(x, y, rx, ry, tilt), C.horn, 5.5, [4, 3]);
      const c = Math.cos(tilt), s = Math.sin(tilt);
      crayon.draw(oval(x, y - ry * 0.2, rx * 0.2, ry * 0.35, tilt), 4);
      for (const side of [-0.55, 0.5]) {
        crayon.shade(hatch([x + c * rx * side, y + s * rx * side - ry * 0.5], [x + c * rx * (side + 0.2), y + s * rx * (side + 0.2) - ry * 0.5], ry * 0.85, 4), 3.5);
      }
    };
    /** A drum seen a little from above; `squash` pushes its head in. */
    const tub = (x, y, rx, height, colour, squash) => {
      const w = rx + squash * 0.4, ry = rx * 0.26, top = y + squash;
      const side = [[x - w, top], ...curve([[x - rx, y + height], [x - rx * 0.5, y + height + ry * 0.85], [x + rx * 0.5, y + height + ry * 0.85], [x + rx, y + height]]), [x + w, top]];
      crayon.fill(side, colour, [4, 4]);
      crayon.draw(line([[x - w, top], [x - rx, y + height]]), 5.5);
      crayon.draw(line([[x + w, top], [x + rx, y + height]]), 5.5);
      crayon.draw(side.slice(1, -1), 5.5);
      crayon.shade(hatch([x - rx * 0.9, y + height * 0.5 + 6], [x - rx * 0.35, y + height * 0.5 + ry + 4], height * 0.36, 5), 4);
      crayon.shape(oval(x, top, w, ry), C.card, 5.5, [2, 2]);
    };

    stand(122, -300, 34);
    stand(-124, -232, 34);

    const k = drums.kick * 16;
    crayon.draw(line([[-72, -34], [-98, 0]]), 6);
    crayon.draw(line([[72, -34], [98, 0]]), 6);
    crayon.shape(oval(4, -102, 98 + k, 99 - k * 0.7), C.drums, 7, [6, 4]);
    crayon.shape(oval(4, -102, 74 + k * 1.1, 75 - k * 0.5), C.card, 5, [3, 2]);
    crayon.shade(hatch([-46, -126], [-20, -158], 26, 6), 4.5);
    crayon.shade(hatch([34, -62], [58, -88], 26, 6), 4.5);

    tub(30, -258, 46, 44, C.piano, Math.max(drums.tom, drums.floor) * 14);
    tub(-66, -196, 47, 34, C.drums, Math.max(drums.snare, drums.rim * 0.6) * 13);

    cymbal(112 + lean * 1.4, -304, 60, 15, 0.16 + Math.sin(t * 26) * (drums.ride * 0.22 + drums.crash * 0.4));
    cymbal(-124, -230, 42, 9, -0.04);
    cymbal(-124, -244 - 9 * (1 - drums.hat), 42, 9, 0.04);

    for (const b of this.brushes) {
      // It waits a little above the drum, comes down and rests there for an instant, and stays down to sweep.
      const lift = 30 * (1 - Math.min(1, Math.max(b.hit * 1.9, b.sweep * 2.5)));
      const x = b.x + Math.sin(t * 6.6) * 18 * b.sweep, y = b.y - lift;
      const gx = b.x + (8 - b.x) * 0.3 + Math.sin(t * 6.6) * 7 * b.sweep, gy = b.y - 104 - lift * 0.35;
      const d = Math.hypot(gx - x, gy - y), ux = (gx - x) / d, uy = (gy - y) / d;
      const neck = [x + ux * 24, y + uy * 24];
      crayon.draw(line([neck, [gx, gy]]), 6, C.brush);
      for (const k of [-8, 0, 8]) crayon.draw(line([neck, [x - uy * k, y + ux * k]]), 2.5, C.brush);
    }
  }

  drawFlower({ petals, eye }, r, colour, second) {
    const at = (points) => points.map(([x, y]) => [x * r, y * r]);
    const edge = at(petals);
    this.crayon.fill(edge, colour, [0, 0]);
    this.crayon.draw([...edge, edge[0]], 2, colour);
    this.crayon.fill(oval(0, 0, r * eye, r * eye), second, [0, 0]);
  }

  /** A pair of hands, clapping: the one in front goes to and fro. */
  drawHands(scale, skin, life) {
    const { g } = this;
    hand ??= new Path2D(HAND);
    const apart = this.calm ? 0.5 : (1 + Math.cos(life * 42)) / 2; // about four claps a second
    g.scale(scale, scale);
    g.translate(-17, -15);
    for (const [x, y, turn, cx, cy, colour] of [[12.5, 3.5, -8, 0, 0, skin[1]], [4 + 2 - apart * 5.5, 9 - 1.5 + apart * 4, -22, 9, 12, skin[0]]]) {
      g.save();
      g.translate(x + cx, y + cy);
      g.rotate((turn * Math.PI) / 180);
      g.translate(-cx, -cy);
      g.fillStyle = colour;
      g.fill(hand);
      g.restore();
    }
  }

  drawBits(dt) {
    const { g } = this;
    this.bits = this.bits.filter((b) => (b.life -= dt * 0.55) > 0);
    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 1 - dt;
      g.save();
      g.globalAlpha = Math.min(1, b.life * 2);
      g.translate(b.x, b.y);
      g.rotate(b.turn * (2 - b.life));
      const r = b.size / 2;
      if (FLOWERS[b.kind]) this.drawFlower(FLOWERS[b.kind], r, b.colour, C.second[b.inst]);
      else if (b.kind === 'hands') this.drawHands(b.size / 30, b.skin, b.life);
      else if (b.kind !== 'note') {
        const shape = SHAPES[b.kind].map(([x, y]) => [x * r, y * r]);
        this.crayon.fill(shape, b.colour, [0, 0]);
        this.crayon.draw([...shape, shape[0]], 3, b.colour); // its edge, roughened and rounded
      } else {
        this.crayon.fill(oval(-r * 0.2, r * 0.9, r * 0.6, r * 0.44, -0.4), b.colour, [0, 0]);
        this.crayon.draw(curve([[r * 0.35, r * 0.85], [r * 0.25, -r * 0.2], [r * 0.1, -r * 1.15]]), 4, b.colour);
        this.crayon.draw(curve([[r * 0.1, -r * 1.1], [r * 0.5, -r * 1.25], [r * 1.05, -r * 0.95]]), 6.5, b.colour);
      }
      g.restore();
    }
  }
}
