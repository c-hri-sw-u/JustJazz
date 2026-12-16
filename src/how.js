// The window that explains it all, in five pages: its small pictures, and a map of the
// tune that follows the music while the window is open.

import { paint } from './guide.js';
import { noteAt, noteName, isChordTone } from './music.js';

const $ = (id) => document.getElementById(id);
let tune; // the one whose map is drawn
let cells = [];

// Each picture: what you play on the left, what the band does on the right, as heights.
const PICTURES = [
  { name: 'Echo it', you: [2, 3, 4, 6], band: [2, 3, 4, 5], say: 'Your line again, with a new ending.' },
  { name: 'Turn it around', you: [3, 4, 5, 7], band: [3, 2, 1, -1], say: 'You went up, so it comes down.' },
  { name: 'Finish it', you: [2, 4, 5], band: [4, 3, 2, 1], say: 'You stopped in mid-air, so it lands.' },
  { name: 'Leave you room', you: [4, 6, 5], bass: 4, say: 'All but the bass drop out. Your turn.' },
];

function picture({ you, band = [], bass = 0 }) {
  const note = (x, step, who) => `<rect x="${x}" y="${42 - step * 5}" width="12" height="8" rx="4" ry="3.6" transform="rotate(${step % 2 ? -4 : 3} ${x + 6} ${46 - step * 5})" style="fill: var(--${who}-note)"/>`;
  return `<svg viewBox="0 0 160 64" aria-hidden="true">
    ${you.map((s, i) => note(10 + i * 16, s, 'horn')).join('')}
    <path class="then" d="M80 10q1.5 22 0 46"/>
    ${band.map((s, i) => note(90 + i * 16, s, 'piano')).join('')}
    ${Array.from({ length: bass }, (_, i) => note(90 + i * 16, -1, 'bass')).join('')}
  </svg>`;
}

$('answers').innerHTML = PICTURES.map((p) => `<figure>${picture(p)}<figcaption><b>${p.name}</b>${p.say}</figcaption></figure>`).join('');

const spell = (symbol) => symbol.replace(/^([A-G])b/, '$1♭').replace('b9', '♭9').replace('b5', '♭5');

/** Draw the map of another tune: a box for each bar, with its chords in it. They go round it so many `times`. */
export function chart(next, times = next.times) {
  tune = next;
  let bar = 0;
  $('map').style.setProperty('--bars', tune.rows[0].bars);
  $('map').style.setProperty('--meter', tune.bar);
  $('map').innerHTML = tune.rows.map((r) => `<span class="part">${r.letter}</span>${Array.from({ length: r.bars }, () => {
    const names = [tune.at(bar * tune.bar), tune.at(bar * tune.bar + 2)].map((c) => spell(c.chord.symbol));
    bar++;
    return `<i>${names[0] === names[1] ? `<span>${names[0]}</span>` : names.map((n) => `<span>${n}</span>`).join('')}</i>`;
  }).join('')}`).join('');
  $('map').classList.toggle('long', tune.rows[0].bars > 4);
  cells = [...$('map').querySelectorAll('i')];
  const some = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  $('row').textContent = tune.rows[0].letter === 'A' ? 'A letter is a part' : 'A number is a line'; // a blues only counts them
  $('beats').textContent = some[tune.bar];
  $('rounds').textContent = times === 2 ? 'twice' : `${some[times]} times`;
  $('tune').textContent = tune.title;
  for (const part of ['about', 'listen', 'join', 'shape']) $(part).textContent = tune[part];
}

// A few of the keys at the bottom of the page, which do what those do.
const FEW = [1, 2, 3, 4, 5, 6, 7, 8];
$('few').innerHTML = FEW.map((s, i) => `<span style="--rise: ${i / 7}"></span>`).join('');

let clock = 0; // seconds, for showing how it goes before the band has started
let shown = '';
/**
 * Follow the music: the bar and the beat on the map, and the keys of the chord. `beat` is
 * null while the band is not on the map, and `waiting` says why; without a reason it has
 * not started, and then this goes round by itself.
 */
export function follow(beat, chord, waiting) {
  if (!$('how').open) return;
  const trial = beat === null && !waiting;
  if (trial) { beat = (clock * tune.bpm) / 60; chord = tune.at(beat).chord; }
  const at = beat === null ? -1 : Math.floor(((beat % tune.beats) + tune.beats) % tune.beats);
  const now = `${tune.title} ${at} ${chord.symbol} ${waiting}`;
  if (now === shown) return;
  shown = now;
  cells.forEach((c, i) => {
    c.classList.toggle('on', i === Math.floor(at / tune.bar));
    c.style.setProperty('--beat', (at % tune.bar) + 1);
  });
  $('playing').textContent = trial ? 'The first tune will be' : 'The band is playing';
  $('where').innerHTML = at < 0 ? waiting
    : `Bar ${Math.floor(at / tune.bar) + 1} of ${cells.length}. Count along: ${Array.from({ length: tune.bar }, (_, i) => i + 1).map((n) => `<b class="${n === (at % tune.bar) + 1 ? 'on' : ''}">${n}</b>`).join(' ')}`;
  [...$('few').children].forEach((key, i) => {
    const midi = noteAt(chord, FEW[i]);
    key.className = isChordTone(chord, midi) ? 'solid' : '';
    key.textContent = noteName(chord, midi);
  });
  $('chord').textContent = spell(chord.symbol);
}

// ---- its pages

const tabs = [...document.querySelectorAll('#tabs [role="tab"]')];
const pageOf = (tab) => $(tab.getAttribute('aria-controls'));
let turned = tabs[0]; // it opens where it was left

function turn(tab, focus = false) {
  turned = tab;
  for (const t of tabs) {
    t.setAttribute('aria-selected', t === tab);
    t.tabIndex = t === tab ? 0 : -1;
    pageOf(t).hidden = t !== tab;
  }
  $('pages').scrollTop = 0;
  if (focus) tab.focus();
}
for (const t of tabs) t.onclick = () => turn(t);
for (const b of document.querySelectorAll('#how .next')) b.onclick = () => turn(tabs[tabs.indexOf(turned) + 1], true);
// The arrows turn the pages. This comes before the listener in main.js that keeps the
// keys from the band while the window is open.
addEventListener('keydown', (e) => {
  const way = { ArrowRight: 1, ArrowLeft: -1 }[e.code];
  if (!$('how').open || !way || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  turn(tabs[(tabs.indexOf(turned) + way + tabs.length) % tabs.length], true);
}, true);
turn(turned);

/** Keep the pictures of the open page moving. */
export function show(seconds, dt) { clock = seconds; if ($('how').open) paint(pageOf(turned), seconds, dt); }

/** Opens where it was left, or at `place`, the id of something in it.
 * Who chooses the answers is told as it is: `data-model` says for which of the two a text is. */
export function open(withModel, place) {
  for (const el of document.querySelectorAll('#how [data-model]')) el.hidden = (el.dataset.model === 'yes') !== withModel;
  $('how').showModal();
  $('how').focus(); // the window, not its close button
  $('pages').scrollTop = 0;
  if (!place) return;
  turn(tabs.find((t) => pageOf(t).contains($(place))));
  $('pages').scrollTop = $(place).getBoundingClientRect().top - $('pages').getBoundingClientRect().top - 14;
}
$('how').addEventListener('click', (e) => { if (e.target === $('how')) $('how').close(); }); // beside the window
$('close').onclick = () => $('how').close();
