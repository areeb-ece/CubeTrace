// What a saved picture is made of, as numbers: where each view and each frame of the
// strip goes, and which moments of an algorithm a GIF shows. Pure: no DOM, so tests/picture.test.js runs it.

/** Pictures are laid out at this many units wide, then scaled to the size chosen. */
export const LAYOUT_WIDTH = 1000;
export const PAD = 56, GAP = 24;
/** The tallest a view may be drawn, as a share of the picture's width (one view alone). */
const MAX_HEIGHT = 0.56;
/** A row of the strip, and the space above and under the rows. */
export const ROW = 210;
const BAND = 20;
/** More moves than this don't fit one picture: a canvas can only be so tall. */
export const MOST_MOVES = 200;

/** Width over height of each view's picture (the cube is wider with its hidden faces out). */
export const SHAPES = { cube: 1.25, "cube-out": 1.3, net: 1.3, ll: 1 };
export const shapeOf = (id, out = false) => SHAPES[id === "cube" && out ? "cube-out" : id] ?? 1;

/** Picture widths in pixels, by size: a still, and a GIF (which keeps the file small). */
export const WIDTHS = { png: { s: 960, m: 1440, l: 2160 }, gif: { s: 480, m: 720, l: 960 } };

/** How a case's n moves are wrapped: two rows up to 16, three up to 24, then eight to a row. */
export function stripRows(n) {
  const cols = n < 5 ? n : n > 24 ? 8 : Math.ceil(n / (n > 16 ? 3 : 2));
  return { cols, rows: n ? Math.ceil(n / cols) : 0 };
}

/**
 * The title, the views side by side, all the same height, and the strip wrapped under them.
 * views: [{ id, shape }] (width over height) in the order to draw. titleH: the title's height
 * in layout units (0 for none). moves: how many frames the strip has (0 for no strip).
 * → { width, height, title, cells, band, frames }, every rectangle { x, y, w, h } in units.
 */
export function layoutPicture({ views, width = LAYOUT_WIDTH, titleH = 0, moves = 0 }) {
  const inner = width - 2 * PAD, n = views.length;
  const title = titleH > 0 ? { x: PAD, y: PAD * 0.75, w: inner, h: titleH } : null;
  const top = PAD * 0.75 + (titleH > 0 ? titleH + GAP : 0);
  const shapes = views.reduce((s, v) => s + v.shape, 0);
  const h = n ? Math.min((inner - GAP * (n - 1)) / shapes, width * MAX_HEIGHT) : 0;
  const rowW = views.reduce((s, v) => s + v.shape * h, 0) + GAP * Math.max(0, n - 1);
  let x = PAD + (inner - rowW) / 2;
  const cells = views.map((v) => { const c = { id: v.id, x, y: top, w: v.shape * h, h }; x += c.w + GAP; return c; });
  const bottom = top + h + (n ? PAD * 0.75 : 0), { cols, rows } = stripRows(moves);
  const band = rows ? { x: 0, y: bottom, w: width, h: rows * ROW + 2 * BAND } : null, fw = inner / Math.max(4, cols);
  const frames = Array.from({ length: moves }, (_, i) => ({ x: PAD + (i % cols) * fw, y: bottom + BAND + Math.floor(i / cols) * ROW, w: fw, h: ROW }));
  return { width, height: Math.ceil(bottom + (band?.h || 0)), title, cells, band, frames };
}

/** Pixel size of a picture laid out at `layout` wide, drawn `width` wide: even numbers, as GIF and most players like. */
export function pixelSize(layout, width) {
  const even = (v) => Math.max(2, Math.round(v / 2) * 2);
  return { width: even(width), height: even((layout.height * width) / layout.width) };
}

const smooth = (u) => u * u * (3 - 2 * u);
export const HOLD = 90, PAUSE = 12, STEP = 5; // hundredths of a second: at each end, between moves, mid-turn

/**
 * The frames of a GIF of an algorithm of n moves: [{ index, t, delay }], meaning the cube
 * after `index` moves with moves[index] turned t of the way (0 for at rest). A few frames
 * a turn (fewer when the algorithm is long, to keep the file small), a short pause after
 * each move and a longer hold at the start and the end.
 */
export function gifPlan(n) {
  const per = n <= 8 ? 7 : n <= 16 ? 5 : n <= 30 ? 4 : 3;
  const frames = [{ index: 0, t: 0, delay: n ? HOLD : HOLD * 2 }];
  for (let i = 0; i < n; i++) {
    for (let k = 1; k < per; k++) frames.push({ index: i, t: smooth(k / per), delay: STEP });
    frames.push({ index: i + 1, t: 0, delay: i === n - 1 ? HOLD * 2 : PAUSE });
  }
  return frames;
}
