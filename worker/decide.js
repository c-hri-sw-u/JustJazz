// The band's questions to the decision model, from the page on the web. It does what
// serve.py does on your own computer, and as anybody can find it, it also keeps the
// spending down: it only passes on questions this band could ask, so it is of no use for
// anything else; each visitor has a limit, and so has each day. Past a limit the page is
// refused, and the band goes on by its own rules.

import { MOVES, PARTS } from '../src/moves.js';
import { answerQuestions, partQuestions } from '../src/slip.js';

const ASK = 'https://openrouter.ai/api/v1/decisions';
const PATIENCE = 2000; // ms; by then the band has long decided for itself
const LONGEST = 6000; // characters in what a page sends
const STATE = 1800; // and in its description
const OPENINGS = ['A visitor is improvising on the ', 'A small jazz band is playing by itself.'];

/** The question a page sent, put together again from our own words; null if it is not one of ours. */
export function ours(asked) {
  const { state, questions } = asked ?? {};
  if (typeof state !== 'string' || state.length > STATE || !OPENINGS.some((o) => state.startsWith(o))) return null;
  const ids = (q, from) => {
    const list = Object.keys(q?.criteria ?? {});
    return list.length && list.every((id) => Object.hasOwn(from, id)) ? list : null;
  };
  const moves = ids(questions?.answer, MOVES), parts = ids(questions?.part, PARTS);
  if (moves && !questions.part) return { state, questions: answerQuestions(moves) };
  if (parts && !questions.answer) return { state, questions: partQuestions(parts, questions.part.instructions?.includes('12 bars') ? 12 : 8) };
  return null;
}

const today = () => new Date().toISOString().slice(0, 10);

/** What has been spent today. `storage` is a Durable Object's. */
export class Ledger {
  constructor(storage, limit, day = today) { Object.assign(this, { storage, limit, day }); }
  async read() {
    const kept = await this.storage.get('spent');
    return kept?.day === this.day() ? kept : { day: this.day(), dollars: 0, questions: 0 };
  }
  async open() { return (await this.read()).dollars < this.limit; }
  /** One more question. Is there anything left? */
  async add(dollars) {
    const now = await this.read();
    now.dollars += dollars;
    now.questions++;
    await this.storage.put('spent', now);
    return now.dollars < this.limit;
  }
}

let open = { day: '', is: false }; // what this copy of the worker last heard from the ledger
export const forget = () => { open = { day: '', is: false }; };

/** `env` has the key, the settings, VISITOR (a rate limit) and `ledger`. */
export async function handle(request, env, later, ask = fetch) {
  const origin = request.headers.get('Origin');
  const allowed = env.ORIGINS.split(/\s+/).includes(origin);
  const say = (status, data) => new Response(data && JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin', ...(allowed && { 'Access-Control-Allow-Origin': origin }) },
  });
  if (!allowed) return say(403, { error: 'not allowed' });

  // Nobody has to wait for the ledger but the first to come by each day.
  const left = async () => {
    if (open.day !== today()) open = { day: today(), is: await env.ledger.open() };
    return open.is;
  };
  if (request.method === 'GET') return say(200, { ready: !!env.OPENROUTER_API_KEY && await left(), model: env.MODEL });
  if (request.method !== 'POST') return say(405, { error: 'not allowed' });
  if (!env.OPENROUTER_API_KEY) return say(503, { error: 'no key' });

  const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown'; // only counted, never kept
  if (!(await env.VISITOR.limit({ key: visitor })).success) return say(429, { error: 'too many' });
  let question = null;
  try {
    const text = await request.text();
    if (text.length <= LONGEST) question = ours(JSON.parse(text));
  } catch { /* not one */ }
  if (!question) return say(400, { error: 'not a question' });
  if (!await left()) return say(429, { error: 'enough for today' });

  let cost = Number(env.DOLLARS_A_QUESTION); // unless it says otherwise
  try {
    const reply = await ask(ASK, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env.MODEL, ...question }),
      signal: AbortSignal.timeout(PATIENCE),
    });
    const data = await reply.json();
    if (!reply.ok) {
      console.log(`model: ${reply.status}`);
      return say(502, { error: 'refused' });
    }
    if (data.usage?.cost >= 0) cost = data.usage.cost;
    return say(200, { answers: data.answers ?? {} });
  } catch (e) {
    return e.name === 'TimeoutError' ? say(504, { error: 'too slow' }) : say(502, { error: 'no answer' });
  } finally {
    const day = today();
    later(env.ledger.add(cost).then((is) => { open = { day, is }; }));
  }
}
