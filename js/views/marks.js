// The marks, drawn. Everything here draws on the ctx it is given and touches nothing else.
// Marks on the cube are cased: a white core in a dark casing, so they hold on any sticker
// in either scheme. Arrows sit off the cube and are ink.
import { BODY, CORE, CUTS, LETTERS, STICKERS } from "../palette.js";
import { facesAt } from "../lib/pieces.js";

export function path(ctx, pts, close = true) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  if (close) ctx.closePath();
}
/** A polygon with its corners rounded by r. */
export function roundPath(ctx, pts, r) {
  const n = pts.length;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, lc = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, k = Math.min(r, la / 2, lc / 2);
    const p = [b[0] + ((a[0] - b[0]) * k) / la, b[1] + ((a[1] - b[1]) * k) / la];
    if (i) ctx.lineTo(...p); else ctx.moveTo(...p);
    ctx.quadraticCurveTo(b[0], b[1], b[0] + ((c[0] - b[0]) * k) / lc, b[1] + ((c[1] - b[1]) * k) / lc);
  }
  ctx.closePath();
}
export const box = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

/** Strokes the current path as a cased line, `w` wide. */
export function cased(ctx, w, { casing = 3, dash = null, cap = "round" } = {}) {
  ctx.lineCap = cap;
  ctx.lineJoin = "round";
  ctx.setLineDash([]);
  ctx.strokeStyle = BODY;
  ctx.lineWidth = w + casing;
  ctx.stroke();
  ctx.strokeStyle = CORE;
  ctx.lineWidth = w;
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}
/** The dashed outline of a home. */
export const casedDash = (ctx, k = 1) => cased(ctx, 2.2 * k, { casing: 2.4 * k, dash: [6 * k, 5 * k], cap: "butt" });

/** The bead (where the piece is), or with ring the open ring (where it was, or the knot at the end). */
export function bead(ctx, p, r, ring = false) {
  const disc = (radius, fill) => { ctx.beginPath(); ctx.arc(p[0], p[1], radius, 0, 7); ctx.fillStyle = fill; ctx.fill(); };
  disc(r, BODY);
  disc(r - 1.6, CORE);
  if (ring) disc(r - 4, BODY);
}

/** A sticker's cut mark. at(a, b): the point a right and b up from its middle, in sticker widths; unit: a width in pixels. */
export function cutMark(ctx, home, at, unit, ink) {
  const cut = CUTS[home];
  if (cut === "dot") {
    path(ctx, Array.from({ length: 16 }, (_, i) => at(0.1 * Math.cos((i * Math.PI) / 8), 0.1 * Math.sin((i * Math.PI) / 8))));
    ctx.fillStyle = ink;
    ctx.fill();
    return;
  }
  ctx.beginPath();
  for (const [a, b, c, d] of cut) { const p = at(a, b), q = at(c, d); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.3, unit * 0.082);
  ctx.lineCap = "round";
  ctx.stroke();
}
/** A sticker's letter, lying on its face. at(a, b) as in cutMark, but along the face's own right and up, so it stays upright. */
export function letterMark(ctx, pal, home, at, ink, size = 0.56) {
  const o = at(0, 0), r = at(1, 0), u = at(0, 1);
  ctx.save();
  ctx.transform(r[0] - o[0], r[1] - o[1], -(u[0] - o[0]), -(u[1] - o[1]), o[0], o[1]);
  ctx.scale(size / 56, size / 56);
  ctx.fillStyle = ink;
  ctx.font = `700 56px ${pal.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(LETTERS[home], 0, 4);
  ctx.restore();
}

/** Four corners inside a slot's visible squares: the place pointed at, or the answer. */
export function corners(ctx, squares, w = 3) {
  for (const p of squares) {
    ctx.beginPath();
    p.forEach((b, i) => {
      const a = p[(i + 3) % 4], d = p[(i + 1) % 4], k = 0.3;
      ctx.moveTo(b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(b[0] + (d[0] - b[0]) * k, b[1] + (d[1] - b[1]) * k);
    });
    cased(ctx, w, { casing: w });
  }
}

/**
 * A turn's arrow along pts, `w` wide. solid: turning now; hollow: the turn to come.
 * heads: 2 for a half turn.
 */
export function turnShape(ctx, pal, pts, w, solid, heads = 1) {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len.at(-1), head = w * 2.1, end = total - head * heads;
  const at = (d) => {
    let i = 1;
    while (i < len.length - 1 && len[i] < d) i++;
    const t = (d - len[i - 1]) / (len[i] - len[i - 1] || 1), a = pts[i - 1], b = pts[i], k = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], n: [-(b[1] - a[1]) / k, (b[0] - a[0]) / k] };
  };
  const left = [], right = [], tip = [];
  const both = (q, k) => { left.push([q.p[0] + q.n[0] * k, q.p[1] + q.n[1] * k]); right.push([q.p[0] - q.n[0] * k, q.p[1] - q.n[1] * k]); };
  for (let i = 0; i <= 16; i++) both(at((end * i) / 16), w / 2);
  for (let h = 0; h < heads; h++) {
    both(at(end + head * h), w * 1.25);
    if (h < heads - 1) both(at(end + head * (h + 1)), w * 0.42); else tip.push(at(total).p);
  }
  path(ctx, [...left, ...tip, ...right.reverse()]);
  ctx.lineJoin = "round";
  ctx.strokeStyle = pal.stage;
  ctx.lineWidth = w * 0.18 + 6;
  ctx.stroke();
  ctx.fillStyle = solid ? pal.ink : pal.stage;
  ctx.fill();
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = Math.max(1.5, w * 0.18);
  ctx.stroke();
}

/** A piece's tag, centred on (x, y): its stickers laid flat and joined, always in the same order. → [w, h] */
export function drawTag(ctx, pal, id, x, y, s, letters) {
  const homes = facesAt(id), w = homes.length * s + 4, h = s + 4;
  ctx.fillStyle = pal.stage;
  box(ctx, x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4, 7);
  ctx.fill();
  ctx.fillStyle = BODY;
  box(ctx, x - w / 2, y - h / 2, w, h, 5);
  ctx.fill();
  if (pal.rim) { ctx.strokeStyle = pal.rim; ctx.lineWidth = 1.25; ctx.stroke(); }
  homes.forEach((home, i) => {
    const cx = x - w / 2 + 2 + s * (i + 0.5), at = (a, b) => [cx + a * s, y - b * s];
    ctx.fillStyle = STICKERS[home];
    box(ctx, cx - s / 2 + 1, y - s / 2 + 1, s - 2, s - 2, 3);
    ctx.fill();
    if (letters) letterMark(ctx, pal, home, at, BODY, 0.75); else cutMark(ctx, home, at, s, BODY);
  });
  return [w, h];
}

/**
 * A few words on the stage at (x, y), kept inside its width w and height h. from: a point
 * they name, joined by a cased line.
 */
export function note(ctx, pal, text, x, y, align, [w, h], from = null) {
  ctx.font = `500 15px ${pal.font}`;
  const tw = ctx.measureText(text).width;
  y = Math.max(13, Math.min(y, h - 13));
  if (align === "left") x = Math.max(6, Math.min(x, w - tw - 10));
  if (align === "right") x = Math.min(w - 6, Math.max(x, tw + 10));
  if (align === "center") x = Math.max(tw / 2 + 6, Math.min(x, w - tw / 2 - 6));
  if (from) {
    path(ctx, [from, [x, y]], false);
    cased(ctx, 1.6, { casing: 2 });
    ctx.fillStyle = pal.stage;
    box(ctx, align === "left" ? x - 4 : align === "right" ? x - tw - 4 : x - tw / 2 - 4, y - 11, tw + 8, 22, 5);
    ctx.fill();
  }
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = pal.stage;
  ctx.lineWidth = 5;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = pal.ink;
  ctx.fillText(text, x, y);
}
