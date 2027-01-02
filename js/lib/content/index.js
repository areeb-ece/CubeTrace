// Puts the content together: methods → steps → cases, each case with its parsed
// algorithm, its parts as move ranges, and the state it starts from (the step's holding
// with the algorithm undone, so a case can never disagree with its algorithm).
import { parse, format } from "../notation.js";
import { caseOf, mirrorLR, mirrorFR, keyModUAlg } from "../algebra.js";
import { HOLDINGS } from "../roles.js";
import { POS } from "../rot.js";
import { IDS, stickerHome, reorient } from "../cube.js";
import { posIndex } from "../rot.js";
import { twistAt, flipAt } from "../pieces.js";
import { BEGINNER } from "./beginner.js";
import { CROSS, CFOP_STEPS, TWO_LOOK_PARTS } from "./cfop.js";
import { F2L, F2L_CONCEPTS } from "./f2l.js";
import { OLL, OLL_GROUPS, OCLL_NAMES, OLL_2LOOK_EDGES } from "./oll.js";
import { PLL, PLL_2LOOK } from "./pll.js";

/** A case from parts or a plain algorithm: { alg, moves, parts: [{ start, end, role, caption, pair }] }. */
function build(c, holding) {
  const parts = c.parts || TWO_LOOK_PARTS[c.alg] || null;
  const text = parts ? parts.map((x) => x.moves).join(" ") : c.alg;
  const moves = parse(text).moves;
  let at = 0;
  const ranges = parts && parts.map((x) => {
    const n = parse(x.moves).moves.length;
    const r = { start: at, end: at + n, role: x.role ?? null, caption: x.caption || "", ...(x.pair !== undefined ? { pair: x.pair } : {}) };
    at += n;
    return r;
  });
  // `from`: the case is where another algorithm's case leaves off (a dot only reaches an
  // L or a line; one corner can't be twisted on its own)
  const start = c.from ? caseOf(parse(c.from).moves, HOLDINGS[holding]) : caseOf(moves, HOLDINGS[holding]);
  return { ...c, alg: format(moves), moves, parts: ranges, start };
}

// F2L: each case's group and name, read off its start state. The rule: with the corner above
// its slot, as every case starts, say where its white is, where the edge is, and which of
// the edge's colours faces up. The heading carries the first part, the picture the rest.
export const F2L_GROUPS = [
  { id: "up-white-up", name: "White up" },
  { id: "up-white-front", name: "White in front" },
  { id: "up-white-right", name: "White on the right" },
  { id: "corner-slot", name: "Corner in slot" },
  { id: "edge-slot", name: "Edge in slot" },
  { id: "both-slot", name: "Both in slot" },
];
const WHITE = { U: "white up", D: "corner right", F: "white in front", R: "white on the right", L: "white on the left" };
const EDGE_AT = { F: "in front", R: "on the right", B: "at the back", L: "on the left" };
/**
 * s: a case's start state; left: it is the front-left slot's (the mirror image).
 * → { group, label ("Edge on the right, green up"), name ("White up: edge on the right,
 * green up"), order }
 */
export function f2lWords(s, left = false) {
  const side = left ? -1 : 1, here = (y) => (id) => { const p = POS[HOLDINGS.yellowUp.pos[id]]; return p[0] === side && p[2] === 1 && p[1] === y; };
  const corner = IDS.find(here(-1)), edge = IDS.find(here(0)), onTop = (s, id) => POS[s.pos[id]][1] === 1;
  const white = [..."UDFRL"].find((f) => stickerHome(s, corner, f) === "U"), e = POS[s.pos[edge]];
  const at = e[2] === 1 ? "F" : e[2] === -1 ? "B" : e[0] === 1 ? "R" : "L", green = (face) => stickerHome(s, edge, face) === "F", up = green("U") ? "green up" : `${left ? "red" : "orange"} up`;
  const order = "UDFRL".indexOf(white) * 100 + (onTop(s, corner) ? "FRBL".indexOf(at) : 0) * 10 + (green(onTop(s, edge) ? "U" : "F") ? 0 : 1);
  const [group, label] = !onTop(s, corner) ? [onTop(s, edge) ? 3 : 5, `${WHITE[white]}, ${onTop(s, edge) ? up : green("F") ? "edge right" : "edge flipped"}`]
    : !onTop(s, edge) ? [4, `${WHITE[white]}, ${green("F") ? "edge right" : "edge flipped"}`]
    : [white === "U" ? 0 : white === "F" ? 1 : 2, `edge ${EDGE_AT[at]}, ${up}`];
  const head = group === 2 && left ? "White on the left" : F2L_GROUPS[group].name;
  return { group: F2L_GROUPS[group].id, label: label[0].toUpperCase() + label.slice(1), name: `${head}: ${label}`, order };
}

// Where the front-right pair is (the cube as the algorithms hold it from solved).
const PC = posIndex([1, -1, 1]), PE = posIndex([1, 0, 1]);
function pairKey(s) { s = reorient(s); return `${s.pos[PC]}.${twistAt(s, s.pos[PC])}|${s.pos[PE]}.${flipAt(s, s.pos[PE])}`; }

function f2lStep() {
  const step = CFOP_STEPS.f2l;
  const cases = F2L.map((alg, i) => build({ id: `f2l-${i + 1}`, alg }, "yellowUp"));
  for (const c of cases) Object.assign(c, f2lWords(c.start), { recognition: "" }); // the name says it all
  cases.sort((a, b) => F2L_GROUPS.findIndex((g) => g.id === a.group) - F2L_GROUPS.findIndex((g) => g.id === b.group) || a.order - b.order);
  // partners through the slot's diagonal: the same pair position, mirrored
  const byKey = new Map(cases.map((c) => [keyModUAlg(c.moves, { part: pairKey }), c]));
  for (const c of cases) { const m = byKey.get(keyModUAlg(mirrorFR(c.moves), { part: pairKey })); c.diagonal = m && m !== c ? m.id : null; }
  for (const c of cases) c.mirrorAlg = format(mirrorLR(c.moves));
  return { ...step, groups: F2L_GROUPS, concepts: F2L_CONCEPTS, cases };
}

function ollStep() {
  const cases = [];
  for (const g of OLL_GROUPS) for (const n of g.cases) cases.push(build({ id: `oll-${n}`, number: n, name: OCLL_NAMES[n] ? `OLL ${n} (${OCLL_NAMES[n]})` : `OLL ${n}`, label: OCLL_NAMES[n] ? `${n} ${OCLL_NAMES[n]}` : String(n), alg: OLL[n], group: g.id, recognition: g.note }, "yellowUp"));
  return { ...CFOP_STEPS.oll, groups: OLL_GROUPS.map(({ id, name }) => ({ id, name })), cases };
}
function oll2Step() {
  const edges = OLL_2LOOK_EDGES.map((c) => build({ ...c, id: `oll2-${c.id}`, group: "edges", goal: "oll-edges", also: c.same ? `oll-${c.same}` : null }, "yellowUp"));
  const corners = Object.entries(OCLL_NAMES).map(([n, name]) => build({ id: `oll2-${name.toLowerCase()}`, name, alg: OLL[n], group: "corners", also: `oll-${n}` }, "yellowUp"));
  edges.find((c) => c.id === "oll2-line").also = "yellow-cross";
  return { ...CFOP_STEPS.oll2, groups: [{ id: "edges", name: "Edges: the yellow cross" }, { id: "corners", name: "Corners" }], cases: [...edges, ...corners] };
}
function pllStep() {
  return { ...CFOP_STEPS.pll, cases: PLL.map((c) => build({ ...c, id: `pll-${c.id}`, name: `${c.id} perm`, label: c.id, group: c.kind }, "yellowUp")), groups: [{ id: "edges", name: "Edges only" }, { id: "corners", name: "Corners only" }, { id: "both", name: "Corners and edges" }] };
}
function pll2Step() {
  const cases = PLL_2LOOK.map((c) => build({ ...c, id: `pll2-${c.id}`, group: c.id.startsWith("corners") ? "corners" : "edges", goal: c.id.startsWith("corners") ? "pll-corners" : "solved", also: `pll-${c.same}` }, "yellowUp"));
  return { ...CFOP_STEPS.pll2, groups: [{ id: "corners", name: "Corners" }, { id: "edges", name: "Edges" }], cases };
}

export const METHODS = [
  { ...BEGINNER, steps: BEGINNER.steps.map((s) => ({ ...s, cases: s.cases.map((c) => build(c, s.holding)) })) },
  {
    id: "cfop", name: "CFOP",
    steps: [
      { ...CFOP_STEPS.cross, intro: CROSS.intro, cases: CROSS.cases.map((c) => build(c, "yellowUp")) },
      f2lStep(), oll2Step(), pll2Step(), ollStep(), pllStep(),
    ],
  },
];

/** Every case, by id, with its method and step. */
export const CASES = new Map();
for (const m of METHODS) for (const s of m.steps) for (const c of s.cases) CASES.set(c.id, { method: m, step: s, case: c });
