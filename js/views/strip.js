// The strip: a line-drawn cube for every move, nothing coloured but the pieces the move
// carried, and the followed piece's thread running through all of them. Every frame holds
// the cube the same way, so a place is at the same height in each and the thread is level
// between frames: it bends only where a move carries the piece. Painters only.
import { POS } from "../lib/rot.js";
import { NORMALS } from "../lib/cube.js";
import { cubies, READ } from "../lib/cubies.js";
import { DEFAULT_CAMERA, projector, silhouette, hop, spine } from "../lib/scene.js";
import { alsoCarried } from "../lib/say.js";
import { BODY, STICKERS } from "../palette.js";
import { path, roundPath, cutMark, letterMark } from "./marks.js";

const CAMERA = { ...DEFAULT_CAMERA, pitch: 0.58, dist: 60, focal: 60 };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const square = (c, u, v, k) => [[-k, -k], [k, -k], [k, k], [-k, k]].map(([a, b]) => add(add(c, u, a), v, b));
export const frameView = (cx, cy, pic) => projector({ camera: CAMERA, unit: pic / 5, cx, cy });

/** A frame's cube in lines, the layers of `move` (or none) tinted. */
export function paintLineCube({ ctx, pal }, view, move) {
  ctx.lineJoin = "round";
  for (const face of "URF") {
    const n = NORMALS[face], [r, u] = READ[face];
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
      const at = add(add(n, r, a), u, b);
      path(ctx, square(add(at, n, 0.5), r, u, 0.5).map(view.p));
      ctx.fillStyle = move?.layers.includes(at[move.axis]) ? pal.tint : pal.paper;
      ctx.fill();
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }
  path(ctx, silhouette(view));
  ctx.strokeStyle = pal.ink2;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
/** One piece of a state on a frame's cube, in colour. */
export function paintLinePiece({ ctx, pal }, view, state, id, letters) {
  const c = cubies(state).find((x) => x.id === id);
  for (const st of c.stickers) {
    const mid = add(c.at, st.n, 0.5), [r, u] = READ[st.face];
    if (!view.sees(mid, st.n)) continue;
    path(ctx, square(mid, st.u, st.v, 0.5).map(view.p));
    ctx.fillStyle = BODY;
    ctx.fill();
    roundPath(ctx, square(mid, st.u, st.v, 0.43).map(view.p), view.unit * 0.1);
    ctx.fillStyle = STICKERS[st.home];
    ctx.fill();
    if (letters) letterMark(ctx, pal, st.home, (a, b) => view.p(add(add(mid, r, a), u, b)), BODY, 0.6);
    else cutMark(ctx, st.home, (a, b) => view.p(add(add(mid, st.u, a), st.v, b)), view.unit, BODY);
  }
}
/** A piece's hop in one frame: the thread's thick part. k scales the lines. */
export function paintHop({ ctx, pal }, view, pos, move, k = 1) {
  path(ctx, hop(pos, move).map(view.p), false);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [colour, w] of [[pal.paper, 6], [pal.ink, 3.4]]) { ctx.strokeStyle = colour; ctx.lineWidth = w * k; ctx.stroke(); }
}

/**
 * The whole strip on a canvas of film.W × film.H. p = { run, film (lib/film.js), piece,
 * drawn (the last frame that may be shown), now (the open frame), ask (the frame being asked
 * about: the thread is left hanging there), knot (show the end as home), letters, left and
 * right (the part of the strip to paint, in its own pixels; default all of it) }.
 */
export function paintStrip(g, p) {
  const { ctx, pal } = g, { run, film: f, piece, drawn } = p;
  if (!f.pic) return;
  const { left = 0, right = f.W } = p, near = (i) => f.x[i] + f.w > left && f.x[i] < right;
  const first = Math.max(0, f.x.findIndex((_, i) => near(i)) - 1), last = Math.min(drawn, (f.x.findLastIndex((_, i) => near(i)) + 1 || drawn) + 1);
  const y0 = f.lab + f.mv, views = f.x.map((x) => frameView(x + f.w / 2, y0 + f.pic / 2 + 1, f.pic)), pos = (i) => run.states[i].pos[piece];
  const at = (i, q) => views[i].p(q).slice(0, 2);

  // brackets join a move to the one that undoes it, under the frames so they never cross a letter
  if (f.tie) {
    const deep = Math.max(0, ...run.ties.map((t) => t.level)) + 1;
    for (const { i, j, level } of run.ties) {
      if (j + 1 > drawn || j + 1 < first || i + 1 > last) continue;
      const open = p.now === i + 1 || p.now === j + 1, a = f.x[i + 1] + f.w / 2 + 5, b = f.x[j + 1] + f.w / 2 - 5, y = y0 + f.pic + 5, d = Math.max(6, (f.tie * 0.9 * (level + 1)) / Math.max(2, deep));
      ctx.beginPath();
      ctx.moveTo(a, y);
      ctx.lineTo(a, y + d - 6);
      ctx.quadraticCurveTo(a, y + d, a + 6, y + d);
      ctx.lineTo(b - 6, y + d);
      ctx.quadraticCurveTo(b, y + d, b, y + d - 6);
      ctx.lineTo(b, y);
      ctx.lineWidth = open ? 2.4 : 1.3;
      ctx.strokeStyle = open ? pal.ink : pal.line;
      ctx.stroke();
    }
  }
  for (let i = first; i <= last; i++) {
    paintLineCube(g, views[i], i ? run.moves[i - 1] : null);
    for (const c of alsoCarried(run, i, piece)) paintLinePiece(g, views[i], run.states[i], c.id, p.letters);
    paintLinePiece(g, views[i], run.states[i], piece, p.letters);
  }

  const line = [at(first, spine(pos(first)))];
  for (let i = first + 1; i <= last; i++) for (const q of hop(pos(i - 1), run.moves[i - 1])) line.push(at(i, q));
  path(ctx, line, false);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [colour, w] of [[pal.paper, 4.5], [pal.ink, 1.7]]) { ctx.strokeStyle = colour; ctx.lineWidth = w; ctx.stroke(); }
  for (let i = first + 1; i <= last; i++) if (run.moves[i - 1].layers.includes(POS[pos(i - 1)][run.moves[i - 1].axis])) paintHop(g, views[i], pos(i - 1), run.moves[i - 1]);
  const dot = ([x, y], r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill(); };
  for (let i = first; i <= last; i++) {
    const q = at(i, spine(pos(i))), end = p.knot && i === run.n;
    dot(q, end ? 6.5 : i ? 3.8 : 5, i === 0 || end ? pal.paper : pal.ink);
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    if (end) dot(q, 2.4, pal.ink);
  }
  if (p.ask) { // left hanging where you have to say what's next
    const q = at(p.ask - 1, spine(pos(p.ask - 1))), x = f.x[p.ask] + 10;
    path(ctx, [q, [x, q[1]]], false);
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 7, q[1], 7, 0, 7);
    ctx.stroke();
  }
}
