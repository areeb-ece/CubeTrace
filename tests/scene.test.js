// The painter's order of the 3D cube (js/lib/scene.js) against a per-pixel depth test:
// at every sample point, the polygon painted last must be the nearest one there. Checked
// for turns on every axis, partway through, from many camera angles, including ones
// level with the turning slab.
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildScene, buildPanes, pick, dragMove, projector, cameraBasis, projectPoint, rotateAbout, moveAngle, hull, silhouette,
  slotOutline, slotCells, turnedAway, turnArrow, hop, spine, DEFAULT_CAMERA, GAP, LIFT,
} from "../js/lib/scene.js";
import { stickers, NORMALS } from "../js/lib/cube.js";
import { POS, posIndex } from "../js/lib/rot.js";
import { moveText } from "../js/lib/moves.js";
import { solved, applyMoves } from "../js/lib/cube.js";
import { parseMoves } from "../js/lib/notation.js";

const inside = (pts, x, y) => {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
};
// 1/depth is affine in screen space for a flat polygon: fit it through three corners.
function invDepth(p, x, y) {
  const [a, b, c] = p.pts;
  const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  const fa = 1 / a[2], fb = 1 / b[2], fc = 1 / c[2];
  const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det;
  const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det;
  return fa + u * (fb - fa) + v * (fc - fa);
}

const scrambled = applyMoves(solved(), parseMoves("R U2 F' L D B2 R' U F2 D'"));
const cameras = [];
for (const yaw of [-150, -90, -40, 0, 32, 75, 135, 180]) for (const pitch of [-60, -25, 0, 28, 70]) cameras.push({ yaw: (yaw * Math.PI) / 180, pitch: (pitch * Math.PI) / 180, dist: 11, focal: 3.2 });

test("the polygon painted last is the nearest one, at every sample", () => {
  let checked = 0;
  for (const mv of ["R", "U'", "F2", "M", "E'", "S", "r", "d", "x", "L'", "B"]) {
    const move = parseMoves(mv)[0];
    for (const [t, rise] of [[0, 0], [0, GAP], [0.4, GAP + LIFT], [0.8, GAP + LIFT]]) for (const camera of cameras) {
      const polys = buildScene(scrambled, { turn: { move, t, rise }, view: projector({ camera }) });
      for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
        const x = -1.3 + (2.6 * i) / 24, y = -1.3 + (2.6 * j) / 24;
        let last = null, near = null, best = -Infinity;
        for (const p of polys) {
          if (p.kind !== "body" || !inside(p.pts, x, y)) continue;
          last = p;
          const d = invDepth(p, x, y);
          if (d > best + 1e-9) { best = d; near = p; }
        }
        if (!last) continue;
        checked++;
        const dl = invDepth(last, x, y);
        assert.ok(dl >= best - 1e-6, `${mv} t=${t} rise=${rise} camera ${JSON.stringify(camera)} at (${x.toFixed(2)}, ${y.toFixed(2)}): painted ${last.layer}/${last.face} over nearer ${near.layer}/${near.face}`);
      }
    }
  }
  assert.ok(checked > 30000, `checked ${checked} samples`);
});

test("picking finds the sticker under a point", () => {
  const polys = buildScene(solved());
  const st = polys.filter((p) => p.kind === "sticker");
  assert.equal(st.length, 27, "three faces show, nine stickers each");
  for (const p of st) {
    const cx = p.pts.reduce((a, q) => a + q[0], 0) / 4, cy = p.pts.reduce((a, q) => a + q[1], 0) / 4;
    const hit = pick(polys, cx, cy);
    assert.equal(hit.id, p.id);
    assert.equal(hit.face, p.face);
  }
  assert.deepEqual([...new Set(st.map((p) => p.face))].sort(), ["F", "R", "U"]);
});

test("with the hidden faces out, every place a piece can sit can be seen and pointed at", () => {
  const view = projector(), panes = buildPanes(solved(), view);
  assert.deepEqual([...new Set(panes.map((p) => p.face))].sort(), ["B", "D", "L"]);
  assert.equal(panes.filter((p) => p.kind === "pane-sticker").length, 27, "every sticker the cube hides");
  const all = [...panes, ...buildScene(solved(), { view })].filter((p) => p.cell), shown = new Map();
  for (const p of all) {
    const [a, b, c, d] = p.cell;
    let free = 0;
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
      const u = i / 10, v = j / 10, [x, y] = [0, 1].map((k) => (1 - u) * (1 - v) * a[k] + u * (1 - v) * b[k] + u * v * c[k] + (1 - u) * v * d[k]);
      if (all.findLast((q) => inside(q.cell, x, y)) === p) free++;
    }
    shown.set(p.pos, Math.max(shown.get(p.pos) ?? 0, free / 81));
  }
  for (const [pos, part] of shown) if (POS[pos].filter(Boolean).length > 1) assert.ok(part >= 0.5, `${POS[pos]}: ${Math.round(part * 100)}% of its clearest square in sight`);
  // not slid at all, they lie where the faces are
  const sil = silhouette(view).map(([x, y]) => [x * 1.01, y * 1.01]);
  for (const p of buildPanes(solved(), view, 0)) for (const q of p.pts) assert.ok(inside(sil, q[0], q[1]));
});

// ── turn anatomy ──
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ARROWS = ["R", "R'", "L", "L'", "M", "M'", "U", "D'", "E", "F", "B'", "S", "S'", "x", "y'", "z", "r", "l", "R2", "M2"];

test("the arrow runs the way the pieces turn, beside the layer that turns", () => {
  for (const text of ARROWS) {
    const m = parseMoves(text)[0];
    for (const camera of cameras.filter((_, i) => i % 7 === 0)) {
      const { pts, pts3 } = turnArrow(m, projector({ camera, unit: 80, cx: 350, cy: 300 }), [700, 600]), sign = Math.sign(moveAngle(m));
      assert.equal(pts.length, pts3.length);
      for (const p of pts3) assert.ok(Math.abs(p[m.axis] - (m.layers.length > 1 ? 0 : m.layers[0] * 1.12)) < 1e-9, `${text}: level with its layer`);
      for (let i = 0; i + 1 < pts3.length; i++) {
        // a point advanced along the arrow goes the way rotateAbout with the move's sign sends it
        const a = pts3[i], b = pts3[i + 1], r = rotateAbout(a, m.axis, sign * 0.05);
        assert.ok(dot3(sub3(r, a), sub3(b, a)) > 0, `${text}: arrow ${i} against the turn`);
      }
    }
  }
});

test("from the usual camera, the arrow is clear of the cube and on the canvas", () => {
  for (const [w, h, unit] of [[1000, 520, 89], [390, 360, 60]]) for (const text of ARROWS) {
    const view = projector({ unit, cx: w / 2, cy: h / 2 }), sil = silhouette(view), { pts } = turnArrow(parseMoves(text)[0], view, [w, h]);
    const covered = pts.filter(([x, y]) => inside(sil, x, y)).length;
    assert.ok(covered <= pts.length * 0.35, `${text} at ${w}: ${covered} of ${pts.length} points over the cube`);
    for (const [x, y] of pts) assert.ok(x > 0 && y > 0 && x < w && y < h, `${text} at ${w}: on the canvas`);
  }
});

test("the layer that turns stands off the cube, and the others stay put", () => {
  const view = projector(), at = (turn) => new Map(buildScene(solved(), { view, turn }).filter((p) => p.kind === "sticker").map((p) => [p.id + p.face, p.pts.flat().join()]));
  const rest = at(null), lifted = at({ move: parseMoves("U")[0], t: 0, rise: GAP });
  assert.equal(rest.size, lifted.size);
  for (const [k, v] of rest) assert.equal(lifted.get(k) !== v, POS[Number(k.slice(0, -1))][1] === 1, `${k}: only the top layer moves`);
  // partway through, the layer has turned too
  assert.notDeepEqual([...at({ move: parseMoves("U")[0], t: 0.5, rise: GAP }).values()], [...lifted.values()]);
  // a whole-cube turn has nothing to stand off from
  assert.deepEqual([...at({ move: parseMoves("y")[0], t: 0, rise: GAP }).values()], [...rest.values()]);
});

test("a place's outline is one loop round the squares of it that can be seen", () => {
  const view = projector(), squares = (p) => slotCells(posIndex(p), view).length;
  for (const [p, seen, points] of [[[1, 1, 1], 3, 6], [[0, 1, 1], 2, 6], [[1, 0, 1], 2, 6], [[0, 0, 1], 1, 4], [[-1, 1, -1], 1, 4], [[-1, -1, -1], 0, 0]]) {
    const loop = slotOutline(posIndex(p), view);
    assert.equal(squares(p), seen, `${p}: squares in sight`);
    assert.equal(loop?.length ?? 0, points, `${p}: corners of the outline`);
    for (const q of loop || []) assert.ok(q.every(Number.isFinite));
    assert.equal(turnedAway(posIndex(p), view), seen < p.filter(Boolean).length, `${p}: does a colour face away?`);
  }
});

test("an outline joins the projected corners of the piece's box, and moves with the camera", () => {
  const cam = cameraBasis(DEFAULT_CAMERA), c = [1, 1, 1], same = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]) < 1e-9;
  const corner = (dx, dy, dz) => projectPoint(cam, [c[0] + dx * 0.5, c[1] + dy * 0.5, c[2] + dz * 0.5]).slice(0, 2);
  const loop = slotOutline(posIndex(c), projector()), has = (p, q) => loop.some((a, i) => { const b = loop[(i + 1) % loop.length]; return (same(a, p) && same(b, q)) || (same(a, q) && same(b, p)); });
  assert.ok(has(corner(-1, 1, 1), corner(-1, 1, -1)));
  assert.ok(has(corner(1, -1, 1), corner(1, -1, -1)));
  assert.ok(!loop.some((p) => same(p, corner(1, 1, 1))), "the corner the three squares share is inside");
  assert.equal(loop.length, hull(loop).length, "three squares round a corner make a convex outline");
  const turned = slotOutline(posIndex(c), projector({ camera: { ...DEFAULT_CAMERA, yaw: DEFAULT_CAMERA.yaw + 1 } }));
  assert.notDeepEqual(turned[0], loop[0]);
});

test("a piece's path starts at its place, ends at the next, and stays with the layer", () => {
  for (const text of ARROWS) {
    const m = parseMoves(text)[0];
    for (const p of [[1, 1, 1], [0, 1, 1], [1, 0, 1]].map(posIndex)) {
      const path = hop(p, m), to = applyMoves(solved(), [m]).pos[p];
      assert.ok(sub3(path[0], spine(p)).every((v) => Math.abs(v) < 1e-9));
      assert.ok(sub3(path.at(-1), spine(to)).every((v) => Math.abs(v) < 1e-9), `${text}: lands on the piece`);
      assert.equal(path.length > 1, m.layers.includes(POS[p][m.axis]), `${text}: no path when it isn't carried`);
    }
  }
});

// ── dragging a sticker turns its layer ──
const sticker = (s, face, row, col) => { const st = stickers(s).find((x) => x.face === face && x.row === row && x.col === col); return { id: st.id, face }; };
const cams = [DEFAULT_CAMERA, { ...DEFAULT_CAMERA, yaw: -1.9, pitch: 0.5 }, { ...DEFAULT_CAMERA, yaw: 3.0, pitch: -0.6 }, { ...DEFAULT_CAMERA, yaw: 0.2, pitch: 1.2 }];

test("dragging up the front face's top-right sticker is R; dragging it right is U'", () => {
  const s = solved(), st = sticker(s, "F", 0, 2);
  assert.equal(moveText(dragMove(s, st, [0, -30])), "R");
  assert.equal(moveText(dragMove(s, st, [0, 30])), "R'");
  assert.equal(moveText(dragMove(s, st, [30, 0])), "U'");
  assert.equal(moveText(dragMove(s, st, [-30, 0])), "U");
  assert.equal(dragMove(s, st, [0, 0]), null);
});

test("centre stickers turn slices", () => {
  const s = solved();
  assert.equal(moveText(dragMove(s, sticker(s, "F", 1, 1), [0, -30])), "M'");
  assert.equal(moveText(dragMove(s, sticker(s, "F", 1, 1), [30, 0])), "E");
  assert.equal(moveText(dragMove(s, sticker(s, "U", 1, 1), [30, 0])), "S");
});

test("from any camera, the drag's move carries the sticker the way the drag went", () => {
  const s = solved();
  for (const camera of cams) {
    const cam = cameraBasis(camera);
    for (const st of stickers(s)) {
      if (dot(NORMALS[st.face], cam.eye) <= 0) continue; // not seen from here
      const c = POS[s.pos[st.id]], n = NORMALS[st.face], p = c.map((v, i) => v + n[i] * 0.5), s0 = projectPoint(cam, p);
      // every direction in the face, as it looks on screen
      for (const along of inFace(n)) {
        const s1 = projectPoint(cam, p.map((v, i) => v + along[i] * 0.5));
        const drag = [s1[0] - s0[0], s1[1] - s0[1]];
        if (Math.hypot(...drag) < 0.12) continue; // a face seen nearly edge-on
        const m = dragMove(s, { id: st.id, face: st.face }, drag, camera);
        assert.ok(m, `${st.face} ${st.row}${st.col}`);
        // the turn takes the sticker's face normal to the way it was dragged
        const to = rotateAbout(n, m.axis, moveAngle(m)).map((v) => Math.round(v) || 0);
        assert.deepEqual(to, along, `${st.face} ${st.row}${st.col} from yaw ${camera.yaw}: ${moveText(m)}`);
        assert.ok(m.layers.includes(c[m.axis]) && m.layers.length === 1, "the layer the sticker is in");
      }
    }
  }
});
const dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);
const inFace = (n) => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].filter((e) => !dot(e, n)).flatMap((e) => [e, e.map((v) => 0 - v)]);
