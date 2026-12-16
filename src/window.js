// A window in the wall at the right, where the page has room for it, and the street
// outside: by day on light paper, by lamplight on dark. Like the angel it is a line and no
// colour, but for the street lamp and one thing that somebody wears or carries. Now and
// then somebody walks by, in time with the band, and some of them stop to listen. While a
// blues is on, it rains. At Christmas it snows instead, and the trees are Christmas trees.
//
// The wall runs away from us to the left. A place on it is (u, v): u from 0 at the far side
// of the window to 1 at the near one, and v up and down from the height of our eyes, with 1
// the height of the window at its near side. Outside, the street runs along the wall.

import { curve as through, line, oval as round } from './crayon.js';

const FAR = 0.72; // how large things are at the far side
const THICK = 1.036; // the wall
const TOP = -0.56, SILL = 0.44;
const WIDEST = 190, NARROWEST = 90; // in pixels
const TALL = 1.6; // for each pixel of width

const SCENES = {
  light: { lamp: null, box: '#4a3a34', bright: ['#d8683f', '#5f9ea6', '#e3b443', '#b76a78'] },
  dark: { lamp: '#ffe2a0', box: '#4b3129', bright: ['#ee8a5f', '#74c3c6', '#f0bf48', '#eb9ea1'] },
};
// Kinds of tree: how high its leaves begin, how thick its trunk, and the outline of its leaves from there.
const TREES = {
  small: [0.09, 2.4, [[-0.07, -0.01], [-0.115, -0.05], [-0.1, -0.1], [-0.06, -0.12], [-0.045, -0.165], [0.01, -0.18], [0.055, -0.155], [0.065, -0.115], [0.105, -0.09], [0.11, -0.04], [0.06, -0.008], [0, 0.006]]],
  slim: [0.12, 2.4, [[-0.035, 0], [-0.07, -0.07], [-0.072, -0.17], [-0.05, -0.28], [-0.012, -0.37], [0.012, -0.37], [0.05, -0.28], [0.072, -0.17], [0.068, -0.07], [0.035, 0]]],
  big: [0.05, 3, [[-0.14, -0.03], [-0.17, -0.13], [-0.11, -0.21], [-0.05, -0.285], [0.05, -0.28], [0.13, -0.2], [0.17, -0.11], [0.11, -0.02], [0, 0]]],
};
// At Christmas: three tiers of branches, close to the ground, and for each kind how wide and how tall.
const FIR = [[-0.1, 0], [-0.045, -0.105], [-0.08, -0.095], [-0.035, -0.195], [-0.06, -0.188], [0, -0.3], [0.06, -0.188], [0.035, -0.195], [0.08, -0.095], [0.045, -0.105], [0.1, 0], [0.05, 0.012], [0, 0.004], [-0.05, 0.012]];
const FIRS = { small: [1.05, 1.3], slim: [1.15, 1.85], big: [1.7, 2.1] };
const FOOT = 0.35;
const LIGHTS = [[-0.045, -0.03], [0.03, -0.06], [-0.02, -0.13], [0.025, -0.165], [-0.005, -0.225]];
const STARS = [[0.08, -0.47], [0.33, -0.5], [0.47, -0.42], [0.7, -0.4], [0.78, -0.52], [0.95, -0.45]];
// People are drawn small and then enlarged, so their curves need more points to be smooth.
const fine = (make, k) => (...args) => make(...args).map(([x, y]) => [x / k, y / k]);
const curve = (points, closed) => fine(through, 500)(points.map(([x, y]) => [x * 500, y * 500]), closed);
const oval = (...args) => fine(round, 500)(...args.map((n) => n * 500));
const any = (list) => list[Math.floor(Math.random() * list.length)];

/** Where the window goes on a page this wide, when the drums end at `from`; or null, with no room for it. */
export function place(width, from, floor) {
  const top = 108; // clear of the word that shows under the icons
  // Its frame takes a tenth more at the right, and the board below a fifth at the left.
  const w = Math.min(WIDEST, width * 0.1, (width - 22 - from) / 1.33, (floor - top) / TALL / 1.1);
  return w < NARROWEST ? null : { right: width - 22 - w * 0.11, top, w, h: w * TALL };
}

const between = (a, b) => a + Math.random() * (b - a);

/** What stands across the street, another every time: a row of houses and a tree or two, or two to four trees alone. */
export function across() {
  const houses = [], trees = [];
  if (Math.random() < 0.5) {
    // The corners keep clear of the lamp.
    const corners = [-0.35, between(0.1, 0.2), between(0.62, 0.7), between(0.84, 0.92), 1.3];
    let tall = Math.random() < 0.5;
    for (let i = 0; i < 4; i++, tall = !tall) houses.push([corners[i], corners[i + 1], tall ? between(-0.42, -0.28) : between(-0.15, -0.08)]);
  }
  // There are four places for a tree, where its trunk shows.
  const places = [[0.385, 0.42], [0.54, 0.6], [0.71, 0.77], [0.87, 0.94]].sort(() => Math.random() - 0.5);
  const many = houses.length ? any([1, 2]) : any([2, 3, 4]); // never one thing alone, nor a crowd
  for (const [a, b] of places.slice(0, many)) trees.push({ kind: any(a < 0.5 || trees.some((t) => t.kind === 'big') ? ['slim', 'small'] : ['slim', 'small', 'big']), at: between(a, b), size: between(0.88, 1.08) });
  const far = ['small', 'slim', 'big'];
  trees.sort((a, b) => far.indexOf(a.kind) - far.indexOf(b.kind)); // the big ones are nearest
  return { houses, trees };
}

/** Somebody to walk by. */
export function passer(rain = false) {
  const to = any([-1, 1]); // 1 is towards us
  const child = Math.random() < 0.16;
  return {
    to, u: to > 0 ? -0.35 : 1.3, child,
    speed: (0.17 + Math.random() * 0.1) * (child ? 1.15 : 1), tall: child ? 0.2 : (Math.random() - 0.5) * 0.07,
    bright: Math.floor(Math.random() * 4), other: 1 + Math.floor(Math.random() * 3), // a hat is never the colour of what goes with it
    hat: child ? 'bobble' : any(['none', 'none', 'bun', 'curls', 'hat', 'bobble']),
    with: child && !rain ? any(['balloon', 'none']) : any(rain ? ['umbrella', 'umbrella', 'umbrella', 'case'] : ['none', 'none', 'scarf', 'scarf', 'case']),
    stop: 0.35 + Math.random() * 0.3, // where they stop to listen, if they do, and for how many beats
    hurry: Math.random(), // how good it has to be for that
    stay: 8 + Math.floor(Math.random() * 3) * 4, facing: 0,
  };
}

const LEAP = 0.55; // seconds in the air
/** How likely somebody is to stop, when what they hear is so exciting, from 0 to 1. */
export const stops = (thrill) => 0.1 + 0.8 * Math.max(0, Math.min(1, thrill));

/** A cat that jumps up on the sill, sits and looks in for `stay` seconds, and jumps down again. */
export const visitor = () => {
  const to = any([-1, 1]);
  return { to, u: between(0.22, 0.74), age: 0, stay: between(10, 18) };
};
/** How far below the sill it is (above it, less than 0), and how stretched. */
export function leap({ age, stay }) {
  const arc = (k) => 0.36 - 1.157 * k + 0.797 * k * k; // over the edge, a little above it, and on to it at 1
  const off = LEAP + stay;
  if (age < LEAP) return { drop: arc(age / LEAP), stretch: 1.03 };
  if (age < LEAP + 0.3) return { drop: 0, stretch: 1 - 0.05 * Math.sin((age - LEAP) / 0.3 * Math.PI) };
  if (age < off - 0.35) return { drop: 0, stretch: 1 };
  if (age < off) return { drop: 0, stretch: 1 - 0.06 * Math.sin((age - off + 0.35) / 0.35 * Math.PI / 2) }; // down low, about to go
  return { drop: arc(Math.max(0, 1 - (age - off) / LEAP)), stretch: 1.03 };
}

export class Window {
  constructor() {
    this.walkers = [];
    this.across = across();
    this.christmas = false;
    this.blue = false; // is a blues on?
    this.thrill = 0.25; // how exciting the music is, from 0 to 1: band.js says
    this.stopped = 0; // how many have stopped to listen so far, the cat too
    this.next = 3; // seconds until somebody comes
    this.cat = null;
    this.prowl = between(14, 30); // seconds until the cat does
    this.glow = 0; // of the lamp
    this.since = 0; // seconds since it got dark
  }

  get rain() { return this.blue && !this.christmas; }

  step(dt, beats, dark) {
    this.since = dark ? this.since + dt : 0;
    // It takes a moment to light up, and stutters.
    const on = this.since > 0.7 && !(this.since > 0.82 && this.since < 0.95) && !(this.since > 1.05 && this.since < 1.12);
    this.glow += ((on ? 1 : 0) - this.glow) * (1 - Math.exp(-25 * dt));
    this.next -= dt;
    if (this.next < 0 && this.walkers.length < 2) {
      this.walkers.push(passer(this.rain));
      this.next = 5 + Math.random() * 11;
    }
    for (const p of this.walkers) {
      const here = (p.u - p.stop) * p.to >= 0;
      if (here && p.stopped === undefined) { // they make up their mind as they pass
        p.stopped = p.hurry < stops(this.thrill);
        if (p.stopped) this.stopped++;
      }
      const listening = here && p.stopped && p.stay > 0;
      if (listening) p.stay -= beats * (1.3 - this.thrill); // and find it hard to go while it is good
      else p.u += p.to * p.speed * dt;
      p.facing += ((listening ? 1 : 0) - p.facing) * (1 - Math.exp(-7 * dt));
    }
    this.walkers = this.walkers.filter((p) => p.u > -0.4 && p.u < 1.35);
    if (this.cat) {
      const cat = this.cat;
      if (cat.age < LEAP && cat.age + dt >= LEAP) this.stopped++; // it is on the sill
      cat.age += dt;
      if (this.rain) cat.stay = Math.min(cat.stay, Math.max(1, cat.age)); // it does not care to get wet
      if (cat.age > cat.stay + LEAP * 2) { this.cat = null; this.prowl = between(30, 60); }
    } else if (!this.rain && (this.prowl -= dt) < 0) this.cat = visitor();
  }

  /** Is the cat at this place on the page, and has it sat down? */
  touches(x, y) {
    const { cat } = this;
    if (!cat?.box || cat.age < LEAP || cat.age > LEAP + cat.stay) return false;
    const [left, top, right, bottom] = cat.box;
    return x > left && x < right && y > top && y < bottom;
  }
  /** It says something, for so many seconds, and is in no hurry to go. */
  meow(seconds) {
    this.cat.says = { from: this.cat.age, to: this.cat.age + seconds };
    this.cat.stay = Math.max(this.cat.stay, this.cat.age + seconds + 1.5);
  }

  /** `at` is from place(). `look` is 'light' or 'dark', and `ink` draws every line. */
  draw(g, crayon, { ink, look, alpha = 1 }, at, beat, now, calm = false) {
    const c = SCENES[look], { w, h } = at;
    const Q = w / (1 - FAR), gone = at.right - Q, eye = at.top - TOP * h;
    const size = (u) => 1 / (1 / FAR + (1 - 1 / FAR) * u);
    const P = (u, v, deep = 1) => [gone + Q * size(u) * deep, eye + v * h * size(u)];
    const box = (u0, v0, u1, v1, deep) => [P(u0, v0, deep), P(u1, v0, deep), P(u1, v1, deep), P(u0, v1, deep)];
    const flat = [0, 0], thin = Math.max(1.6, w / 85), thick = Math.max(2.6, w / 48);
    // Bare paper: what is behind a thing is rubbed out, and the page shows.
    const bare = (points) => { g.save(); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; crayon.fill(points, '#000', flat); g.restore(); };
    const shape = (points, colour, width = thin) => {
      const all = line(points, true);
      bare(all);
      if (colour) crayon.fill(all, colour, flat);
      crayon.draw(all, width);
    };
    const dot = ([x, y], r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const clip = (points) => { g.beginPath(); for (const p of points) g.lineTo(...p); g.closePath(); g.clip(); };
    const count = crayon.count;
    crayon.count = 700;
    g.save();
    g.globalAlpha = alpha;

    shape(box(-0.1, TOP - 0.055, 1.07, SILL + 0.02), null, thick);
    const hole = box(0, TOP, 1, SILL);
    g.save();
    clip(hole);

    // ---- outside, fainter than what is in the room
    const dim = alpha * 0.62;
    g.save();
    g.globalAlpha = dim;
    const glass = box(0, TOP, 1.2, SILL, THICK);
    clip(glass);
    if (look === 'dark' && !this.rain && !this.christmas) {
      g.fillStyle = ink;
      STARS.forEach(([u, v], i) => { g.globalAlpha = alpha * (0.55 + 0.4 * Math.sin((calm ? 0 : now) * 1.3 + i * 2)); dot(P(u, v), w / 130 + (i % 2) * 0.5); });
      g.globalAlpha = dim;
    }
    for (const [u0, u1, top] of this.across.houses) {
      shape(box(u0, top, u1, 0.6));
      const wide = u1 - u0;
      for (let i = 0; i < 4; i++) {
        const u = u0 + wide * (0.18 + (i % 2) * 0.4), v = top + 0.055 + Math.floor(i / 2) * 0.15;
        shape(box(u, v, u + wide * 0.25, v + 0.075), null, thin * 0.7);
      }
    }
    this.across.trees.forEach(({ kind, at: u, size: k }, i) => { // each moves in the wind in its own time
      if (this.christmas) return this.fir(g, crayon, bare, kind, (x, y) => P(u + x * k, y), k, i, c, ink, thin, alpha, calm ? 0 : now, dim);
      const [v, trunk, leaves] = TREES[kind], sway = calm ? 0 : Math.sin(now * 0.8 + i * 1.9) * 0.03;
      crayon.draw(line([P(u, 0.6), P(u, v - 0.05)]), thin * trunk, ink);
      const all = through(leaves.map(([x, y]) => P(u + (x - sway * y) * k, v + y * k)), true);
      bare(all);
      crayon.draw([...all, all[0], all[1]], thin);
    });
    // The street lamp.
    const [lx, ly] = P(0.27, -0.315), s = h * size(0.27);
    crayon.draw(line([P(0.27, 0.6), P(0.27, -0.255)]), thin * 2.3, ink);
    const bulb = [[-0.03, 0], [-0.042, -0.075], [0.042, -0.075], [0.03, 0]].map(([x, y]) => [lx + x * s, ly + (y + 0.05) * s]);
    g.globalAlpha = alpha * (0.62 + 0.38 * this.glow);
    shape(bulb, this.glow > 0.5 ? c.lamp : null);
    crayon.draw(line([[lx - 0.055 * s, ly - 0.025 * s], [lx, ly - 0.065 * s], [lx + 0.055 * s, ly - 0.025 * s]]), thin * 1.3, ink);

    g.globalAlpha = alpha * 0.85;
    for (const p of this.walkers) this.walker(g, crayon, bare, p, c, ink, P(p.u, 0), h * size(p.u), beat, w);
    if (this.glow > 0.02) { // over the people too
      const light = g.createRadialGradient(lx, ly, 0, lx, ly, s * 0.42);
      light.addColorStop(0, `rgba(255,214,120,${0.4 * this.glow})`);
      light.addColorStop(0.25, `rgba(255,200,100,${0.14 * this.glow})`);
      light.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = light;
      g.fillRect(lx - s, ly - s, s * 2, s * 2);
    }
    if (this.rain) {
      g.globalAlpha = dim;
      g.strokeStyle = ink;
      g.lineWidth = thin * 0.8;
      g.beginPath();
      for (let i = 0; i < 30; i++) { // each falls in a place of its own, again and again
        const fall = ((calm ? 0 : now) * (1.5 + (i % 5) * 0.12) + i * i * 0.137) % 1.15, u = ((i * 0.6180) % 1.15) - 0.05;
        g.moveTo(...P(u - fall * 0.06, TOP - 0.05 + fall));
        g.lineTo(...P(u - fall * 0.06 - 0.008, TOP + fall));
      }
      g.stroke();
    }
    if (this.christmas) {
      g.globalAlpha = alpha * (look === 'dark' ? 0.85 : 0.75);
      g.strokeStyle = g.fillStyle = ink;
      g.lineWidth = thin * 0.6;
      for (let i = 0; i < 34; i++) { // each drifts down in a place of its own; the larger ones are nearer, and faster
        const near = (i % 4) / 3, fall = ((calm ? 0 : now) * (0.1 + near * 0.07) + i * i * 0.137) % 1.08;
        const [x, y] = P(((i * 0.6180) % 1.1) - 0.05 + Math.sin(fall * 9 + i) * 0.02, TOP - 0.03 + fall);
        g.beginPath();
        g.arc(x, y, thin * (0.55 + near * 0.6), 0, 7);
        if (look === 'dark') g.fill(); else { g.save(); g.fillStyle = '#fffef9'; g.fill(); g.restore(); g.stroke(); } // white on white paper needs an edge
      }
    }
    if (this.cat) this.sitter(g, crayon, bare, this.cat, ink, P(this.cat.u, SILL, THICK), h * size(this.cat.u), beat, w);
    g.restore();

    // ---- the window itself: how thick the wall is
    crayon.draw(line([P(0, SILL, THICK), P(0, TOP, THICK), P(1, TOP, THICK)]), thin, ink);
    crayon.draw(line([P(0, TOP), P(0, TOP, THICK)]), thin, ink);
    shape([P(0, SILL), P(1, SILL), P(1, SILL, THICK), P(0, SILL, THICK)]);
    g.restore();
    crayon.draw(line(hole, true), thick, ink);

    // The board below it comes out into the room.
    const near = 0.955, low = SILL + 0.02;
    shape([P(-0.14, low), P(1.1, low), P(1.1, low, near), P(-0.14, low, near)], null, thick);
    shape([P(1.1, low), P(1.1, low, near), P(1.1, low + 0.045, near), P(1.1, low + 0.045)], null, thick);
    shape([P(-0.14, low, near), P(1.1, low, near), P(1.1, low + 0.045, near), P(-0.14, low + 0.045, near)], null, thick);
    g.restore();
    crayon.count = count;
  }

  /** A Christmas tree: an outline like the others, with a star and a few lights that take turns. */
  fir(g, crayon, bare, kind, at, size, i, c, ink, thin, alpha, now, dim) {
    const [wide, tall] = FIRS[kind], put = ([x, y]) => at(x * wide, FOOT + y * tall * size);
    crayon.draw(line([at(0, 0.6), at(0, FOOT - 0.02)]), thin * 2.4, ink);
    const all = line(FIR.map(put), true);
    bare(all);
    crayon.draw([...all, all[0], all[1]], thin);
    LIGHTS.forEach((p, j) => {
      g.globalAlpha = alpha * (0.65 + 0.35 * Math.sin(now * 2.2 + j * 2.1 + i));
      g.fillStyle = c.bright[(i + j) % 4];
      g.beginPath();
      g.arc(...put(p), thin * 1.15, 0, 7);
      g.fill();
    });
    g.globalAlpha = alpha;
    const [x, y] = put([0, -0.305]), r = thin * 3.4;
    crayon.fill(Array.from({ length: 10 }, (_, k) => [x + Math.sin(k * Math.PI / 5) * (k % 2 ? r * 0.48 : r), y - Math.cos(k * Math.PI / 5) * (k % 2 ? r * 0.48 : r)]), c.bright[2], [0, 0]);
    g.globalAlpha = dim;
  }

  /** Somebody, an outline with eyes, seen from the side, or from the front while they listen. 1 is the height of the window. */
  walker(g, crayon, bare, p, c, ink, [x, y], s, beat, w) {
    const step = Math.abs(Math.sin(beat * Math.PI)), front = p.facing > 0.5;
    const L = Math.max(1.5, w / 95) / s, none = [0, 0];
    const part = (points, colour, width = L) => {
      bare(points);
      if (colour) crayon.fill(points, colour, none);
      crayon.draw([...points, points[0], points[1]], width);
    };
    g.save();
    g.translate(x, y + (p.tall + (front ? 0.012 * step : -0.014 * step)) * s);
    g.scale(s * (p.child ? 0.85 : 1) * (front ? 1 : p.to), s * (p.child ? 0.85 : 1));
    const bright = c.bright[p.bright], wool = c.bright[(p.bright + p.other) % 4];
    const swing = front ? 0 : Math.sin(beat * Math.PI) * 0.05;
    if (p.with === 'case') { // on their way to play
      g.save();
      g.translate(-0.095, 0.15); // close against their back, leaning a little away from the head
      g.rotate(-0.13);
      g.translate(0.17, -0.11);
      const half = [[0.026, -0.2], [0.03, -0.12], [0.034, -0.03], [0.075, 0.015], [0.085, 0.07], [0.06, 0.125], [0.095, 0.19], [0.1, 0.25], [0.06, 0.31]];
      part(curve([...half.map(([a, b]) => [-0.17 + a, b]), ...half.map(([a, b]) => [-0.17 - a, b]).reverse()], true), c.box);
      crayon.draw(curve([[-0.232, 0.07], [-0.215, 0.125], [-0.24, 0.19], [-0.24, 0.24]]), L * 0.7, ink); // the edge of its lid
      g.restore();
    }
    if (p.with === 'balloon') {
      crayon.draw(curve([[0.08, 0.2], [0.05, 0], [0.07, -0.2]]), L * 0.7, ink);
      part(oval(0.07 + swing * 0.3, -0.28, 0.065, 0.08), bright);
    }
    if (p.with === 'umbrella') crayon.draw(line([[0.07, 0.24], [0.05, -0.2]]), L * 1.4, ink);
    const wide = front ? 0.135 : 0.1;
    part(curve([[-0.035, 0.085], [-wide * 0.8, 0.12], [-wide, 0.2], [-wide - 0.02, 0.45], [-wide - 0.03, 0.75], [wide + 0.03, 0.75], [wide + 0.02, 0.45], [wide, 0.2], [wide * 0.8, 0.12], [0.035, 0.085]], true));
    if (p.hat === 'curls') part(oval(-0.008, -0.015, 0.092, 0.088));
    if (p.hat === 'bun') part(oval(front ? 0 : -0.065, -0.075, 0.032, 0.03));
    part(front ? oval(0, 0.015, 0.06, 0.072)
      : curve([[-0.055, 0], [-0.04, -0.05], [0.01, -0.06], [0.05, -0.035], [0.057, 0.002], [0.077, 0.02], [0.056, 0.032], [0.05, 0.065], [0.02, 0.088], [-0.03, 0.08], [-0.055, 0.045]], true));
    if (p.hat === 'curls') crayon.draw(curve(front ? [[-0.06, -0.01], [-0.05, -0.065], [0, -0.085], [0.05, -0.065], [0.06, -0.01], [0, -0.035]] : [[-0.07, 0.05], [-0.075, -0.03], [-0.02, -0.08], [0.05, -0.05], [0.01, -0.025], [-0.02, 0.03]]), L);
    else part(curve(front ? [[-0.062, 0.02], [-0.06, -0.045], [0, -0.072], [0.06, -0.045], [0.062, 0.02], [0.035, -0.025], [-0.02, -0.03]] : [[-0.055, 0.07], [-0.07, 0.01], [-0.055, -0.05], [0, -0.072], [0.05, -0.045], [0.02, -0.025], [-0.01, -0.01], [-0.02, 0.04]], true));
    if (p.hat === 'hat') {
      part(curve([[-0.055, -0.035], [-0.05, -0.105], [0, -0.095], [0.045, -0.105], [0.055, -0.035]], true));
      crayon.draw(curve([[-0.1, -0.025], [0, -0.042], [0.1, -0.02]]), L * 2.4, ink);
    }
    if (p.hat === 'bobble') {
      part(curve([[-0.065, -0.015], [-0.055, -0.07], [0, -0.095], [0.055, -0.065], [0.063, -0.015], [0, -0.028]], true), wool);
      part(oval(-0.005, -0.112, 0.024, 0.022), wool);
    }
    g.fillStyle = ink; // eyes, and from the front a nose, but never a mouth: what they make of it is for you to guess
    for (const eye of front ? [-0.023, 0.023] : [0.033]) { g.beginPath(); g.arc(eye, 0.014, Math.max(0.0075, 0.9 / s), 0, 7); g.fill(); }
    if (front) crayon.draw(curve([[0.002, 0.018], [0.009, 0.036], [-0.003, 0.039]].map(([a, b]) => [a * p.to, b])), L * 0.75, ink); // it points the way they are going
    if (p.with === 'scarf') {
      part(curve([[-0.06, 0.085], [0, 0.075], [0.06, 0.085], [0.055, 0.12], [0, 0.13], [-0.06, 0.12]], true), bright);
      part(curve(front ? [[0.015, 0.12], [0.05, 0.12], [0.055, 0.25], [0.02, 0.25]] : [[-0.05, 0.09], [-0.12, 0.1 + step * 0.02], [-0.17, 0.085 + step * 0.04], [-0.165, 0.125 + step * 0.04], [-0.11, 0.14], [-0.05, 0.125]], true), bright);
    }
    if (p.with === 'umbrella') part([...curve([[-0.17, -0.1], [-0.12, -0.21], [0.05, -0.27], [0.21, -0.2], [0.26, -0.09]]), ...curve([[0.26, -0.09], [0.19, -0.115], [0.12, -0.09], [0.05, -0.115], [-0.03, -0.09], [-0.1, -0.12], [-0.17, -0.1]])], bright);
    g.restore();
  }

  /** The cat, from the front: as plain as the people, an outline, two eyes and whiskers. Its tail goes with the beat. */
  sitter(g, crayon, bare, cat, ink, [x, y], s, beat, w) {
    const { drop, stretch } = leap(cat), L = Math.max(1.5, w / 95) / s, sway = Math.sin(beat * Math.PI / 2) * 0.014;
    const part = (points) => { bare(points); crayon.draw([...points, points[0], points[1]], L); };
    const { says } = cat;
    // Like the people it has no mouth: when it speaks, its whiskers shake.
    const shake = says && cat.age < says.to ? Math.sin((cat.age - says.from) * 24) * 0.016 * Math.sin((cat.age - says.from) / (says.to - says.from) * Math.PI) ** 0.5 : 0;
    cat.box = [x - Math.max(0.13 * s, 16), y - 0.28 * s, x + Math.max(0.13 * s, 16), y + 4]; // easy to hit, with a finger too
    g.save();
    g.translate(x, y + drop * s);
    g.scale(s * cat.to / Math.sqrt(stretch), s * stretch);
    crayon.draw(curve([[0.05, -0.012], [0.098, -0.018], [0.112, -0.06], [0.104 + sway * 0.5, -0.1], [0.12 + sway, -0.14]]), L * 2.2, ink);
    part(curve([[-0.03, -0.16], [-0.052, -0.11], [-0.074, -0.05], [-0.07, 0], [0, 0.004], [0.07, 0], [0.074, -0.05], [0.052, -0.11], [0.03, -0.16]], true));
    part([...line([[-0.047, -0.195], [-0.048, -0.252], [-0.018, -0.226], [0.018, -0.226], [0.048, -0.252], [0.047, -0.195]]),
      ...curve([[0.047, -0.195], [0.05, -0.17], [0.032, -0.147], [0, -0.14], [-0.032, -0.147], [-0.05, -0.17], [-0.047, -0.195]])]);
    g.fillStyle = ink;
    for (const eye of [-0.019, 0.019]) { g.beginPath(); g.arc(eye, -0.182, Math.max(0.0075, 0.9 / s), 0, 7); g.fill(); }
    for (const way of [-1, 1]) for (const v of [-0.168, -0.158]) crayon.draw(line([[way * 0.034, v], [way * 0.072, v + (v + 0.163) * 1.2 + shake]]), L * 0.7, ink);
    g.restore();
  }
}
