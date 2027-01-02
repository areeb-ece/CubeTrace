# Cube Trace

Rubik's cube algorithms, one piece at a time: watch where it goes, say where it will go, then do it on your own cube.

## Table of Contents

- [About](#about)
- [Screenshots](#screenshots)
- [Features](#features)
- [Technologies](#technologies)
- [Setup](#setup)
- [Usage](#usage)
- [Architecture](#architecture)
- [Project Status](#project-status)
- [Credits](#credits)
- [Author](#author)
- [License](#license)

## About

Cube Trace teaches the beginner method and CFOP by tracking pieces, not stickers. Each case follows one piece through its algorithm: a line shows where the piece has been, one picture for every move shows the whole journey, and a sentence says what each move did. Then the cube asks you where the piece will go. It runs entirely in the browser: nothing is sent anywhere.

Live at <https://areeb-ece.github.io/CubeTrace/>.

## Screenshots

![A case called Edge goes right, three moves in. The cube outlines the green-orange edge and draws the path of its last move, the flat net is beside it, and a strip below has one small cube for every move, joined by the edge's path](./docs/images/screenshot.webp)

## Features

- **Every case is a road of four:** Watch it, answer With a hint, answer From memory, then do it On your cube. Any of them can be opened at any time.
- **Questions that explain themselves:** you point at the place a piece will go to. A wrong answer says which move would have taken it there, and can be tried again.
- **Find your case** by step, or by what you see on your own cube for F2L, OLL and PLL. All 41 F2L, 57 OLL and 21 PLL cases are there, with the whole beginner method.
- **Your own moves:** type any moves, drag the cube's layers, scramble, and choose which pieces are shown in colour.
- **The cube with its flat net or the last layer from above**, and the two can be swapped. "Whole change" draws everything an algorithm does to the last layer as arrows.
- **Save a picture:** the whole case with a small cube for every move, one position, or a GIF, in light, dark or with a see-through background.
- **A cut mark on every sticker**, so colour is never the only cue, or letters in their place.
- Works with the keyboard alone, on a phone, in light and dark, and with reduced motion.

## Technologies

- Vanilla ES modules, HTML and CSS: no build step, no framework, no runtime dependencies (`package.json` lists none).
- Canvas 2D for every drawing, including the 3D cube (projected polygons, painted back to front).
- A hand-written GIF writer in `js/lib/gif.js`.
- Font: Zen Maru Gothic (500 and 700, Latin), served from `assets/fonts/`.
- Tests: Node's built-in test runner, Node 22 in CI. The browser check uses Playwright 1.56.1 with Chromium, installed with `--no-save` so it never enters `package.json`.

## Setup

Prerequisite: Node.js (CI uses 22). There is nothing to install to run the site or the unit tests.

```bash
npm run serve        # serves the site at http://localhost:8080/CubeTrace/
npm test             # unit tests (node --test "tests/*.test.js")
```

The browser check needs Playwright and a Chromium:

```bash
npm i --no-save playwright@1.56.1
npx playwright install chromium
npm run test:browser
```

One part of it can be run by name, for example `npm run test:browser -- questions`.

<!-- TODO: say which Node version is the minimum; only CI's 22 is pinned. -->

## Usage

1. Press **Find your case**, choose a step, and press the picture that matches your cube.
2. Press **Next** for each move (or the right arrow key), or play a whole chunk with Space. Any small cube in the strip takes you to that move.
3. Go on to **With a hint**, **From memory** and **On your cube**.
4. In **Your own moves**, type moves such as `R U R' U'`. Faces are `U D L R F B`, `'` turns back, `2` turns twice, and `(R U R' U')3` repeats.

Help, in the header, explains every mark, the notation and the keys.

## Architecture

```
index.html             the page and its strict Content Security Policy
css/tokens.css         every colour, size and duration, each written once, for light and dark
css/style.css          the styles, written with those tokens only
js/lib/                THE ENGINE: pure (no DOM), runs in Node, imports only from js/lib/
  cube.js, moves.js, notation.js, trace.js, algebra.js, structure.js, scene.js, gif.js ...
  run.js               one algorithm ready to show: every position, each piece's home, its chunks
  say.js, look.js      the sentences; which cases fit what you see
  content/             the lessons: the beginner method, F2L, OLL and PLL
js/app.js              the page's one state, what can be done to it, and render()
js/moment.js           which marks this moment calls for
js/caption.js          which sentence it calls for
js/views/              cube.js, net.js, top.js, strip.js, twists.js: paint functions that only draw
js/stage.js ...        the parts of the page: stage, strip, moves box, Find your case, sheets, Help
js/export/             Save a picture: the sheet and the renderer
assets/                icon and fonts
tests/                 *.test.js (node --test), serve.js, browser-check.js
```

Every outline, line and name belongs to a piece and moves with it. What is drawn follows from the state alone, and the same paint functions draw the page, the small pictures and every saved file, so they can't disagree. `PRODUCT.md` has the design rules.

### How the content is verified

Content is data and is tested: an algorithm that fails its checks does not ship. Each algorithm must parse and round-trip, touch only what its step may touch, and reach its step's goal from its own case. Coverage is computed:

- OLL: 57 of the 58 orientation classes (modulo `U`), each exactly once.
- PLL: 21 of the 22 permutation classes, each exactly once.
- F2L: 41 cases plus solved, which is all 42 classes of one pair.

## Project Status

Complete.

## Credits

- Zen Maru Gothic, by the Zen Maru Gothic Project Authors, under the SIL Open Font License (`assets/fonts/OFL-zen-maru-gothic.txt`).
- `js/lib/gif.js` is copied from [areeb-ece/LaplaceAnalyser](https://github.com/areeb-ece/LaplaceAnalyser) and kept in step with it.

## Author

areeb: [areeb-ece.github.io](https://areeb-ece.github.io/) and [github.com/areeb-ece](https://github.com/areeb-ece).

## License

MIT, see [LICENSE](./LICENSE).
