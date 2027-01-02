// The cube in space, as plain numbers: the camera, the cube's polygons in painting order,
// and where the marks on a piece go (its outline, its thread, the turn's arrow). Pure: no
// DOM. A view paints the polygons from first to last and gets a correct picture:
//   - the cube is cut into its three layers across the turning axis. The planes between
//     them don't move as a layer turns, so layers painted far to near never cover a nearer one;
//   - each layer is a box, so the faces of it that face the camera don't overlap.
// tests/scene.test.js checks the order against a per-pixel depth test.
import { POS } from "./rot.js";
import { NORMALS } from "./cube.js";
import { cubies, READ } from "./cubies.js";
import { moveFrom } from "./moves.js";

const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const HALF = 0.5;              // half a cubie
const STICKER = 0.445;         // half a sticker: the rest is the plastic round it
export const SMALL = 0.62;     // a solved piece that has moved away has its stickers this size
export const GAP = 0.055;      // the hairline at the layer that turns next
export const LIFT = 0.085;     // how much further it rises while it turns

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => scale(a, 1 / Math.hypot(...a));

/** Rotate v by angle (radians, right-handed) about axis 0, 1 or 2. */
export function rotateAbout(v, axis, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), [x, y, z] = v;
  if (axis === 0) return [x, y * c - z * s, y * s + z * c];
  if (axis === 1) return [x * c + z * s, y, -x * s + z * c];
  return [x * c - y * s, x * s + y * c, z];
}

/** The signed angle of a whole move, in radians. A half turn goes the way it is written. */
export const moveAngle = (m) => (m.q === 3 ? -1 : m.q) * (Math.PI / 2);

/**
 * Camera: yaw (from the front towards the right), pitch (above the horizon), distance and
 * focal length (equal, so one unit at the cube's middle is one unit on screen). roll turns
 * the cube itself over about the front-to-back axis.
 */
export const DEFAULT_CAMERA = { yaw: 0.56, pitch: 0.47, dist: 13, focal: 13 };

export function cameraBasis(cam) {
  let eye = [Math.cos(cam.pitch) * Math.sin(cam.yaw), Math.sin(cam.pitch), Math.cos(cam.pitch) * Math.cos(cam.yaw)].map((v) => v * cam.dist);
  let fwd = norm(scale(eye, -1));
  let right = norm(cross(fwd, [0, 1, 0]));
  let up = cross(right, fwd);
  if (cam.roll) [eye, fwd, right, up] = [eye, fwd, right, up].map((v) => rotateAbout(v, 2, -cam.roll));
  return { eye, fwd, right, up, focal: cam.focal };
}
/** World point → [x, y, depth], x right and y down. */
export function projectPoint(b, p) {
  const v = sub(p, b.eye), z = dot(v, b.fwd);
  return [(dot(v, b.right) / z) * b.focal, (-dot(v, b.up) / z) * b.focal, z];
}

/**
 * A camera on a canvas: unit pixels to a cubie, the cube's middle at (cx, cy).
 * p(point) → [x, y, depth] in pixels; sees(c, n): does a face at c with normal n face it?
 */
export function projector({ camera = DEFAULT_CAMERA, unit = 1, cx = 0, cy = 0 } = {}) {
  const b = cameraBasis(camera);
  return {
    camera, unit, cx, cy, eye: b.eye,
    p(v) { const q = projectPoint(b, v); return [cx + q[0] * unit, cy + q[1] * unit, q[2]]; },
    sees: (c, n) => dot(n, sub(b.eye, c)) > 1e-6,
  };
}

/** The corners of a square at c, k either side along u and v. */
const quad = (c, u, v, k, kv = k) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add(c, add(scale(u, a * k), scale(v, b * kv))));

/**
 * Where a move has its pieces: place(point, layer) and dir(normal, layer) for the layer
 * (-1, 0 or 1 along the move's axis) the piece is in. turn: { move, t, rise }: t of the way
 * round, risen by `rise`. An outer layer rises off the cube; a middle one can't, so the
 * outer two stand off it instead; a whole-cube turn has no gap.
 */
export function turning(turn) {
  const m = turn?.move, angle = m ? moveAngle(m) * (turn.t || 0) : 0, rise = turn?.rise || 0;
  const on = (l) => !!m && m.layers.includes(l);
  const shift = { "-1": 0, 0: 0, 1: 0 };
  if (m && m.layers.length < 3) {
    if (on(1) || on(-1)) for (const l of m.layers) shift[l] = (on(1) ? 1 : -1) * rise;
    else { shift[1] = rise; shift[-1] = -rise; }
  }
  const axis = m ? m.axis : 1;
  return {
    axis, shift, on,
    dir: (n, l) => (on(l) && angle ? rotateAbout(n, axis, angle) : n),
    place: (p, l) => { const q = on(l) && angle ? rotateAbout(p, axis, angle) : p; return shift[l] ? add(q, scale(AXES[axis], shift[l])) : q; },
  };
}

/**
 * The polygons of state s, painted in order.
 * opts.view: a projector(). opts.turn: as turning(). opts.size(id): a piece's sticker size
 * (1, or SMALL). Each polygon: { kind: "body" | "sticker", face (at rest), pts }; a sticker
 * also has { id, pos, home, cell (its whole square, plastic included), on(a, b): the point a
 * of the way right and b up its own axes, in sticker widths }.
 */
export function buildScene(s, opts = {}) {
  const view = opts.view || projector(), T = turning(opts.turn), ax = T.axis, e = view.eye[ax], out = [];
  const far = (l) => { const c = l + T.shift[l]; return Math.max(0, Math.abs(e - c) - HALF); };
  for (const l of [-1, 0, 1].sort((a, b) => far(b) - far(a))) {
    for (const face of "UDLRFB") {
      const n = NORMALS[face], across = n[ax] !== 0, [u, v] = READ[face];
      const c = [0, 1, 2].map((i) => (i === ax ? l + n[i] * HALF : n[i] * 3 * HALF));
      if (!view.sees(T.place(c, l), T.dir(n, l))) continue;
      const pts = quad(c, u, v, !across && u[ax] ? HALF : 3 * HALF, !across && v[ax] ? HALF : 3 * HALF).map((q) => view.p(T.place(q, l)));
      out.push({ kind: "body", face, layer: l, pts });
    }
    for (const c of cubies(s)) {
      if (c.at[ax] !== l) continue;
      for (const st of c.stickers) {
        const mid = add(c.at, scale(st.n, HALF));
        if (!view.sees(T.place(mid, l), T.dir(st.n, l))) continue;
        out.push(stickerPoly(view, c, st, mid, (q) => T.place(q, l), opts.size?.(c.id) ?? 1));
      }
    }
  }
  return out;
}
function stickerPoly(view, c, st, mid, place, size) {
  const at = (q) => view.p(place(q)), k = STICKER * size;
  return {
    kind: "sticker", id: c.id, pos: c.pos, face: st.face, home: st.home,
    pts: quad(mid, st.u, st.v, k).map(at), cell: quad(mid, st.u, st.v, HALF).map(at),
    on: (a, b) => at(add(mid, add(scale(st.u, a * size), scale(st.v, b * size)))),
    // the same, but along the face's own right and up, for a letter that must stay upright
    upright: (a, b) => at(add(mid, add(scale(READ[st.face][0], a * size), scale(READ[st.face][1], b * size)))),
  };
}

// How far each hidden face slides out, in cubies: as little as leaves every place a piece
// can sit in sight, from the usual camera (tests/scene.test.js), so any answer can be given.
const SLIDE = { L: 2.45, D: 2.2, B: 1.9, R: 2.45, U: 2.2, F: 1.9 };
/** The faces the camera can't see. */
export const hiddenFaces = (view) => [..."LDBRUF"].filter((f) => !view.sees(scale(NORMALS[f], 3 * HALF), NORMALS[f]));
const slid = (f, out) => scale(NORMALS[f], SLIDE[f] * out);
/**
 * The hidden faces, slid straight out from the cube (`out` of the way, 0 to 1), to be
 * painted before it: polygons as buildScene's, with kind "pane" and "pane-sticker".
 */
export function buildPanes(s, view, out = 1, size) {
  const res = [];
  for (const f of hiddenFaces(view)) {
    const n = NORMALS[f], [u, v] = READ[f], off = slid(f, out);
    res.push({ kind: "pane", face: f, pts: quad(add(scale(n, 3 * HALF), off), u, v, 3 * HALF).map(view.p) });
    for (const c of cubies(s)) for (const st of c.stickers) {
      if (st.face === f) res.push({ ...stickerPoly(view, c, st, add(add(c.at, scale(n, HALF)), off), (q) => q, size?.(c.id) ?? 1), kind: "pane-sticker" });
    }
  }
  return res;
}
/** The squares of the place `pos` on the slid-out faces. k: half a square (HALF for the whole cell). */
export const paneCells = (pos, view, out = 1, k = HALF) => hiddenFaces(view).filter((f) => dot(NORMALS[f], POS[pos]) === 1)
  .map((f) => quad(add(add(POS[pos], scale(NORMALS[f], HALF)), slid(f, out)), ...READ[f], k).map(view.p));

/** The topmost polygon under 2D point [x, y] (same units as pts), or null. */
export function pick(polys, x, y, kinds = ["sticker", "body"]) {
  for (let i = polys.length - 1; i >= 0; i--) {
    const p = polys[i];
    if (kinds.includes(p.kind) && inside(p.pts, x, y)) return p;
  }
  return null;
}
export function inside(pts, x, y) {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}

/** Convex hull of 2D points (Andrew's monotone chain), counter-clockwise on screen axes. */
export function hull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && cr(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return half(p).concat(half(p.slice().reverse()));
}

/** The cube's outline on screen. */
export const silhouette = (view) => hull([-1.5, 1.5].flatMap((x) => [-1.5, 1.5].flatMap((y) => [-1.5, 1.5].map((z) => view.p([x, y, z]).slice(0, 2)))));

// ── marks on a piece ──
const inLayer = (p, m) => m.layers.includes(p[m.axis]);
const visibleFaces = (pos, view, T) => Object.keys(NORMALS).filter((f) => dot(NORMALS[f], POS[pos]) === 1)
  .filter((f) => { const l = POS[pos][T.axis]; return view.sees(T.place(add(POS[pos], scale(NORMALS[f], HALF)), l), T.dir(NORMALS[f], l)); });

/**
 * The outline of a place as one loop on screen: the edges of its visible squares that
 * they don't share. Null when none of them can be seen. turn: as turning().
 */
export function slotOutline(pos, view, turn) {
  const T = turning(turn), c = POS[pos], l = c[T.axis], edges = new Map(), key = (p) => p.join();
  for (const f of visibleFaces(pos, view, T)) {
    const q = quad(add(c, scale(NORMALS[f], HALF)), ...READ[f], HALF);
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4], k = [key(a), key(b)].sort().join("|");
      if (edges.has(k)) edges.delete(k); else edges.set(k, [a, b]);
    }
  }
  const rest = [...edges.values()];
  if (!rest.length) return null;
  const loop = rest.shift().slice();
  while (rest.length) {
    const end = key(loop.at(-1)), i = rest.findIndex(([a, b]) => key(a) === end || key(b) === end);
    if (i < 0) break;
    const [[a, b]] = rest.splice(i, 1);
    loop.push(key(a) === end ? b : a);
  }
  loop.pop();
  return loop.map((p) => view.p(T.place(p, l)).slice(0, 2));
}
/** The visible squares of a place on the cube, each as its four corners. k: half a square. */
export const slotCells = (pos, view, k = HALF) => visibleFaces(pos, view, turning()).map((f) => quad(add(POS[pos], scale(NORMALS[f], HALF)), ...READ[f], k).map(view.p));
/** Does any of the piece's stickers face away? */
export const turnedAway = (pos, view, turn) => visibleFaces(pos, view, turning(turn)).length < POS[pos].filter(Boolean).length;

/** Where a place's thread runs: the middle of an edge's spine, just inside a corner's tip. */
export const spine = (pos) => scale(POS[pos], POS[pos].filter(Boolean).length === 3 ? 1.34 : 1.5);
/** The path of a piece at `pos` as move m carries it, `t` of the way: points in space (one, when m doesn't). */
export function hop(pos, m, t = 1, n = 22) {
  const p = spine(pos);
  if (!inLayer(POS[pos], m)) return [p];
  return Array.from({ length: n + 1 }, (_, i) => rotateAbout(p, m.axis, (moveAngle(m) * t * i) / n));
}
/** Is a point on the cube's skin on a side that faces the camera? */
export const onShow = (q, view) => [0, 1, 2].some((a) => Math.abs(q[a]) > 1.3 && view.sees(q, scale(AXES[a], Math.sign(q[a]))));
/** From the cube's middle through screen point p, the point `d` pixels clear of its outline. */
export function outside(p, view, d) {
  const sil = silhouette(view), c = view.p([0, 0, 0]);
  let dx = p[0] - c[0], dy = p[1] - c[1];
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  let t = 0;
  while (t < 2000 && inside(sil, c[0] + dx * t, c[1] + dy * t)) t += 2;
  return [c[0] + dx * (t + d), c[1] + dy * (t + d)];
}

const segDist = (p, a, b) => {
  const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y)));
  return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t);
};
/**
 * The turn's arrow: 25 points along a ring round the layer, running the way the pieces
 * turn. Of the whole ring it picks the stretch that covers least of the cube, stays inside
 * the box [w, h] and keeps clear of `avoid` ([[x, y, radius], …]).
 * → { pts (on screen), pts3 (in space) }
 */
export function turnArrow(m, view, [w, h], avoid = []) {
  const sil = silhouette(view), ax = m.axis, away = m.layers.length > 1 ? 0 : m.layers[0] * 1.12;
  const span = ((m.q === 2 ? 118 : 74) * Math.PI) / 180, dir = Math.sign(moveAngle(m));
  let best = null;
  for (const r of [2.3, 2.5, 2.75]) for (let d = 0; d < 360; d += 6) {
    const pts = [], pts3 = [];
    let score = (2.3 - r) * 6;
    for (let i = 0; i <= 24; i++) {
      const a = (d * Math.PI) / 180 + (dir * span * i) / 24, v = [0, 0, 0];
      v[ax] = away; v[(ax + 1) % 3] = r * Math.cos(a); v[(ax + 2) % 3] = r * Math.sin(a);
      const q = view.p(v);
      pts3.push(v); pts.push(q);
      const edge = Math.min(...sil.map((s, j) => segDist(q, s, sil[(j + 1) % sil.length])));
      score += inside(sil, q[0], q[1]) ? -6 : edge < 12 ? -2 : 1;
      score += (view.camera.dist - q[2]) * 0.16; // nearer is easier to read
      if (q[0] < 16 || q[1] < 16 || q[0] > w - 16 || q[1] > h - 16) score -= 8;
      for (const [x, y, rad] of avoid) if (Math.hypot(x - q[0], y - q[1]) < rad) score -= 5;
    }
    if (!best || score > best.score) best = { score, pts, pts3 };
  }
  return { pts: best.pts, pts3: best.pts3 };
}

/** Two unit vectors spanning a face with normal n. */
function faceAxes(n) {
  if (n[0]) return [[0, 0, 1], [0, 1, 0]];
  if (n[1]) return [[1, 0, 0], [0, 0, 1]];
  return [[1, 0, 0], [0, 1, 0]];
}

/**
 * The move a drag across a sticker asks for (the standard cube-simulator gesture).
 * sticker: { id, face } (the piece and the world face the pointer pressed); drag: [dx, dy]
 * on screen (y down). Of the two directions the face has, and their opposites, the one
 * the drag follows most closely (as the camera projects them at that sticker) is where
 * the sticker is to go; the layer that carries it there is the one it sits in, turned
 * about the other in-face axis. A centre sticker gives a slice (M, E, S). Null for no drag.
 */
export function dragMove(state, sticker, drag, camera = DEFAULT_CAMERA) {
  const [dx, dy] = drag;
  if (!(Math.hypot(dx, dy) > 0)) return null;
  const n = NORMALS[sticker.face], c = POS[state.pos[sticker.id]], cam = cameraBasis(camera);
  const axes = faceAxes(n), p = add(c, scale(n, HALF)), s0 = projectPoint(cam, p);
  let best = null;
  axes.forEach((e, i) => {
    for (const sg of [1, -1]) {
      const s1 = projectPoint(cam, add(p, scale(e, sg * HALF))), vx = s1[0] - s0[0], vy = s1[1] - s0[1], len = Math.hypot(vx, vy);
      if (len < 1e-9) continue; // a face seen edge-on has no such direction on screen
      const score = (vx * dx + vy * dy) / len;
      if (!best || score > best.score) best = { score, along: scale(e, sg), turn: axes[1 - i] };
    }
  });
  if (!best) return null;
  const axis = best.turn.findIndex((v) => v !== 0);
  // a +90° turn about the axis sends the sticker along axis × position: forwards means +, else a quarter back
  return moveFrom(axis, [c[axis]], dot(cross(best.turn, p), best.along) > 0 ? 1 : 3);
}
