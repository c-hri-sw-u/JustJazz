// The ways the band can answer a phrase, and the ways it can go on by itself. Each has
// a line of plain words for a model to choose by, a test of whether it makes sense now,
// and a weight for the rules, which choose when no model does. band.js plays them.

import { isOdd } from './music.js';

/** What can be said about a phrase without hearing it. */
export function features(phrase, chord) {
  const n = phrase.length;
  const first = phrase[0], last = phrase.at(-1);
  const span = last.beat + last.dur - first.beat;
  const steps = phrase.map((p) => p.step);
  const pairs = steps.slice(1).map((s, i) => `${steps[i]} ${s}`);
  const slow = span / n > 1.5;
  return {
    n,
    span,
    density: n / Math.max(1, span), // notes to a beat
    climb: last.step - first.step,
    slow,
    rising: !slow && n > 1 && last.step > phrase.at(-2).step, // it ends going up, like a question
    height: steps.reduce((a, b) => a + b, 0) / n,
    leap: Math.max(0, ...steps.slice(1).map((s, i) => Math.abs(s - steps[i]))),
    repeats: new Set(pairs).size < pairs.length, // the same two notes in a row come again
    odd: phrase.filter((p) => p.odd).length,
    tense: last.midi != null && isOdd(chord, last.midi), // it rubs against the chord
  };
}

// `can` and `weight` get the features and the band. Pitch means nothing at the drums,
// where the phrase is only a rhythm.
export const MOVES = {
  echo: {
    say: 'Repeat their phrase with a new ending. For a short, clear phrase, or when the exchange is only beginning.',
    can: () => true,
    weight: (f) => 1 + (f.n <= 6 ? 0.6 : 0),
  },
  answer: {
    say: 'Their rhythm turned upside down, so that up becomes down. Only for a phrase that ends going up, like a question.',
    can: (f) => f.n > 1,
    weight: (f, band) => 1 + (f.rising ? 0.9 : 0) + (band.turns ? 0.4 : 0),
  },
  lift: {
    say: 'Their phrase, higher, with busier drums. For fast playing while the exchange is heating up.',
    can: () => true,
    weight: (f, band) => 0.2 + (f.density > 2 ? 1.2 : 0) + (band.turns >= 2 ? 0.4 : 0),
  },
  tail: {
    say: 'Seize their last few notes and repeat them, moving a step each time. For a phrase that repeats itself, or a catchy one.',
    can: (f) => f.n >= 3,
    weight: (f) => 0.7 + (f.repeats ? 0.6 : 0) + (f.n > 6 ? 0.4 : 0),
  },
  finish: {
    say: 'Go on from their last note and bring the line to rest. Only for a phrase that breaks off on a tense note.',
    can: () => true,
    weight: (f) => 0.6 + (f.tense ? 1 : 0),
  },
  pounce: {
    say: 'Come in almost at once with a short, loud reply. For very short phrases when they come back quickly each time.',
    can: (f) => f.n >= 2,
    weight: (f, band) => 0.2 + (band.turns >= 1 ? 0.5 : 0) + (f.n <= 4 ? 0.4 : 0),
  },
  voices: {
    say: 'Two instruments share the reply, one after the other. For a medium or long phrase at an easy pace.',
    can: (f) => f.n >= 4,
    weight: (f) => 0.6 + (f.n >= 6 ? 0.4 : 0),
  },
  bones: {
    say: 'Only the main notes of their phrase, held long. For a very busy phrase, to calm things down.',
    can: (f) => f.n >= 5 && f.span >= 2,
    weight: (f) => 0.3 + (f.density > 2 ? 0.7 : 0),
  },
  adorn: {
    say: 'Their phrase with extra notes slipped in between. For something simple, sparse and restful.',
    can: (f) => !f.slow && f.n >= 2 && f.n <= 8 && f.density <= 1.5,
    weight: () => 0.9,
  },
  recall: {
    say: 'Bring back something they played a while ago. For when the last answers were all much alike.',
    can: (f, band) => band.heard.length >= 4,
    weight: () => 0.5,
  },
  unison: {
    say: 'The whole band plays their phrase together, loudly. For the height of a lively exchange.',
    can: (f, band) => f.n >= 3 && f.n <= 12 && band.replies >= 3 && !band.lately('unison', 6),
    weight: (f, band) => 0.2 + (band.turns >= 2 ? 0.5 : 0),
  },
  pad: {
    say: 'No melody: two long piano chords under what they left hanging. For slow, long notes.',
    can: (f, band) => band.mine !== 'piano', // chords would be theirs to play
    weight: (f) => 0.1 + (f.slow ? 1.4 : 0),
  },
  space: {
    say: 'Only the drums answer, with a short fill. For a very long phrase that has said everything.',
    can: (f, band) => band.mine !== 'drums', // and so would a fill
    weight: (f) => 0.1 + (f.n > 14 ? 0.9 : 0),
  },
  hush: {
    say: 'The band drops out for a bar, except the bass, and leaves them the space. For somebody who keeps coming back quickly.',
    can: (f, band) => band.mine !== 'drums' && band.replies >= 2 && !band.lately('hush', 5),
    weight: (f, band) => 0.2 + (band.turns >= 2 ? 0.3 : 0),
  },
};

// Eight bars of the band by itself. A trade is four bars of one player, then four of drums.
export const PARTS = {
  horn: { who: 'horn', energy: 0.5, say: 'The trumpet solos. Bright and singing; the one most people enjoy first.' },
  piano: { who: 'piano', energy: 0.5, say: 'The piano solos. Nimble and lighter than the trumpet.' },
  bass: { who: 'bass', energy: 0.15, say: 'The bass solos and the others whisper. The quietest; a rest after something loud.' },
  'piano-drums': { who: 'piano', trade: true, energy: 0.6, say: 'The piano plays four bars and the drums answer with four alone. Lively.' },
  'horn-drums': { who: 'horn', trade: true, energy: 0.7, say: 'The trumpet plays four bars and the drums answer with four alone. The most exciting.' },
};

/** The answers that make sense now: { id: weight }. */
export function possible(phrase, band, chord) {
  const f = features(phrase, chord);
  return Object.fromEntries(Object.entries(MOVES).filter(([, m]) => m.can(f, band)).map(([id, m]) => [id, m.weight(f, band)]));
}
