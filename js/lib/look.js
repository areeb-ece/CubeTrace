// Finding a case by what you see: the questions a big step asks, and which of its cases
// fit the answers. Everything is read off each case's start, so it can't disagree with it.
import { IDS, kindOf, stickerHome } from "./cube.js";
import { POS, posIndex } from "./rot.js";
import { READ } from "./cubies.js";

const ROUND = ["F", "R", "B", "L"]; // the sides, each on the right of the one before
const TOP = IDS.filter((id) => POS[id][1] === 1);
const top = (kind) => TOP.filter((p) => kindOf(p) === kind);
const at = (s) => { const who = []; for (const id of IDS) who[s.pos[id]] = id; return (p, face) => stickerHome(s, who[p], face); };

/** The three top stickers of a side, left to right as you face it. */
const row = (seen, face) => [-1, 0, 1].map((k) => seen(posIndex(READ[face][0].map((v, i) => v * k + (i === 1 ? 1 : 0) + FACING[face][i])), face));
const FACING = { F: [0, 0, 1], R: [1, 0, 0], B: [0, 0, -1], L: [-1, 0, 0] };
const patternOf = ([a, b, c]) => (a === b && b === c ? "solid" : a === c ? "head" : a === b ? "left" : b === c ? "right" : "mixed");
/** Which stickers share a colour on each side of the top layer: { F, R, B, L }. */
export const sidePatterns = (s) => { const seen = at(s); return Object.fromEntries(ROUND.map((f) => [f, patternOf(row(seen, f))])); };

/** The yellow edges on top: "none", "line", "corner" or "all". */
export function topEdges(s) {
  const seen = at(s), up = top("edge").filter((p) => seen(p, "U") === "D").map((p) => POS[p]);
  return up.length < 2 ? "none" : up.length > 2 ? "all" : up[0][0] === -up[1][0] && up[0][2] === -up[1][2] ? "line" : "corner";
}
/** How many corners have yellow on top. */
export const topCorners = (s) => { const seen = at(s); return String(top("corner").filter((p) => seen(p, "U") === "D").length); };

const words = (...list) => list.map(([id, text]) => ({ id, text }));
// bars: how a pattern is drawn, a square per sticker: full, half or empty
const SIDES = [
  { id: "solid", text: "Solid", bars: "111" }, { id: "head", text: "Headlights", bars: "101" }, { id: "left", text: "Block on the left", bars: "110" },
  { id: "right", text: "Block on the right", bars: "011" }, { id: "mixed", text: "All different", bars: "1h0" },
];
const EDGES = { id: "edges", text: "Yellow edges on top", options: words(["none", "None"], ["line", "Line"], ["corner", "Corner"], ["all", "All"]) };

/**
 * step id → { ask (said above the questions, or null), questions: [{ id, text, options }],
 * none (when nothing fits) }. Steps with six cases or fewer have none: the pictures do.
 */
export const LOOK = {
  pll: {
    ask: "On the two sides you can see, which stickers share a colour?", none: "No case has those two sides. Check them again.",
    questions: [{ id: "front", text: "Facing you", options: SIDES }, { id: "right", text: "On its right", options: SIDES }],
  },
  oll: {
    none: "No case has that top. Check it again.",
    questions: [EDGES, { id: "corners", text: "Yellow corners on top", options: words(["0", "0"], ["1", "1"], ["2", "2"], ["4", "4"]) }],
  },
  // its edges come first and its corners after, so only the edges can be asked about
  oll2: { none: "", questions: [EDGES] },
  f2l: {
    none: "",
    questions: [
      { id: "white", text: "The corner's white", options: words(["up", "Up"], ["side", "On the side"], ["slot", "In the slot"]) },
      { id: "edge", text: "The edge", options: words(["top", "On top"], ["slot", "In the slot"]) },
    ],
  },
};

/**
 * Does a case fit the answers ({ question id: option id }, unanswered ones missing)?
 * → null, or { sides }: the sides of its picture that were described.
 */
export function fits(stepId, c, answers) {
  const { front, right, edges, corners, white, edge } = answers;
  if (stepId === "pll") {
    if (!front && !right) return { sides: [] };
    const p = sidePatterns(c.start), i = ROUND.findIndex((f, k) => (!front || p[f] === front) && (!right || p[ROUND[(k + 1) % 4]] === right));
    return i < 0 ? null : { sides: [front && ROUND[i], right && ROUND[(i + 1) % 4]].filter(Boolean) };
  }
  const where = { "up-white-up": ["up", "top"], "up-white-front": ["side", "top"], "up-white-right": ["side", "top"], "corner-slot": ["slot", "top"], "edge-slot": [null, "slot"], "both-slot": ["slot", "slot"] }[c.group];
  const ok = stepId === "f2l"
    ? (!white || white === (where[0] ?? (c.label.startsWith("White up") ? "up" : "side"))) && (!edge || edge === where[1])
    : (!edges || edges === topEdges(c.start)) && (!corners || corners === topCorners(c.start));
  return ok ? { sides: [] } : null;
}
