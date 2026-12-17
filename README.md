# JustJazz

**Play along with a live jazz band in your browser.** A trumpet, a double bass, a piano and drums are playing, and one of the instruments is yours. Step in whenever you like, with your keyboard or by touch: the band listens, makes room and answers. It is free, there is nothing to install, and you don’t need to know any music.

**[Join the show: gochris.work/JustJazz](https://gochris.work/JustJazz/)**

[![A trumpet on a stool, a double bass, a piano and a drum kit, drawn in crayon](assets/share.png)](https://gochris.work/JustJazz/)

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
- The book at the top left has five pages: a welcome, the keys, what is on the screen, how the band answers, and a little jazz, with a map of the tune that follows the music. The left and right arrows turn them.
- The button at the top right changes the paper: light, dark, or auto, which follows your system. The browser remembers that, and the volume. It does not remember muting, so there is always a band when you come back.
- Space mutes the sound and brings it back; the up and down arrows change the volume. The speaker at the top right shows both, and has a slider when you point at it.
- The band plays a set: seven kinds of tune, shuffled: swing, a blues, a ballad, a bossa nova, a modal tune, funk and a jazz waltz, each time in another key, at another speed, and with another way in and out. The name at the top left says which it is; the line under it has a piece for the introduction, one for each time round the chords, and one for the ending. Then the room claps, and the next one starts. Add `?tune=blues` (or `rhythm`, `ballad`, `bossa`, `modal`, `funk`, `waltz`) to the address to begin with that one, or `?only=funk` to hear nothing else; `?only=funk,blues` keeps to those two. The cards on the manual's Jazz page do the same, and write it into the address. Each kind has three sets of chords, so when it comes round again the key and the chords are different.
- Press Enter, or click *Applaud* at the bottom left, to applaud, and the whole room claps with you. The band hears it and plays up. It takes it as praise for the line just heard: whoever played that goes on with it, it gets a heart on the strip, and it comes back later in the tune, a little different each time. Clap right after a line of your own, and the band keeps that.
- Every tune has a melody of its own, made up on the spot. The band plays it at the start and again at the end, with the solos in between. Play a few notes while the band is coming in, and it makes the melody out of yours. A note or two over the melody, or a quick turn at the end of a phrase, is an ornament: the band plays on, and a note at the end of a phrase turns the beginning of the next one towards it, this once. Go on for longer, and the floor is yours. Later is not too late: what you play goes into the rest of the melody if the band is still at it, into the solos, where it is taken further, and into the melody at the end.
- The cup at the top right is for music in the background, to work or eat by: nobody claps between the tunes, but the piano leads from one into the next, which is never far off in key or speed; the drums are soft and never solo, there is hardly a cymbal crash, and from the next one on each tune goes round the chords twice as often. The keys on the page are put away; play a note with the keyboard, or click an instrument, and it is over: you are on stage again. The browser remembers it, and `?background` in the address turns it on.
- The tree at the top right turns Christmas on and off. Every visit begins without it. It snows outside, the trees are Christmas trees, a garland of pine hangs behind the band, every tune begins and ends with an old carol, on chords of its own, and the solos take pieces of carols further. What you play is in the carol once when it comes back at the end. They are all in the public domain.
- The line written at the top counts the evening: how long the band has played, how many tunes, and how many have stopped at the window to listen, the cat included.
- Stop, and the band answers. Stay quiet, and it plays by itself, with a solo for everyone.

Leading and backing are roles, not instruments, and how you play says which you want:

| You sit at | You lead when you | You back the others when you |
|---|---|---|
| Trumpet | play anything | (never) |
| Piano | play single notes | play chords |
| Bass | play fast, for a while | play anything else, or hold a key |
| Drums | play fast, for a while | play anything else, or hold a key |

The bass and the drums are hard to play alone, so there a key held down goes on by itself, in time. The bass walks from that note and stays near it; each drum has its own place in the bar, and a few held together make a beat. A tap is still one note. The band keeps playing underneath, quietly, even when you solo, and a bass note on a strong beat lands on the chord.

## Where things are

| File | What it does |
|---|---|
| `src/music.js` | Harmony: which notes fit, and which chord an odd note should get |
| `src/tune.js` | The tunes: their chords, speed, feel and ending, and the order they come in. In those with `jump`, the swing tune and the blues, the players answer each other all the time |
| `src/theme.js` | The melody of a tune: made from one small idea, which may be the visitor's |
| `src/solo.js` | What a soloist plays: an idea, what becomes of it, and how a turn climbs |
| `src/carols.js` | Christmas: twelve old carols as notes and chords, and which kinds of tune they suit |
| `src/band.js` | How the band listens and answers. It never waits for anybody |
| `src/moves.js` | The fourteen ways to answer and the parts to play alone, each with words for a model and a weight for the rules |
| `src/slip.js` | What a decision model is told: the phrase, the music, the exchange so far, the visitor's habits |
| `src/decider.js` | Asks the model, and gives up quietly |
| `serve.py` | Serves the page, and passes questions on with the key |
| `tools/compare.js` | Puts the same situations to several models |
| `src/audio.js` | Sound: trumpet, piano and bass are samples, drums are synthetic |
| `src/crowd.js` | The room, cheering and clapping, and a cat: recordings in `assets`, in turn |
| `src/stage.js` | The four instruments, how they move, and which one a click lands on |
| `src/window.js` | The window at the right, and who walks by outside. The better the band plays, the more of them stop to listen |
| `src/light.js` | The light in the room: on whoever has the floor, the lamps of the background, the garland of Christmas |
| `src/crayon.js` | The crayon they are drawn with, after the pictures in `docs/style-ref` |
| `src/angel.js` | The angel at the start of that line, who is the decision model: at rest, or thinking |
| `tools/icon.html` | Draws the page’s icon, with the same crayon as the band |
| `worker/` | The same as `serve.py` does for the model, for the page on the web, with limits |
| `src/how.js`, `src/guide.js` | The book that explains it all, and its pictures, drawn by the same code as the page |
| `src/cards.js` | The cards in it: which kinds of tune you have heard, and which to play |
| `src/captions.js` | The words under the name of the tune: what the band makes of your notes, and what musicians call it |
| `src/fingers.js` | Which key a finger means, when it lands beside one. On a narrow page the keys are in two rows, the higher notes above |
| `src/talk.js` | The line under the band: what the visitor played, and what the band made of it |
| `src/main.js` | The clock and the keyboard, and what connects the rest |

Three numbers at the top of `src/band.js` shape most of the feel, all in beats: how much quiet ends a phrase (`PHRASE_GAP`), how long before the band plays by itself (`IDLE_BEATS`), and how long an odd note is held before it gets a new chord (`HELD_ODD`).

The samples (FluidR3) load from `gleitz.github.io/midi-js-soundfonts` when the page opens. Without a network, a synthetic tone stands in.

The two crowd recordings in `assets` are by freesound_community on Pixabay, and the two of a cat by dragon-studio and sound_garage there; all are free to use under the [Pixabay Content License](https://pixabay.com/service/license-summary/). That licence goes with the recordings; they are here as part of this page, not to be passed on by themselves.

## The decision model

Optional: without it, rules choose. With it, a small model chooses how to answer each phrase and who solos next. It picks from a list and writes no notes, so it cannot play a wrong one.

1. Copy `.env.example` to `.env.local` and put an [OpenRouter](https://openrouter.ai) key in it. Git ignores the file, and the server never hands it out.
2. `npm start`, and reload the page. Add `?rules` to the address to play without the model.
3. `npm run compare` shows how fast several models are from here, and what they choose.

It hears nothing. It reads a few lines of plain words: what your phrase was like, where the music is, how you took the last answers, and what you clapped for. So it gets to know what you enjoy, across tunes, until the page is closed.

It is asked a quarter of a beat after the visitor's last note, while the band is still waiting to see whether they go on. Who plays next is asked only within a minute of the visitor's last note, and nothing is asked while the sound is off: left on in the background, it costs nothing. If no answer is there when the phrase counts as over, the rules choose, so a slow network changes nothing. In the browser's console, `justJazz.decider.log` lists what was asked, what came back and how long it took; `justJazz.band.answers` says who chose each answer.

A thousand questions cost about half a cent.

## On the web

The page is plain files, so GitHub Pages can serve it as it is. The key cannot be in it: a small Cloudflare Worker, in `worker`, keeps the key and asks for the page.

1. `wrangler login`
2. `npm run deploy:worker`. It prints an address that ends in `workers.dev`.
3. `wrangler secret put OPENROUTER_API_KEY -c worker/wrangler.toml`, and paste the key when it asks. Make one at OpenRouter for this alone, with a credit limit.
4. If the page will not be at `gochris.work/JustJazz`, change that address at the top of `index.html`, where search engines and shared links find it.
5. Put the address the worker got into `<meta name="decider">` in `index.html`.
6. Push, and turn on Pages in the repository's settings, for the branch `main` and the folder `/`.

Anybody can find that address, so the worker only passes on questions this band could ask. It answers only the pages listed as `ORIGINS` in `worker/wrangler.toml`, allows each visitor 40 questions a minute, and stops for the day once `DOLLARS_A_DAY` is spent. Whenever it says no, the band goes on by its rules. It keeps no record of visitors: an address is only counted, by Cloudflare, for that minute.

## Not built yet

Humming.

## Join the band

Have an idea, a tune, or a better way to answer a phrase? Please bring it here instead of starting a band of your own: there is one JustJazz, and it gets better when people sit in.

- For something small, open a pull request. For something large, open an issue first, so that nobody works for nothing.
- `npm test` has to pass, and what is new needs a test where one is possible.
- Keep it simple and fun for somebody who has never heard of jazz.

By sending a change you say that it is yours to give, that it may be shared under the licence below, and that Chris may also use it in other ways, commercial ones included.

## Licence

Free to use, change and share, but not for making money: [PolyForm Noncommercial 1.0.0](LICENSE.md). So the source is open to read, though this is not “open source” in the strict sense. For anything commercial, [ask](https://gochris.work/).

Required Notice: Copyright 2026 Chris (https://gochris.work)

The licence is for what was made here. The crowd and cat recordings and the instrument samples are other people’s, under their own terms: see *Where things are*.
