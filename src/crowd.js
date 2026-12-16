// The people in the room, from recordings in `assets`. Two in a row are never the same.

const file = (name) => new URL(`../assets/freesound_community-short-crowd-${name}.mp3`, import.meta.url).href;

// Each is played from `from` to `to`, at levels that make them all about equally loud:
// [seconds into the recording, level].
export const RECORDINGS = [
  // Cheering, and then clapping, which is quieter. It is nearly silent before 0.45.
  { url: file('cheer-6713'), from: 0.45, to: 7.7, levels: [[0.45, 0.8], [2.25, 0.8], [3.15, 1.7], [6.9, 1.7], [7.7, 0]] },
  // Clapping all the way, with some calls at the start.
  { url: file('cheer-2-88701'), from: 0, to: 7.6, levels: [[0, 1.1], [1.6, 1.1], [2.2, 1.3], [6.8, 1.3], [7.6, 0]] },
];
const AGAIN = 1.5; // seconds before a click starts another: sooner, and it would only stutter

export class Crowd {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = out;
    this.ready = []; // those that have loaded, with their `buffer`. Without any, the room is silent
    this.last = null;
    this.now = null; // what is sounding: { src, fade, since }
  }

  async load() {
    await Promise.all(RECORDINGS.map(async (r) => {
      try {
        const got = await fetch(r.url);
        if (!got.ok) throw new Error(`${got.status}`);
        this.ready.push({ ...r, buffer: await this.ctx.decodeAudioData(await got.arrayBuffer()) });
      } catch (e) { console.warn(`Some applause did not load: ${e.message}`); }
    }));
  }

  /**
   * Play one, in place of what is left of the last. `level` is 1 when the band is silent,
   * and less over it. Returns how many seconds it lasts, or 0 when one has only just begun.
   */
  cheer(level = 1) {
    const { ctx } = this;
    const at = ctx.currentTime;
    if (this.now && at - this.now.since < AGAIN) return 0;
    if (this.now) {
      this.now.fade.gain.setTargetAtTime(0, at, 0.12);
      this.now.src.stop(at + 0.8);
    }
    this.now = null;
    const others = this.ready.filter((r) => r !== this.last);
    const r = others[Math.floor(Math.random() * others.length)] ?? this.last;
    if (!r) return 5; // nothing to hear, but a pause all the same
    this.last = r;
    const src = ctx.createBufferSource(), shape = ctx.createGain(), fade = ctx.createGain();
    src.buffer = r.buffer;
    r.levels.forEach(([t, v], i) => shape.gain[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](v * level, at + t - r.from));
    src.connect(shape).connect(fade).connect(this.out);
    src.start(at, r.from, r.to - r.from);
    const mine = (this.now = { src, fade, since: at });
    src.onended = () => { fade.disconnect(); if (this.now === mine) this.now = null; };
    return r.to - r.from;
  }
}

/** What the cat at the window has to say, when somebody touches it. Levels as above; both begin with a little silence. */
export const MEOWS = [
  { url: new URL('../assets/dragon-studio-cute-cat-meow-472372.mp3', import.meta.url).href, from: 0.15, level: 0.8 },
  { url: new URL('../assets/sound_garage-cat-meow-8-fx-306184.mp3', import.meta.url).href, from: 0.14, level: 1.6 },
];
export class Cat {
  constructor(ctx, out) {
    Object.assign(this, { ctx, out, ready: [], last: null, until: 0 });
  }
  async load() {
    await Promise.all(MEOWS.map(async (m) => {
      try {
        const got = await fetch(m.url);
        if (!got.ok) throw new Error(`${got.status}`);
        this.ready.push({ ...m, buffer: await this.ctx.decodeAudioData(await got.arrayBuffer()) });
      } catch (e) { console.warn(`The cat is silent: ${e.message}`); }
    }));
  }
  /** One of them, and then the other. Returns how many seconds it lasts, or 0 while it is still at it. */
  meow() {
    const at = this.ctx.currentTime;
    if (at < this.until) return 0;
    const m = this.ready.find((r) => r !== this.last) ?? this.last;
    if (!m) return 0;
    this.last = m;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), pitch = 0.95 + Math.random() * 0.1;
    src.buffer = m.buffer;
    src.playbackRate.value = pitch;
    g.gain.value = m.level;
    src.connect(g).connect(this.out);
    src.start(at, m.from);
    src.onended = () => g.disconnect();
    const lasts = (m.buffer.duration - m.from) / pitch;
    this.until = at + lasts;
    return lasts;
  }
}
