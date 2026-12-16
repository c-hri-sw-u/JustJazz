// Sound. Pitched instruments are samples (FluidR3, from a public CDN); until one
// has loaded, or with no network, a plain synthetic tone stands in. Drums are synthetic.
// The gains are large because the samples are recorded quietly.
//
// A sample is the same every time, and a player never is. So no two notes are quite alike:
// a loud one is brighter and a soft one darker, and the trumpet has breath and some grit.

import { Cat, Crowd } from './crowd.js';

const CDN = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM';
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SOUNDS = {
  horn: { name: 'muted_trumpet', from: 52, to: 91, every: 3, gain: 4.2, pan: -0.15, wet: 0.5, wave: 'sawtooth', release: 0.09 },
  piano: { name: 'acoustic_grand_piano', from: 46, to: 91, every: 3, gain: 3.6, pan: 0.25, wet: 0.6, wave: 'triangle', release: 0.18 },
  bass: { name: 'acoustic_bass', from: 25, to: 61, every: 3, gain: 2, pan: 0, wet: 0.15, wave: 'triangle', release: 0.08 },
};

export class Sound {
  constructor(ctx = new AudioContext({ latencyHint: 'interactive' })) {
    this.ctx = ctx;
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
    room.buffer = this.roomSound(2.1);
    // No low notes in it: they would only make it muddy.
    const cut = ctx.createBiquadFilter();
    cut.type = 'highpass';
    cut.frequency.value = 220;
    cut.connect(room).connect(this.master);
    this.out = {};
    for (const [inst, { gain, pan, wet }] of [...Object.entries(SOUNDS), ['drums', { gain: 0.5, pan: 0.1, wet: 0.42 }], ['crowd', { gain: 0.6, pan: 0, wet: 0.12 }], ['cat', { gain: 0.22, pan: 0.6, wet: 0.3 }]]) {
      const g = ctx.createGain();
      g.gain.value = gain;
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      const send = ctx.createGain();
      send.gain.value = wet;
      g.connect(p).connect(this.master);
      p.connect(send).connect(cut);
      this.out[inst] = g;
    }
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.rasp = this.raspSound();
    this.grit = gritCurve();
    this.crowd = new Crowd(ctx, this.out.crowd);
    this.cat = new Cat(ctx, this.out.cat);
    this.loaded = this.load();
  }

  get running() { return this.ctx.state === 'running'; }

  /**
   * A small club: a few walls that answer at once, and then a tail. The high part of it is
   * gone sooner, as it is where there are curtains and people.
   */
  roomSound(seconds) {
    const { ctx } = this, rate = ctx.sampleRate;
    const b = ctx.createBuffer(2, rate * seconds, rate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let low = 0;
      for (let i = Math.floor(rate * 0.018); i < d.length; i++) {
        const t = i / rate;
        low += (0.06 + 0.5 * Math.exp(-t * 4)) * ((Math.random() * 2 - 1) - low);
        d[i] = low * Math.exp(-t * 3.7) * Math.min(1, (t - 0.018) / 0.02) * (1 - t / seconds);
      }
      for (const [t, level] of [[0.011, 0.2], [0.019, -0.16], [0.027, 0.14], [0.038, -0.1], [0.053, 0.08]]) d[Math.floor(rate * t * (c ? 1.09 : 1))] += level;
    }
    return b;
  }

  /** The roughness of lips: a slow, uneven shaking, between 15 and 60 times a second. */
  raspSound() {
    const { ctx } = this, rate = ctx.sampleRate;
    const b = ctx.createBuffer(1, rate * 3, rate), d = b.getChannelData(0);
    let a = 0, slow = 0, peak = 0;
    for (let i = 0; i < d.length; i++) {
      a += (Math.PI * 2 * 60 / rate) * ((Math.random() * 2 - 1) - a);
      slow += (Math.PI * 2 * 15 / rate) * (a - slow);
      peak = Math.max(peak, Math.abs(d[i] = a - slow));
    }
    for (let i = 0; i < d.length; i++) d[i] /= peak;
    return b;
  }

  async load() {
    this.crowd.load(); // the band does not wait for the people
    this.cat.load();
    const jobs = [];
    for (const [inst, s] of Object.entries(SOUNDS)) {
      for (let m = s.from; m <= s.to; m += s.every) {
        const url = `${CDN}/${s.name}-mp3/${FLAT[m % 12]}${Math.floor(m / 12) - 1}.mp3`;
        jobs.push(fetch(url)
          .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); })
          .then((data) => this.ctx.decodeAudioData(data))
          .then((buffer) => this.samples[inst].push({ midi: m, buffer, ...measure(buffer) })));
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
    const loud = Math.min(1, near ? vel : vel * 20);
    const also = []; // what else sounds for it, and has to stop with it
    pitch.setValueAtTime(base, at);
    if (inst === 'horn') this.blow({ src, env, pitch, base, loud, at, peak: near?.peak ?? 1, also });
    else if (inst === 'piano') {
      const tone = ctx.createBiquadFilter(); // struck softly, it is darker
      tone.type = 'lowpass';
      tone.frequency.value = 1400 + 9000 * loud ** 1.5;
      src.connect(tone).connect(env);
    } else src.connect(env);
    env.gain.setValueAtTime(0, at);
    if (inst === 'horn') { // the tongue, and then the air
      env.gain.linearRampToValueAtTime(vel, at + between(0.012, 0.026));
      env.gain.setTargetAtTime(vel * between(0.74, 0.84), at + 0.04, 0.07);
      env.gain.setTargetAtTime(vel * between(0.88, 1), at + 0.4, 0.35); // a long note grows
    } else env.gain.linearRampToValueAtTime(vel, at + 0.004);
    if (near) src.start(at, near.skip);
    else src.start(at);
    const v = {
      tag,
      stop: (when, fade = release) => {
        const t = Math.max(when, ctx.currentTime);
        if (t <= at) { env.gain.cancelScheduledValues(0); env.gain.value = 0; }
        else { env.gain.cancelScheduledValues(t); env.gain.setTargetAtTime(0, t, fade / 3); }
        src.stop(t + fade * 3);
        for (const s of also) s.stop(t + fade * 3);
      },
    };
    src.onended = () => { this.voices.delete(v); env.disconnect(); };
    this.voices.add(v);
    return v;
  }

  /**
   * What makes it a trumpet that somebody blows: from `src` to `env`, a little too much
   * for the horn to bear, which is the grit; brighter as it gets louder; and some air.
   */
  blow({ src, env, pitch, base, loud, at, peak, also }) {
    const { ctx } = this;
    const node = (type, values) => { const n = ctx[`create${type}`](); for (const k in values) n[k].value = values[k]; return n; };
    const run = (n, ...when) => { n.start(...when); also.push(n); return n; };
    const looped = (buffer) => { const n = ctx.createBufferSource(); n.buffer = buffer; n.loop = true; return n; };

    // Reach up into the note, from nearer or further, and shake it once it has been held.
    const tune = base * 2 ** (between(-5, 5) / 1200);
    pitch.setValueAtTime(tune * (1 - between(0.006, 0.03)), at);
    pitch.exponentialRampToValueAtTime(tune, at + between(0.035, 0.085));
    const shake = node('Oscillator', { frequency: between(4.7, 5.6) }), depth = node('Gain', { gain: 0 }), late = between(0.28, 0.5);
    depth.gain.setValueAtTime(0, at + late);
    depth.gain.linearRampToValueAtTime(tune * between(0.004, 0.0075), at + late + between(0.35, 0.7));
    shake.connect(depth).connect(pitch);
    run(shake, at);

    const drive = node('Gain', { gain: (0.45 + 0.6 * loud) / peak / 2 }), grit = ctx.createWaveShaper(), back = node('Gain', { gain: peak * (1.18 - 0.28 * loud) });
    grit.curve = this.grit;
    grit.oversample = '2x';
    const rough = node('Gain', { gain: 1 }), much = node('Gain', { gain: 0.1 + 0.3 * loud ** 1.5 });
    run(looped(this.rasp), at, Math.random() * 2).connect(much).connect(rough.gain);
    const tone = ctx.createBiquadFilter(), open = 2000 + 8000 * loud ** 1.4;
    tone.type = 'lowpass';
    tone.Q.value = 0.5;
    tone.frequency.setValueAtTime(open * 0.6, at);
    tone.frequency.linearRampToValueAtTime(open * 1.5, at + 0.035);
    tone.frequency.setTargetAtTime(open, at + 0.05, 0.09);
    src.connect(drive).connect(rough).connect(grit).connect(back).connect(tone).connect(env);

    const air = node('BiquadFilter', { frequency: between(2300, 3100), Q: 0.6 }), breath = node('Gain', { gain: 0 });
    air.type = 'bandpass';
    breath.gain.setValueAtTime(peak * 0.12, at); // a puff, as it begins
    breath.gain.setTargetAtTime(peak * (0.024 - 0.01 * loud), at + 0.02, 0.04);
    run(looped(this.noise), at, Math.random()).connect(air).connect(breath).connect(env);
  }

  play(e, at, seconds) {
    at += Math.random() * (e.inst === 'drums' ? 0.004 : 0.011); // nobody is a clock
    const vel = e.vel * between(0.92, 1.08);
    if (e.inst === 'drums') return this.drum(e.hit, vel, at);
    e.midis.forEach((m, i) => {
      const v = this.voice(e.inst, m, vel * (e.midis.length > 1 ? 0.5 : 0.85), at + i * between(0.002, 0.007), e.tag);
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

const between = (a, b) => a + Math.random() * (b - a);

/** Soft up to a point, and then pressed flat, on one side sooner than on the other. */
function gritCurve() {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 1024 - 1) * 2; // it may come in louder than 1
    curve[i] = x > 0 ? Math.tanh(1.5 * x) / 1.5 : Math.tanh(1.05 * x) / 1.05;
  }
  return curve;
}

/** How loud a sample gets, and the seconds of silence it starts with; played, they would be felt as lag. */
function measure(buffer) {
  const d = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < Math.min(d.length, buffer.sampleRate); i++) peak = Math.max(peak, Math.abs(d[i]));
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * 0.03) return { peak, skip: Math.max(0, i / buffer.sampleRate - 0.002) };
  return { peak: 1, skip: 0 };
}
