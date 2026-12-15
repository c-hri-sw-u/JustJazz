// The window that explains the band: its small pictures, and a map of the tune that
// follows the music while the window is open.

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

/** Draw the map of another tune. */
export function chart(next) {
  tune = next;
  $('map').style.setProperty('--bars', tune.rows[0].bars);
  $('map').innerHTML = tune.rows.map((r) => `<span class="part">${r.letter}</span>${'<i></i>'.repeat(r.bars)}`).join('');
  cells = [...$('map').querySelectorAll('i')];
  $('tune').textContent = tune.title;
  $('about').textContent = tune.about;
}

const spell = (symbol) => symbol.replace(/^([A-G])b/, '$1♭').replace('b9', '♭9').replace('b5', '♭5');

/** Light the bar that is playing. Before the music there is none, and none when a tune ends. */
export function follow(beat, chord, waiting = 'Start the band and watch it move.') {
  if (!$('how').open) return;
  const bar = beat === null ? -1 : Math.floor((((beat % tune.beats) + tune.beats) % tune.beats) / 4);
  cells.forEach((c, i) => c.classList.toggle('on', i === bar));
  const text = bar < 0 ? waiting : `Now: bar ${bar + 1}, ${spell(chord.symbol)}`;
  if ($('where').textContent !== text) $('where').textContent = text;
}

/** Who chooses the answers is told as it is. */
export function open(withModel) {
  $('chooser').textContent = withModel
    ? 'A small AI model reads a short description of your line and picks one that fits. When it is slow, simple rules pick instead. It never writes the notes.'
    : 'A few simple rules pick one that fits, with some chance in it.';
  $('how').showModal();
  $('how').focus(); // the window, not its close button
  $('how').scrollTop = 0;
}
$('how').addEventListener('click', (e) => { if (e.target === $('how')) $('how').close(); }); // beside the window
$('close').onclick = () => $('how').close();
