// The colours, in both schemes: text and edges on the grounds they're used on, and the
// stickers against the cube's body, their cut marks and each other. The figures are the
// ones measured for the design (PRODUCT.md).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { BODY, CORE, STICKERS, LETTERS, CUTS, mutedColour, mutedMark } from "../js/palette.js";
import { contrast, deltaE } from "../js/lib/colour.js";

const read = (file) => fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
const tokens = read("css/tokens.css");
const schemes = Object.fromEntries([...tokens.matchAll(/\[data-theme="(\w+)"\] \{([^}]*)\}/g)].map(([, name, body]) =>
  [name, Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()]))]));
const faces = Object.keys(STICKERS).sort();

test("there are two schemes, with the same tokens", () => {
  assert.deepEqual(Object.keys(schemes), ["light", "dark"]);
  assert.deepEqual(Object.keys(schemes.light), Object.keys(schemes.dark));
});

for (const [name, v] of Object.entries(schemes)) {
  const over = (a, b, least, what) => { const c = contrast(a, b); assert.ok(c >= least, `${name}: ${what} is ${c.toFixed(2)}:1, needs ${least}`); };

  test(`text and edges are readable in ${name}`, () => {
    for (const ground of ["stage", "band", "sheet"]) {
      over(v.ink, v[ground], 4.5, `--ink on --${ground}`);
      over(v.ink2, v[ground], 4.5, `--ink2 on --${ground}`);
      over(v.line, v[ground], 3, `--line on --${ground}`);
    }
    for (const text of ["ink", "ink2"]) over(v[text], v.press, 4.5, `--${text} on a hovered button`);
    for (const ground of ["ink", "ink2"]) over(v.on, v[ground], 4.5, `--on on --${ground}`);
  });

  test(`the drawing holds up in ${name}`, () => {
    if (v.rim === "none") over(BODY, v.stage, 3, "the body on the stage"); else over(v.rim, v.stage, 3, "the rim on the stage");
    for (const ground of ["paper", "tint"]) over(v.ink, v[ground], 3, `the thread on --${ground}`);
    over(v.line, v.paper, 3, "a line-drawn cube's lines");
  });

  test(`kept and ignored stickers hold up in ${name}`, () => {
    const muted = Object.fromEntries(faces.map((f) => [f, mutedColour(STICKERS[f], v.mute)]));
    for (const f of faces) {
      over(muted[f], BODY, 3, `muted ${f} on the body`);
      over(mutedMark(muted[f], name === "light"), muted[f], 3, `the cut mark on muted ${f}`);
      if (f !== "U") assert.ok(deltaE(muted[f], STICKERS[f]) >= 10, `muted ${f} is quieter than its full colour`); // white has no colour to lose
    }
    // closer together than the full colours: the cut marks tell them apart as well
    for (const a of faces) for (const b of faces) if (a < b) assert.ok(deltaE(muted[a], muted[b]) >= 15, `muted ${a} and ${b}: ΔE ${deltaE(muted[a], muted[b]).toFixed(1)}`);
    over(v.blank, BODY, 3, "a grey sticker on the body");
    for (const f of faces) assert.ok(deltaE(v.blank, STICKERS[f]) >= 20, `grey and ${f}: ΔE ${deltaE(v.blank, STICKERS[f]).toFixed(1)}`);
  });
}

test("every sticker stands out from the cube's body, and its cut mark from it", () => {
  // the mark and the gap between stickers are both the body, so this is one figure for both
  for (const [face, hex] of Object.entries(STICKERS)) assert.ok(contrast(hex, BODY) >= 3, `${face} ${hex} on the body ${BODY}: ${contrast(hex, BODY).toFixed(2)}:1`);
  assert.ok(contrast(CORE, BODY) >= 7, "marks are a white core in a casing of the body");
});

test("no two stickers can be mistaken for each other", () => {
  assert.deepEqual(faces, ["B", "D", "F", "L", "R", "U"]);
  for (const a of faces) for (const b of faces) {
    if (a < b) assert.ok(deltaE(STICKERS[a], STICKERS[b]) >= 20, `${a} and ${b}: ΔE ${deltaE(STICKERS[a], STICKERS[b]).toFixed(1)}`);
  }
});

test("letters are one per colour and readable on their sticker", () => {
  assert.equal(new Set(Object.values(LETTERS)).size, 6);
  for (const f of faces) assert.ok(contrast(BODY, STICKERS[f]) >= 3, `${f}: a bold letter, 24px or more on the cube`);
});

test("each colour has its own cut mark, and none becomes another when it turns", () => {
  const turn = ([x, y]) => [y, -x], shape = (cut) => JSON.stringify(cut === "dot" ? cut : cut.map(([a, b, c, d]) => [[a, b], [c, d]].map((p) => p.map((v) => (v === 0 ? 0 : v)).join()).sort().join("/")).sort());
  const turned = (cut, k) => (cut === "dot" ? cut : cut.map(([a, b, c, d]) => { let p = [a, b], q = [c, d]; for (let i = 0; i < k; i++) { p = turn(p); q = turn(q); } return [...p, ...q]; }));
  assert.deepEqual(Object.keys(CUTS).sort(), faces);
  for (const a of faces) for (const b of faces) if (a !== b) for (const k of [0, 1, 2, 3]) assert.notEqual(shape(turned(CUTS[a], k)), shape(CUTS[b]), `${a} turned ${k} quarters looks like ${b}`);
});

test("colours and durations are written once: as tokens, or as the stickers'", () => {
  const css = read("css/style.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(css.match(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/gi), null, "no raw colour in style.css");
  assert.deepEqual(css.match(/[\d.]+m?s\b(?=[\s;,)])/g), null, "no raw duration in style.css");
  for (const hex of [BODY, ...Object.values(STICKERS)]) assert.ok(!tokens.includes(hex), `${hex} stays out of the tokens`);
  const files = fs.readdirSync(new URL("../js", import.meta.url), { recursive: true }).filter((f) => f.endsWith(".js") && f !== "palette.js" && !f.startsWith("lib"));
  for (const f of files) assert.deepEqual(read("js/" + f).match(/"#[0-9a-f]{3,8}"/gi), null, `js/${f}: no raw colour`);
});
