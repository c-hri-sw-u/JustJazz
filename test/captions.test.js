import test from 'node:test';
import assert from 'node:assert/strict';
import { Captions, LESSONS, TAGS, answered, floor } from '../src/captions.js';
import { MOVES } from '../src/moves.js';

test('every kind of answer has words, short enough for the corner', () => {
  for (const move in MOVES) for (const inst of ['horn', 'bass', 'piano', 'drums', null]) for (const mine of ['horn', 'drums']) {
    const text = answered(move, inst, mine);
    assert.ok(text.length < 75 && !/undefined|null/.test(text), text);
    if (mine === 'drums') assert.doesNotMatch(text, /line/);
  }
  for (const text of Object.values(LESSONS)) assert.ok(text.length < 75, text);
});

test('every kind of answer has a tag for its line', () => {
  for (const move in MOVES) assert.ok(TAGS[move]?.length < 25, move);
});

test('a thing can be read before the next one comes, and goes when it is old', () => {
  const c = new Captions();
  assert.ok(c.put('one', 0));
  assert.ok(!c.put('two', 1));
  assert.equal(c.now(1), 'one');
  assert.ok(c.put('two', 3));
  assert.equal(c.now(3), 'two');
  assert.equal(c.now(20), '');
  c.put('three', 30);
  c.put('four', 31);
  assert.equal(c.now(32.6), 'four', 'it waits for its turn');
  c.put('five', 33);
  assert.equal(c.now(40), '', 'but not for ever');
});

test('a lesson is given once, unless it was cut short', () => {
  const c = new Captions();
  c.teach('comping', 0);
  c.put('an answer', 3);
  c.teach('comping', 20);
  assert.equal(c.now(20), LESSONS.comping, 'there was no time to read it');
  c.teach('comping', 60);
  assert.equal(c.now(60), '');
  c.teach('trading', 61);
  c.teach('cheer', 65);
  assert.equal(c.now(65), LESSONS.trading, 'not one on top of another');
});

test('the same thing is not told twice in a row', () => {
  const c = new Captions();
  c.teach('unison', 0);
  c.put(answered('unison', 'piano', 'horn'), 0.5);
  assert.equal(c.now(3), LESSONS.unison);
});

test('with nothing to tell it says who has the floor', () => {
  assert.equal(floor({ leader: 'bass', mine: 'horn' }), 'The bass has the floor.');
  assert.equal(floor({ leader: 'drums', mine: 'horn' }), 'The drums have the floor.');
  assert.match(floor({ leader: 'horn', mine: 'drums', backing: true }), /trumpet solos/);
  assert.match(floor({ leader: 'horn', mine: 'horn', playing: true }), /listening/);
  assert.equal(floor({ leader: null, mine: 'horn' }), '');
});
