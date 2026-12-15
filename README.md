# Just Jazz (prototype)

A band plays, and you step in whenever you like: it listens, makes room and answers. This prototype tests one thing: when you stop and the band picks it up, do you want to play another line?

The idea it started from is in [docs/initial-idea.md](docs/initial-idea.md).

```bash
npm start   # then open http://127.0.0.1:5190
npm test
```

There is nothing to install beyond Node and Python 3, which serves the page.

## How to play

- Press any letter key, or click, tap or slide along the keys on the page. Right is higher, and so is up. On each key the large name is the note, which shifts with the chord; the keycap is the computer key that plays it: the middle row for the lower notes, the top row for the higher.
- The band waits for you: press any key, or click, and it counts four and comes in, one player after another. A browser allows no sound before that.
- Hold Shift to play a note a little off on purpose. Keep holding it and the piano changes the chord to fit. At the drums, Shift hits harder.
- The keys go down for the band too, in the colour of whoever plays: its answers and solos, and everything on the instrument you sit at.
- Click an instrument, or press 1 to 4, to sit at it: trumpet, bass, piano, drums.
- The moon at the top right turns the paper dark, and the sun turns it light. Until you choose, it follows your system.
- Space mutes the sound and brings it back; the up and down arrows change the volume. The speaker at the top right shows both, and has a slider when you point at it.
- Stop, and the band answers. Stay quiet, and it plays by itself, with a solo for everyone.

Leading and backing are roles, not instruments, and how you play says which you want:

| You sit at | You lead when you | You back the others when you |
|---|---|---|
| Trumpet | play anything | (never) |
| Piano | play single notes | play chords |
| Bass | play freely | play one steady note to each beat |
| Drums | play a burst | keep time |

## Where things are

| File | What it does |
|---|---|
| `src/music.js` | Harmony: which notes fit, and which chord an odd note should get |
| `src/tune.js` | The tune: its chord changes, tempo and swing |
| `src/band.js` | How the band listens and answers. `choose()` picks the kind of answer; a small model could take it over later |
| `src/audio.js` | Sound: trumpet, piano and bass are samples, drums are synthetic |
| `src/stage.js` | The four instruments, how they move, and which one a click lands on |
| `src/crayon.js` | The crayon they are drawn with, after the pictures in `docs/style-ref` |
| `src/main.js` | The clock and the keyboard, and what connects the rest |

Three numbers at the top of `src/band.js` shape most of the feel, all in beats: how much quiet ends a phrase (`PHRASE_GAP`), how long before the band plays by itself (`IDLE_BEATS`), and how long an odd note is held before it gets a new chord (`HELD_ODD`).

The samples (FluidR3) load from `gleitz.github.io/midi-js-soundfonts` when the page opens. Without a network, a synthetic tone stands in.

## Not built yet

Humming, any model, and more than one tune.
