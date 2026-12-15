import { chord } from './music.js';

// The changes of "I Got Rhythm" (the harmony only, not the melody), in B flat: AABA.
const A = 'Bbmaj7 G7b9 | Cm7 F7 | Dm7 G7b9 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Ab7 | Dm7 G7b9 | Cm7 F7';
const A2 = 'Bbmaj7 G7b9 | Cm7 F7 | Dm7 G7b9 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Ab7 | Cm7 F7 | Bbmaj7';
const B = 'D7 | D7 | G7 | G7 | C7 | C7 | F7 | F7';

const bars = [A, A2, B, A2].join(' | ').split('|').map((b) => b.trim().split(/\s+/).map(chord));

export const tune = {
  bpm: 126,
  swing: 0.64, // where the off-beat falls inside a beat; 0.5 is straight
  beats: bars.length * 4,
  /** { chord, start, length } sounding at a beat. */
  at(beat) {
    const b = Math.floor(beat + 1e-6);
    const bar = bars[Math.floor(b / 4) % bars.length];
    const length = 4 / bar.length;
    const start = b - (((b % 4) % length) + length) % length;
    return { chord: bar[Math.floor((b % 4) / length)], start, length };
  },
};
