// A small card for every kind of tune, in the manual: grey until the visitor has heard one,
// and picked to hear only those. It only shows; what has been heard and picked is in main.js.

import { SONGS } from './tune.js';

const $ = (id) => document.getElementById(id);
const DRAWINGS = {
  // a radio, a rain cloud, a candle, the sun over the sea, the moon, a platform boot, a spinning top
  rhythm: '<path class="bass" d="M7.500 42.500q-.6-11 .2-20.500Q9.500 6 24 5.500 38.500 6 40.300 22q.8 10 .2 20.500-16.500 1-33 0z"/><path class="skin" d="M24 11q9 .4 9.300 9-.5 8.500-9.300 9-9-.5-9.300-9 .4-8.600 9.300-9z"/><path class="line" d="M19.500 12.500q-.5 7.500 0 15M24 11v18M28.500 12.500q.5 7.500 0 15"/><path class="horn" d="M19.500 33.500h9.200v4.300h-9.200z"/><path class="line" d="M13.500 35.700v.1M34.500 35.700v.1" style="stroke-width: 4"/>',
  blues: '<path class="piano" d="M13 29.500q-8.500-.5-8-8 .8-6 7.300-6.400Q14.500 7 22.500 6.700q8 .2 10 7.300 9.600-.5 10.300 7.300.2 7.700-8.300 8.200-11 .6-21.500 0z"/><path class="line" d="M14.500 34.500l-2 5M22.500 34.500l-3.200 8.500M30 34.500l-2 5M37 34l-2.500 7"/>',
  ballad: '<path class="line" d="M38 35.500q6-.5 5.500 3.500-.8 3.500-6 2.500"/><path class="skin" d="M18.800 18.500q5-1 10.300 0 .5 10 0 20H18.800q-.5-10 0-20z"/><path class="line" d="M24 18.500v-3.500M25.300 18.700q.2 4-.1 7.500"/><path class="horn" d="M24 3q6 6.500 4.600 10.200Q27 16 24 16t-4.600-2.800Q18.500 9.500 24 3z"/><path class="drums" d="M8 36.500q16 2.500 32 0-1 7.500-8 8-8 .5-16 0-7-.6-8-8z"/>',
  bossa: '<path class="line" d="M24 3v3.500M9 9l2.600 2.600M39 9l-2.600 2.600M3.500 22.500h3.600M41 22.500h3.600"/><path class="horn" d="M24 11q11.300.4 11.800 12-.5 11-11.800 11.500-11.300-.5-11.800-11.500.5-11.600 11.800-12z"/><path class="piano" d="M3.500 30q5-5.500 10.200-.3 5 4 10.300 0 5.200-5 10.300 0 5 4 10.200-.5.500 7 0 13.500-20.500 1.500-41 0-.5-6.500 0-12.700z"/><path class="line" d="M10 37.500q4-3 8 0t8 0 8 0 4-1"/>',
  modal: '<path class="horn" d="M27 5.500Q11 8 10.500 24q.8 16 16.500 18.300 9.500.4 14-7.800-13.500 2.300-18-8.500-2.800-11 4-20.500z"/><path class="skin" d="M36 9.500q.8 3.600 4.500 4.500-3.700 1-4.500 4.700-.9-3.700-4.600-4.700 3.700-.9 4.600-4.500z"/><path class="line" d="M40.500 25.500v.1M30.500 24v.1"/>',
  funk: '<path class="drums" d="M13.500 5q7.500-1.300 15.500 0-1.300 9-.8 17 1.500 4.600 8 6.800 6 2 6 7.200-15 1-30 0 2.400-15 1.300-31z"/><path class="horn" d="M12.200 36q15 1 30 0 .4 3.500 0 7-8 .7-15.700 0-.3-2.500-2.300-2.800-2 .3-2.400 2.800-4.800.6-9.600 0-.4-3.500 0-7z"/><path class="skin" d="M21 11.500l1.500 3.300 3.500.5-2.600 2.400.6 3.600-3-1.900-3.200 1.800.8-3.600-2.500-2.500 3.500-.4z"/>',
  waltz: '<path class="line" d="M24 3.500v10M20.500 4q3.500-1 7 0M3.500 28q.5 6 5 9.500M44.500 28q-.5 6-5 9.500"/><path class="bass" d="M7.500 18q2-5 16.500-5.200Q38.500 13 40.500 18 39 29 24 45 9 29 7.500 18z"/><path class="piano" d="M9 23.500q15 5 30 0-1.500 4-4.800 8.700-10.200 3-20.400 0Q10.500 27.500 9 23.500z"/>',
};
const ids = Object.keys(SONGS);
let pressed = new Set();

$('kinds').innerHTML = ids.map((id) => `<button data-kind="${id}" aria-pressed="false"><svg viewBox="0 0 48 48" aria-hidden="true">${DRAWINGS[id]}</svg><span>${SONGS[id].name}</span><i class="unseen"></i></button>`).join('');

/** `pick` is told which kinds are picked, whenever that changes: none of them means all. */
export function onPick(pick) {
  $('kinds').onclick = (e) => {
    const id = e.target.closest('button')?.dataset.kind;
    if (!id) return;
    pressed.has(id) ? pressed.delete(id) : pressed.add(id);
    pick(pressed.size === ids.length ? [] : ids.filter((x) => pressed.has(x)));
  };
  $('all').onclick = () => { $('kinds').firstChild.focus(); pick([]); }; // this button goes away
}

/** Show them: the kinds `heard`, those `picked`, and whether another kind is `playing` still. */
export function show({ heard, picked, playing }) {
  pressed = new Set(picked);
  for (const card of $('kinds').children) {
    const { kind } = card.dataset;
    card.setAttribute('aria-pressed', pressed.has(kind));
    card.classList.toggle('heard', heard.has(kind));
    card.lastChild.textContent = heard.has(kind) ? ', heard' : ', not heard yet';
  }
  const names = picked.map((id) => SONGS[id].name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  $('only').textContent = !picked.length ? 'Now they play all of them, in no fixed order.'
    : `From now on, only ${list}.${playing && !pressed.has(playing) ? ` First they bring this ${SONGS[playing].name} to an end.` : ''}`;
  $('all').hidden = !picked.length;
}
