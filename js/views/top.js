// The last layer from above, as OLL and PLL sheets draw it: the up face as a square with the
// side stickers of the top layer as thin strips round it, the front at the bottom. paintTop
// draws and nothing else, and returns where each place is. With `change` it shows what the
// whole algorithm does to this layer: an arrow per piece that moves, a mark on each corner
// twisted or edge flipped.
import { cubies, READ } from "../lib/cubies.js";
import { stickers } from "../lib/cube.js";
import { llLayout, llCell, llCentre } from "../lib/layout2d.js";
import { POS } from "../lib/rot.js";
import { SMALL, hop, spine } from "../lib/scene.js";
import { BODY, CORE, stickerPaint } from "../palette.js";
import { box, path, cased, bead, cutMark, letterMark, corners } from "./marks.js";

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const onTop = (pos) => pos != null && POS[pos][1] === 1;

/**
 * p = { state, roleOf, up, full, letters, small, plain, sides (faces to underline), change
 * (topLayerChange()'s result; the state is then the start), flat (as paintNet's, and last:
 * the move that brought the piece here) }.
 */
export function paintTop(g, p) {
  const { ctx, w, h, pal } = g, l = llLayout(w, h, p.margin ?? Math.max(4, 0.05 * Math.min(w, h))), pitch = l.cell + l.gap, hits = [], f = p.flat || {};
  const mid = (pos) => llCentre(l, POS[pos][0], POS[pos][2]);
  const paint = (id, home) => stickerPaint(pal, home, p.roleOf[id], p.up, p.full);
  const square = ([x, y], k) => [[x - k, y + k], [x + k, y + k], [x + k, y - k], [x - k, y - k]];
  ctx.fillStyle = BODY;
  box(ctx, l.ux - l.gap / 2 - 1.5, l.uy - l.gap / 2 - 1.5, 3 * pitch + 3, 3 * pitch + 3, pitch * 0.12);
  ctx.fill();
  if (pal.rim) { ctx.strokeStyle = pal.rim; ctx.lineWidth = 1; ctx.stroke(); }

  const [r, u] = READ.U;
  for (const c of cubies(p.state)) {
    const st = c.stickers.find((x) => x.face === "U");
    if (!st) continue;
    const [x, y] = mid(c.pos), k = p.small?.has(c.id) ? SMALL : 1, side = l.cell * k, s = pitch * k, [fill, ink] = paint(c.id, st.home);
    ctx.fillStyle = fill;
    box(ctx, x - side / 2, y - side / 2, side, side, pitch * 0.1);
    ctx.fill();
    hits.push({ pos: c.pos, poly: square([x, y], pitch / 2) });
    if (!ink || p.plain) continue;
    if (p.letters) letterMark(ctx, pal, st.home, (a, b) => [x + a * s, y - b * s], ink, 0.5);
    else cutMark(ctx, st.home, (a, b) => [x + (a * dot(st.u, r) + b * dot(st.v, r)) * s, y - (a * dot(st.u, u) + b * dot(st.v, u)) * s], pitch, ink);
  }
  for (const st of stickers(p.state)) {
    const c = st.face === "U" ? null : llCell(l, st.face, st.row, st.col);
    if (!c) continue;
    const [fill, ink] = paint(st.id, st.home), x = c.x + c.w / 2, y = c.y + c.h / 2, flat = c.w > c.h, q = l.t * 1.3;
    ctx.fillStyle = fill;
    ctx.strokeStyle = pal.rim || BODY;
    ctx.lineWidth = pal.rim ? 1 : 1.25;
    box(ctx, c.x, c.y, c.w, c.h, pitch * 0.08);
    ctx.fill();
    ctx.stroke();
    hits.push({ pos: st.pos, poly: [[c.x, c.y + c.h], [c.x + c.w, c.y + c.h], [c.x + c.w, c.y], [c.x, c.y]] });
    if (!ink || p.plain) continue;
    // too thin for a letter under 11px; and a bar always runs across the strip
    if (p.letters && l.t > 11) letterMark(ctx, pal, st.home, (a, b) => [x + a * l.t * 1.5, y - b * l.t * 1.5], ink, 0.5);
    else cutMark(ctx, st.home, (a, b) => (flat ? [x + a * q * 1.15, y - b * q * 0.92] : [x + b * q * 0.92, y - a * q * 1.15]), pitch * 0.92, ink);
  }

  const a = l.uy - l.gap / 2, b = l.ux - l.gap / 2, s = 3 * pitch, d = l.off + l.t + pitch * 0.13;
  for (const face of p.sides || []) {
    path(ctx, { F: [[b, a + s + d], [b + s, a + s + d]], R: [[b + s + d, a], [b + s + d, a + s]], B: [[b, a - d], [b + s, a - d]], L: [[b - d, a], [b - d, a + s]] }[face], false);
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = Math.max(3, pitch * 0.12);
    ctx.lineCap = "round";
    ctx.stroke();
  }
  if (p.change) { paintChange(g, p.change, mid, pitch); return hits; }

  const ring = (pos) => { const [x, y] = mid(pos); box(ctx, x - pitch / 2, y - pitch / 2, pitch, pitch, pitch * 0.12); };
  for (const pos of f.outlined || []) if (onTop(pos)) { ring(pos); cased(ctx, 2.6); }
  if (onTop(f.home)) { ring(f.home); cased(ctx, 2, { dash: [5, 4], cap: "butt", casing: 2 }); }
  if (onTop(f.slot)) { ring(f.slot); cased(ctx, 3); }
  if (onTop(f.point)) corners(ctx, [square(mid(f.point), pitch * (f.point === f.slot ? 0.3 : 0.45))], 2.6);
  if (f.last && onTop(f.from) && onTop(f.slot) && f.from !== f.slot && !p.plain) {
    const [x, y] = [l.ux + l.side / 2, l.uy + l.side / 2], on = (q) => [x + pitch * q[0] * 0.72, y + pitch * q[2] * 0.72];
    path(ctx, hop(f.from, f.last).map(on), false);
    cased(ctx, 2.6);
    bead(ctx, on(spine(f.from)), 5, true);
  }
  return hits;
}

/** One mark of the whole change at (x, y), s across: "+" or "−" for a corner turned a third one way or the other, two arrows for a flipped edge. */
export function changeMark(ctx, kind, x, y, s) {
  const k = s * 0.5;
  ctx.beginPath();
  if (kind === "flip") for (const [dx, way] of [[-k * 0.55, -1], [k * 0.55, 1]]) {
    const tip = y + way * k;
    ctx.moveTo(x + dx, y - way * k); ctx.lineTo(x + dx, tip);
    ctx.moveTo(x + dx - k * 0.42, tip - way * k * 0.55); ctx.lineTo(x + dx, tip); ctx.lineTo(x + dx + k * 0.42, tip - way * k * 0.55);
  } else {
    ctx.moveTo(x - k * 0.8, y); ctx.lineTo(x + k * 0.8, y);
    if (kind === "+") { ctx.moveTo(x, y - k * 0.8); ctx.lineTo(x, y + k * 0.8); }
  }
  cased(ctx, Math.max(2, s * 0.14));
}
/** A straight arrow on the stickers, with a head at each end for a swap. */
export function changeArrow(ctx, a, b, s, both) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  path(ctx, [a, b], false);
  cased(ctx, 3);
  for (const [q, k] of both ? [[b, 1], [a, -1]] : [[b, 1]]) {
    const t = Math.atan2(u[1] * k, u[0] * k);
    path(ctx, [[q[0] + Math.cos(t) * 4, q[1] + Math.sin(t) * 4], [q[0] - Math.cos(t - 0.5) * s, q[1] - Math.sin(t - 0.5) * s], [q[0] - Math.cos(t + 0.5) * s, q[1] - Math.sin(t + 0.5) * s]]);
    ctx.fillStyle = CORE;
    ctx.strokeStyle = BODY;
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
  }
}
function paintChange({ ctx }, change, mid, pitch) {
  for (const { ps } of change.cycles) for (let i = 0; i < (ps.length === 2 ? 1 : ps.length); i++) {
    const a = mid(ps[i]), b = mid(ps[(i + 1) % ps.length]), k = (pitch * 0.3) / Math.hypot(b[0] - a[0], b[1] - a[1]);
    changeArrow(ctx, a.map((v, j) => v + (b[j] - v) * k), b.map((v, j) => v + (a[j] - v) * k), pitch * 0.2, ps.length === 2);
  }
  for (const m of change.marks) {
    const [x, y] = mid(m.pos);
    changeMark(ctx, m.kind === "edge" ? "flip" : m.twist === 1 ? "+" : "−", x + pitch * 0.24, y - pitch * 0.24, pitch * 0.38);
  }
}
