// The stage and the view beside it: drawing them, and everything a pointer or a key does
// on them. Looking round belongs here, because nothing else on the page depends on it.
import { asking, flatMoment, pieceNow, stageMoment } from "./moment.js";
import { kindOf, occupant } from "./lib/cube.js";
import { capital } from "./lib/say.js";
import { slotWords } from "./lib/pieces.js";
import { inside, dragMove, projector, DEFAULT_CAMERA } from "./lib/scene.js";
import { canvasName } from "./lib/describe.js";
import { moveText } from "./lib/moves.js";
import { paintCube, paintStage } from "./views/cube.js";
import { paintNet } from "./views/net.js";
import { paintTop } from "./views/top.js";
import { paintTwistThumb } from "./views/twists.js";
import { palette } from "./palette.js";
import { moveForKey } from "./keys.js";
import { surface } from "./ui.js";
import { animate, easeOut, ease, tokenMs } from "./timing.js";

const DRAG = 7; // pixels before a press is a drag
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const VIEW_NAME = { cube: "The cube", net: "The cube flattened, every sticker at once", top: "The last layer from above", twists: "The top corners' twists" };

/**
 * els: { main, side, aim (the live region that speaks a place) }. layout(): { phone, thumb,
 * beside (what is beside the stage, or null), out (should the hidden faces be out?) }.
 * act: { answer(pos), follow(id), turn(text) }.
 */
export function mountStage(els, s, layout, act) {
  const look = { yaw: 0, pitch: 0, roll: 0 };
  let thumbBox = null, out = 0, outTo = 0, held = false, stop = () => {}, slide = () => {}, hits = { main: [], side: [] };

  /** Draws one view filling a canvas. */
  function paint(g, kind, main) {
    const { phone, thumb } = layout();
    if (kind === "net") return paintNet(g, { ...flatMoment(s, "net", main), plain: !main && thumb, margin: main ? Math.max(20, (g.h - 620) / 2, (g.w - 820) / 2) : undefined });
    if (kind === "top") return paintTop(g, { ...flatMoment(s, "top", main), plain: !main && thumb, margin: main ? Math.max(20, (Math.min(g.w, g.h) - 340) / 2) : undefined });
    if (kind === "twists") { paintTwistThumb(g, flatMoment(s, "net", false).state, s.run.holding); return []; }
    if (main) return paintStage(g, { ...stageMoment(s, g.w, g.h, { phone, out, look, held }), keepOff: thumbBox });
    const p = flatMoment(s, "cube", false);
    return paintCube(g, { ...p, view: projector({ camera: DEFAULT_CAMERA, unit: Math.min(g.w, g.h) / 5, cx: g.w / 2, cy: g.h / 2 }), rim: 1.5 });
  }
  function draw() {
    const pal = palette(), { beside } = layout();
    const a = s.view === "twists" ? null : surface(els.main), b = beside ? surface(els.side) : null;
    hits = { main: a ? paint({ ...a, pal }, s.view, true) || [] : [], side: b ? paint({ ...b, pal }, beside, false) || [] : [] };
  }
  /** What the canvases are called, and whether the hidden faces should be out. */
  function render() {
    const { beside, thumb, out: want } = layout(), name = VIEW_NAME[s.view];
    els.main.setAttribute("aria-label", asking(s) ? `${name}. Arrow keys choose a place, Enter answers.` : s.view === "cube" ? `${name}. Arrow keys look around it, 0 goes back.` : `${name}.`);
    if (beside) els.side.setAttribute("aria-label", canvasName(VIEW_NAME[beside], "", s.anim ? s.anim.i : s.pos, s.anim ? 0.5 : 0, s.run.n));
    thumbBox = null;
    if (thumb && beside) { const a = els.main.getBoundingClientRect(), b = els.side.getBoundingClientRect(); thumbBox = [(b.left + b.right) / 2 - a.left, (b.top + b.bottom) / 2 - a.top, b.width / 2 + 12].map(Math.round); }
    if (want === outTo) return;
    outTo = want;
    slide();
    const from = out;
    slide = animate(tokenMs("--switch"), (u) => { out = from + (want - from) * easeOut(u); draw(); });
  }

  const settle = () => { stop(); stop = () => {}; };
  function springBack() {
    settle();
    const { yaw, pitch } = look;
    stop = animate(tokenMs("--spring"), (u) => { const k = 1 - easeOut(u); look.yaw = yaw * k; look.pitch = pitch * k; draw(); });
  }
  /** The cube turned over in the hand: white up to yellow up, green staying in front. */
  function turnOver() {
    settle();
    look.yaw = look.pitch = 0;
    stop = animate(tokenMs("--over"), (u) => { look.roll = u < 1 ? Math.PI * (1 - ease(u)) : 0; draw(); });
  }
  const turnBy = (yaw, pitch) => { look.yaw = clamp(yaw, -2.6, 2.6); look.pitch = clamp(pitch, -1.4, 1); };

  // ── pointing ──
  const hitAt = (canvas, e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    return (canvas === els.main ? hits.main : hits.side).findLast((q) => inside(q.poly, x, y)) ?? null;
  };
  const point = (pos) => { if (pos !== s.hover) { s.hover = pos; draw(); } };
  function choose(pos) {
    if (asking(s)) { act.answer(pos); return; }
    if (s.anim || s.q) return;
    const id = occupant(s.run.states[s.pos])[pos];
    if (kindOf(id) !== "centre") act.follow(id);
  }
  for (const canvas of [els.main, els.side]) {
    const main = canvas === els.main;
    let press = null;
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      settle();
      if (look.roll) { look.roll = 0; draw(); }
      press = { x: e.clientX, y: e.clientY, yaw: look.yaw, pitch: look.pitch, hit: hitAt(canvas, e), dragged: false };
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!press) { if (e.pointerType !== "touch") point(hitAt(canvas, e)?.pos ?? null); return; }
      if (!main || s.view !== "cube") return;
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (!press.dragged) {
        if (Math.hypot(dx, dy) <= DRAG) return;
        press.dragged = true;
        canvas.setPointerCapture(e.pointerId);
        s.hover = null;
        // in your own moves a drag that starts on the cube turns that layer
        if (s.mode === "explore" && press.hit && !s.anim && !s.error) {
          const m = dragMove(s.run.states[s.pos], press.hit, [dx, dy], { ...DEFAULT_CAMERA, yaw: DEFAULT_CAMERA.yaw + look.yaw, pitch: DEFAULT_CAMERA.pitch + look.pitch });
          press.hit = null;
          press.turned = true;
          if (m) act.turn(moveText(m));
          return;
        }
        held = true;
      }
      if (press.turned) return;
      turnBy(press.yaw - dx * 0.009, press.pitch + (e.pointerType === "touch" && s.mode === "learn" ? 0 : dy * 0.008));
      draw();
    });
    const end = (e) => {
      const was = press;
      press = null;
      if (!was) return;
      held = false;
      if (was.dragged) { if (!was.turned) { if (s.opts.spring) springBack(); else draw(); } return; }
      const hit = e.type === "pointerup" ? hitAt(canvas, e) : null;
      if (hit) choose(hit.pos);
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("pointerleave", () => { if (!press) point(null); });
  }

  // ── keys on the stage ──
  /** Move the corners to the nearest place, in that direction, where this kind of piece can sit. */
  function aim([dx, dy]) {
    const kind = kindOf(pieceNow(s)), places = new Map();
    for (const q of hits.main.toReversed()) if (kindOf(q.pos) === kind && !places.has(q.pos)) places.set(q.pos, [0, 1].map((k) => q.poly.reduce((n, p) => n + p[k], 0) / q.poly.length));
    const at = places.get(s.hover);
    let best = at ? null : { pos: places.keys().next().value };
    if (at) for (const [pos, [x, y]] of places) {
      const along = (x - at[0]) * dx + (y - at[1]) * dy, aside = Math.abs((x - at[0]) * dy) + Math.abs((y - at[1]) * dx);
      if (along > 4 && (!best || along + 2 * aside < best.score)) best = { pos, score: along + 2 * aside };
    }
    if (best) s.hover = best.pos;
    els.aim.textContent = s.hover == null ? "" : capital(slotWords(s.hover));
    draw();
  }
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  els.main.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = ARROWS[e.key], mv = s.mode === "explore" && moveForKey(e);
    if (dir && asking(s)) aim(dir);
    else if (dir && s.view === "cube") { settle(); turnBy(look.yaw - dir[0] * 0.26, look.pitch - dir[1] * 0.2); draw(); }
    else if (e.key === "Enter" && s.hover != null) choose(s.hover);
    else if (e.key === " " && s.hover != null && asking(s)) choose(s.hover);
    else if (e.key === "0") springBack();
    else if (mv) act.turn(mv);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  els.main.addEventListener("blur", () => point(null));

  return {
    draw, render, turnOver,
    /** How the cube is being looked at, for a picture of it. */
    look: () => ({ yaw: look.yaw, pitch: look.pitch }),
  };
}
