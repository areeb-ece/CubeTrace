// The cube. paintCube draws the cube alone (thumbnails, the primer, the view beside);
// paintStage adds the marks of the moment. They draw and nothing else, and return where
// each place is on the canvas, for the pointer and the keys.
import { POS } from "../lib/rot.js";
import {
  SMALL, LIFT, GAP, DEFAULT_CAMERA, projector, buildScene, buildPanes, silhouette, slotOutline, slotCells, paneCells, turnedAway,
  turning, hop, spine, onShow, outside, inside, turnArrow,
} from "../lib/scene.js";
import { BODY, stickerPaint } from "../palette.js";
import { path, roundPath, cased, casedDash, bead, cutMark, letterMark, corners, turnShape, drawTag, note } from "./marks.js";

const FLAT = ["sticker", "pane-sticker"];
function paintPolys(g, polys, p) {
  const { ctx, pal } = g, body = polys.filter((q) => !FLAT.includes(q.kind));
  ctx.lineJoin = "round";
  // the rim goes under the whole cube, so only the part outside its silhouette is left
  if (pal.rim) for (const q of body) { path(ctx, q.pts); ctx.strokeStyle = pal.rim; ctx.lineWidth = (p.rim ?? 2) * 2; ctx.stroke(); }
  for (const q of polys) {
    if (!FLAT.includes(q.kind)) {
      path(ctx, q.pts);
      ctx.fillStyle = BODY;
      ctx.fill();
      if (!pal.rim) { ctx.strokeStyle = BODY; ctx.lineWidth = 1; ctx.stroke(); }
      continue;
    }
    const [fill, ink] = stickerPaint(pal, q.home, p.roleOf[q.id], p.up, p.full);
    roundPath(ctx, q.pts, p.view.unit * 0.09);
    ctx.fillStyle = fill;
    ctx.fill();
    if (!ink) continue;
    if (p.letters) letterMark(ctx, pal, q.home, q.upright, ink, 0.48); else cutMark(ctx, q.home, q.on, p.view.unit, ink);
  }
}

/**
 * g = { ctx, pal }; p = { state, view (a projector), roleOf, up, full, letters, small
 * (Set of ids drawn with small stickers), turn ({ move, t, rise }), out (0 to 1: how far
 * the hidden faces have slid out), rim }.
 * → [{ pos, poly, id, face }], the last one on top.
 */
export function paintCube(g, p) {
  const size = (id) => (p.small?.has(id) ? SMALL : 1), hits = [];
  const draw = (polys) => {
    paintPolys(g, polys, p);
    for (const q of polys) if (FLAT.includes(q.kind)) hits.push({ pos: q.pos, poly: q.cell, id: q.id, face: q.face });
  };
  if (p.out) draw(buildPanes(p.state, p.view, p.out, size));
  draw(buildScene(p.state, { view: p.view, turn: p.turn, size }));
  return hits;
}

/** Where the cube sits on a stage of w × h. look: { yaw, pitch, roll } added to the usual camera. */
export function stageView(w, h, { phone = false, out = 0, look = {} } = {}) {
  const near = Math.min(w / (phone ? 6 : 7), h / (phone ? 6 : 5.8)), far = Math.min(w / 8.1, h / 7.7), mix = (a, b) => a + (b - a) * out;
  return projector({
    camera: { ...DEFAULT_CAMERA, yaw: DEFAULT_CAMERA.yaw + (look.yaw || 0), pitch: DEFAULT_CAMERA.pitch + (look.pitch || 0), roll: look.roll || 0 },
    unit: mix(near, far), cx: w / 2 + mix(0, far * 0.65), cy: h / 2 + mix(near * 0.12 + (phone ? 10 : 0), -far * 0.9),
  });
}

// The thread along a path in space: fainter where it runs behind the cube.
function thread(g, view, pts, w) {
  const { ctx } = g;
  let run = [], shown = null;
  const flush = () => {
    if (run.length < 2) return;
    ctx.save();
    if (!shown) ctx.globalAlpha = 0.4;
    path(ctx, run, false);
    cased(ctx, w);
    ctx.restore();
  };
  for (const q of pts) {
    const s = onShow(q, view), p = view.p(q);
    if (shown !== null && s !== shown) { run.push(p); flush(); run = []; }
    run.push(p);
    shown = s;
  }
  flush();
}

// The arrow's place depends on the view and the turn, not on how far the turn has got.
const arrows = new Map();
function arrowFor(view, move, size, avoid) {
  const key = JSON.stringify([move.axis, move.layers, move.q, view.camera, view.unit, view.cx, view.cy, size, avoid]);
  if (!arrows.has(key)) {
    if (arrows.size > 40) arrows.clear();
    arrows.set(key, turnArrow(move, view, size, avoid));
  }
  return arrows.get(key).pts;
}

// Where a piece's tag goes: straight out from the cube, clear of it.
function tagAt(view, at, { w, h }, phone, keepOff) {
  const c = view.p([0, 0, 0]), p = outside(at, view, phone ? 30 : 42), side = p[0] < c[0] ? -1 : 1, sil = silhouette(view);
  p[0] = Math.max(34, Math.min(w - 34, p[0]));
  p[1] = Math.max(20, Math.min(h - 20, p[1]));
  const covers = () => [-26, 0, 26].some((x) => [-13, 13].some((y) => inside(sil, p[0] + x, p[1] + y)));
  while (covers() && p[0] > 34 && p[0] < w - 34) p[0] += side * 3;
  if (keepOff && Math.abs(p[1] - keepOff[1]) < keepOff[2] + 6) { // beside the thumbnail, not on it
    const [x, , r] = keepOff, off = r + 24;
    if (Math.abs(p[0] - x) < off) p[0] = x < w / 2 ? x + off : x - off;
  }
  return p;
}

/**
 * The stage: g = { ctx, w, h, pal }; p = paintCube's, keepOff ([x, y, radius] the arrow
 * stays clear of: the thumbnail) and marks (js/moment.js):
 *   piece (the followed piece's id), hops ([{ pos, move, t }], its thread), knot (the thread
 *   is whole), home (a place, or null), point (a place pointed at), guess ({ pos, wrong }),
 *   arrow ({ move, solid }), names (name the marks), outlined (ids), bare (no tag), phone.
 */
export function paintStage(g, p) {
  const { ctx, w, h, pal } = g, { view, turn, out = 0, marks: m } = p;
  const hits = paintCube(g, p);
  if (!m) return hits;
  const mid = view.p([0, 0, 0]), avoid = p.keepOff ? [p.keepOff] : [], size = [w, h];
  const around = (pos, draw, moving) => {
    const loop = slotOutline(pos, view, moving);
    if (loop) { path(ctx, loop); draw(); }
    if (out && !moving) for (const q of paneCells(pos, view, out)) { path(ctx, q); draw(); }
    return loop;
  };
  const spot = (pos) => corners(ctx, [...slotCells(pos, view, 0.42), ...(out ? paneCells(pos, view, out, 0.42) : [])]);

  for (const id of m.outlined || []) around(p.state.pos[id], () => cased(ctx, 3), turn);
  const pos = m.piece == null ? null : p.state.pos[m.piece];
  const homeSeen = m.home != null && around(m.home, () => casedDash(ctx));

  // the thread, then the open ring where it starts
  for (const x of m.hops) thread(g, view, hop(x.pos, x.move, x.t), m.knot ? 2.6 : 3);
  const from = m.hops.length ? spine(m.hops[0].pos) : null;
  if (from && onShow(from, view)) bead(ctx, view.p(from), 6, true);

  if (pos != null) {
    const T = turning(turn), layer = POS[pos][T.axis], at = view.p(T.place(spine(pos), layer));
    const loop = around(pos, () => cased(ctx, 3.6, { casing: 3.4 }), turn);
    if (loop) bead(ctx, at, m.knot ? 8 : 5.5, m.knot);
    // its tag, on a leader, once one of its colours faces away
    if (!out && !m.bare && turnedAway(pos, view, turn)) {
      const tag = tagAt(view, at, g, m.phone, p.keepOff);
      path(ctx, [loop ? at : view.p(POS[pos].map((v) => v * 1.2)), tag], false);
      cased(ctx, 1.6, { casing: 2 });
      const [tw] = drawTag(ctx, pal, m.piece, tag[0], tag[1], m.phone ? 20 : 24, p.letters);
      if (!loop) note(ctx, pal, "behind", tag[0] + tw / 2 + 8, tag[1], "left", size);
    }
    // the arrow keeps clear of the tag's place before the turn and after it
    if (!out && m.arrow) for (const t of [0, 1]) {
      const q = hop(pos, m.arrow.move, t, 1).at(-1), s = tagAt(view, view.p(q), g, m.phone, p.keepOff);
      avoid.push([Math.round(s[0]), Math.round(s[1]), 54]);
    }
  }
  // …and off the hidden faces, where the answer may be
  if (out && m.arrow) for (const q of buildPanes(p.state, view, 1)) if (q.kind === "pane-sticker") avoid.push([...q.on(0, 0).slice(0, 2).map(Math.round), Math.round(view.unit * 0.6)]);

  if (m.guess) {
    spot(m.guess.pos);
    const sq = [...slotCells(m.guess.pos, view), ...(out ? paneCells(m.guess.pos, view, out) : [])][0];
    if (m.guess.wrong && sq) {
      const c = [(sq[0][0] + sq[2][0]) / 2, (sq[0][1] + sq[2][1]) / 2], q = outside(c, view, m.phone ? 16 : 24), right = q[0] > mid[0];
      note(ctx, pal, "you said", q[0] + (right ? 6 : -6), q[1], right ? "left" : "right", size, c);
    }
  } else if (m.point != null) spot(m.point);

  if (m.arrow) {
    const pts = arrowFor(view, m.arrow.move, size, avoid);
    turnShape(ctx, pal, pts, view.unit * 0.17, m.arrow.solid, m.arrow.move.q === 2 ? 2 : 1);
    if (m.names) nameArrow(g, pts, mid);
  }
  if (m.names && homeSeen) {
    const at = view.p(spine(m.home)), q = outside(at, view, m.phone ? 14 : 30);
    note(ctx, pal, "its home", q[0] + 4, q[1], q[0] > mid[0] ? "left" : q[0] < mid[0] - 40 ? "right" : "center", size, at);
  }
  return hits;
}
function nameArrow({ ctx, w, h, pal }, pts, mid) {
  const m = pts[12], d = [m[0] - mid[0], m[1] - mid[1]], l = Math.hypot(...d) || 1;
  let x = m[0] + (d[0] / l) * 18, y = m[1] + (d[1] / l) * 18, align = d[0] > 0 ? "left" : "right";
  if (align === "left" ? x + 76 > w : x < 76) { // no room beside it: under it instead
    y = Math.max(...pts.map((p) => p[1])) + 24;
    x = align === "left" ? w - 10 : 10;
    align = align === "left" ? "right" : "left";
  }
  note(ctx, pal, "next turn", x, y, align, [w, h]);
}

/** How far a layer stands off: at rest before its turn, and at progress `rise` of lifting. */
export const standOff = (rise) => GAP + LIFT * rise;
