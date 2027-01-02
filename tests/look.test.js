// Finding a case by what you see: the patterns are read off the cases' own starts.
import test from "node:test";
import assert from "node:assert/strict";
import { LOOK, fits, sidePatterns, topCorners, topEdges } from "../js/lib/look.js";
import { METHODS } from "../js/lib/content/index.js";
import { applyMoves } from "../js/lib/cube.js";
import { parseMoves } from "../js/lib/notation.js";

const step = (id) => METHODS.flatMap((m) => m.steps).find((s) => s.id === id);
const ids = (stepId, answers) => step(stepId).cases.filter((c) => fits(stepId, c, answers)).map((c) => c.label || c.name);
const pll = Object.fromEntries(step("pll").cases.map((c) => [c.label, sidePatterns(c.start)]));

test("a side's pattern is what the recognition text says it is", () => {
  assert.deepEqual(pll.H, { F: "head", R: "head", B: "head", L: "head" });
  assert.equal(pll.T.L, "head");
  assert.equal(pll.F[Object.keys(pll.F).find((f) => pll.F[f] === "solid")], "solid");
  assert.equal(Object.values(pll.F).filter((p) => p === "mixed").length, 3, "one bar, and three sides with nothing");
  assert.deepEqual(pll.Na, { F: "right", R: "right", B: "right", L: "right" }, "facing each side, a block at its right end");
  assert.deepEqual(pll.Nb, { F: "left", R: "left", B: "left", L: "left" });
  assert.equal(pll.Ja.F, "solid");
  assert.equal(pll.Ja.R, "left");
  assert.equal(pll.Jb.L, "solid");
});

test("two sides find a PLL case whichever way round the cube is held", () => {
  for (const c of step("pll").cases) for (const turn of ["", "U", "U2", "U'"]) {
    const p = sidePatterns(applyMoves(c.start, parseMoves(turn))), hit = fits("pll", c, { front: p.F, right: p.R });
    assert.ok(hit, `${c.name} after ${turn || "nothing"}`);
    assert.equal(hit.sides.length, 2);
    const own = sidePatterns(c.start);
    assert.deepEqual(hit.sides.map((f) => own[f]), [p.F, p.R], "the marked sides are the ones described");
  }
});

test("the questions narrow a step down, and clearing them brings every case back", () => {
  assert.deepEqual(ids("pll", { front: "solid", right: "solid" }), [], "solved isn't a case");
  for (const [id, { questions }] of Object.entries(LOOK)) {
    const { cases } = step(id);
    assert.ok(cases.length > 6, `${id}: only big steps ask`);
    assert.equal(ids(id, {}).length, cases.length);
    for (const q of questions) for (const o of q.options) assert.ok(ids(id, { [q.id]: o.id }).length > 0, `${id}: ${q.text} ${o.text} finds something`);
    // one question's answers share every case out (PLL's sides overlap: any way round counts)
    if (id !== "pll") for (const q of questions) assert.equal(q.options.reduce((n, o) => n + ids(id, { [q.id]: o.id }).length, 0), cases.length, `${id}: ${q.text}`);
  }
});

test("OLL's answers match the groups the cases are taught in", () => {
  for (const c of step("oll").cases) {
    const e = topEdges(c.start), n = topCorners(c.start);
    if (c.group === "dot") assert.equal(e, "none");
    if (c.group === "cross") assert.equal(e, "all");
    if (c.group === "line") assert.equal(e, "line");
    if (c.group === "corners") assert.equal(n, "4");
  }
  assert.ok(ids("oll", { edges: "all", corners: "1" }).some((n) => n.includes("Sune")));
});
