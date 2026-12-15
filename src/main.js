import { tune } from './tune.js';
import { KEY_STEPS, isChordTone, noteAt, noteName, stepOf } from './music.js';
import { Band, KIT, INTRO } from './band.js';
import { Sound } from './audio.js';
import { Stage, PLACES, COLOUR } from './stage.js';

const SPB = 60 / tune.bpm;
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

// Said once each, after it has happened: first you do it, then you learn its name.
const WORDS = {
  comping: 'You came in, so the piano plays less. Those light chords underneath you are called comping.',
  trading: 'A line from you, a line from the band. Jazz players call this trading.',
  'backing-piano': 'You play chords, so somebody else steps up. Now you are the one comping.',
  'backing-bass': 'One steady note to each beat is a walking bass. The band solos on top of you.',
  'backing-drums': 'You keep the time, and the band plays on it. Play a burst and they stop to listen.',
  'bass-solo': 'The bass has the floor, so the piano all but stops and the drums only whisper.',
  'drums-solo': 'Four bars from the band, four from the drums. Musicians call it trading fours.',
  reharmonise: 'The note you held did not fit, so the piano changed the chord under it. That is reharmonization.',
  'cut-in': 'You cut in, and the band made room at once. That is how it goes on stage.',
  remembered: 'Listen: this line grew out of something you played.',
};

const $ = (id) => document.getElementById(id);
const band = new Band({ tune });
const sound = new Sound();
const stage = new Stage($('stage'));

// ---- the paper: the system's choice, until the visitor makes their own

const root = document.documentElement;
function setTheme(name) {
  root.dataset.theme = name;
  stage.paper(name);
  $('theme').setAttribute('aria-label', name === 'dark' ? 'Light paper' : 'Dark paper');
}
setTheme(root.dataset.theme);
$('theme').onclick = () => {
  setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  $('theme').blur(); // so that Space goes back to muting
  try { localStorage.theme = root.dataset.theme; } catch { /* kept for this visit only */ }
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  let chosen;
  try { chosen = localStorage.theme; } catch { /* nothing kept */ }
  if (!chosen) setTheme(e.matches ? 'dark' : 'light');
});

let before = performance.now() / 1000; // the last frame
let quietUntil = 0; // no words until then

// ---- before the music
//
// A browser lets nothing sound until the visitor has pressed or clicked something. So
// the band waits for them, and then counts itself in. Where sound is allowed from the
// start (some people's settings), it does not wait.

const TOP = band.begin(); // the beat the introduction starts on
let started = false;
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
  before = clock();
  quietUntil = performance.now() + INTRO * SPB * 1000;
  root.dataset.playing = '';
  stage.seats = true;
}
sound.ctx.onstatechange = () => { showVolume(); start(); };
const wake = () => { if (!sound.running) sound.ctx.resume().catch(() => {}); };
addEventListener('keydown', (e) => {
  if (!e.metaKey && !e.ctrlKey && !e.altKey && !['Shift', 'Tab', 'Escape', 'CapsLock'].includes(e.key)) wake();
});
addEventListener('click', (e) => { if (!e.target.closest('#theme')) wake(); });

// ---- the band plays

let seen = []; // what the stage has yet to show: { e, at }
function pump() {
  if (!started) return;
  const now = beatNow();
  const until = now + AHEAD / SPB;
  band.advance(now, until);
  for (const tag of band.takeCuts()) {
    sound.cut(tag);
    if (tag === 'solo' || tag === 'reply') stage.hush(clock());
    seen = seen.filter((s) => s.e.tag !== tag);
    for (const [step, s] of shown) if (s.tag === tag) shown.delete(step);
    showKeys();
  }
  for (const e of band.take(now, until)) {
    const at = Math.max(clock(), origin + e.beat * SPB + (Math.random() - 0.5) * 0.012);
    sound.play(e, at, e.dur * SPB);
    seen.push({ e, at });
  }
  for (const n of band.takeNews()) say(n);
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
  if (oneAtATime()) held.clear();
  else release(by);
  const midi = band.userOn(beatNow(), step, odd, by);
  held.set(by, { step, midi });
  pump(); // the band hears it now, not at the next tick
  voice(step, midi, by, odd);
  showKeys();
  $('hint').classList.add('gone');
}
function release(by) {
  const n = held.get(by);
  if (!n) return;
  held.delete(by);
  band.userOff(beatNow(), by);
  hush(by, n.midi);
  showKeys();
}
const releaseAll = () => [...held.keys()].forEach(release);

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
function sit(inst) {
  if (!started || inst === band.mine) return;
  releaseAll();
  band.sit(inst);
  stage.mine = inst;
  shown.clear();
  showKeys();
  shownChord = '';
  $('keys').classList.toggle('kit', inst === 'drums');
  $('shift').textContent = inst === 'drums' ? 'Hit it harder' : 'Play a little off';
}
addEventListener('keydown', (e) => {
  const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1];
  if (n && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) sit(SEATS[n - 1]);
});
$('stage').addEventListener('pointerdown', (e) => { const i = stage.at(e.clientX, e.clientY); if (i) sit(i); });
$('stage').addEventListener('pointermove', (e) => { $('stage').style.cursor = !started || stage.at(e.clientX, e.clientY) ? 'pointer' : ''; });

const keys = Array.from({ length: KEY_STEPS }, (_, step) => {
  const k = document.createElement('div');
  k.className = 'key';
  k.dataset.step = step;
  k.style.setProperty('--rise', step / (KEY_STEPS - 1));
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
const under = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.key');
const fingers = new Map(); // each pointer -> the key it is on
const name = (e) => `pointer ${e.pointerId}`;
$('keys').addEventListener('pointerdown', (e) => {
  const k = under(e);
  if (!k) return;
  e.preventDefault();
  $('keys').setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, k);
  press(+k.dataset.step, e.shiftKey, name(e));
});
$('keys').addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  const k = under(e);
  if (k && k !== fingers.get(e.pointerId)) {
    fingers.set(e.pointerId, k);
    press(+k.dataset.step, e.shiftKey, name(e));
  }
});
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
  showVolume();
}
/** The speaker: one to three waves for the volume, a cross when nothing can be heard. */
function showVolume() {
  const { volume, muted, running } = sound;
  const silent = muted || volume === 0;
  $('speaker').dataset.waves = silent ? 0 : Math.ceil(volume * 3);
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
  if (e.code !== 'Space' || e.repeat || e.target === $('mute') || e.target === $('speaker') || e.target === $('theme')) return;
  e.preventDefault();
  toggleMute();
});
showVolume();

// The Shift and Space keycaps sink with the real ones.
const cap = (e, on) => document.querySelector(`footer kbd[data-code="${e.key === 'Shift' ? 'Shift' : e.code}"]`)?.classList.toggle('down', on);
addEventListener('keydown', (e) => cap(e, true));
addEventListener('keyup', (e) => cap(e, false));
addEventListener('blur', () => document.querySelectorAll('footer kbd').forEach((k) => k.classList.remove('down')));

// ---- words

const said = new Set();
function say(what) {
  const now = performance.now();
  if (said.has(what) || now < quietUntil) return;
  said.add(what);
  quietUntil = now + 14000;
  $('say').textContent = WORDS[what];
  $('say').classList.add('on');
  setTimeout(() => $('say').classList.remove('on'), 8000);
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
    }
  }
  seen = later;
  showKeys();
  const beat = beatNow();
  const count = started ? Math.floor(beat - TOP) + 1 : 0;
  $('count').textContent = count >= 1 && count <= 4 ? count : '';
  root.toggleAttribute('data-counting', started && count <= 4);
  stage.frame(now, dt, band.leader(beat));
  const ch = band.chordAt(beat);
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
window.justJazz = { band, sound, stage, beatNow, sit };
