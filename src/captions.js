// What is said under the name of the tune: what the band is doing with what the visitor
// played, as it happens, and now and then the name musicians have for it.

export const NAMES = { horn: 'trumpet', bass: 'bass', piano: 'piano', drums: 'drums' };

// For each kind of answer (moves.js): `who` gives it, to a `line`, or to a rhythm when
// the visitor plays the drums.
const ANSWERS = {
  echo: (who, line) => `The ${who} plays your ${line} back, with a new ending.`,
  answer: (who, line) => `The ${who} turns your ${line} upside down.`,
  lift: (who, line) => `The ${who} takes your ${line} higher.`,
  tail: (who, line) => `The ${who} liked the end of your ${line}, and repeats it.`,
  finish: (who, line) => `The ${who} finishes your ${line} for you.`,
  pounce: (who) => `The ${who} jumps in with a quick reply.`,
  voices: (who, line) => `Two of them share your ${line}. The ${who} begins.`,
  bones: (who, line) => `The ${who} keeps only the main notes of your ${line}.`,
  adorn: (who, line) => `The ${who} adds a few notes to your ${line}.`,
  recall: (who) => `The ${who} remembers something you played before.`,
  unison: (who, line) => `The whole band plays your ${line} together.`,
  pad: () => 'The piano puts long chords under what you played.',
  space: () => 'The drums answer you.',
  hush: () => 'The band leaves you the space.',
};
export const answered = (move, inst, mine) => ANSWERS[move](NAMES[inst] ?? 'band', mine === 'drums' ? 'rhythm' : 'line');
export const REMEMBERED = (inst) => `The ${NAMES[inst]} remembers something you played.`;
export const TAKEN = (back) => (back ? 'The tune you began comes back.' : 'The band makes the tune out of what you played.');
export const JOINED = (back) => (back ? 'What you played is part of the tune now.' : 'The tune goes on with what you played.');
export const LEANT = 'The tune turns towards the note you added.';
export const CAROL = (name, back) => (back ? `${name} once more. They are nearly done.` : `This one begins with “${name}”.`);
/** They clapped for what this player did, who now goes on with it, or comes back to it later. */
export const PRAISED = (inst, goesOn, own = false) => {
  if (own) return 'You liked your own line. The band will keep it.';
  return goesOn ? `You liked that, so the ${NAMES[inst]} ${inst === 'drums' ? 'go' : 'goes'} on with it.` : 'You liked that. They will come back to it.';
};
export const FITTED = 'The piano changed the chord to fit your note.';

// The same in two or three words, under the line itself (talk.js).
export const TAGS = {
  echo: 'Yours, again', answer: 'Yours, upside down', lift: 'Yours, higher', tail: 'The end of yours', finish: 'Finishing yours',
  pounce: 'A quick reply', voices: 'Yours, shared', bones: 'Yours, simpler', adorn: 'Yours, with more notes', recall: 'Yours, from before',
  unison: 'Yours, all together', pad: 'Chords under yours', space: 'An answer on the drums', hush: 'Room for you', theme: 'The tune, from yours', leant: 'Towards your note', liked: 'You liked this',
};

/** The evening so far, at the top of the page. The cat is a listener too. Nobody is counted where there is no window to see them from. */
export function evening({ minutes, tunes, listeners }) {
  const some = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  return [minutes ? some(minutes, 'minute', 'minutes') : 'Just begun', some(tunes, 'tune', 'tunes'), listeners && `${listeners} stopped to listen`].filter(Boolean).join('  ·  ');
}

/** With nothing new to tell: who has the floor. */
export function floor({ leader, mine, playing, backing }) {
  if (playing) return 'The band is listening to you.';
  if (backing) return leader && leader !== mine ? `You hold it up, and the ${NAMES[leader]} ${leader === 'drums' ? 'solo' : 'solos'}.` : 'You hold it up. Play fast for a while to solo.';
  if (leader) return `The ${NAMES[leader]} ${leader === 'drums' ? 'have' : 'has'} the floor.`;
  return '';
}

// Said once each, after it has happened: first you do it, then you learn its name.
export const LESSONS = {
  comping: 'The piano plays less now, to leave you room. That is called comping.',
  trading: 'You, then the band, then you. That is called trading.',
  'backing-piano': 'You play chords, so somebody else solos. Now you are comping.',
  'backing-bass': 'One note to each beat is a walking bass. The others solo over you.',
  'backing-drums': 'You keep the time, and the others solo over it.',
  'sit-bass': 'Hold a key down, and the bass walks on from there.',
  'sit-drums': 'Hold a key down, and that drum keeps time. Try two or three at once.',
  'bass-solo': 'The bass solos, so everybody else plays softly.',
  'drums-solo': 'Four bars from the band, four from the drums: trading fours.',
  reharmonise: 'The piano changed the chord to fit your note. That is reharmonizing.',
  'cut-in': 'You cut in, and the band made room at once.',
  unison: 'The whole band plays your line together. That is called unison.',
  hush: 'The band drops out and leaves you the space. That is called a break.',
  head: 'First the tune itself, made up just now. That is called the head.',
  'head-out': 'Here is the tune again. That means they are nearly done.',
  tag: 'The last few chords once more, to say goodbye. That is called a tag.',
  cheer: 'Clapping in the middle of a tune is good manners in jazz.',
  remembered: 'Listen: this line grew out of something you played.',
};

const WHOLE = new Set(['unison', 'hush', 'remembered', 'reharmonise']); // these tell of the answer too
const LONG = 5; // seconds a thing is left to be read
const LEAST = 2.5; // and before anything may take its place
const APART = 7; // from one lesson to the next

/** Chooses what is said. Times are in seconds. */
export class Captions {
  constructor() {
    this.said = new Set();
    this.text = '';
    this.since = this.until = this.next = -Infinity;
    this.lesson = null;
    this.waiting = null; // an answer that came while something else was being read
  }
  put(text, now, lesson = null) {
    if (now - this.since < LEAST) {
      if (!lesson && !WHOLE.has(this.lesson)) this.waiting = { text, until: now + 3 };
      return false;
    }
    this.waiting = null;
    // A lesson nobody had time to read is not over.
    if (this.lesson && now - this.since < LONG - 1) this.said.delete(this.lesson);
    Object.assign(this, { text, lesson, since: now, until: now + LONG + (lesson ? 2 : 0) });
    return true;
  }
  teach(what, now) {
    if (this.said.has(what) || now < this.next || !this.put(LESSONS[what], now, what)) return;
    this.said.add(what);
    this.next = now + APART;
  }
  /** The visitor has asked for something: say it at once. */
  clear() { this.since = this.until = this.next = -Infinity; this.lesson = this.waiting = null; }
  now(now) {
    if (this.waiting && now - this.since >= LEAST) {
      const { text, until } = this.waiting;
      this.waiting = null;
      if (now < until) this.put(text, now);
    }
    return now < this.until ? this.text : '';
  }
}
