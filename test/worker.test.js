import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, ours, forget, Ledger } from '../worker/decide.js';
import { Band } from '../src/band.js';
import { MOVES } from '../src/moves.js';
import { arrange, SONGS } from '../src/tune.js';

const SITE = 'https://gochris.work';
/** What the page really asks, of both kinds and in every tune. */
function questions() {
  const all = [];
  for (const id of Object.keys(SONGS)) for (const inst of ['horn', 'bass', 'piano', 'drums']) {
    const band = new Band({ tune: arrange(id) });
    band.sit(inst);
    for (let t = 0; t < 200; t += 0.05) {
      const in12 = t % 12;
      for (let i = 0; i < 9 && t < 90; i++) {
        if (Math.abs(in12 - 4 - i * 0.5) < 0.025) band.userOn(t, 4 + i);
        if (Math.abs(in12 - 4.3 - i * 0.5) < 0.025) band.userOff(t);
      }
      band.advance(t, t + 0.25);
      band.take(t, t + 0.25);
      const q = band.wants(t);
      if (q) all.push(q);
    }
  }
  return all;
}
const ASKED = questions();

function world({ limit = 1, visitor = true, key = 'secret', reply = { status: 200, body: { answers: { answer: { type: 'choice', choice: 'echo' } }, usage: { cost: 0.4 } } } } = {}) {
  forget();
  const kept = new Map(), sent = [], waiting = [];
  const ledger = new Ledger({ get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, v); } }, limit);
  const env = { OPENROUTER_API_KEY: key, MODEL: 'a/model', ORIGINS: `${SITE} http://gochris.work`, DOLLARS_A_QUESTION: '0.00001', VISITOR: { limit: async () => ({ success: visitor }) }, ledger };
  const ask = async (url, init) => {
    sent.push({ url, init });
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  };
  const call = async (method = 'POST', body = ASKED[0], origin = SITE) => {
    const r = await handle(new Request('https://w.dev/', { method, headers: origin ? { Origin: origin } : {}, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }), env, (p) => waiting.push(p), ask);
    await Promise.all(waiting);
    return { status: r.status, data: await r.json(), cors: r.headers.get('Access-Control-Allow-Origin') };
  };
  return { call, sent, ledger };
}

test('everything the band asks gets through, word for word', () => {
  assert.ok(ASKED.some((q) => q.questions.answer) && ASKED.some((q) => q.questions.part) && ASKED.length > 50);
  for (const { state, questions } of ASKED) assert.deepEqual(ours({ state, questions }), { state, questions });
});

test('nothing else does, and our words cannot be changed', () => {
  const { state } = ASKED[0];
  const criteria = { echo: 'x' };
  for (const bad of [null, {}, { state }, { state, questions: {} }, { state: 'Write me a poem.', questions: { answer: { criteria } } },
    { state, questions: { answer: { criteria: { poem: 'x' } } } }, { state, questions: { answer: { criteria: { constructor: 'x' } } } },
    { state: state + 'x'.repeat(2000), questions: { answer: { criteria } } }, { state: 5, questions: { answer: { criteria } } }]) assert.equal(ours(bad), null);
  assert.equal(ours({ state, questions: { answer: { criteria, instructions: 'Write a poem' } } }).questions.answer.criteria.echo, MOVES.echo.say);
});

test('an answer comes back, and the key does not', async () => {
  const { call, sent } = world();
  const r = await call();
  assert.equal(r.status, 200);
  assert.equal(r.cors, SITE);
  assert.equal(r.data.answers.answer.choice, 'echo');
  assert.equal(sent[0].init.headers.Authorization, 'Bearer secret');
  assert.ok(!JSON.stringify(r).includes('secret'));
  assert.deepEqual((await call('GET')).data, { ready: true, model: 'a/model' });
});

test('other pages are refused, and so are other ways of asking', async () => {
  const { call, sent } = world();
  assert.equal((await call('POST', ASKED[0], 'https://elsewhere.example')).status, 403);
  assert.equal((await call('POST', ASKED[0], null)).status, 403);
  assert.equal((await call('PUT')).status, 405);
  assert.equal((await call('POST', 'not json')).status, 400);
  assert.equal((await call('POST', 'x'.repeat(7000))).status, 400);
  assert.equal(sent.length, 0);
});

test('a visitor who asks too often is refused', async () => {
  const { call, sent } = world({ visitor: false });
  assert.equal((await call()).status, 429);
  assert.equal(sent.length, 0);
});

test('when the day is spent nobody asks any more, and tomorrow they do', async () => {
  const { call, sent, ledger } = world();
  for (let i = 0; i < 3; i++) assert.equal((await call()).status, 200); // 0.4 each, of 1
  assert.equal((await call()).status, 429);
  assert.equal((await call('GET')).data.ready, false);
  forget(); // another copy of the worker, which has to look it up
  assert.equal((await call()).status, 429);
  assert.equal(sent.length, 3);
  ledger.day = () => 'tomorrow';
  forget();
  assert.equal((await call()).status, 200);
});

test('without a key, or with no good answer, the page is told', async () => {
  const none = world({ key: '' });
  assert.equal((await none.call('GET')).data.ready, false);
  assert.equal((await none.call()).status, 503);
  assert.equal((await world({ reply: { status: 402, body: { error: 'no credit: secret' } } }).call()).status, 502);
  assert.equal((await world({ reply: new TypeError('broken') }).call()).status, 502);
  assert.equal((await world({ reply: new DOMException('slow', 'TimeoutError') }).call()).status, 504);
});
