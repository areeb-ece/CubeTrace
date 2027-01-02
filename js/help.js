// Help: what the marks mean, how to read the moves, and the keys. Each is a list of
// elements with canvases on it, and a draw() that paints them with the stage's painters,
// so a mark here is the mark on the cube.
import { button, colourTag, h, surface } from "./ui.js";
import { palette } from "./palette.js";
import { roles } from "./lib/roles.js";
import { posIndex } from "./lib/rot.js";
import { applyMoves, solved } from "./lib/cube.js";
import { parseMoves } from "./lib/notation.js";
import { moveText } from "./lib/moves.js";
import { COLOUR_NAME } from "./lib/pieces.js";
import { resolve } from "./lib/lesson.js";
import { caseRun } from "./lib/run.js";
import { DEFAULT_CAMERA, projector, spine } from "./lib/scene.js";
import { capital } from "./lib/say.js";
import { paintStage, standOff } from "./views/cube.js";
import { drawTag, turnShape } from "./views/marks.js";
import { changeArrow, changeMark } from "./views/top.js";
import { animate, still, turnAt, turnTimes } from "./timing.js";

// ── the marks ──
const MARKS = [
  ["follow", "Following"], ["thread", "Where it just went"], ["home", "Its home"],
  ["away", "Moved away", "Solved, but out of its place for now"], ["next", "Next turn"], ["now", "Turning now"],
  ["twice", "Half turn"], ["point", "Pointing", "Or the answer you gave"], ["tag", "Its colours", "When some of them face away"],
];
const CUT_ORDER = ["D", "U", "F", "B", "L", "R"];
const CHANGE = [["go", "Goes to"], ["swap", "Swap places"], ["+", "Twisted clockwise"], ["−", "Twisted anticlockwise"], ["flip", "Flipped"]];

const FRONT = posIndex([0, 1, 1]), SLOT = posIndex([1, 0, 1]), LEFT = posIndex([-1, 1, 0]);
let example = null; // "Edge goes right": its first moves show every mark
const exampleRun = () => (example ??= caseRun(resolve({ method: "beginner", step: "second-layer", case: "sl-right" })));

function paintMark(g, id, s) {
  const { ctx, w, h: high, pal } = g, run = exampleRun(), edge = run.follow;
  // the cube, close up, with the place `pos` in the middle
  const close = (pos, unit, i, marks) => {
    const at = projector({ unit }).p(spine(pos)), view = projector({ unit, cx: w / 2 - at[0], cy: high / 2 - at[1] });
    paintStage(g, { state: run.states[i], view, roleOf: run.roleOf, up: run.up, letters: s.opts.letters, small: run.away(i), rim: 1.5, marks: { piece: null, hops: [], home: null, point: null, bare: true, ...marks } });
  };
  if (id === "follow") close(FRONT, 30, 0, { piece: edge });
  if (id === "home") close(SLOT, 30, 0, { home: SLOT });
  if (id === "away") close(SLOT, 20, 2, {});
  if (id === "point") close(FRONT, 30, 0, { point: FRONT });
  if (id === "thread") close(LEFT, 24, 1, { piece: edge, hops: [{ pos: FRONT, move: run.moves[0], t: 1 }] });
  if (id === "tag") drawTag(ctx, pal, edge, w / 2, high / 2, Math.min(w / 3.4, high / 2.6), s.opts.letters);
  if (["next", "now", "twice"].includes(id)) {
    const r = Math.min(w * 0.34, high * 0.62), pts = Array.from({ length: 21 }, (_, i) => { const a = ((200 + i * 7) * Math.PI) / 180; return [w / 2 + Math.cos(a) * r, high * 0.8 + Math.sin(a) * r]; });
    turnShape(ctx, pal, pts, 10, id === "now", id === "twice" ? 2 : 1);
  }
}
function paintChangeKey({ ctx, w, h: high }, id) {
  if (id === "go" || id === "swap") changeArrow(ctx, [w * 0.2, high / 2], [w * 0.8, high / 2], 9, id === "swap");
  else changeMark(ctx, id, w / 2, high / 2, 24);
}

/** s: the page's state. → { nodes, draw() } */
export function marksHelp(s) {
  const marks = MARKS.map(([id, name, more]) => ({ id, el: h("canvas", { "aria-hidden": "true" }), name, more }));
  const change = CHANGE.map(([id, name]) => ({ id, el: h("canvas", { "aria-hidden": "true" }), name }));
  return {
    nodes: [
      h("ul", { class: "marks" }, marks.map((m) => h("li", null, m.el, h("p", null, h("b", { text: m.name }), m.more)))),
      h("h3", { text: "The marks on the stickers" }),
      h("ul", { class: "cuts" }, CUT_ORDER.map((home) => h("li", null, colourTag(home), h("span", { text: capital(COLOUR_NAME[home]) })))),
      h("h3", { text: "Whole change, from above" }),
      h("ul", { class: "cuts", "data-change": true }, change.map((c) => h("li", null, c.el, h("span", { text: c.name })))),
    ],
    draw() {
      const pal = palette();
      for (const m of marks) { const g = surface(m.el); if (g) paintMark({ ...g, pal }, m.id, s); }
      for (const c of change) { const g = surface(c.el); if (g) paintChangeKey(g, c.id); }
    },
  };
}

// ── reading the moves ──
// A camera that shows the side a move turns: from the usual place the up, front and right
// faces are in sight; the others need the cube seen from the left, from behind or from below.
const CAMERAS = {
  front: DEFAULT_CAMERA, left: { ...DEFAULT_CAMERA, yaw: -DEFAULT_CAMERA.yaw },
  back: { ...DEFAULT_CAMERA, yaw: (148 * Math.PI) / 180 }, below: { ...DEFAULT_CAMERA, pitch: -DEFAULT_CAMERA.pitch },
};
const group = (name, camera) => ({ name, camera: CAMERAS[camera], moves: parseMoves(`${name} ${name}' ${name}2`) });
export const CARDS = [
  { title: "Pieces, not stickers", text: "A cube is 8 corners, 12 edges and 6 centres. The centres never move relative to each other. A piece keeps its stickers together, so a turn carries whole pieces." },
  { title: "U: up", text: "U turns the up face clockwise, seen from above. U' turns it back; U2 turns it twice.", groups: [group("U", "front")] },
  { title: "D: down", text: "D turns the down face clockwise, seen from below, so from the front it looks the other way. D' back; D2 twice.", groups: [group("D", "below")] },
  { title: "L: left", text: "L turns the left face clockwise, seen from the left, so from the front it looks the other way. L' back; L2 twice.", groups: [group("L", "left")] },
  { title: "R: right", text: "R turns the right face clockwise, seen from the right. R' turns it back; R2 turns it twice.", groups: [group("R", "front")] },
  { title: "F: front", text: "F turns the front face clockwise, seen from the front. F' turns it back; F2 turns it twice.", groups: [group("F", "front")] },
  { title: "B: back", text: "B turns the back face clockwise, seen from behind, so from the front it looks the other way. B' back; B2 twice.", groups: [group("B", "back")] },
  { title: "Slices: M E S", text: "The middle layers. M follows L, E follows D, S follows F: each turns the way that face does.", groups: [group("M", "left"), group("E", "below"), group("S", "front")] },
  { title: "Wide: r = Rw", text: "A lower-case face, or w after a capital, turns two layers: the face and the middle slice beside it. r is Rw; l, u, d, f, b work the same way.", groups: [group("r", "front")] },
  { title: "Rotations: x y z", text: "These turn the whole cube. x follows R, y follows U, z follows F.", groups: [group("x", "front"), group("y", "front"), group("z", "front")] },
];

/** One card: its own solved cube, which plays a move when its button is pressed. */
function card(c, s) {
  const words = h("p", { text: c.text });
  if (!c.groups) return { el: h("article", { class: "card" }, h("h3", { text: c.title }), words), draw() {} };
  const canvas = h("canvas", { role: "img", "aria-label": `A cube that plays the moves: ${c.title}` });
  let now = { camera: c.groups[0].camera, state: solved(), move: c.groups[0].moves[0], t: 0, rise: 0, solid: false }, stop = () => {};
  function draw() {
    const g = surface(canvas), { camera, state, move } = now;
    if (!g) return;
    paintStage({ ...g, pal: palette() }, {
      state, view: projector({ camera, unit: g.h / 5.9, cx: g.w / 2, cy: g.h / 2 }), roleOf: roles("all"), up: "U", letters: s.opts.letters, rim: 1.5,
      turn: { move, t: now.t, rise: standOff(now.rise) }, marks: { piece: null, hops: [], home: null, point: null, arrow: { move, solid: now.solid } },
    });
  }
  function play(move, camera) {
    stop();
    const times = turnTimes(move.q === 2), all = (times.lift + times.turn + times.drop) / s.opts.speed, end = applyMoves(solved(), [move]);
    const rest = () => { now = { camera, state: end, move, t: 0, rise: 0, solid: false }; };
    if (still()) { rest(); draw(); return; }
    now = { camera, state: solved(), move, t: 0, rise: 0, solid: true };
    stop = animate(all, (u) => { if (u < 1) Object.assign(now, turnAt(u * all * s.opts.speed, times)); else rest(); draw(); });
  }
  const rows = c.groups.map((g) => h("div", { class: "row", role: "group", "aria-label": `Play ${g.name}` }, g.moves.map((m) => button({ on: { click: () => play(m, g.camera) } }, moveText(m)))));
  return { el: h("article", { class: "card" }, h("h3", { text: c.title }), canvas, rows, words), draw, stop: () => stop() };
}
export function movesHelp(s) {
  const cards = CARDS.map((c) => card(c, s));
  return { nodes: [h("div", { class: "cards" }, cards.map((c) => c.el))], draw() { for (const c of cards) c.draw(); }, close() { for (const c of cards) c.stop?.(); } };
}

// ── the keys ──
const KEYS = [
  [null, [["Space", "Play or pause"], ["← →", "One move back or on"], ["[ ]", "Back or on to where a chunk starts or ends"]]],
  ["With the cube selected", [["Arrow keys", "Look around it. In a question, choose a place"], ["0", "Look from the front again"], ["Enter", "Answer"]]],
  ["In your own moves, with the cube selected", [["U D L R F B", "Turn that face. Add Shift to turn it back"], ["M E S x y z", "Middle layers and the whole cube, the same way"], ["Drag a sticker", "Turn its layer that way. Drag beside the cube to look around it"]]],
];
export const keysHelp = () => ({
  nodes: KEYS.map(([title, rows]) => [title && h("h3", { text: title }), h("dl", { class: "keys" }, rows.map(([k, what]) => [h("dt", { text: k }), h("dd", { text: what })]))]),
  draw() {},
});
