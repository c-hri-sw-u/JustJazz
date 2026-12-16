// The light in the room, in chalk: the paper shows through it. It lies behind everything, on a
// canvas of its own, and falls on whoever has the floor. In the background two lamps hang low,
// as in a café, and the rest of the room is dim. At Christmas the air
// is colder, and a garland of pine hangs behind the band. Its red and green belong to nobody on stage.

import { Crayon, curve, hatch, line, oval } from './crayon.js';

const FLOOR = 632, SLOT = 400, WHO = ['horn', 'bass', 'piano', 'drums'];
const PINE = { light: ['#3f7a58', '#5f9a70', '#2f6149'], dark: ['#4c8a66', '#6cab80', '#346b50'] }, RED = { light: '#c9483c', dark: '#cf5544' };
const LOOKS = {
  light: { warm: '255,205,92', hot: '255,232,160', dusk: '52,78,70', spot: 0.62, shade: 0.1, christmas: 'rgba(70,112,140,.13)', background: 'rgba(214,140,62,.15)' },
  dark: { warm: '255,188,92', hot: '255,222,158', dusk: '0,0,0', spot: 0.5, shade: 0.34, christmas: 'rgba(38,72,120,.2)', background: 'rgba(120,62,18,.2)' },
};
const ease = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));

/** A ribbon tied at (0, 0), about 30 to each side. */
function bow(crayon, red) {
  for (const side of [-1, 1]) {
    crayon.shape(curve([[side * 3, 4], [side * 12, 20], [side * 17, 36], [side * 25, 29], [side * 14, 10]], true), red, 3.5, [1, 1]);
    crayon.shape(curve([[0, 0], [side * 15, -15], [side * 31, -13], [side * 31, 9], [side * 15, 9]], true), red, 4, [1, 1]);
  }
  crayon.shape(oval(0, 0, 7, 7), red, 4, [1, 1]);
}

export class Light {
  constructor(canvas) {
    Object.assign(this, { canvas, g: canvas.getContext('2d'), on: [0, 0, 0, 0], christmas: 0, background: 0, wait: 0 });
    this.crayon = new Crayon(this.g, '#000');
    const fit = () => {
      this.ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * this.ratio;
      canvas.height = canvas.clientHeight * this.ratio;
    };
    fit();
    new ResizeObserver(fit).observe(canvas);
  }

  /** `fit` is where the stage is on the page, `view` where the window is, if there is one, and `room` how far the band has come on, 0 to 1. */
  frame(now, dt, { fit, view, room, leader, look, ink, colours, christmas, background, calm }) {
    WHO.forEach((inst, i) => {
      this.on[i] = ease(this.on[i], leader === inst ? 1 : leader ? 0 : 0.3, 3, dt);
    });
    this.christmas = ease(this.christmas, christmas ? 1 : 0, 2.5, dt);
    this.background = ease(this.background, background ? 1 : 0, 2.5, dt);
    if ((this.wait -= dt) > 0) return; // light is slow: thirty times a second is enough
    this.wait = 0.03;

    const { g, canvas, ratio, crayon } = this, c = LOOKS[look];
    const w = canvas.width / ratio, h = canvas.height / ratio, { scale: s, left, top } = fit;
    const X = (x) => left + x * s, Y = (y) => top + y * s;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    g.lineCap = g.lineJoin = 'round';
    crayon.ink = ink;
    crayon.begin(calm ? 0 : now, calm);

    // ---- on whoever has the floor
    this.on.forEach((on, i) => { if (on > 0.02) this.spot(c, X(SLOT * (i + 0.5)), Y(FLOOR), s, on * room * (1 - 0.35 * this.background)); });

    // On a wide page the lamps keep clear of the words at the top left, and on a narrow one they hang below them.
    const lamps = [w < 700 ? X(SLOT) : Math.max(X(SLOT), 300 + 70 * s), X(SLOT * 3)], hook = w < 700 ? Math.max(0, Math.min(Y(40), 206)) : 0;
    const hung = Y(96 + 84 * this.christmas); // and below the garland, if there is one
    const lit = this.background * room, cold = this.christmas * room;
    if (lit > 0.01) for (const x of lamps) this.lamp(c, x, hung, s, lit);
    this.speckle(w, h);
    // ---- the room, under all of that: its colour, and darker away from the band
    g.globalCompositeOperation = 'destination-over';
    for (const mode of ['christmas', 'background']) if (this[mode] > 0.01) {
      g.globalAlpha = this[mode];
      g.fillStyle = c[mode];
      g.fillRect(0, 0, w, h);
    }
    g.globalAlpha = 1;
    const dusk = g.createRadialGradient(w / 2, Y(380), h * 0.2, w / 2, Y(380), Math.max(w, h) * 0.75), dark = c.shade * (1 + 0.7 * this.background + 0.4 * this.christmas);
    dusk.addColorStop(0, `rgba(${c.dusk},0)`);
    dusk.addColorStop(1, `rgba(${c.dusk},${dark})`);
    g.fillStyle = dusk;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';

    if (lit > 0.01) for (const x of lamps) this.shade(x, hook, hung, s, lit, colours);
    if (cold > 0.01) this.pine(X, Y, s, look, cold, calm ? 0 : now, w, view ? view.right - view.w * 1.1 : Infinity);
  }

  /** A round glow, wider than high or the other way round. */
  glow(x, y, rx, ry, rgb, alpha) {
    const { g } = this;
    g.save();
    g.translate(x, y);
    g.scale(1, ry / rx);
    const light = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (const [at, a] of [[0, 1], [0.35, 0.72], [0.7, 0.24], [1, 0]]) light.addColorStop(at, `rgba(${rgb},${a * alpha})`);
    g.fillStyle = light;
    g.fillRect(-rx, -rx, rx * 2, rx * 2);
    g.restore();
  }

  /** From the ceiling down to the floor, at (x, y). */
  spot(c, x, y, s, on) {
    const { g } = this, wide = 225 * s, from = x + (x < 480 ? 130 : -120) * s, narrow = 26 * s;
    const edge = [[from - narrow, 0], [from + narrow, 0], [x + wide, y], [x - wide, y]];
    const beam = g.createLinearGradient(0, 0, 0, y);
    beam.addColorStop(0, `rgba(${c.warm},${c.spot * 0.95 * on})`);
    beam.addColorStop(1, `rgba(${c.warm},${c.spot * 0.5 * on})`);
    g.fillStyle = beam;
    g.beginPath();
    for (const p of edge) g.lineTo(...p);
    g.fill();
    this.glow(x, y - 250 * s, wide * 1.5, 430 * s, c.warm, c.spot * 0.45 * on);
    g.fillStyle = `rgba(${c.hot},${c.spot * 1.1 * on})`;
    g.beginPath();
    g.ellipse(x, y, wide, 40 * s, 0, 0, 7);
    g.fill();
  }

  /** What a lamp that hangs at (x, y) throws down. */
  lamp(c, x, y, s, on) {
    this.glow(x, y + 60 * s, 430 * s, 400 * s, c.warm, c.spot * 0.85 * on);
    this.glow(x, y + 14 * s, 120 * s, 70 * s, c.hot, c.spot * 1.3 * on);
  }

  /** The lamp itself, on its cord. */
  shade(x, hook, y, s, on, colours) {
    const { g, crayon } = this;
    g.globalAlpha = on;
    crayon.draw(line([[x, Math.min(hook, y - 60 * s)], [x, y - 46 * s]]), 4 * s);
    const hood = curve([[x - 68 * s, y + 8 * s], [x - 44 * s, y - 26 * s], [x - 12 * s, y - 46 * s], [x + 12 * s, y - 46 * s], [x + 44 * s, y - 26 * s], [x + 68 * s, y + 8 * s]]);
    crayon.fill(oval(x, y + 10 * s, 24 * s, 13 * s), colours.lit, [0, 0]);
    crayon.draw(oval(x, y + 10 * s, 24 * s, 13 * s), 4 * s);
    crayon.shape(hood, colours.card, 5.5 * s, [0, 0]);
    crayon.shade(hatch([x + 24 * s, y - 2 * s], [x + 48 * s, y - 2 * s], -20 * s, 4), 3.5 * s);
    g.globalAlpha = 1;
  }

  /** Paper shows through, as it does through chalk. */
  speckle(w, h) {
    const { g, ratio } = this;
    if (!this.holes) {
      const size = 256, tile = new OffscreenCanvas(size, size), t = tile.getContext('2d'), data = t.createImageData(size, size);
      for (let i = 3; i < data.data.length; i += 4) data.data[i] = Math.random() ** 1.6 * 235;
      t.putImageData(data, 0, 0);
      this.holes = g.createPattern(tile, 'repeat');
    }
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.scale(1.3 / ratio * (ratio > 1 ? 1.4 : 1), 1.3 / ratio * (ratio > 1 ? 1.4 : 1));
    g.fillStyle = this.holes;
    g.fillRect(0, 0, w * ratio, h * ratio);
    g.restore();
  }

  /** A garland of pine from nail to nail behind the band, with bows on the nails and a few small stars. */
  pine(X, Y, s, look, on, now, w, end) {
    const { g, crayon } = this, nails = [w < 700 ? -30 : Math.max(-30, (300 - X(0)) / s), SLOT, SLOT * 2, SLOT * 3, Math.min(1630, (end - X(0)) / s)];
    const at = (k, u) => [X(nails[k] + (nails[k + 1] - nails[k]) * u), Y(62 + 4 * u * (1 - u) * 74)];
    PINE[look].forEach((colour, shade) => {
      g.globalAlpha = on;
      g.strokeStyle = crayon.grain(colour);
      g.lineWidth = 4.6 * s;
      g.beginPath();
      for (let k = 0; k < 4; k++) {
        const many = Math.round((nails[k + 1] - nails[k]) / 7);
        if (many < 9) continue;
        for (let i = shade; i < many; i += 3) {
          const [x, y] = at(k, i / many), [x2, y2] = at(k, (i + 1) / many), way = Math.atan2(y2 - y, x2 - x);
          for (const side of [-1, 1]) {
            const a = way + side * (0.75 + 0.35 * Math.sin(i * 2.3 + crayon.take)), l = (19 + 7 * Math.sin(i * 1.7 + k)) * s;
            g.moveTo(x, y);
            g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
          }
        }
      }
      g.stroke();
    });
    for (let k = 0; k < 4; k++) for (let i = 1; i < 5; i++) {
      if (nails[k + 1] - nails[k] < (i % 2 ? 250 : 120)) continue; // a short piece has room for few, or none
      const [x, y] = at(k, i / 5), r = (9 + 3 * Math.sin(now * 1.3 + i * 2 + k * 3)) * s;
      this.glow(x, y, r * 4, r * 4, LOOKS[look].hot, 0.55 * on);
      g.globalAlpha = on;
      for (const [dx, dy] of [[r, 0], [0, r]]) crayon.draw([[x - dx, y - dy], [x + dx, y + dy]], 4.5 * s, look === 'dark' ? '#ffe9b0' : '#fff6cf');
    }
    for (const n of [1, 2, 3]) { const [x, y] = at(n, 0); g.save(); g.translate(x, y); g.scale(s * 1.15, s * 1.15); g.globalAlpha = on; bow(crayon, RED[look]); g.restore(); }
    g.globalAlpha = 1;
  }
}
