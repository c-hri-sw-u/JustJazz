// Asks a decision model, through serve.py or on the web through worker/, and never lets the band wait for it. When
// there is no server, no key or no answer, the rules in band.js simply go on choosing.

const TIMEOUT = 1500; // ms
const FAILS = 3; // after this many in a row, leave it alone for a while
const REST = 30000;

export class Decider {
  /** `url` is where to ask: here, or at another address. */
  constructor({ url = '/api/decide', fetch = globalThis.fetch.bind(globalThis), now = () => performance.now() } = {}) {
    this.url = url;
    this.fetch = fetch;
    this.now = now;
    this.on = false;
    this.model = null;
    this.fails = 0;
    this.restUntil = -Infinity;
    this.log = []; // the last questions, for looking at from the console
  }

  /** Is there a model to ask? */
  async connect() {
    try {
      const r = await this.fetch(this.url);
      const { ready, model } = await r.json();
      this.on = r.ok && ready === true;
      this.model = model;
    } catch { this.on = false; }
    return this.on;
  }

  /** Would a question be sent now? */
  get ready() { return this.on && this.now() >= this.restUntil; }

  /** { weights, energy } for a question from `band.wants()`, or null. */
  async ask({ key, state, questions }) {
    if (!this.ready) return null;
    const entry = { key, state, options: Object.keys(Object.values(questions)[0].criteria), ms: null, said: null };
    this.log = [...this.log, entry].slice(-50);
    const from = this.now();
    try {
      const r = await this.fetch(this.url, {
        method: 'POST',
        // To another address plain text goes at once; a browser asks leave first for JSON.
        headers: { 'Content-Type': this.url.startsWith('/') ? 'application/json' : 'text/plain' },
        body: JSON.stringify({ state, questions }),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      entry.said = read(data.answers);
      if (!entry.said) throw new Error('no choice in the answer');
      entry.cost = data.cost;
      this.fails = 0;
    } catch (e) {
      entry.error = String(e.message ?? e);
      if (++this.fails >= FAILS) { this.fails = 0; this.restUntil = this.now() + REST; }
    }
    entry.ms = Math.round(this.now() - from);
    return entry.said;
  }
}

/** The answers of the Decisions API, as the band takes them. A refusal is no answer. */
export function read(answers) {
  const choice = answers?.answer ?? answers?.part;
  if (choice?.type !== 'choice') return null;
  const weights = choice.probabilities ?? (choice.choice ? { [choice.choice]: 1 } : null);
  if (!weights || !Object.values(weights).some((v) => v > 0)) return null;
  const e = answers.energy;
  return { weights, energy: e?.type === 'score' && Number.isFinite(e.score) ? Math.max(0, Math.min(1, 0.15 + e.score * 0.25)) : undefined };
}
