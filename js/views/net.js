// The cube flattened into its cross net: every sticker at once, nothing hidden. paintNet
// draws and nothing else, and returns where each place is.
import { cubies, READ } from "../lib/cubies.js";
import { netLayout, netCell, NET_FACES } from "../lib/layout2d.js";
import { POS } from "../lib/rot.js";
import { NORMALS } from "../lib/cube.js";
import { SMALL, moveAngle } from "../lib/scene.js";
import { BODY, stickerPaint } from "../palette.js";
import { box, cased, bead, cutMark, letterMark, corners, turnShape } from "./marks.js";

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * p = { state, roleOf, up, full, letters, small, plain (no marks: a thumbnail), margin, flat }.
 * flat (js/moment.js): { slot (where the followed piece is), home, from, point, arrow:
 * { move, solid } }, places as grid positions or null.
 */
export function paintNet(g, p) {
  const { ctx, w, h, pal } = g, l = netLayout(w, h, p.margin ?? 0.012 * w), pitch = l.cell + l.gap, hits = [], f = p.flat || {};
  // the middle of a place's square on a face
  const at = (face, pos) => {
    const c = netCell(l, face, 1 - dot(POS[pos], READ[face][1]), 1 + dot(POS[pos], READ[face][0]));
    return [c.x + l.cell / 2, c.y + l.cell / 2];
  };
  const square = ([x, y], k) => [[x - k, y + k], [x + k, y + k], [x + k, y - k], [x - k, y - k]];

  for (const face of Object.keys(NET_FACES)) {
    const c = netCell(l, face, 0, 0), side = 3 * pitch;
    ctx.fillStyle = BODY;
    box(ctx, c.x - l.gap / 2 - 2, c.y - l.gap / 2 - 2, side + 4, side + 4, 5);
    ctx.fill();
    if (pal.rim) { ctx.strokeStyle = pal.rim; ctx.lineWidth = 1; ctx.stroke(); }
  }
  for (const c of cubies(p.state)) for (const st of c.stickers) {
    const [x, y] = at(st.face, c.pos), k = p.small?.has(c.id) ? SMALL : 1, [fill, ink] = stickerPaint(pal, st.home, p.roleOf[c.id], p.up, p.full), [r, u] = READ[st.face];
    ctx.fillStyle = fill;
    box(ctx, x - (l.cell * k) / 2, y - (l.cell * k) / 2, l.cell * k, l.cell * k, pitch * 0.1);
    ctx.fill();
    hits.push({ pos: c.pos, poly: square([x, y], pitch / 2) });
    if (!ink || p.plain) continue;
    const s = pitch * k;
    if (p.letters) letterMark(ctx, pal, st.home, (a, b) => [x + a * s, y - b * s], ink, 0.5);
    else cutMark(ctx, st.home, (a, b) => [x + (a * dot(st.u, r) + b * dot(st.v, r)) * s, y - (a * dot(st.u, u) + b * dot(st.v, u)) * s], pitch, ink);
  }

  const faces = (pos) => [..."FRUBLD"].filter((face) => dot(NORMALS[face], POS[pos]) === 1);
  const ring = (pos, draw) => { for (const face of faces(pos)) { const [x, y] = at(face, pos); box(ctx, x - pitch / 2, y - pitch / 2, pitch, pitch, pitch * 0.14); draw(); } };
  for (const pos of f.outlined || []) ring(pos, () => cased(ctx, 2.4, { casing: 2.4 }));
  if (f.home != null) ring(f.home, () => cased(ctx, 1.8, { dash: [4, 4], cap: "butt", casing: 2 }));
  if (f.slot != null) ring(f.slot, () => cased(ctx, 2.6, { casing: 2.6 }));
  if (f.point != null) corners(ctx, faces(f.point).map((face) => square(at(face, f.point), pitch * (f.point === f.slot ? 0.3 : 0.45))), 2.6);
  if (f.from != null && f.slot != null && f.from !== f.slot && !p.plain) {
    const a = at(faces(f.from)[0], f.from), b = at(faces(f.slot)[0], f.slot), dx = b[0] - a[0], dy = b[1] - a[1];
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.quadraticCurveTo((a[0] + b[0]) / 2 - dy * 0.22, (a[1] + b[1]) / 2 + dx * 0.22, ...b);
    cased(ctx, 2.4);
    bead(ctx, a, 5, true);
    bead(ctx, b, 5);
  }
  if (f.arrow) faceArrow(g, f, at, pitch);
  return hits;
}

// The turn, as a ring on the face it turns. Its open part faces the piece being followed.
// Slices and whole-cube turns have no face of their own, so they get none.
function faceArrow({ ctx, pal }, f, at, pitch) {
  const m = f.arrow.move, face = m.name.toUpperCase();
  if (m.layers.length === 3 || !NORMALS[face]) return;
  const [cx, cy] = at(face, POS.findIndex((v) => dot(v, v) === 1 && dot(v, NORMALS[face]) === 1));
  const on = f.slot != null && dot(NORMALS[face], POS[f.slot]) === 1, me = on ? at(face, f.slot) : null;
  const gap = on ? Math.atan2(me[1] - cy, me[0] - cx) : Math.PI / 2;
  // clockwise on the page is clockwise seen from outside the face
  const way = -Math.sign(moveAngle(m)) * NORMALS[face][m.axis], pts = [];
  for (let i = 0; i <= 20; i++) { const a = gap + (way * (62 + i * 11.8) * Math.PI) / 180; pts.push([cx + Math.cos(a) * pitch * 0.98, cy + Math.sin(a) * pitch * 0.98]); }
  turnShape(ctx, pal, pts, pitch * 0.2, f.arrow.solid, m.q === 2 ? 2 : 1);
}
