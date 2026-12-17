import { Setlist } from './tune.js';
import { KEY_STEPS, isChordTone, noteAt, noteName, stepOf } from './music.js';
import { Band, KIT } from './band.js';
import { Sound } from './audio.js';
import { Decider } from './decider.js';
import { Stage, PLACES, COLOUR, LOOK } from './stage.js';
import { Light } from './light.js';
import { nearest } from './fingers.js';
import { Talk } from './talk.js';
import { Captions, answered, floor, REMEMBERED, FITTED, TAKEN, JOINED, LEANT, PRAISED, CAROL, evening } from './captions.js';
import * as how from './how.js';
import * as cards from './cards.js';

const AHEAD = 0.12; // seconds decided in advance: short, so the band can change its mind

// Right is higher, and so is up. By place on the keyboard, not by letter.
// Each key on the page shows one computer key: the first row here that reaches it.
// The bottom row repeats the middle one, so that every letter plays something.
const ROWS = [
  [0, ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon']],
  [8, ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP']],
  [0, ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash']],
];
const STEP = new Map(ROWS.flatMap(([from, codes]) => codes.map((c, i) => [c, from + i])));
const GLYPH = { Semicolon: ';' };

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
// ?tune=blues starts with that one; ?only=funk plays nothing else, and ?only=funk,blues those two.
const setlist = new Setlist({ first: query.get('tune'), only: query.get('only')?.toLowerCase().split(/[\s,]+/) });
let tune = setlist.next();
let SPB = 60 / tune.bpm; // seconds to a beat
const band = new Band({ tune });
const sound = new Sound();
const stage = new Stage($('stage'));
const light = new Light($('light'));
const talk = stage.talk = new Talk(); // what the visitor and the band have said to each other
// A model that may choose for the band; ?rules keeps it out. On your own computer serve.py
// asks it, and on the web the address in index.html does. With none, the rules choose.
const home = ['localhost', '127.0.0.1'].includes(location.hostname);
const decider = new Decider({ url: home ? '/api/decide' : document.querySelector('meta[name="decider"]').content });
if (!query.has('rules') && decider.url) decider.connect();

// What the browser keeps for the next visit. A private window may refuse: then it lasts
// for this one. Other pages at the same address share the store, hence the long names.
const keep = (name, value) => { try { localStorage[`justjazz-${name}`] = value; } catch { /* for now only */ } };
const kept = (name) => { try { return localStorage[`justjazz-${name}`]; } catch { return undefined; } };

// ---- the paper: the system's choice, or the visitor's

const root = document.documentElement;
function setTheme(name) {
  root.dataset.theme = name;
  stage.paper(name);
  for (const inst in COLOUR) root.style.setProperty(`--${inst}-note`, COLOUR[inst]);
}
const system = matchMedia('(prefers-color-scheme: dark)');
const WORDS = { auto: 'Auto', light: 'Light', dark: 'Dark' };
function setMode(mode) {
  root.dataset.mode = mode;
  setTheme(mode !== 'auto' ? mode : system.matches ? 'dark' : 'light');
  $('mode').textContent = WORDS[mode];
  $('theme').setAttribute('aria-label', `Paper: ${mode === 'auto' ? 'auto, as your system has it' : mode}`);
}
setMode(root.dataset.mode);
let wordShown;
/** What a button at the top right has just done, in a word under it: one at a time. */
function word(id, text) {
  for (const x of ['mode', 'wish', 'calm']) $(x).classList.toggle('on', x === id);
  $(id).textContent = text;
  clearTimeout(wordShown);
  wordShown = setTimeout(() => $(id).classList.remove('on'), 1400);
}
$('theme').onclick = () => {
  // From auto, first to the one that is not on now, so that a click always shows; then the other.
  const [now, other] = system.matches ? ['dark', 'light'] : ['light', 'dark'];
  setMode({ auto: other, [other]: now, [now]: 'auto' }[root.dataset.mode]);
  keep('theme', root.dataset.mode);
  word('mode', $('mode').textContent);
  $('theme').blur(); // so that Space goes back to muting
};
system.addEventListener('change', () => { if (root.dataset.mode === 'auto') setMode('auto'); });

// ---- Christmas: snow and Christmas trees outside, and the band plays carols

function setChristmas(on) {
  root.classList.toggle('christmas', on);
  stage.window.christmas = on;
  band.christmas(on);
  $('christmas').setAttribute('aria-pressed', on);
}
$('christmas').onclick = () => {
  const on = !band.carols;
  setChristmas(on);
  word('wish', on ? 'Christmas' : 'No Christmas');
  $('christmas').blur(); // so that Space goes back to muting
};
setChristmas(false); // every visit begins without it

// ---- the background: for work, or dinner. No applause, soft drums, longer tunes, and no
// keys on the page. Whoever plays a note, or picks an instrument, is on stage again.

function setBackground(on) {
  root.classList.toggle('background', on);
  band.background = on;
  $('cup').setAttribute('aria-pressed', on);
}
function changeBackground(on) {
  setBackground(on);
  keep('background', on ? 'on' : 'off');
  word('calm', on ? 'In the background' : 'On stage');
  captions.clear(); // what was said there is of no use here
}
$('cup').onclick = () => {
  const on = !band.background;
  releaseAll();
  changeBackground(on);
  if (!started) { // how long this one is has not been settled
    TOP = band.play(tune, 0);
    talk.clear(TOP);
    showTune();
  }
  if (on && started) tell(REJOIN);
  $('cup').blur(); // so that Space goes back to muting
};
setBackground(query.has('background') || kept('background') === 'on');

// ---- the window that explains it. The band plays on behind it, but the keys are for reading.

$('help').onclick = () => { releaseAll(); how.open(decider.on); };
$('what').onclick = () => { releaseAll(); how.open(decider.on, 'kinds-title'); };
$('who').onclick = () => { releaseAll(); how.open(decider.on, 'the-angel'); };
$('how').addEventListener('close', () => document.activeElement?.blur()); // so that Space goes back to muting
addEventListener('keydown', (e) => { if ($('how').open) e.stopImmediatePropagation(); }, true);

let before = performance.now() / 1000; // the last frame
let quietUntil = 0; // no words until then
let played = false; // has the visitor joined in yet?
const JOIN = matchMedia('(pointer: coarse)').matches ? 'Tap the keys below to join in.' : 'Press any letter key, or tap the keys below, to join in.';
const REJOIN = matchMedia('(pointer: coarse)').matches ? 'Tap an instrument when you want to play.' : 'Press a letter key when you want to play.'; // from the background
const BEGIN = JOIN.replace('join in', 'begin the tune'); // while it is still to be begun

// ---- before the music
//
// A browser lets nothing sound until the visitor has pressed or clicked something. So
// the band waits for them, and then counts itself in. Where sound is allowed from the
// start (some people's settings), it does not wait.

let TOP = band.play(tune, 0); // the beat the introduction starts on
let started = false;
let begun = 0, tunes = 1; // when the band started, and how many tunes it has begun
let origin = 0;
const clock = () => (started ? sound.ctx.currentTime : performance.now() / 1000);
const beatNow = () => (started ? (clock() - origin) / SPB : TOP);

let ready = false; // the samples are in, or have had their chance
Promise.race([sound.loaded, new Promise((go) => setTimeout(go, 5000))]).then(() => { ready = true; start(); });

function start() {
  if (started || !sound.running) return;
  if (!ready) { $('start').textContent = 'Tuning up…'; $('begin').classList.add('tuning'); return; }
  started = true;
  origin = sound.ctx.currentTime + 0.25 - TOP * SPB;
  before = begun = clock();
  quietUntil = performance.now() + 4 * SPB * 1000;
  talk.clear(TOP);
  showTune();
  showKinds();
  root.dataset.playing = '';
  stage.seats = true;
}
sound.ctx.onstatechange = () => { showVolume(); start(); };
const wake = () => { if (!sound.running) sound.ctx.resume().catch(() => {}); };
addEventListener('keydown', (e) => {
  if (!e.metaKey && !e.ctrlKey && !e.altKey && !['Shift', 'Tab', 'Escape', 'CapsLock'].includes(e.key)) wake();
});
addEventListener('click', (e) => { if (!e.target.closest('#theme, #christmas, #cup, #help, .ask, #how')) wake(); });

// ---- one tune after another, with applause in between

let handsUntil = 0; // the small hands clap until then
let nextAt = Infinity; // when the next one starts, once this one is over
function applause() {
  const now = clock();
  if (band.background) { nextAt = now + 0.3; return; } // the piano leads on
  const seconds = sound.crowd.cheer() || 6; // 0: the visitor has only just set one off, and that will do
  nextAt = now + seconds + 0.5;
  handsUntil = now + seconds * 0.75;
  thrown = { until: now + seconds * 0.6, next: now };
}
function nextTune() {
  nextAt = Infinity;
  releaseAll();
  tune = setlist.next({ smooth: band.background });
  tunes++;
  const now = beatNow();
  SPB = 60 / tune.bpm;
  TOP = band.play(tune, now);
  origin = clock() + 0.6 - TOP * SPB;
  seen = [];
  talk.clear(TOP);
  quietUntil = Math.max(quietUntil, performance.now() + 4 * SPB * 1000);
  showTune();
  showKinds();
}

/** The name of the tune, and a piece of line for each time round. */
let pieces = [];
function showTune() {
  $('title').textContent = tune.title;
  $('form').innerHTML = `<i class="end"></i>${'<i></i>'.repeat(band.times)}<i class="end"></i>`;
  pieces = [...$('form').children];
  talk.bar = tune.bar;
  stage.window.blue = tune.id === 'blues';
  how.chart(tune, band.times);
}
how.chart(tune, band.times);

// ---- the kinds of tune: which of them the visitor has heard, and whether to play only some

const heard = new Set(kept('heard')?.split(','));
const showKinds = () => cards.show({ heard, picked: setlist.only, playing: started && tune.id });
function hear(id) {
  if (heard.has(id)) return;
  heard.add(id);
  keep('heard', [...heard].join());
  showKinds();
}
let moveOn; // not at once: they may be about to pick another
cards.onPick((only) => {
  setlist.choose(only);
  // The address says it too, so that it can be kept or passed on.
  const url = new URL(location.href);
  url.searchParams.delete('only');
  url.searchParams.delete('tune');
  if (only.length) url.searchParams.set('only', only.join());
  history.replaceState(null, '', url.href.replaceAll('%2C', ',').replace(/=(?=&|$)/g, ''));
  clearTimeout(moveOn);
  const fits = () => !only.length || only.includes(tune.id);
  if (!started && !fits()) { // nobody has heard a note of it: begin with another
    tune = setlist.next();
    SPB = 60 / tune.bpm;
    TOP = band.play(tune, 0);
    talk.clear(TOP);
    showTune();
  } else if (!fits()) moveOn = setTimeout(() => { if (!fits()) band.finish(beatNow()); }, 2500);
  showKinds();
});
showKinds();

function showWhere(beat) {
  const w = band.where(beat);
  const at = { intro: 0, tune: w.time, outro: pieces.length - 1, over: pieces.length }[w.in];
  pieces.forEach((p, i) => p.style.setProperty('--done', i < at ? 1 : i === at ? w.done.toFixed(3) : 0));
  const text = {
    intro: tune.style, outro: 'Ending', over: band.background ? 'Another one soon' : 'Thank you!',
    tune: w.time === w.times ? `${tune.style} · last time round` : `${tune.style} · ${w.time} of ${w.times} times round`,
  }[w.in];
  if ($('phase').textContent !== text) $('phase').textContent = text;
  const so = evening({ minutes: Math.floor((clock() - begun) / 60), tunes, listeners: stage.window.stopped });
  if ($('evening').textContent !== so) $('evening').textContent = so;
}

// ---- clapping: Applaud at the bottom, or Enter, and the whole room does. It tells the band
// that the visitor liked what they have just heard.

let thrown = { until: 0, next: 0 };
function clap() {
  if (!started) return;
  const now = clock();
  const over = beatNow() >= band.over; // they are clapping already
  stage.toss();
  if (over || !sound.crowd.cheer(0.75)) return;
  handsUntil = now + 4;
  thrown = { until: now + 2, next: now };
  band.cheer(0.5);
  const liked = band.praise(beatNow());
  if (!liked) return say('cheer');
  talk.love(liked, beatNow());
  captions.clear();
  tell(PRAISED(liked.inst, liked.goesOn, liked.kind === 'yours'));
}
$('clap').onclick = () => { clap(); $('clap').blur(); };
addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('button')) return;
  clap();
});

// ---- the band plays

let seen = []; // what the stage has yet to show: { e, at }
function pump() {
  if (!started) return;
  if (beatNow() >= band.over && nextAt === Infinity) applause();
  if (clock() >= nextAt && (!held.size || clock() > nextAt + 6)) nextTune(); // not in the middle of their note
  const now = beatNow();
  const until = now + AHEAD / SPB;
  band.advance(now, until);
  for (const tag of band.takeCuts()) {
    sound.cut(tag);
    talk.cut(tag, now);
    if (tag === 'solo' || tag === 'reply') stage.hush(clock());
    seen = seen.filter((s) => s.e.tag !== tag);
    for (const [step, s] of shown) if (s.tag === tag) shown.delete(step);
    showKeys();
  }
  for (const e of band.take(now, until)) {
    const at = Math.max(clock(), origin + e.beat * SPB + (Math.random() - 0.5) * 0.012);
    if (e.tag === 'hand' && e.inst === 'bass') sound.handOver(at);
    sound.play(e, at, e.dur * SPB);
    seen.push({ e, at });
  }
  for (const n of band.takeNews()) { say(n); if (n === 'hush') tell(answered('hush')); }
  const heard = !sound.muted && sound.volume > 0; // nobody to choose for otherwise
  const question = decider.on && heard && band.wants(now);
  if (question && decider.ready) {
    talk.think(now, question.key.startsWith('answer'));
    decider.ask(question).then((said) => {
      if (said) band.advise(question.key, said.weights, said.energy);
      talk.thought(beatNow(), !!said);
    });
  }
}
// A worker's timer keeps going when the page is in the background.
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 25)'], { type: 'text/javascript' })));
ticker.onmessage = pump;

// ---- the visitor plays

const held = new Map(); // what holds a note (a computer key, a finger) -> { step, midi }
const oneAtATime = () => band.mine === 'horn' || band.mine === 'bass';

/** Sound and show the visitor's note. */
function voice(step, midi, by, hard) {
  const inst = band.mine;
  const now = clock();
  if (inst === 'drums') {
    const e = { inst, hit: KIT[step], vel: hard ? 1 : 0.7, tag: 'user' };
    sound.drum(e.hit, e.vel, sound.ctx.currentTime);
    return stage.hit(e, now, 0.1);
  }
  sound.userOn(inst, midi, by);
  if (inst === 'horn') stage.blow(midi, now, Infinity, true);
  else stage.hit({ inst, midis: [midi], vel: 0.8, tag: 'user' }, now, 600);
}
function hush(by, midi) {
  sound.userOff(by);
  if (band.mine === 'horn') stage.hush(clock());
  if (band.mine === 'piano') stage.letGo(midi);
}

function press(step, odd, by) {
  if (!started) return; // the key that wakes the band is not a note yet
  if (band.background) changeBackground(false);
  if (oneAtATime()) held.clear();
  else release(by);
  const beat = beatNow();
  const midi = band.userOn(beat, step, odd, by);
  const { n } = band.down.get(by);
  talk.play({ inst: band.mine, midi, row: step, beat, odd, n });
  keepTime(clock());
  // In the bass a note may have moved to a safer one next to it: light the key that sounds.
  const lit = band.mine === 'bass' && !odd ? stepOf(band.chordAt(beatNow()), midi + 24) ?? step : step;
  held.set(by, { step: lit, midi, n });
  pump(); // the band hears it now, not at the next tick
  voice(step, midi, by, odd);
  showKeys();
  played = true;
}
function release(by) {
  const n = held.get(by);
  if (!n) return;
  held.delete(by);
  band.userOff(beatNow(), by);
  talk.release(beatNow(), n.n);
  hush(by, n.midi);
  showKeys();
}
const releaseAll = () => [...held.keys()].forEach(release);

// At the bass and the drums the visitor is the one who keeps time. Whoever of the band
// comes down together with them shows it.
const TOGETHER = 0.08; // seconds apart, at most
const struck = { horn: -9, bass: -9, piano: -9, drums: -9 };
function keepTime(at) {
  const { mine } = band;
  struck[mine] = at;
  if (mine !== 'bass' && mine !== 'drums') return;
  stage.together(mine);
  for (const inst in struck) if (inst !== mine && Math.abs(at - struck[inst]) < TOGETHER) stage.together(inst);
}
/** The band has just played this. */
function showEvent(e, at) {
  talk.hear(e, KIT.indexOf(e.hit));
  if (e.bends) tell(FITTED);
  if (e.carol && e.line !== called) {
    called = e.line;
    tell(CAROL(e.carol, e.beat > (band.introEnd + band.outroAt) / 2));
  }
  if (e.src !== undefined && e.line > told) {
    told = e.line;
    tell(e.leant ? LEANT : e.how === 'theme' ? (e.joined ? JOINED : TAKEN)(e.beat > (band.introEnd + band.outroAt) / 2) : e.tag === 'solo' ? REMEMBERED(e.inst) : answered(band.lastMove, e.inst, band.mine));
  }
  if (e.tag === 'hand') return keepTime(at);
  const { mine } = band;
  if (e.inst === mine) return; // the band's own player, while the visitor rests: nobody comes in with them
  struck[e.inst] = at;
  if ((mine === 'bass' || mine === 'drums') && Math.abs(at - struck[mine]) < TOGETHER) stage.together(e.inst);
  else if (e.inst === 'drums' && e.tag === 'time' && e.src) stage.together('drums'); // the drummer caught a leap of theirs
}

// The band's notes press the keys too, like a player piano: everything played on the
// visitor's own instrument, and whatever line has the floor, so it can be copied.
const shown = new Map(); // step -> { inst, tag, until }
function showBand(e, now) {
  const line = e.tag === 'solo' || e.tag === 'reply';
  if (e.inst !== band.mine && (band.mine === 'drums' || e.inst === 'drums' || !line)) return;
  const until = now + Math.max(0.1, e.dur * SPB * 0.9); // up a little early, so a repeated note shows
  const ch = band.chordAt(beatNow());
  const steps = e.inst === 'drums' ? [KIT.indexOf(e.hit)] : e.midis.map((m) => stepOf(ch, e.inst === 'bass' ? m + 24 : m));
  for (const step of steps) if (step !== null && step >= 0) shown.set(step, { inst: e.inst, tag: e.tag, until });
}
function showKeys() {
  const mine = new Set([...held.values()].map((n) => n.step));
  keys.forEach((k, i) => {
    const inst = mine.has(i) ? band.mine : shown.get(i)?.inst;
    if (inst) k.style.setProperty('--who', COLOUR[inst]);
    k.classList.toggle('down', !!inst);
    // Somebody else's line is paler, and only the visitor's own instrument moves the keycaps.
    k.classList.toggle('other', !!inst && inst !== band.mine);
    k.lastChild.classList.toggle('down', inst === band.mine);
  });
}

addEventListener('keydown', (e) => {
  if (!STEP.has(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  if (!e.repeat) press(STEP.get(e.code), e.shiftKey, e.code);
});
addEventListener('keyup', (e) => release(e.code));
addEventListener('blur', releaseAll);

// ---- sitting at another instrument: click it, or press its number

const SEATS = Object.keys(PLACES);
const TIPS = { bass: 'Hold a key to walk on from it', drums: 'Hold a key to keep it going' };
const ROWS_OF_KEYS = matchMedia('(max-width: 600px)'); // as in the style sheet
const showTip = () => { $('tip').textContent = TIPS[band.mine] ?? (ROWS_OF_KEYS.matches ? 'Right and up is higher' : 'Further right is higher'); };
ROWS_OF_KEYS.addEventListener('change', showTip);
showTip();
function sit(inst) {
  if (!started) return;
  if (band.background) changeBackground(false);
  if (inst === band.mine) return;
  releaseAll();
  band.sit(inst);
  stage.mine = inst;
  shown.clear();
  showKeys();
  shownChord = '';
  $('keys').classList.toggle('kit', inst === 'drums');
  $('shift').textContent = inst === 'drums' ? 'to hit harder' : 'to play a little off';
  showTip();
  if (TIPS[inst]) { quietUntil = 0; captions.clear(); say(`sit-${inst}`); }
}
addEventListener('keydown', (e) => {
  const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1];
  if (n && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) sit(SEATS[n - 1]);
});
$('stage').addEventListener('pointerdown', (e) => {
  if (stage.cat(e.clientX, e.clientY)) { // nobody is told of this one
    const seconds = sound.cat.meow();
    if (seconds) stage.window.meow(seconds);
    return;
  }
  const i = stage.at(e.clientX, e.clientY);
  if (i) sit(i);
});
$('stage').addEventListener('pointermove', (e) => { $('stage').style.cursor = !started || stage.at(e.clientX, e.clientY) ? 'pointer' : ''; });

const keys = Array.from({ length: KEY_STEPS }, (_, step) => {
  const k = document.createElement('div');
  k.className = 'key';
  k.dataset.step = step;
  k.style.setProperty('--rise', step / (KEY_STEPS - 1));
  k.style.setProperty('--at', (step % 9) / 8); // in its row, where there are two
  // The note on top; below it, as a keycap, the computer key that plays it.
  const name = document.createElement('span');
  name.className = 'note';
  const code = ROWS.map(([from, codes]) => codes[step - from]).find(Boolean);
  const cap = document.createElement('kbd');
  cap.textContent = GLYPH[code] ?? code.slice(3);
  k.append(name, cap);
  $('keys').append(k);
  return k;
});
const under = (e, on) => keys[nearest(keys.map((k) => k.getBoundingClientRect()), e.clientX, e.clientY, on && keys.indexOf(on))];
const fingers = new Map(); // each pointer -> the key it is on
const name = (e) => `pointer ${e.pointerId}`;
$('keys').addEventListener('pointerdown', (e) => {
  if (e.button) return;
  const k = under(e);
  e.preventDefault();
  $('keys').setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, k);
  press(+k.dataset.step, e.shiftKey, name(e));
});
$('keys').addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  const k = under(e, fingers.get(e.pointerId));
  if (k !== fingers.get(e.pointerId)) {
    fingers.set(e.pointerId, k);
    press(+k.dataset.step, e.shiftKey, name(e));
  }
});
// Two quick notes are not a double tap: no zooming in on them, and no magnifying glass.
$('keys').addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
for (const t of ['pointerup', 'pointercancel']) {
  $('keys').addEventListener(t, (e) => { fingers.delete(e.pointerId); release(name(e)); });
}

function toggleMute() {
  if (!sound.running) return wake(); // nothing to mute yet: start the band instead
  // Unmuting at zero would change nothing anyone could hear.
  sound.set(sound.muted && sound.volume === 0 ? 0.5 : sound.volume, !sound.muted);
  showVolume();
}
function setVolume(v) {
  wake();
  sound.set(Math.round(v * 100) / 100, false);
  if (sound.volume > 0) keep('volume', sound.volume); // silence is for now: next time there should be a band
  showVolume();
}
/** The speaker: one to three waves for the volume, a cross when nothing can be heard. */
function showVolume() {
  const { volume, muted, running } = sound;
  const silent = muted || volume === 0;
  $('speaker').dataset.waves = $('mute').dataset.waves = silent ? 0 : Math.ceil(volume * 3);
  $('speaker').setAttribute('aria-label', !running ? 'Start the band' : muted ? 'Unmute' : `Mute (volume ${Math.round(volume * 100)}%)`);
  $('volume').value = muted ? 0 : volume;
  $('volume').style.setProperty('--at', $('volume').value);
  $('mute').lastChild.textContent = muted ? 'Unmute' : 'Mute';
}
$('speaker').onclick = toggleMute;
$('volume').oninput = () => setVolume(+$('volume').value);
$('mute').onclick = () => { toggleMute(); $('mute').blur(); };
addEventListener('keydown', (e) => {
  // On the focused button, Space already clicks it.
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const nudge = { ArrowUp: 0.1, ArrowDown: -0.1 }[e.code];
  if (nudge && e.target !== $('volume')) {
    e.preventDefault();
    setVolume((sound.muted ? 0 : sound.volume) + nudge);
  }
  if (e.code !== 'Space' || e.repeat || e.target === $('mute') || e.target === $('speaker') || e.target === $('theme') || e.target === $('christmas') || e.target === $('cup') || e.target === $('help') || e.target.closest?.('.ask')) return;
  e.preventDefault();
  toggleMute();
});
if (+kept('volume') > 0) sound.set(+kept('volume'), false);
showVolume();

// The Shift and Space keycaps sink with the real ones.
const cap = (e, on) => document.querySelector(`kbd[data-code="${e.key === 'Shift' ? 'Shift' : e.code}"]`)?.classList.toggle('down', on);
addEventListener('keydown', (e) => cap(e, true));
addEventListener('keyup', (e) => cap(e, false));
addEventListener('blur', () => document.querySelectorAll('footer kbd').forEach((k) => k.classList.remove('down')));

/** Her button lies over the angel, who is only a drawing. A low window has no room for her. */
let angelAt = '';
function showAngel() {
  const { left, top, size } = talk.angel || {};
  const at = `${left} ${top} ${size} ${$('stage').offsetTop}`;
  if (at === angelAt) return;
  angelAt = at;
  $('who').hidden = !size;
  if (size) Object.assign($('who').style, { left: `${left}px`, top: `${top + $('stage').offsetTop}px`, width: `${size * 1.05}px`, height: `${size}px` });
}

// ---- words, under the name of the tune

const captions = new Captions();
const say = (what) => { if (performance.now() > quietUntil) captions.teach(what, performance.now() / 1000); };
const tell = (text) => { if (performance.now() > quietUntil) captions.put(text, performance.now() / 1000); };
let called = null; // the last time a carol was called by its name
let told = 0; // the last line of the band's that was spoken of
/** Somebody has drawn round these words, about one and a half times, with a crayon. */
function circle(el) {
  const words = document.createRange();
  words.selectNodeContents(el);
  const { width: w } = words.getBoundingClientRect(), h = el.offsetHeight; // as wide as its longest line
  // Twice, not quite the same: the two take turns, as the drawings on the stage do.
  const round = (seed) => {
    let d = '';
    for (let i = 0; i <= 54; i++) {
      const a = -2.3 + (i / 36) * Math.PI * 2, out = 3.5 * Math.sin(i * 0.31 + seed) + (i / 54) * 4;
      const side = (v, half) => Math.sign(v) * Math.abs(v) ** 0.55 * half; // rounder than a box, squarer than an egg
      d += `${i ? 'L' : 'M'}${(w / 2 + side(Math.cos(a), w / 2 + 11 + out)).toFixed(1)} ${(h / 2 + side(Math.sin(a), h / 2 + 8 + out)).toFixed(1)}`;
    }
    return `<path pathLength="1" d="${d}"/>`;
  };
  el.insertAdjacentHTML('beforeend', `<svg width="${w}" height="${h}" aria-hidden="true">${round(0)}${round(0.5)}</svg>`);
}

function showWords(beat, count) {
  let text = captions.now(performance.now() / 1000);
  const news = !!text;
  if (count >= 1 && count <= tune.bar) text = '';
  else if (!news && band.where(beat).in !== 'over') {
    text = played || band.background ? floor({ leader: band.leader(beat), mine: band.mine, playing: band.playing, backing: band.backing(beat) }) : JOIN;
    if (!band.background && band.open(beat) && !band.theme.seeded && !band.playing && beat < band.introEnd) text = played ? 'Begin the tune, if you like: a few notes will do.' : BEGIN;
  }
  if ($('say').textContent === text) return;
  $('say').textContent = text;
  $('say').classList.toggle('idle', !news && (played || band.background));
  $('say').classList.toggle('join', text === JOIN || text === BEGIN);
  if (text === JOIN || text === BEGIN) circle($('say'));
  $('say').getAnimations().forEach((a) => { a.cancel(); a.play(); });
}

// ---- pictures

let shownChord = ''; // empty asks for the keys to be named again
const KIT_NAMES = { tom: 'Mid tom', lowtom: 'Low tom', hightom: 'High tom', sweep: 'Brush' };
const kitName = (h) => KIT_NAMES[h] ?? h[0].toUpperCase() + h.slice(1);
function frame() {
  const now = clock();
  const dt = Math.max(0, Math.min(0.05, now - before));
  before = now;
  const later = [];
  for (const [step, s] of shown) if (now >= s.until) shown.delete(step);
  for (const s of seen) {
    if (s.at > now) later.push(s);
    else if (now - s.at < 0.3) {
      stage.hit(s.e, now, s.e.dur * SPB);
      showBand(s.e, now);
      showEvent(s.e, s.at);
    }
  }
  seen = later;
  showKeys();
  const beat = beatNow();
  const count = started ? Math.floor(beat - TOP) + 1 : 0;
  $('count').textContent = count >= 1 && count <= tune.bar ? count : '';
  if (started) showWords(beat, count);
  if (now < thrown.until && now > thrown.next) { stage.toss(); thrown.next = now + 0.09; }
  stage.window.thrill = started && band.where(beat).in !== 'over' ? band.thrill(beat) : 0;
  stage.frame(now, dt, band.leader(beat), beat);
  light.frame(now, dt, { fit: stage.fit, view: stage.view, room: stage.seats ? stage.room : 0, leader: started ? band.leader(beat) : null, look: stage.look, ink: LOOK.ink, colours: LOOK, christmas: band.carols, background: band.background, calm: stage.calm });
  $('clap').classList.toggle('on', now < handsUntil);
  if (started) showWhere(beat);
  const ch = band.chordAt(beat);
  const { in: place } = band.where(beat);
  if (started && place === 'tune') hear(tune.id);
  showAngel();
  how.show(now, dt);
  const carol = started && band.theme.carol && band.inTheme(beat); // it has chords that are not on the map
  how.follow(started && place === 'tune' && !carol ? beat : null, ch, carol ? `${band.theme.carol}, on chords of its own.` : started ? { intro: 'The introduction.', outro: 'The ending.', over: band.background ? 'A moment of quiet.' : 'Applause.' }[place] : undefined);
  if (ch.symbol !== shownChord) {
    shownChord = ch.symbol;
    keys.forEach((k, i) => {
      if (band.mine === 'drums') {
        k.classList.remove('home'); // nothing to recommend: any drum will do
        k.classList.toggle('pair', i % 4 < 2); // two keys to a drum
        k.firstChild.textContent = kitName(KIT[i]);
        return;
      }
      const midi = noteAt(ch, i);
      k.classList.toggle('home', isChordTone(ch, midi));
      k.firstChild.textContent = noteName(ch, midi);
    });
  }
  requestAnimationFrame(frame);
}
frame();

// For trying things from the console.
window.justJazz = { band, talk, decider, sound, stage, beatNow, sit, finish: () => band.finish(beatNow()) };
