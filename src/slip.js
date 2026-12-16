// The slip of paper a decision model gets. It hears nothing: it reads what the visitor
// just did, where the music is, how the exchange has gone, and how this visitor likes to
// play. Conclusions, not notes: the code works those out, and the model only chooses.
// It holds nothing about who the visitor is.

import { features, possible, MOVES, PARTS } from './moves.js';

const PLAYER = { horn: 'trumpet', bass: 'bass', piano: 'piano', drums: 'drums' };
const pick = (x, steps) => steps.find(([limit]) => x < limit)[1];
const round = (x) => Math.round(x * 10) / 10;

function phraseWords(phrase, band, chord) {
  const f = features(phrase, chord);
  const out = [
    `${f.slow ? 'slow, long notes' : pick(f.n, [[4, 'very short'], [6, 'short'], [13, 'medium'], [Infinity, 'very long']])}: ${f.n} note${f.n > 1 ? 's' : ''} over ${round(f.span)} beats`,
    pick(f.density, [[0.8, 'sparse'], [2.2, 'at an easy pace'], [3, 'busy'], [Infinity, 'very busy']]),
  ];
  if (band.mine !== 'drums') {
    if (f.n > 1) out.push(f.climb > 2 ? 'climbing' : f.climb < -2 ? 'falling' : 'staying around the same height');
    out.push(pick(f.height, [[5, 'low'], [11, 'in the middle'], [Infinity, 'high']]));
    if (f.leap >= 5) out.push('with a big leap');
    if (f.odd) out.push(`${f.odd} deliberately outside the scale`);
    out.push(f.tense ? 'stops on a tense note' : 'stops on a restful note');
    if (f.rising) out.push('ends going up, like a question');
  }
  if (f.repeats) out.push('repeats itself');
  return out.join(', ');
}

function musicWords(band, beat) {
  const form = ((beat % band.tune.beats) + band.tune.beats) % band.tune.beats;
  const bar = Math.floor(form / band.bar) + 1;
  const bars = band.tune.part / band.bar;
  const place = bar % bars === 0 ? 'the last bar of a section' : bar % bars === 1 ? 'the start of a section' : 'inside a section';
  const energy = pick(band.energy, [[0.3, 'quiet'], [0.55, 'easygoing'], [0.8, 'lively'], [Infinity, 'very excited']]);
  return `${band.tune.title} (${band.tune.style.toLowerCase()}); bar ${bar} of ${band.tune.beats / band.bar}, ${place}; ${band.tune.bpm} beats a minute; the band is ${energy}`;
}

function exchangeWords(band) {
  const last = band.answers.slice(-4);
  if (!last.length) return 'none yet';
  return last.map(({ move, came }) => `${move} (${
    came == null ? 'they have not played since' : came < 0 ? 'they cut in over it' : came < 4 ? 'they came back quickly' : came < 12 ? 'they came back after a while' : 'they stayed quiet for long'
  })`).join(', then ');
}

/** What they clapped for: the only thing they ever say outright. */
function praiseWords(band) {
  if (!band.praised.length) return 'They have not clapped yet.';
  const what = ({ inst, kind, how }) => ({
    reply: `the answer "${how}"${inst ? ` from the ${PLAYER[inst]}` : ''}`, solo: `a ${PLAYER[inst]} solo`, theme: `the melody on the ${PLAYER[inst]}`, drums: 'the drums alone', yours: 'what they had just played themselves',
  })[kind];
  return `They clapped for these, oldest first: ${band.praised.map((p) => what(p) + (p.times > 1 ? ` (${p.times} times)` : '')).join(', then ')}. Clapping means they would gladly have more of that, when it fits; not every time.`;
}

function habitWords(band) {
  const heard = band.heard;
  if (heard.length < 3) return 'not known yet';
  const mean = (f) => heard.reduce((s, p) => s + f(p), 0) / heard.length;
  const out = [`${band.phrases} phrases so far`, pick(mean((p) => p.length), [[4.5, 'likes short phrases'], [9, 'medium phrases'], [Infinity, 'likes long phrases']])];
  if (band.mine !== 'drums') {
    out.push(pick(mean((p) => p.reduce((s, n) => s + n.step, 0) / p.length), [[5, 'stays low'], [11, 'stays in the middle'], [Infinity, 'likes high notes']]));
    if (mean((p) => (p.some((n) => n.odd) ? 1 : 0)) > 0.3) out.push('often plays outside the scale');
  }
  return out.join(', ');
}

// The questions themselves, apart from what they are about: on the web, the server puts them
// together again from the options alone (worker/decide.js).
export const answerQuestions = (ids) => ({
  answer: {
    type: 'choice',
    instructions: 'How should the band answer? Choose the one whose occasion fits best what stands out in this phrase and this exchange. Avoid the kinds of answer the band gave just now.',
    criteria: Object.fromEntries(ids.map((id) => [id, MOVES[id].say])),
  },
});
export const partQuestions = (ids, bars) => ({
  part: {
    type: 'choice',
    instructions: `Who should have the next ${bars} bars, so that the set keeps changing and has a shape: building up, then resting?`,
    criteria: Object.fromEntries(ids.map((id) => [id, PARTS[id].say])),
  },
  energy: {
    type: 'score',
    instructions: 'How much energy should those bars have, after what came before?',
    criteria: ['Hushed', 'Easygoing', 'Lively', 'All out'],
  },
});

/** How to answer this phrase: { state, questions } as the Decisions API takes them. */
export function answerSlip(band, phrase, beat) {
  const chord = band.chordAt(phrase.at(-1).beat); // the one their last note was played on
  const ids = Object.keys(possible(phrase, band, chord));
  return {
    state: [
      `A visitor is improvising on the ${PLAYER[band.mine]} with a small jazz band.`,
      `Their phrase, just ended: ${phraseWords(phrase, band, chord)}.`,
      `The music now: ${musicWords(band, beat)}.`,
      `The band's last answers: ${exchangeWords(band)}.`,
      `How this visitor plays: ${habitWords(band)}.`,
      praiseWords(band),
    ].join('\n'),
    questions: answerQuestions(ids),
  };
}

/** What the band plays next while the visitor is quiet. */
export function partSlip(band, beat) {
  const ids = Object.keys(PARTS).filter((id) => id !== band.parts.at(-1));
  const name = (id) => id.replace('horn', 'trumpet').replace('-', ' and ');
  return {
    state: [
      'A small jazz band is playing by itself. A visitor who can join in is listening, or has it on in the background.',
      `The music now: ${musicWords(band, beat)}.`,
      `The solos so far, oldest first: ${band.parts.slice(-5).map(name).join(', then ') || 'none yet'}.`,
      `The visitor last played ${Number.isFinite(band.lastOn) ? `${Math.max(1, Math.round((beat - band.lastOn) / band.bar))} bars ago` : 'nothing yet'}. How they play: ${habitWords(band)}.`,
      praiseWords(band),
    ].join('\n'),
    questions: partQuestions(ids, band.tune.part / band.bar),
  };
}
