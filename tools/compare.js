// Puts the same situations to several decision models: how fast, and what they choose.
//   npm run compare                 the usual candidates
//   npm run compare -- some/model   only these
// Needs OPENROUTER_API_KEY in .env.local. Costs a small fraction of a cent.

import { Band } from '../src/band.js';
import { arrange } from '../src/tune.js';
import { noteAt } from '../src/music.js';

const key = process.env.OPENROUTER_API_KEY;
if (!key) { console.error('Put OPENROUTER_API_KEY in .env.local first.'); process.exit(1); }
const models = process.argv.slice(2).length ? process.argv.slice(2) : [
  'typesafe/jev-1.14', 'baseten/joey-1', 'perplexity/pplx-decider-flash-v1.2', 'microsoft/microsoft-decision-1.1', 'liquid/d1.3', 'google/gemini-decision-1',
];

const tune = arrange('rhythm');

/** What the band would ask after the visitor has played these: [beat, length, key, odd]. */
function situation(notes, before = []) {
  const band = new Band({ tune });
  band.replies = before.length;
  band.turns = before.length;
  band.answers = before.map((move) => ({ move, by: 'rules', end: 0, came: 1 }));
  band.lastMove = before.at(-1) ?? null;
  band.role = 'lead';
  band.phrase = notes.map(([beat, dur, step, odd = false]) => ({ beat, dur, step, odd, midi: noteAt(tune.at(beat).chord, step) + (odd ? 1 : 0) }));
  band.heard = Array.from({ length: 5 }, () => band.phrase);
  band.phrases = 5;
  band.lastOff = notes.at(-1)[0] + notes.at(-1)[1];
  return band.wants(band.lastOff + 0.3);
}
const run = (from, n, gap, step, by) => Array.from({ length: n }, (_, i) => [from + i * gap, gap * 0.8, step + i * by]);
const SITUATIONS = {
  'rising question': situation(run(8, 5, 0.6, 5, 1), ['echo', 'lift']),
  'long slow notes': situation([[8, 2.5, 9], [11, 3, 8]], ['echo', 'answer']),
  'very busy': situation([...run(8, 10, 0.25, 3, 1), ...run(10.5, 10, 0.25, 12, -1)], ['answer', 'echo', 'tail']),
  'breaks off': situation([[8, 0.5, 4], [8.5, 0.5, 5], [9, 0.5, 6], [9.5, 0.4, 5, true]], ['echo', 'adorn']),
  'repeats itself': situation([[8, 0.4, 7], [8.5, 0.4, 8], [9, 0.4, 7], [10, 0.4, 7], [10.5, 0.4, 8], [11, 0.4, 7]], ['echo', 'answer']),
  'simple and sparse': situation([[8, 0.8, 9], [9.5, 0.8, 8], [11, 0.8, 7]], ['finish', 'echo']),
  'two quick notes': situation([[8, 0.3, 8], [8.5, 0.3, 7]], ['echo', 'answer', 'lift', 'echo']),
};

async function ask(model, { state, questions }) {
  const from = performance.now();
  const r = await fetch('https://openrouter.ai/api/v1/decisions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, state, questions }),
    signal: AbortSignal.timeout(8000),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${data.error?.message ?? ''}`.slice(0, 110));
  return { ms: performance.now() - from, answer: data.answers.answer, cost: data.usage?.cost ?? 0 };
}

for (const model of models) {
  console.log(`\n${model}`);
  const times = [], first = new Set();
  let cost = 0;
  try {
    await ask(model, Object.values(SITUATIONS)[0]); // the first one also opens the line
    for (let round = 0; round < 4; round++) for (const [name, slip] of Object.entries(SITUATIONS)) {
      const a = await ask(model, slip);
      times.push(a.ms);
      cost += a.cost;
      if (round) continue;
      const top = Object.entries(a.answer.probabilities ?? { [a.answer.choice]: 1 }).sort((x, y) => y[1] - x[1]).slice(0, 3);
      first.add(top[0][0]);
      console.log(`  ${name.padEnd(18)} ${top.map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ')}`);
    }
    times.sort((a, b) => a - b);
    console.log(`  ${first.size} different first choices in ${Object.keys(SITUATIONS).length} situations`);
    const at = (q) => Math.round(times[Math.floor(q * (times.length - 1))]);
    console.log(`  half within ${at(0.5)} ms, nine in ten within ${at(0.9)} ms; $${((cost / times.length) * 1000).toFixed(4)} per thousand`);
  } catch (e) { console.log(`  failed: ${e.message}`); }
}
