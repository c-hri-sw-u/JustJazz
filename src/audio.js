// Sound. Pitched instruments are samples (FluidR3, from a public CDN); until one
// has loaded, or with no network, a plain synthetic tone stands in. Drums are synthetic.
// The gains are large because the samples are recorded quietly.

import { Crowd } from './crowd.js';

const CDN = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM';
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SOUNDS = {
  horn: { name: 'muted_trumpet', from: 52, to: 91, every: 3, gain: 3, pan: -0.15, wet: 0.35, wave: 'sawtooth', release: 0.09 },
  piano: { name: 'acoustic_grand_piano', from: 46, to: 91, every: 3, gain: 3.6, pan: 0.25, wet: 0.2, wave: 'triangle', release: 0.18 },
  bass: { name: 'acoustic_bass', from: 25, to: 61, every: 3, gain: 2, pan: 0, wet: 0.06, wave: 'triangle', release: 0.08 },
};

export class Sound {
  constructor() {
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.voices = new Set();
    this.user = new Map(); // the visitor's notes, by what holds them
    this.muted = false;
    this.volume = 0.8; // 0 to 1, as the slider has it
    this.samples = { horn: [], piano: [], bass: [] };

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 5;
    limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.loudness;
    this.master.connect(limiter);

    const room = ctx.createConvolver();
    room.buffer = this.roomSound(1.6);
    room.connect(this.master);
    this.out = {};
    for (const [inst, { gain, pan, wet }] of [...Object.entries(SOUNDS), ['drums', { gain: 0.5, pan: 0.1, wet: 0.15 }], ['crowd', { gain: 0.6, pan: 0, wet: 0.12 }]]) {
      const g = ctx.createGain();
      g.gain.value = gain;
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      const send = ctx.createGain();
      send.gain.value = wet;
      g.connect(p).connect(this.master);
      p.connect(send).connect(room);
      this.out[inst] = g;
    }
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.crowd = new Crowd(ctx, this.out.crowd);
    this.loaded = this.load();
  }

  get running() { return this.ctx.state === 'running'; }

  roomSound(seconds) {
    const { ctx } = this;
    const b = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let low = 0;
      for (let i = 0; i < d.length; i++) {
        low += 0.35 * ((Math.random() * 2 - 1) - low);
        d[i] = low * (1 - i / d.length) ** 3;
      }
    }
    return b;
  }

  async load() {
    this.crowd.load(); // the band does not wait for the people
    const jobs = [];
    for (const [inst, s] of Object.entries(SOUNDS)) {
      for (let m = s.from; m <= s.to; m += s.every) {
        const url = `${CDN}/${s.name}-mp3/${FLAT[m % 12]}${Math.floor(m / 12) - 1}.mp3`;
        jobs.push(fetch(url)
          .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); })
          .then((data) => this.ctx.decodeAudioData(data))
          .then((buffer) => this.samples[inst].push({ midi: m, buffer, skip: leadIn(buffer) })));
      }
    }
    const failed = (await Promise.allSettled(jobs)).filter((j) => j.status === 'rejected');
    if (failed.length) console.warn(`${failed.length} of ${jobs.length} samples did not load; a synthetic tone stands in.`);
    return { total: jobs.length, failed: failed.length };
  }

  /** One sounding note; `stop(at)` lets it go. */
  voice(inst, midi, vel, at, tag) {
    const { ctx } = this;
    const { wave, release } = SOUNDS[inst];
    const env = ctx.createGain();
    env.connect(this.out[inst]);
    const near = this.samples[inst].reduce((a, s) => (!a || Math.abs(s.midi - midi) < Math.abs(a.midi - midi) ? s : a), null);
    let src, pitch, base;
    if (near) {
      src = ctx.createBufferSource();
      src.buffer = near.buffer;
      pitch = src.playbackRate;
      base = 2 ** ((midi - near.midi) / 12);
    } else {
      src = ctx.createOscillator();
      src.type = wave;
      pitch = src.frequency;
      base = 440 * 2 ** ((midi - 69) / 12);
      vel *= 0.05;
    }
    src.connect(env);
    pitch.setValueAtTime(base, at);
    let lfo;
    if (inst === 'horn') {
      // Reach up into the note, and shake it once it has been held.
      pitch.setValueAtTime(base * 0.972, at);
      pitch.exponentialRampToValueAtTime(base, at + 0.07);
      lfo = ctx.createOscillator();
      lfo.frequency.value = 5.2;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, at);
      depth.gain.setValueAtTime(0, at + 0.35);
      depth.gain.linearRampToValueAtTime(base * 0.009, at + 0.9);
      lfo.connect(depth).connect(pitch);
      lfo.start(at);
    }
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(vel, at + (inst === 'horn' ? 0.018 : 0.004));
    if (near) src.start(at, near.skip);
    else src.start(at);
    const v = {
      tag,
      stop: (when, fade = release) => {
        const t = Math.max(when, ctx.currentTime);
        if (t <= at) { env.gain.cancelScheduledValues(0); env.gain.value = 0; }
        else { env.gain.cancelScheduledValues(t); env.gain.setTargetAtTime(0, t, fade / 3); }
        src.stop(t + fade * 3);
        lfo?.stop(t + fade * 3);
      },
    };
    src.onended = () => { this.voices.delete(v); env.disconnect(); };
    this.voices.add(v);
    return v;
  }

  play(e, at, seconds) {
    if (e.inst === 'drums') return this.drum(e.hit, e.vel, at);
    e.midis.forEach((m, i) => {
      const v = this.voice(e.inst, m, e.vel * (e.midis.length > 1 ? 0.5 : 0.85), at + i * 0.004, e.tag);
      v.stop(at + seconds);
    });
  }

  /** Let go of everything with this tag, sounding or about to. */
  cut(tag) {
    for (const v of this.voices) if (v.tag === tag) v.stop(this.ctx.currentTime, 0.05);
  }

  userOn(inst, midi, id) {
    const now = this.ctx.currentTime;
    if (inst === 'piano') this.user.get(id)?.stop(now);
    else this.userOff(undefined, 0.04); // one note at a time
    this.user.set(id, this.voice(inst, midi, inst === 'piano' ? 0.75 : 0.95, now, 'user'));
  }
  /** Their player goes on from here: what they struck ends where the next note starts. */
  handOver(at) {
    for (const v of this.user.values()) v.stop(at, 0.05);
    this.user.clear();
  }
  /** Let go of one note, or of all of them. */
  userOff(id, fade) {
    for (const [key, v] of this.user) {
      if (id !== undefined && key !== id) continue;
      v.stop(this.ctx.currentTime, fade);
      this.user.delete(key);
    }
  }

  // Squared, because that is closer to how loud it is heard.
  get loudness() { return this.muted ? 0 : 1.25 * this.volume ** 2; }
  set(volume, muted) {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    this.master.gain.setTargetAtTime(this.loudness, this.ctx.currentTime, 0.05);
  }

  drum(hit, vel, at) {
    if (hit === 'ride') { this.hiss(at, vel * 0.22, 7000, 0.7, 0.28); this.ping(at, vel * 0.035, [3140, 4267, 5391], 0.35); }
    else if (hit === 'crash') this.hiss(at, vel * 0.4, 5000, 0.5, 1.1);
    else if (hit === 'splash') this.hiss(at, vel * 0.4, 8200, 0.8, 0.35);
    else if (hit === 'bell') { this.ping(at, vel * 0.09, [2090, 3136, 4710], 0.5); this.hiss(at, vel * 0.08, 8000, 0.8, 0.12); }
    else if (hit === 'open') this.ringing = this.hiss(at, vel * 0.3, 7800, 0.8, 0.55);
    else if (hit === 'hat') {
      this.ringing?.gain.setTargetAtTime(0, at, 0.015); // closing it stops an open one
      this.hiss(at, vel * 0.3, 8500, 1, 0.04);
    }
    else if (hit === 'sweep') this.hiss(at, vel * 0.12, 2600, 0.6, 0.22, 0.12);
    else if (hit === 'swish') this.hiss(at, vel * 0.16, 3600, 0.6, 0.4, 0.22);
    else if (hit === 'tap') { this.hiss(at, vel * 0.28, 2900, 0.8, 0.06, 0.003); this.drop(at, vel * 0.08, 240, 200, 0.05); }
    else if (hit === 'click') { this.ping(at, vel * 0.16, [2480, 3350], 0.02); this.hiss(at, vel * 0.08, 5000, 1, 0.012); }
    else if (hit === 'snare') { this.hiss(at, vel * 0.7, 2200, 0.7, 0.1, 0.004); this.drop(at, vel * 0.25, 210, 170, 0.07); }
    else if (hit === 'rim') { this.ping(at, vel * 0.22, [1720, 2310], 0.035); this.hiss(at, vel * 0.2, 3200, 1, 0.02); }
    else if (hit === 'tom') { this.drop(at, vel * 0.75, 190, 128, 0.2); this.hiss(at, vel * 0.1, 1800, 0.7, 0.04); }
    else if (hit === 'hightom') { this.drop(at, vel * 0.7, 245, 168, 0.16); this.hiss(at, vel * 0.1, 2100, 0.7, 0.035); }
    else if (hit === 'lowtom') { this.drop(at, vel * 0.82, 155, 102, 0.24); this.hiss(at, vel * 0.1, 1600, 0.7, 0.045); }
    else if (hit === 'feather') this.drop(at, vel * 0.5, 82, 46, 0.12);
    else if (hit === 'floor') { this.drop(at, vel * 0.9, 125, 78, 0.28); this.hiss(at, vel * 0.1, 1400, 0.7, 0.05); }
    else if (hit === 'kick') this.drop(at, vel * 1.1, 95, 48, 0.16);
  }

  hiss(at, vel, freq, q, decay, attack = 0.002) {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    src.start(at, Math.random());
    return this.shape(src, f, at, vel, attack, decay);
  }
  ping(at, vel, freqs, decay) {
    for (const hz of freqs) {
      const o = this.ctx.createOscillator();
      o.frequency.value = hz;
      o.start(at);
      this.shape(o, null, at, vel, 0.001, decay);
    }
  }
  drop(at, vel, from, to, decay) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + decay);
    o.start(at);
    this.shape(o, null, at, vel, 0.003, decay);
  }
  shape(src, filter, at, vel, attack, decay) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vel, at + attack);
    g.gain.setTargetAtTime(0, at + attack, decay / 3);
    (filter ? src.connect(filter) : src).connect(g).connect(this.out.drums);
    src.stop(at + attack + decay * 3);
    src.onended = () => g.disconnect();
    return g;
  }
}

/** Seconds of silence an mp3 starts with; played, it would be felt as lag. */
function leadIn(buffer) {
  const d = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < Math.min(d.length, buffer.sampleRate); i++) peak = Math.max(peak, Math.abs(d[i]));
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * 0.03) return Math.max(0, i / buffer.sampleRate - 0.002);
  return 0;
}
