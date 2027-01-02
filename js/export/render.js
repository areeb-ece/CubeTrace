// A saved picture, drawn: the chosen views side by side, each by the paint function that
// draws it on the page, with the case's name and, for a whole case, its strip wrapped
// underneath like a leaflet. Nothing here draws a cube itself.
//
// spec = { views: ["cube", "net", "ll"] (in the order to draw), width (pixels),
//          theme ("current" | "dark" | "light"), transparent, name (or null),
//          strip (the whole case), letter (a GIF: the move in the corner) }
import { palette } from "../palette.js";
import { paintStage } from "../views/cube.js";
import { paintNet } from "../views/net.js";
import { paintTop } from "../views/top.js";
import { frameView, paintHop, paintLineCube, paintLinePiece } from "../views/strip.js";
import { flatMoment, stageMoment } from "../moment.js";
import { alsoCarried } from "../lib/say.js";
import { moveText } from "../lib/moves.js";
import { spine } from "../lib/scene.js";
import { LAYOUT_WIDTH, PAD, layoutPicture, pixelSize, shapeOf } from "../lib/picture.js";

const ZOOM = 1.45;          // the views' lines and marks, next to the page's
const NAME = 56, SMALLEST = 38, LETTER = 84;

// ── the moments a picture can show ──
// The pointer, the names of the marks and a question are always left out: a picture shows
// the cube, and never gives an answer away.
const still = (s) => ({ ...s, hover: null, q: null, opts: { ...s.opts, names: false } });
/** What is on the stage now. */
export const nowState = (s) => still(s);
/** The case before its first move. */
export const startState = (s) => ({ ...still(s), rung: 0, pos: 0, anim: null, meet: false });
/** `index` moves made and the next one turned t of the way, the layer lifted while it turns. */
export function frameState(s, index, t) {
  const turning = t > 0 && index < s.run.n;
  return { ...still(s), rung: 0, meet: false, pos: index, anim: turning ? { i: index, dir: 1, t, rise: Math.min(1, 4 * Math.min(t, 1 - t)) } : null };
}

/** The picture's colours. See-through, the cube keeps a rim, since it can land on anything. */
function colours(spec) {
  const pal = palette(spec.theme === "current" ? undefined : spec.theme);
  return spec.transparent && !pal.rim ? { ...pal, rim: palette("dark").rim } : pal;
}
const font = (pal, size, weight = 700) => `${weight} ${size}px ${pal.font}`;

/** The name's size and lines: one line if it fits, smaller if it must be, then two. */
function nameBlock(ctx, spec, pal) {
  if (!spec.name) return { lines: [], size: 0, height: spec.letter ? LETTER * 0.9 : 0 };
  const room = LAYOUT_WIDTH - 2 * PAD - (spec.letter ? 170 : 0);
  ctx.font = font(pal, NAME);
  const size = Math.max(SMALLEST, Math.min(NAME, (NAME * room) / ctx.measureText(spec.name).width)), lines = [""];
  ctx.font = font(pal, size);
  for (const word of spec.name.split(" ")) {
    const next = (lines.at(-1) + " " + word).trim();
    if (lines.at(-1) && ctx.measureText(next).width > room) lines.push(word); else lines[lines.length - 1] = next;
  }
  return { lines, size, height: Math.max(lines.length * size * 1.2, spec.letter ? LETTER * 0.9 : 0) };
}

/** Where everything goes, and the canvas's size in pixels: the same for every frame of a GIF. out: are the hidden faces out? */
export function planPicture(canvas, spec, s, out = false) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true }), block = nameBlock(ctx, spec, colours(spec));
  const layout = layoutPicture({ views: spec.views.map((id) => ({ id, shape: shapeOf(id, out) })), titleH: block.height, moves: spec.strip ? s.run.n : 0 });
  return { layout, block, out, ...pixelSize(layout, spec.width) };
}

/** s: one of the moments above. look: how the cube is being looked at. */
export function renderFrame(canvas, spec, s, plan, look) {
  const { layout, block } = plan, pal = colours(spec), ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (canvas.width !== plan.width || canvas.height !== plan.height) { canvas.width = plan.width; canvas.height = plan.height; }
  ctx.setTransform(plan.width / layout.width, 0, 0, plan.height / layout.height, 0, 0);
  ctx.clearRect(0, 0, layout.width, layout.height);
  if (!spec.transparent) {
    ctx.fillStyle = pal.stage;
    ctx.fillRect(0, 0, layout.width, layout.height);
    if (layout.band) { ctx.fillStyle = pal.band; ctx.fillRect(0, layout.band.y, layout.width, layout.height - layout.band.y); }
  }
  ctx.fillStyle = pal.ink;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.font = font(pal, block.size);
  block.lines.forEach((text, i) => ctx.fillText(text, PAD, layout.title.y + block.size * (0.92 + i * 1.2)));
  const turning = s.anim ? s.anim.i : s.pos - 1;
  if (spec.letter && turning >= 0) {
    ctx.textAlign = "right";
    ctx.font = font(pal, LETTER);
    ctx.fillText(moveText(s.run.moves[turning]), LAYOUT_WIDTH - PAD, layout.title.y + LETTER * 0.8);
  }

  layout.cells.forEach((c, i) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(c.x, c.y, c.w, c.h);
    ctx.clip();
    ctx.translate(c.x, c.y);
    ctx.scale(ZOOM, ZOOM);
    const g = { ctx, w: c.w / ZOOM, h: c.h / ZOOM, pal };
    if (c.id === "cube") {
      const p = stageMoment(s, g.w, g.h, { out: plan.out ? 1 : 0, look });
      if (spec.strip) { p.turn = null; p.marks.arrow = null; } // the strip says what comes next
      paintStage(g, p);
    } else if (c.id === "net") paintNet(g, flatMoment(s, "net", !i));
    else paintTop(g, flatMoment(s, "top", !i));
    ctx.restore();
  });

  layout.frames.forEach((f, i) => paintFrame({ ctx, pal }, s, f, i + 1));
  return canvas;
}

/** One move of the strip, with its own hop: a thread can't run round a corner. */
function paintFrame(g, s, f, i) {
  const { ctx, pal } = g, { run, follow } = s, move = run.moves[i - 1], x = f.x + f.w / 2, pic = Math.min(f.w * 0.9, 132);
  ctx.fillStyle = pal.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = font(pal, Math.min(40, f.w * 0.42));
  ctx.fillText(moveText(move), x, f.y + 44);
  const view = frameView(x, f.y + 122, pic), at = run.states[i].pos[follow], end = view.p(spine(at));
  paintLineCube(g, view, move);
  for (const c of alsoCarried(run, i, follow)) paintLinePiece(g, view, run.states[i], c.id, s.opts.letters);
  paintLinePiece(g, view, run.states[i], follow, s.opts.letters);
  if (run.states[i - 1].pos[follow] !== at) paintHop(g, view, run.states[i - 1].pos[follow], move, pic / 110);
  ctx.beginPath();
  ctx.arc(end[0], end[1], pic / 26, 0, 7);
  ctx.fillStyle = pal.ink;
  ctx.fill();
}
