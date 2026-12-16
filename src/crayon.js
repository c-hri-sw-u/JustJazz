// A crayon for the canvas, after the pictures in docs/style-ref: a rough dark line that
// is never quite straight, and flat colour laid down a little beside it.
//
// The line is redrawn slightly differently a few times a second, as hand-drawn
// animation does, so even something standing still looks alive.

const REDRAWS = 5; // a second
const NOISE = Float32Array.from({ length: 4096 }, () => Math.random() * 2 - 1);

/** A curve through all the points, as a dense run of points. */
export function curve(points, closed = false) {
  const n = points.length;
  const at = (i) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  const out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 9));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t
        + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

/** Straight from point to point, with enough points between to bend or shake. */
export function line(points, closed = false) {
  const all = closed ? [...points, points[0]] : points;
  const out = [];
  for (let i = 0; i < all.length - 1; i++) {
    const [[ax, ay], [bx, by]] = [all[i], all[i + 1]];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 12));
    for (let s = 0; s < steps; s++) out.push([ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps]);
  }
  out.push(all.at(-1));
  return out;
}

export function oval(x, y, rx, ry, tilt = 0) {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return curve(Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - 2;
    const u = Math.cos(a) * rx, v = Math.sin(a) * ry;
    return [x + u * c - v * s, y + u * s + v * c];
  }), true);
}

/** Shading: short strokes side by side, from one edge to the other. */
export function hatch(from, to, length, count) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const d = Math.hypot(dx, dy) || 1;
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const l = length * (0.65 + 0.35 * Math.sin(i * 2.4 + 1));
    const x = from[0] + dx * t, y = from[1] + dy * t;
    return [[x, y], [x - (dy / d) * l + (dx / d) * l * 0.35, y + (dx / d) * l + (dy / d) * l * 0.35]];
  });
}

/** A heart, about 1 from middle to edge. */
export const HEART = [...curve([[0, -0.42], [0.28, -0.82], [0.72, -0.86], [0.98, -0.46], [0.82, 0.06], [0.42, 0.52], [0, 0.92]]),
    ...curve([[0, 0.92], [-0.42, 0.52], [-0.82, 0.06], [-0.98, -0.46], [-0.72, -0.86], [-0.28, -0.82], [0, -0.42]])];

export class Crayon {
  constructor(g, ink) {
    this.g = g;
    this.ink = ink;
    this.wax = new Map();
    this.begin(0);
  }

  /** Once a frame. With `still`, the lines are drawn the same way every time. */
  begin(seconds, still = false) {
    this.count = 0;
    this.take = still ? 0 : Math.floor(seconds * REDRAWS) % 7;
  }

  /** The colour with the grain of paper showing through. */
  grain(colour) {
    if (!this.wax.has(colour)) {
      const size = 160;
      const tile = new OffscreenCanvas(size, size);
      const c = tile.getContext('2d');
      c.fillStyle = colour;
      c.fillRect(0, 0, size, size);
      c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 2300; i++) {
        c.globalAlpha = 0.25 + Math.random() * 0.6;
        c.fillRect(Math.random() * size, Math.random() * size, 0.7 + Math.random() * 1.7, 0.7 + Math.random() * 1.3);
      }
      this.wax.set(colour, this.g.createPattern(tile, 'repeat'));
    }
    return this.wax.get(colour);
  }

  trace(points, shake, seed) {
    const { g } = this;
    g.beginPath();
    points.forEach(([x, y], i) => {
      const n = (seed + i * 2) & 4095;
      g.lineTo(x + NOISE[n] * shake, y + NOISE[(n + 1) & 4095] * shake);
    });
  }

  draw(points, width = 6.5, colour = this.ink) {
    const { g } = this;
    const seed = this.count++ * 131 + this.take * 577;
    g.strokeStyle = this.grain(colour);
    // Several thin passes that do not agree make the rough edge.
    for (let pass = 0; pass < 3; pass++) {
      g.lineWidth = width * [0.75, 0.55, 0.45][pass];
      this.trace(points, width * [0.12, 0.26, 0.36][pass], seed + pass * 900);
      g.stroke();
    }
  }

  /** Flat colour, printed a little beside the line. */
  fill(points, colour, [dx, dy] = [5, 4]) {
    const { g } = this;
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x + dx, y + dy);
    g.fillStyle = colour;
    g.fill();
  }

  shape(points, colour, width, beside) {
    this.fill(points, colour, beside);
    this.draw([...points, points[0], points[1]], width);
  }

  shade(strokes, width = 4.5, colour) { for (const s of strokes) this.draw(line(s), width, colour); }
}
