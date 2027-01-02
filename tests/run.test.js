// What the page says and shows at each moment of a run: the piece it follows, its home,
// the names of the F2L cases, the sentences after an answer, the strip's measurements and
// what is remembered. The sentences are checked against the cube, not against themselves.
import test from "node:test";
import assert from "node:assert/strict";
import { METHODS, F2L_GROUPS } from "../js/lib/content/index.js";
import { applyMoves, kindOf, solved, stickers, IDS } from "../js/lib/cube.js";
import { parseMoves } from "../js/lib/notation.js";
import { move } from "../js/lib/moves.js";
import { POS, posIndex } from "../js/lib/rot.js";
import { pieceName, slotWords } from "../js/lib/pieces.js";
import { firstSel, nextCase, resolve } from "../js/lib/lesson.js";
import { caseRun, chunkOfMove, makeRun } from "../js/lib/run.js";
import { lesson, whereTo } from "../js/lib/say.js";
import { filmLayout } from "../js/lib/film.js";
import { caption } from "../js/caption.js";
import { stageMoment } from "../js/moment.js";
import { readOptions, readPlace, saveOptions, savePlace } from "../js/prefs.js";

const ALL = METHODS.flatMap((m) => m.steps.flatMap((st) => st.cases.map((c) => ({ method: m.id, step: st.id, case: c.id }))));
const page = (sel, more = {}) => { const l = resolve(sel), run = caseRun(l); return { mode: "learn", opts: { names: true, ask: "move" }, sel, lesson: l, run, rung: 0, pos: 0, anim: null, follow: run.follow, hover: null, q: null, said: [], answered: false, ...more }; };

test("every case opens following a piece its step is about, which the moves carry", () => {
  for (const sel of ALL) {
    const run = caseRun(resolve(sel)), id = run.follow, where = `${sel.step}/${sel.case}`;
    assert.ok(run.matter.includes(id), `${where}: one that matters`);
    assert.ok(run.states.some((s) => s.pos[id] !== run.states[0].pos[id]), `${where}: it goes somewhere`);
    for (let i = 1; i <= run.n; i++) assert.ok(chunkOfMove(run, i), `${where}: move ${i} is in a chunk`);
  }
});

test("home is where a piece sits when the cube is solved as it is held then", () => {
  const run = makeRun({ start: solved(), moves: parseMoves("R U x y' F") }), still = makeRun({ start: solved(), moves: parseMoves("x y'") });
  for (const id of IDS) { assert.ok(run.isHome(0, id)); assert.equal(still.isHome(2, id), true, "turning the whole cube takes every home with it"); }
  const moved = IDS.filter((id) => !run.isHome(1, id));
  assert.deepEqual(moved.map((id) => pieceName(id)).sort(), IDS.filter((id) => kindOf(id) !== "centre" && POS[solved().pos[id]][0] === 1).map((id) => pieceName(id)).sort(), "R takes the right layer's pieces from home");
  assert.equal(whereTo(run, 1, IDS.find((id) => solved().pos[id] === posIndex([1, 1, 1]))), "up-front-right to up-back-right");
  assert.equal(whereTo(run, 1, IDS.find((id) => solved().pos[id] === posIndex([-1, 1, 1]))), "stays");
});

test("an F2L case's name is what the cube shows", () => {
  const f2l = METHODS[1].steps.find((s) => s.id === "f2l"), FACE = { "in front": "F", "on the right": "R", "at the back": "B", "on the left": "L" };
  for (const c of f2l.cases) {
    const at = stickers(c.start), colour = (face, r, k) => at.find((s) => s.face === face && s.row === r && s.col === k).home;
    const top = { F: [2, 1], R: [1, 2], B: [0, 1], L: [1, 0] }, head = F2L_GROUPS.find((g) => g.id === c.group).name;
    if (head.startsWith("White")) {
      const white = { "White up": ["U", 2, 2], "White in front": ["F", 0, 2], "White on the right": ["R", 0, 0] }[head];
      assert.equal(colour(...white), "U", `${c.name}: white`);
      const [, where, up] = c.label.match(/^Edge (.+), (green|orange) up$/);
      assert.equal(colour("U", ...top[FACE[where]]), up === "green" ? "F" : "L", `${c.name}: the edge`);
    }
    assert.equal(c.name.toLowerCase(), `${head}: ${c.label}`.toLowerCase());
  }
  assert.equal(new Set(f2l.cases.map((c) => c.name)).size, 41);
});

test("the next case goes through a whole method, once each, and ends", () => {
  for (const m of METHODS) {
    const seen = [];
    for (let sel = firstSel(m.id); sel; sel = nextCase(sel)) seen.push(sel.step + "/" + sel.case);
    assert.deepEqual(seen, m.steps.flatMap((s) => s.cases.map((c) => s.id + "/" + c.id)));
  }
});

test("the reason after a wrong answer is true, whatever was answered", () => {
  const slot = Object.fromEntries(IDS.map((_, pos) => [slotWords(pos), pos]));
  let turned = 0, outside = 0, stayed = 0;
  for (const sel of ALL.slice(0, 40)) {
    const run = caseRun(resolve(sel)), id = run.follow;
    run.moves.forEach((m, i) => {
      const s = run.states[i], answer = run.states[i + 1].pos[id];
      for (const guess of IDS.map((_, p) => p).filter((p) => kindOf(p) === kindOf(id) && p !== answer)) {
        const said = lesson(s, m, id, guess);
        let hit;
        if ((hit = said.match(/^(.+) is where (.+) would take it\.$/))) { turned++; assert.equal(applyMoves(s, parseMoves(hit[2])).pos[id], slot[hit[1].toLowerCase()]); }
        else if ((hit = said.match(/^(.+) is where it started\./))) { stayed++; assert.equal(s.pos[id], guess); }
        else if (/isn't in the layers? that/.test(said)) { outside++; assert.ok(!m.layers.includes(POS[guess][m.axis])); }
        else assert.equal(said, "", "or nothing at all");
      }
    });
  }
  assert.ok(turned > 100 && outside > 100 && stayed > 100, `each kind is said: ${turned}, ${outside}, ${stayed}`);
  assert.equal(lesson(solved(), move("U", 1), IDS.find((id) => solved().pos[id] === posIndex([0, 1, 1])), posIndex([0, 1, -1])), "Up-back is where U2 would take it.");
});

test("there is a sentence at every moment of every case, and it ends with Finished", () => {
  for (const sel of ALL) {
    const s = page(sel);
    for (s.pos = 0; s.pos <= s.run.n; s.pos++) {
      const c = caption(s, false), said = [c.bold, c.text, ...(c.lines || [])].filter(Boolean).join(" ");
      assert.ok(said || (c.start && c.piece != null), `${sel.case} at ${s.pos}`); // an F2L case starts with its piece alone: its name says the rest
      assert.ok(!/undefined|null|NaN/.test([said, c.why, c.big].join(" ")), said);
      assert.equal(c.bold === "Finished", s.pos === s.run.n);
    }
  }
});

test("marks: what was just done and what comes next are never both solid, and a question hides the answer", () => {
  const sel = { method: "beginner", step: "second-layer", case: "sl-right" }, s = page(sel, { pos: 3 });
  let m = stageMoment(s, 600, 500).marks;
  assert.equal(m.hops.length, 1, "the last hop");
  assert.equal(m.arrow.solid, false);
  m = stageMoment({ ...s, pos: 4, anim: { i: 3, t: 0.5, rise: 1, dir: 1 } }, 600, 500).marks;
  assert.equal(m.arrow.solid, true);
  const q = { phase: "ask", from: 3, to: 4, piece: s.follow, guess: null, hint: false };
  m = stageMoment({ ...s, rung: 2, q }, 600, 500).marks;
  assert.deepEqual([m.arrow, m.home, m.hops.length, m.guess], [null, null, 0, null]);
  assert.ok(stageMoment({ ...s, rung: 1, q: { ...q, hint: true } }, 600, 500).marks.arrow, "with a hint, the arrow");
  m = stageMoment({ ...s, rung: 3 }, 600, 500).marks;
  assert.equal(m.arrow, null, "on your cube, nothing of the next turn");
  m = stageMoment({ ...s, pos: s.run.n }, 600, 500).marks;
  assert.ok(m.knot && m.hops.length > 1, "at the end, the whole thread");
});

test("the strip: frames in order with room between chunks, letters at every size", () => {
  const chunks = [{ start: 0, end: 4 }, { start: 4, end: 8 }];
  for (const [w, h] of [[320, 568], [390, 664], [390, 844], [844, 390], [1024, 768], [1440, 900]]) {
    const f = filmLayout(8, chunks, w, h);
    for (let i = 1; i <= 8; i++) assert.ok(f.x[i] >= f.x[i - 1] + f.w, "no frame lies on another");
    assert.ok(f.x[5] - f.x[4] > f.x[4] - f.x[3], "a gap where a chunk starts");
    assert.ok(f.x[8] + f.w <= f.W && f.mv > 0);
    assert.equal(f.tiny, f.pic === 0);
    assert.ok(f.H < h * 0.45, `${w}×${h}: the cube keeps the room`);
  }
});

test("what is remembered: old entries open, nonsense falls back, unknown fields are kept", () => {
  const box = new Map();
  globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  try {
    assert.equal(readOptions().names, true);
    assert.equal(readPlace().mode, "learn");
    box.set("cubetrace.options", JSON.stringify({ v: 1, letters: true, mirrors: false, spring: false, speed: 0.5, roleSet: "oll", full: true, netChange: true, other: 7 }));
    const o = readOptions();
    assert.deepEqual([o.letters, o.spring, o.speed, o.roleSet, o.full, o.netChange, o.hidden, o.beside], [true, false, 0.5, "oll", true, true, false, "auto"]);
    saveOptions({ ...o, speed: 2 });
    const kept = JSON.parse(box.get("cubetrace.options"));
    assert.deepEqual([kept.v, kept.mirrors, kept.other, kept.speed], [1, false, 7, 2]);
    for (const bad of ["[]", "3", "{", '{"v":9,"letters":true}', '{"v":1,"letters":"yes","speed":7}']) { box.set("cubetrace.options", bad); const r = readOptions(); assert.deepEqual([r.letters, r.speed], [false, 1], bad); }
    box.set("cubetrace.sel", JSON.stringify({ v: 1, mode: "predict", method: "cfop", step: "pll", case: "pll-T" }));
    assert.equal(readPlace().rung, 2, "Predict is From memory now");
    savePlace("explore", { method: "cfop", step: "pll", case: "pll-T" });
    assert.deepEqual(JSON.parse(box.get("cubetrace.sel")), { v: 1, mode: "explore", method: "cfop", step: "pll", case: "pll-T" });
    assert.equal(readPlace().mode, "explore");
  } finally { delete globalThis.localStorage; }
});
