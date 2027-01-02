/* End-to-end check in a real browser (needs Playwright: `npm i --no-save playwright@1.56.1`).
 * Serves the site at /CubeTrace/ as GitHub Pages does. Each section below opens its own
 * page, so four run at a time; every one of them also fails on a script error, a Content
 * Security Policy violation, a request that leaves the site, or anything wider or taller
 * than the window. Screenshots go to test-results/screenshots/.
 *
 *   npm run test:browser                 all of it
 *   npm run test:browser -- questions    the sections whose name has this in it */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { serve, ROOT, BASE_PATH } from "./serve.js";
import { netLayout, netCell } from "../js/lib/layout2d.js";
import { STICKERS } from "../js/palette.js";
import { solved, stickers, kindOf, applyMoves } from "../js/lib/cube.js";
import { parseMoves } from "../js/lib/notation.js";
import { moveText } from "../js/lib/moves.js";
import { facesAt, pieceName, slotWords } from "../js/lib/pieces.js";
import { METHODS } from "../js/lib/content/index.js";
import { stageView } from "../js/views/cube.js";
import { buildPanes, buildScene, inside } from "../js/lib/scene.js";
import { firstSel, resolve } from "../js/lib/lesson.js";
import { caseRun } from "../js/lib/run.js";
import { ROLE_SETS, HOLDINGS } from "../js/lib/roles.js";
import { askAbout } from "../js/lib/predict.js";
import { twistLedger } from "../js/lib/ledger.js";
import { posIndex } from "../js/lib/rot.js";
import { gifPlan } from "../js/lib/picture.js";

// Playwright from this folder's node_modules, or a machine-wide install.
const { chromium } = await import("playwright").catch(() => createRequire(import.meta.url)("playwright"));

const SHOTS = path.join(ROOT, "test-results", "screenshots");
const { server, origin } = await serve();
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
fs.mkdirSync(SHOTS, { recursive: true });

// ── what is saved before a page opens ──
const at = (method, step, c, mode = "learn") => ({ "cubetrace.sel": { v: 1, mode, method, step, case: c } });
const RIGHT = at("beginner", "second-layer", "sl-right"), OWN = at("beginner", "second-layer", "sl-right", "explore");
const options = (o) => ({ "cubetrace.options": { v: 1, ...o } });

const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Opens the page; `clean(what)` checks nothing went wrong on it. */
async function open({ w = 1440, h = 900, saved = {}, init, ...more } = {}) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: "light", hasTouch: w < 700, ...more });
  await context.addInitScript((saved) => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + e.blockedURI));
    try { for (const [k, v] of Object.entries(saved)) if (localStorage.getItem(k) == null) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); } catch (e) { /* no storage */ }
  }, saved);
  if (init) await context.addInitScript(init);
  const page = await context.newPage(), errors = [], outside = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", (r) => { if (!r.url().startsWith(origin) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  await page.goto(origin + BASE_PATH);
  await page.waitForSelector("#frames button");
  await page.evaluate(() => document.fonts.ready);
  await frame(page);
  const clean = async (what) => {
    assert.deepEqual(errors, [], `${what}: script errors`);
    assert.deepEqual(await page.evaluate(() => window.__csp), [], `${what}: CSP violations`);
    assert.deepEqual(outside, [], `${what}: requests leaving the site`);
    const [W, H, iw, ih] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight]);
    assert.ok(W <= iw && H <= ih, `${what} overflows: ${W}×${H} in ${iw}×${ih}`);
  };
  return { page, context, clean };
}
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + ".png") });

// ── the page's parts ──
const CUBE = "#stageCanvas", SIDE = "#sideCanvas", STRIP = "#stripCanvas", SHEET = "#sheet", PICKER = "#picker";
const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());
const big = (page) => text(page, "#big"), what = (page) => page.$eval("#what", (e) => e.innerText.replace(/\s+/g, " ").trim()), why = (page) => text(page, "#why");
const now = (page) => page.$eval("#frames [aria-current]", (b) => Number(b.dataset.i));
const moves = (page) => page.$$eval("#frames button", (b) => b.slice(1).map((x) => x.textContent.trim()).join(" "));
const bar = (page) => page.$$eval("#go button", (b) => b.map((x) => (x.getAttribute("aria-label") || x.textContent).replace(/\s+/g, " ").trim()));
const press = (page, name) => page.click(`#go button:has-text("${name}"), #go button[aria-label="${name}"]`);
const frameBtn = (page, i) => page.click(`#frames [data-i="${i}"]`);
const saved = (page, key = "cubetrace.options") => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
/** Until the cube has come to rest at move i. */
const rest = async (page, i) => {
  await page.waitForFunction((i) => document.querySelector("#frames [aria-current]")?.dataset.i === String(i) && !document.querySelector('#go [aria-label="Pause"]') && !/turning/.test(document.getElementById("sideCanvas").getAttribute("aria-label")), i);
  await frame(page);
};
const sheet = async (page, name) => { await page.click(`nav [data-sheet="${name}"]`); await page.waitForSelector("#sheet[open]"); };
const shut = async (page) => { await page.keyboard.press("Escape"); await page.waitForSelector("dialog[open]", { state: "detached" }); await frame(page); };
const flip = (page, name) => page.click(`#sheet .onoff:has-text("${name}")`);
const pressed = (page, name, v) => page.getAttribute(`#sheet [data-k="${name}${v}"]`, "aria-pressed");
/** Press one of a row of choices on a sheet. */
const choose = (page, name, v) => page.click(`#sheet [data-k="${name}${v}"]`);
const rung = async (page, i) => { await page.click(`#road [data-k="${i}"]`); await frame(page); };
const type = async (page, t) => { await page.fill("#moves", t); await page.waitForTimeout(300); await frame(page); };
const box = (page) => page.$eval("#moves", (t) => t.value);

// ── the canvases ──
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const pixels = (page, sel) => page.$eval(sel, (cv) => cv.toDataURL());
const painted = (page, sel) => page.$eval(sel, (cv) => {
  const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data, seen = new Set();
  for (let i = 0; i < d.length; i += 52) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
  return seen.size;
});
/**
 * The colour of each of the net's stickers, { U00: [r, g, b] × 8, … }: read all round its
 * edge, clear of its cut mark, at the places the painter's own layout gives.
 */
async function netColours(page, sel = SIDE) {
  const [w, h] = await page.$eval(sel, (c) => [c.clientWidth, c.clientHeight]), l = netLayout(w, h, 0.012 * w), spots = [];
  for (const face of "UDLRFB") for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const q = netCell(l, face, r, c), d = q.size * 0.34;
    spots.push([face + r + c, [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([a, b]) => [q.x + q.size / 2 + a * d, q.y + q.size / 2 + b * d])]);
  }
  return Object.fromEntries(await page.$eval(sel, (cv, spots) => {
    const k = cv.width / cv.clientWidth, d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    return spots.map(([id, pts]) => [id, pts.map(([x, y]) => { const i = (Math.round(y * k) * cv.width + Math.round(x * k)) * 4; return [...d.slice(i, i + 3)]; })]);
  }, spots));
}
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 6);
// a mark (the followed piece's outline, its thread) may lie over some of them
const isColour = (spots, want) => spots.filter((s) => near(s, want)).length >= 3;
/** The net shows exactly this state, in full colour. */
async function netShows(page, state, what) {
  await frame(page);
  const got = await netColours(page);
  for (const st of stickers(state)) {
    const id = st.face + st.row + st.col;
    assert.ok(isColour(got[id], hex(STICKERS[st.home])), `${what}: ${id} is ${JSON.stringify(got[id])}, want ${st.home} ${STICKERS[st.home]}`);
  }
}
const after = (t, start = solved()) => applyMoves(start, parseMoves(t));

/** Where on the page to press for a place (and a face) of the cube: a square of it that is in sight. */
async function spot(page, state, pos, { out = 0, face, phone = false } = {}) {
  const b = await page.locator(CUBE).boundingBox(), view = stageView(b.width, b.height, { phone, out });
  const all = [...(out ? buildPanes(state, view, out) : []), ...buildScene(state, { view })].filter((p) => p.cell);
  let best = null;
  for (const p of all.filter((p) => p.pos === pos && (!face || p.face === face))) {
    const [a, , c] = p.cell, free = [];
    for (let i = 2; i < 9; i++) for (let j = 2; j < 9; j++) {
      const [q, r, s, t] = p.cell, u = i / 10, v = j / 10, pt = [0, 1].map((k) => (1 - u) * (1 - v) * q[k] + u * (1 - v) * r[k] + u * v * s[k] + (1 - u) * v * t[k]);
      if (all.findLast((o) => inside(o.cell, ...pt)) === p) free.push(pt);
    }
    const mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    free.sort((m, n) => Math.hypot(m[0] - mid[0], m[1] - mid[1]) - Math.hypot(n[0] - mid[0], n[1] - mid[1]));
    if (free.length && (!best || free.length > best.n)) best = { n: free.length, pt: free[0] };
  }
  assert.ok(best, `place ${slotWords(pos)} is in sight`);
  return [b.x + best.pt[0], b.y + best.pt[1]];
}

// ── the sections ──
const SECTIONS = {
  async "first visit"() {
    const { page, clean } = await open();
    const { cases: [first], name } = METHODS[0].steps[0];
    assert.equal(await text(page, "#caseName"), first.name, "the first case of the first step");
    assert.equal(await text(page, "#stepName"), name);
    assert.deepEqual(await page.$$eval("#road button", (b) => b.map((x) => x.textContent)), ["Watch", "With a hint", "From memory", "On your cube"]);
    assert.equal(await page.getAttribute("#road button >> nth=0", "aria-current"), "step");
    assert.ok((await what(page)).startsWith(resolve(firstSel()).recognition), "how to recognise the case");
    assert.match(await what(page), /Following/);
    assert.deepEqual((await bar(page)).slice(0, 2), ["Back", "Play to the end of this chunk"]);
    for (const c of [CUBE, SIDE, STRIP]) assert.ok((await painted(page, c)) > 6, `${c} is drawn`);
    assert.equal(await page.evaluate(() => document.querySelectorAll("dialog[open]").length), 0, "nothing is in the way");
    assert.equal(await page.evaluate(() => document.fonts.check('500 16px "Zen Maru Gothic"')), true, "its own font");
    await clean("first visit");
  },

  async "the scheme"() {
    const { page, clean } = await open({ saved: { ...RIGHT, "design.settings": { theme: "paper", motion: true, stars: 3 } } });
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme), SW = ".top .switch";
    assert.equal(await theme(), "light", "an old theme's name opens as light");
    const light = await pixels(page, CUBE);
    await shot(page, "1440-light");
    await page.click(SW);
    await frame(page);
    assert.equal(await theme(), "dark");
    assert.equal(await page.getAttribute(SW, "aria-checked"), "true");
    assert.deepEqual(await saved(page, "design.settings"), { theme: "dark", motion: true, stars: 3 }, "only the theme is written");
    assert.notEqual(await pixels(page, CUBE), light, "the cube is drawn for it");
    await shot(page, "1440-dark");
    await page.reload();
    await page.waitForSelector("#frames button");
    assert.equal(await theme(), "dark", "remembered");
    await clean("the scheme");
  },

  async "your own moves: typing"() {
    const { page, clean } = await open({ saved: OWN });
    assert.equal(await box(page), "");
    assert.equal((await bar(page)).length, 0, "nothing to play yet");
    await netShows(page, solved(), "solved");
    await type(page, "R");
    await netShows(page, after("R"), "after R");
    assert.equal(await text(page, "#movesError"), "");
    const good = await pixels(page, CUBE);

    // a move that isn't one: said in words, marked in the box, and everything else stops
    await type(page, "R Q");
    assert.match(await text(page, "#movesError"), /Q/);
    assert.equal(await text(page, "#under mark"), "Q");
    assert.equal(await page.getAttribute("#moves", "aria-invalid"), "true");
    assert.ok(await page.isVisible(".stale"), "the cube says what it is showing");
    await netShows(page, after("R"), "after R Q");
    assert.ok((await page.$$eval("#go button, #frames button", (b) => b.every((x) => x.disabled))), "nothing plays while the text can't be read");
    await page.keyboard.press("Escape");
    await shot(page, "own-moves-error");
    await type(page, "R'2");
    assert.match(await text(page, "#movesError"), /ambiguous/, "asked about, not guessed");
    await type(page, "R");
    assert.ok(await page.isHidden(".stale"));
    assert.equal(await pixels(page, CUBE), good, "R draws the same cube again");
    await type(page, "");
    await netShows(page, solved(), "emptied");

    // a long entry, and a repeat that would never end
    await type(page, "(R U R' U')6");
    assert.equal(await page.$$eval("#frames button", (b) => b.length), 25);
    await netShows(page, solved(), "six times over is where it began");
    await type(page, "((R U)999)99");
    assert.match(await text(page, "#movesError"), /20,?000/);
    await type(page, "(R U)999 (R U)999");
    assert.ok((await page.$$eval("#frames button", (b) => b.length)) < 200, "only the frames near the view are on the page");
    await netShows(page, after("(R U)999 (R U)999"), "nearly four thousand moves");
    assert.equal(await now(page), 3996);
    await clean("typing");
  },

  async "your own moves: the cube"() {
    const { page, clean } = await open({ saved: OWN });
    const drag = async (state, place, face, [dx, dy], n) => {
      const [x, y] = await spot(page, state, posIndex(place), { face });
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 6 });
      await page.mouse.up();
      await page.mouse.move(700, 20);
      await rest(page, n);
    };
    await drag(solved(), [1, 1, 1], "F", [0, -60], 1);
    assert.equal(await box(page), "R", "dragging the front face's top-right sticker up turns the right face");
    await netShows(page, after("R"), "after the dragged R");
    await drag(after("R"), [-1, 1, 1], "F", [60, 0], 2);
    assert.equal(await box(page), "R U'");
    // a drag that starts off the cube looks round it, writes nothing and springs back
    const still = await pixels(page, CUBE), b = await page.locator(CUBE).boundingBox();
    await page.mouse.move(b.x + 14, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 140, b.y + b.height / 2 - 40, { steps: 5 });
    await frame(page);
    assert.notEqual(await pixels(page, CUBE), still, "the view turns");
    await page.mouse.up();
    await page.mouse.move(700, 20);
    await page.waitForTimeout(700);
    assert.equal(await pixels(page, CUBE), still, "and springs back");
    assert.equal(await box(page), "R U'", "no move is written");
    await type(page, "");
    await drag(solved(), [0, 0, 1], "F", [0, -60], 1);
    assert.equal(await box(page), "M'", "a centre turns a slice");

    // Scramble, Reset, and your moves put back
    await type(page, "");
    await page.click("#btnScramble");
    await frame(page);
    const scrambled = await box(page);
    assert.ok(/^([UDLRFB]['2]? ?){20}$/.test(scrambled), scrambled);
    await netShows(page, after(scrambled), "the scramble's end");
    assert.ok(await page.isHidden("#btnPutBack"), "nothing of yours was replaced");
    await page.click("#btnReset");
    assert.equal(await box(page), "");
    await netShows(page, solved(), "after Reset");
    await type(page, "R U R' // mine");
    await page.click("#btnScramble");
    await page.click("#btnScramble");
    await page.click("#btnReset");
    await page.click("#btnPutBack");
    await frame(page);
    assert.equal(await box(page), "R U R' // mine");
    assert.ok(await page.isHidden("#btnPutBack"));

    // the keys turn the cube when it has the keyboard, never while typing
    await type(page, "");
    await page.focus("#moves");
    await page.keyboard.type("U");
    await page.waitForTimeout(300);
    assert.equal(await box(page), "U");
    await page.focus(CUBE);
    await page.keyboard.press("KeyR");
    await rest(page, 2);
    await page.keyboard.press("Shift+KeyR");
    await rest(page, 3);
    await page.keyboard.press("KeyX");
    await rest(page, 4);
    assert.equal(await box(page), "U R R' x");
    await netShows(page, after("U x"), "the keys' moves");
    await clean("the cube");
  },

  async "your own moves: what is shown"() {
    const { page, clean } = await open({ saved: OWN });
    assert.equal(await page.$$eval("#roleSet option", (o) => o.length), 12);
    const grey = hex(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--blank").trim()));
    // the white cross: its four edges and the centres in colour, every other sticker grey
    await page.selectOption("#roleSet", "white-cross");
    await frame(page);
    const got = await netColours(page);
    for (const st of stickers(solved())) {
      const mine = kindOf(st.id) === "centre" || (kindOf(st.id) === "edge" && facesAt(st.id).includes("U")), id = st.face + st.row + st.col;
      assert.ok(isColour(got[id], mine ? hex(STICKERS[st.home]) : grey), `white cross: ${id} is ${got[id]}`);
    }
    // every set can be shown, holding the cube its own way
    for (const [id, set] of Object.entries(ROLE_SETS)) {
      await page.selectOption("#roleSet", id);
      await type(page, "R U");
      const net = await netColours(page), up = stickers(HOLDINGS[set.holding]).find((st) => st.face === "D" && st.row === 1 && st.col === 1).home;
      assert.ok(isColour(net.D11, hex(STICKERS[up])), `${id}: held the right way up`);
    }
    // a solved piece that moves away keeps its colours on smaller stickers, and grows again when it is back
    await page.selectOption("#roleSet", "f2l");
    await type(page, "R U U' R'");
    const home = await pixels(page, SIDE);
    await frameBtn(page, 1);
    await page.waitForTimeout(500);
    assert.notEqual(await pixels(page, SIDE), home);
    await shot(page, "own-moves-f2l");

    // following: a press on a sticker, in either view, and the list
    await page.selectOption("#roleSet", "all");
    await type(page, "R U");
    const who = async () => (await page.getAttribute("#what .tagbtn", "aria-label")).match(/^Following the (.+?)\./)[1], state = after("R U");
    const net = await page.locator(SIDE).boundingBox(), cell = netCell(netLayout(net.width, net.height, 0.012 * net.width), "B", 0, 1);
    await page.mouse.click(net.x + cell.x + cell.size / 2, net.y + cell.y + cell.size / 2);
    await frame(page);
    assert.equal(await who(), pieceName(state.pos.indexOf(posIndex([0, 1, -1]))), "the net's up-back edge");
    await page.mouse.click(...await spot(page, state, posIndex([1, 1, 1])));
    await frame(page);
    assert.equal(await who(), pieceName(state.pos.indexOf(posIndex([1, 1, 1]))), "the cube's near corner");
    await page.click("#what .tagbtn");
    await page.click("#sheet .pieces button >> nth=0");
    await frame(page);
    assert.equal(await page.$$eval("dialog[open]", (d) => d.length), 0, "choosing a piece closes the list");

    // remembered
    await page.selectOption("#roleSet", "oll");
    await page.reload();
    await page.waitForSelector("#frames button");
    assert.equal(await page.$eval("#roleSet", (r) => r.value), "oll");
    assert.ok(await page.isVisible("#moves"), "still on your own moves");
    await clean("what is shown");
  },

  async "playback"() {
    const { page, clean } = await open({ saved: { ...RIGHT, ...options({ full: true }) } });
    const r = caseRun(resolve(RIGHT["cubetrace.sel"])), n = r.n;
    assert.equal(await moves(page), "U R U' R' U' F' U F");
    assert.ok(await page.isDisabled('#go [aria-label="Back"]'), "can't step back from the start");
    await netShows(page, r.states[0], "the start");
    const hollow = await pixels(page, CUBE);

    // Next turns one move, and the sentence is about the move just made
    await press(page, "Next");
    await page.waitForTimeout(160);
    assert.notEqual(await pixels(page, CUBE), hollow, "a turn in the middle shows");
    await rest(page, 1);
    await netShows(page, r.states[1], "after U");
    assert.equal(await big(page), "U");
    assert.match(await what(page), /^Green-orange edge up-front to up-left$/);
    assert.notEqual(await why(page), "");
    assert.equal(await page.getAttribute("#cap", "aria-live"), "polite");
    assert.match(await page.getAttribute(SIDE, "aria-label"), /before move 2 of 8\./);
    assert.ok((await bar(page)).includes("Next R"));

    // Play stops where the chunk ends; Back turns the last move back
    await press(page, "Play to the end of this chunk");
    await page.waitForTimeout(100);
    assert.ok((await bar(page)).includes("Pause"));
    await rest(page, r.chunks[0].end);
    assert.ok((await bar(page)).includes("Play to the end of this chunk"), "stopped between the chunks");
    await netShows(page, r.states[4], "the first chunk");
    await press(page, "Back");
    await rest(page, 3);
    await netShows(page, r.states[3], "stepped back");

    // a frame goes there, a chunk's name plays it
    await frameBtn(page, 6);
    await rest(page, 6);
    await netShows(page, r.states[6], "the sixth frame");
    await page.click("#chunks button >> nth=1");
    await rest(page, n);
    await netShows(page, r.states[n], "the second chunk played");
    assert.match(await what(page), /^Finished/);
    assert.match(await what(page), /Every solved piece that moved away is back/);
    assert.deepEqual(await bar(page), ["Watch again", "Now with a hint"]);
    assert.match(await text(page, "#road [data-k='0']"), /done/);
    await shot(page, "finished");

    // the keys, from anywhere that isn't a control
    await press(page, "Watch again");
    assert.equal(await now(page), 0);
    assert.match(await what(page), /Following/, "how to recognise it is back");
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press("ArrowRight");
    await rest(page, 1);
    await page.keyboard.press("ArrowLeft");
    await rest(page, 0);
    await page.keyboard.press("]");
    await rest(page, 4);
    await page.keyboard.press("[");
    await rest(page, 0);
    await page.keyboard.press("Space");
    await rest(page, 4);
    // pressing on through: each press lands the turn in flight and starts the next
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    await rest(page, n);
    await netShows(page, r.states[n], "pressed through");
    // one Tab stop for the frames, arrows between them
    await page.focus("#frames [aria-current]");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.i), String(n - 1));
    await page.keyboard.press("Enter");
    await rest(page, n - 1);

    // speed
    await sheet(page, "options");
    await choose(page, "Speed", 2);
    assert.equal(await pressed(page, "Speed", 2), "true");
    assert.equal((await saved(page)).speed, 2);
    await clean("playback");
  },

  async "the buttons"() {
    const { page, clean } = await open({ saved: { ...RIGHT, ...options({ speed: 2 }) } }), r = caseRun(resolve(RIGHT["cubetrace.sel"])), n = r.n;
    // at every move, by Next and by frame: the button names the move that comes next
    for (let i = 0; i < n; i++) {
      await frameBtn(page, i);
      await frame(page);
      if (i % 2) { await press(page, "Back"); await rest(page, i - 1); await press(page, "Next"); }
      await rest(page, i);
      assert.equal(await text(page, "#next .letter"), moveText(r.moves[i]), `after ${i} moves, Next names move ${i + 1}`);
      assert.equal(await big(page), i ? moveText(r.moves[i - 1]) : "");
    }
    await clean("the buttons");
  },

  async "motion off"() {
    const { page, clean } = await open({ saved: { ...RIGHT, ...options({ full: true }) }, reducedMotion: "reduce" });
    const r = caseRun(resolve(RIGHT["cubetrace.sel"]));
    await press(page, "Next");
    await frame(page);
    assert.equal(await now(page), 1);
    await netShows(page, r.states[1], "there at once");
    const a = await pixels(page, CUBE);
    await page.waitForTimeout(250);
    assert.equal(await pixels(page, CUBE), a, "and nothing moves after it");
    // playing still leaves time to read each sentence
    await press(page, "Play to the end of this chunk");
    await page.waitForTimeout(700);
    assert.equal(await now(page), 2);
    await rest(page, 4);
    // the site-wide setting does the same
    const two = await open({ saved: { ...RIGHT, "design.settings": { motion: false } } });
    await press(two.page, "Next");
    await frame(two.page);
    const b = await pixels(two.page, CUBE);
    await two.page.waitForTimeout(250);
    assert.equal(await pixels(two.page, CUBE), b);
    await clean("motion off");
    await two.clean("motion off in design.settings");
  },

  async "looking round"() {
    const { page, clean } = await open({ saved: RIGHT });
    await page.mouse.move(700, 20);
    const still = await pixels(page, CUBE), b = await page.locator(CUBE).boundingBox(), c = [b.x + b.width / 2, b.y + b.height / 2];
    const look = async () => { await page.mouse.move(...c); await page.mouse.down(); await page.mouse.move(c[0] + 120, c[1] + 50, { steps: 6 }); await page.mouse.up(); await page.mouse.move(700, 20); await page.waitForTimeout(700); };
    await look();
    assert.equal(await pixels(page, CUBE), still, "it springs back");
    assert.equal(await now(page), 0, "a drag on a case's cube turns nothing");
    await sheet(page, "options");
    await flip(page, "Spring back after looking round");
    await shut(page);
    await look();
    assert.notEqual(await pixels(page, CUBE), still, "or stays where it is left");
    await page.focus(CUBE);
    await page.keyboard.press("0");
    await page.waitForTimeout(700);
    await page.evaluate(() => document.activeElement.blur());
    assert.equal(await pixels(page, CUBE), still, "0 looks from the front again");
    await page.focus(CUBE);
    await page.keyboard.press("ArrowLeft");
    await frame(page);
    assert.notEqual(await pixels(page, CUBE), still, "the arrow keys look round");
    assert.equal(await now(page), 0);
    await clean("looking round");
  },

  async "options"() {
    const { page, clean } = await open({ saved: { ...RIGHT, ...options({ mirrors: false, later: [1] }), "cubetrace.layout": { v: 1, tree: null }, "cubetrace.primerSeen": true } });
    const shots = [await pixels(page, CUBE)];
    await sheet(page, "options");
    assert.ok(await page.evaluate(() => document.getElementById("sheet").contains(document.activeElement)), "the keyboard goes with it");
    for (const name of ["Letters instead of cut marks", "Full colour on every piece", "Hidden faces always out", "Name the marks at the start"]) {
      await flip(page, name);
      await page.waitForTimeout(450);
      const p = await pixels(page, CUBE);
      assert.ok(!shots.includes(p), `${name} changes the cube`);
      shots.push(p);
    }
    const o = await saved(page);
    assert.deepEqual([o.v, o.letters, o.full, o.hidden, o.names, o.mirrors, o.later], [1, true, true, true, false, false, [1]], "saved, and what it doesn't know is kept");
    // what is shown where
    await choose(page, "Beside it", "top");
    assert.match(await page.getAttribute(SIDE, "aria-label"), /last layer/i);
    await choose(page, "Beside it", "none");
    assert.ok(await page.isHidden("#side"));
    await choose(page, "Main view", "net");
    assert.match(await page.getAttribute(CUBE, "aria-label"), /flattened/);
    assert.equal(await page.$('#sheet [data-k="Beside itnet"]'), null, "the cube goes beside a flat view");
    await choose(page, "Main view", "cube");
    await choose(page, "Beside it", "net");
    await shut(page);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.sheet), "options", "and comes back to its button");
    // swap
    await page.click("#btnSwap");
    await frame(page);
    assert.match(await page.getAttribute(CUBE, "aria-label"), /flattened/);
    assert.match(await page.getAttribute(SIDE, "aria-label"), /^The cube/);
    await shot(page, "swapped");
    await page.click("#btnSwap");
    await page.reload();
    await page.waitForSelector("#frames button");
    await sheet(page, "options");
    assert.equal(await page.getAttribute('#sheet .onoff:has-text("Letters")', "aria-checked"), "true", "remembered");
    assert.deepEqual([await saved(page, "cubetrace.layout"), await saved(page, "cubetrace.primerSeen")], [{ v: 1, tree: null }, true], "the old page's own entries are left alone");
    // a press beside the sheet closes it
    await page.mouse.click(300, 700);
    assert.equal(await page.$("#sheet[open]"), null);
    await clean("options");
  },

  async "help"() {
    const { page, clean } = await open({ saved: RIGHT });
    await sheet(page, "help");
    const drawn = await page.$$eval("#sheet canvas", (cs) => cs.map((cv) => cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data.some((v) => v)));
    assert.equal(drawn.length, 14);
    assert.ok(drawn.every(Boolean), "every mark is drawn");
    assert.equal(await page.$$eval("#sheet .cuts .tag", (t) => t.length), 6, "a cut mark for each colour");
    await page.click('#sheet .line:has-text("Reading the moves")');
    assert.equal(await page.$$eval("#sheet .card", (c) => c.length), 10, "a card for each part of the notation");
    const mini = "#sheet .card:nth-of-type(5) canvas", first = await pixels(page, mini);
    await page.click("#sheet .card:nth-of-type(5) .row button >> nth=0");
    await page.waitForTimeout(200);
    const mid = await pixels(page, mini);
    await page.waitForTimeout(700);
    const end = await pixels(page, mini);
    assert.ok(first !== mid && mid !== end && first !== end, "a card's cube plays its move");
    await page.click('#sheet [aria-label="Back to the marks"]');
    await page.click('#sheet .line:has-text("Keys")');
    assert.ok((await page.$$("#sheet .keys dt")).length >= 8);
    await shut(page);
    await clean("help");
  },

  async "find your case"() {
    const { page, clean } = await open({ saved: RIGHT });
    const pics = () => page.$$eval("#picker .pic", (b) => b.map((x) => x.textContent.trim())), step = (id) => page.click(`#picker [data-step="${id}"]`), opener = () => page.click("#btnCase");
    const answer = (q, a) => page.click(`#picker [data-k="${q}${a}"]`);
    await opener();
    assert.equal(await page.$$eval("#picker nav button", (b) => b.length), METHODS[0].steps.length + METHODS[1].steps.length);
    assert.equal(await page.getAttribute('#picker [data-step="beginner/second-layer"]', "aria-current"), "true");
    assert.equal(await page.getAttribute('#picker [data-case="sl-right"]', "aria-current"), "true");
    // every step: its text, all its cases, each with a name and a picture
    for (const m of METHODS) for (const st of m.steps) {
      await step(m.id + "/" + st.id);
      const seen = await page.$$eval("#picker .pic", (b) => b.map((x) => [x.dataset.case, x.getAttribute("aria-label") || x.textContent, x.querySelector("canvas").getContext("2d").getImageData(0, 0, x.querySelector("canvas").width, x.querySelector("canvas").height).data.some((v) => v)]));
      assert.deepEqual(seen.map((x) => x[0]).sort(), st.cases.map((c) => c.id).sort(), st.id);
      assert.equal(new Set(seen.map((x) => x[1])).size, seen.length, `${st.id}: names of their own`);
      assert.ok(seen.every((x) => x[2]), `${st.id}: pictures`);
      assert.ok((await text(page, "#picker .steptext")).startsWith(st.intro.slice(0, 30)));
    }
    // by what you see
    await step("cfop/pll");
    assert.equal((await pics()).length, 21);
    assert.equal(await page.$$eval("#picker section h3", (x) => x.length), 3, "grouped");
    const looks = await page.$$eval("#picker .pats", (r) => r.map((x) => [...x.querySelectorAll("button")].map((b) => b.dataset.k)));
    await page.click(`#picker [data-k="${looks[0][0]}"]`);
    const one = await pics();
    await page.click(`#picker [data-k="${looks[1][1]}"]`);
    const two = await pics();
    assert.ok(one.length < 21 && one.length > 0 && two.length < one.length, `fewer with each answer: 21, ${one.length}, ${two.length}`);
    assert.ok(two.every((x) => one.includes(x)));
    await shot(page, "find-pll");
    await step("cfop/oll");
    const oll = await page.$$eval("#picker .pats button", (b) => b.map((x) => x.dataset.k));
    for (const k of oll) { await page.click(`#picker [data-k="${k}"]`); assert.ok((await pics()).length > 0 && (await pics()).length < 57, `OLL ${k}`); await page.click(`#picker [data-k="${k}"]`); }
    assert.equal((await pics()).length, 57, "an answer pressed again is taken back");
    await step("cfop/f2l");
    assert.equal(await page.$$eval("#picker .ideas article", (a) => a.length), 4, "the four ideas");
    await page.click("#picker .ideas summary");
    await page.click("#picker .ideas article .row button >> nth=1");
    assert.equal(await page.$("#picker[open]"), null, "an idea opens its case");
    assert.equal(await moves(page), "F' U' F");

    // the keyboard: the pictures are one stop, and the arrows move between them
    await opener();
    await step("cfop/pll");
    assert.equal(await page.$$eval("#picker .pic", (b) => b.filter((x) => x.tabIndex === 0).length), 1);
    const held = () => page.evaluate(() => document.activeElement.dataset.case);
    await page.focus('#picker .pic[tabindex="0"]');
    const a = await held();
    await page.keyboard.press("ArrowRight");
    assert.notEqual(await held(), a);
    await page.keyboard.press("ArrowDown");
    assert.ok(await held());
    await page.keyboard.press("Home");
    assert.equal(await held(), a);
    await page.click('#picker [data-case="pll-T"]');
    await frame(page);
    assert.equal(await text(page, "#caseName"), "T perm");
    assert.equal(await moves(page), "R U R' U' R' F R2 U' R' U' R U R' F'");
    // it is remembered
    await page.reload();
    await page.waitForSelector("#frames button");
    assert.equal(await text(page, "#caseName"), "T perm");
    assert.deepEqual(await saved(page, "cubetrace.sel"), { v: 1, mode: "learn", method: "cfop", step: "pll", case: "pll-T" });
    // your own moves keep while a case is open, and the case keeps while they are
    await page.click('nav [data-do="explore"]');
    await type(page, "R U");
    await page.click('nav [data-do="explore"]');
    assert.equal(await text(page, "#caseName"), "T perm");
    await page.click('nav [data-do="explore"]');
    assert.equal(await box(page), "R U");
    assert.equal(await moves(page), "R U");
    await clean("find your case");
  },

  async "cases reach their goal"() {
    const { page, clean } = await open({ saved: { ...at("beginner", "white-corners", METHODS[0].steps[1].cases[0].id), ...options({ full: true }) } });
    const pick = async (step, c) => { await page.click("#btnCase"); await page.click(`#picker [data-step="${step}"]`); await page.click(`#picker [data-case="${c}"]`); await page.waitForTimeout(80); };
    const end = async () => { const n = await page.$$eval("#frames button", (b) => b.length - 1); await frameBtn(page, n); await frame(page); };
    // from white up to yellow up the cube turns over, and can be turned over again
    const turning = async (go) => { await go(); const a = await pixels(page, CUBE); await page.waitForTimeout(220); assert.notEqual(await pixels(page, CUBE), a, "the cube turns over"); await page.waitForTimeout(1200); };
    await turning(() => pick("beginner/second-layer", "sl-right"));
    const r = caseRun(resolve(RIGHT["cubetrace.sel"]));
    await netShows(page, r.states[0], "yellow up");
    const settled = await pixels(page, CUBE);
    await turning(() => page.click("#btnOver"));
    assert.equal(await pixels(page, CUBE), settled);
    await pick("beginner/yellow-cross", METHODS[0].steps.find((s) => s.id === "yellow-cross").cases[0].id);
    assert.ok(await page.isHidden("#btnOver"), "only the second layer has it");
    // T perm ends solved; the last layer is seen from above
    await pick("cfop/pll", "pll-T");
    assert.match(await page.getAttribute(SIDE, "aria-label"), /last layer/i);
    await end();
    assert.match(await what(page), /^Finished/);
    // the whole change, drawn on the start
    await frameBtn(page, 3);
    const follows = await pixels(page, SIDE);
    await page.click('#side [data-do="change"]');
    await frame(page);
    const change = await pixels(page, SIDE);
    assert.notEqual(change, follows);
    await frameBtn(page, 7);
    await frame(page);
    assert.equal(await pixels(page, SIDE), change, "the same wherever the cube is");
    assert.equal((await saved(page)).netChange, true);
    await shot(page, "whole-change");
    await page.click('#side [data-do="change"]');

    // the mirror: an F2L case for the other hand, and a beginner case's partner
    const f2l = METHODS[1].steps.find((s) => s.id === "f2l").cases.find((c) => c.mirrorAlg);
    await pick("cfop/f2l", f2l.id);
    assert.equal(await moves(page), f2l.alg);
    const mirror = async () => { await sheet(page, "options"); await flip(page, "Mirror for the other hand"); await shut(page); };
    await mirror();
    assert.equal(await moves(page), f2l.mirrorAlg);
    await end();
    assert.match(await what(page), /^Finished/, "the mirror reaches the goal too");
    await mirror();
    assert.equal(await moves(page), f2l.alg, "and back");
    await pick("beginner/second-layer", "sl-right");
    await page.waitForTimeout(900);
    await mirror();
    assert.equal(await text(page, "#caseName"), "Edge goes left");
    await pick("beginner/white-corners", METHODS[0].steps[1].cases[0].id);
    await sheet(page, "options");
    assert.equal(await page.$('#sheet .onoff:has-text("Mirror")'), null, "no switch where there is no partner");
    await shut(page);
    // the same algorithm elsewhere, from the list of pieces
    const from = METHODS[1].steps.find((s) => s.id === "oll2").cases.find((c) => c.also);
    await pick("cfop/oll2", from.id);
    await page.click("#what .tagbtn");
    await page.click('#sheet .line:has-text("Also used in")');
    await frame(page);
    assert.notEqual(await text(page, "#caseName"), "");
    assert.equal((await saved(page, "cubetrace.sel")).step === "oll2", false, "it goes there");
    await clean("cases");
  },

  async "halves and twists"() {
    const { page, clean } = await open({ saved: at("cfop", "f2l", METHODS[1].steps.find((s) => s.id === "f2l").cases[0].id) });
    // where two halves meet: on a case whose moves are X Y X' Y'
    const hit = METHODS.flatMap((m) => m.steps.flatMap((st) => st.cases.map((c) => ({ method: m.id, step: st.id, case: c.id })))).find((sel) => caseRun(resolve(sel)).half);
    assert.ok(hit, "a case with two halves");
    await page.evaluate((v) => localStorage.setItem("cubetrace.sel", JSON.stringify(v)), { v: 1, mode: "learn", ...hit });
    await page.reload();
    await page.waitForSelector("#frames button");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(200);
    const plain = await pixels(page, CUBE), halves = async () => { await page.click("#what .tagbtn"); await page.click('#sheet .line:has-text("two halves")'); await frame(page); };
    await halves();
    assert.notEqual(await pixels(page, CUBE), plain, "the pieces both halves move are outlined");
    await halves();

    // the twists: the engine's numbers, following the moves
    const sel = at("beginner", "yellow-twist", "yt-right"), two = await open({ saved: sel }), p = two.page, r = caseRun(resolve(sel["cubetrace.sel"]));
    const cells = () => p.$$eval("#side .twists td", (c) => c.map((x) => x.textContent)), show = (n) => (n > 0 ? "+1" : n < 0 ? "\u22121" : "0");
    const expected = (i) => { const l = twistLedger(r.states[i], HOLDINGS.yellowUp); return [...l.corners.map((c) => show(c.twist)), show(l.top), show(l.lower)]; };
    assert.deepEqual(await cells(), expected(0));
    assert.ok((await cells()).slice(0, 4).some((v) => v !== "0"), "a corner starts twisted");
    for (const i of [2, r.n]) { await frameBtn(p, i); await rest(p, i); assert.deepEqual(await cells(), expected(i), `after move ${i}`); }
    await p.click("#btnSwap");
    await frame(p);
    assert.equal(await p.$$eval("#stage .twists td", (c) => c.length), 6, "or on the stage");
    await shot(p, "twists");
    await clean("halves");
    await two.clean("twists");
  },

  async "questions"() {
    const { page, clean } = await open({ saved: { ...RIGHT, ...options({ full: true, netChange: true }) } });
    const r = caseRun(resolve(RIGHT["cubetrace.sel"])), who = (i) => askAbout(r, r.follow, i, i + 1), goes = (i, id = who(i)) => r.states[i + 1].pos[id];
    const onNet = async (pos) => {
      const b = await page.locator(SIDE).boundingBox(), st = stickers(solved()).find((x) => solved().pos[x.id] === pos), c = netCell(netLayout(b.width, b.height, 0.012 * b.width), st.face, st.row, st.col);
      await page.mouse.click(b.x + c.x + c.size / 2, b.y + c.y + c.size / 2);
    };
    const onCube = async (i, pos, out = 0) => page.mouse.click(...await spot(page, r.states[i], pos, { out }));
    const said = (re) => page.waitForFunction((src) => new RegExp(src).test(document.getElementById("what").innerText.replace(/\s+/g, " ")), re.source);
    const question = async (i) => { assert.equal(await what(page), `Where will the ${pieceName(who(i))} go?`); assert.equal(await big(page), moveText(r.moves[i])); };

    // With a hint: the arrow is there, and it answers to the net
    await rung(page, 1);
    await question(0);
    assert.deepEqual(await bar(page), ["Show me"]);
    assert.equal(await page.$eval("#frames [data-i='3']", (b) => b.disabled), true, "the moves ahead can't be opened");
    await onNet(goes(0));
    await said(/^Right: the green-orange edge went to up-left\./);
    assert.deepEqual(await bar(page), ["Ask again", "Next"]);
    await press(page, "Next");
    // it is about another piece when the followed one stays
    await question(1);
    assert.match(await what(page), /blue-orange edge/);

    // From memory: no arrow until it is asked for
    await rung(page, 2);
    await question(0);
    const bare = await pixels(page, CUBE);
    await shot(page, "question");
    await press(page, "Show the arrow");
    await frame(page);
    assert.notEqual(await pixels(page, CUBE), bare);
    await onCube(0, goes(0));
    await said(/^Right:/);
    await press(page, "Next");
    // a place this kind of piece can't be isn't an answer
    await onNet(posIndex([1, 1, 1]));
    await frame(page);
    assert.match(await why(page), /can only sit where an edge sits/);
    await question(1);
    // wrong: what happened, what it would have been, and another go
    const wrong = posIndex([0, 1, 1]) === goes(1) ? posIndex([0, 1, -1]) : posIndex([0, 1, 1]);
    await onNet(wrong);
    await said(/^Not quite: the .+ went to [a-z-]+\.$/);
    assert.notEqual(await why(page), "", "why");
    assert.deepEqual(await bar(page), ["Go on", "Try it again"]);
    assert.match(await page.getAttribute("#frames [data-i='2']", "aria-label"), /to try again/);
    await shot(page, "question-wrong");
    await press(page, "Try it again");
    await question(1);
    await onNet(goes(1));
    await said(/^Right:/);
    assert.match(await page.getAttribute("#frames [data-i='2']", "aria-label"), /you said it/);
    await press(page, "Next");
    // Show me says it without an answer
    await press(page, "Show me");
    await said(/^The .+ went to/);
    await press(page, "Go on");
    // the keyboard: the arrows choose a place and Enter answers
    await question(3);
    await page.focus(CUBE);
    await page.keyboard.press("ArrowRight");
    await frame(page);
    const first = await text(page, "#aim");
    assert.match(first, /^[A-Z][a-z]+-[a-z]+$/, "the place is said");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    await said(/^(Right|Not quite):/);
    assert.equal((await bar(page)).length, 2);
    // the Left and Right keys elsewhere don't give it away
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press("ArrowRight");
    assert.equal(await now(page), 4);
    for (let i = 4; i < r.n; i++) {
      await press(page, (await bar(page)).includes("Next") ? "Next" : "Go on");
      await question(i);
      await onNet(goes(i));
      await said(/^Right:/);
    }
    await page.click("#next");
    await frame(page);
    assert.match(await what(page), /^Finished/);

    // a chunk at a time
    await rung(page, 2);
    await sheet(page, "options");
    await choose(page, "Ask after each", "chunk");
    await shut(page);
    assert.equal(await big(page), "U R U' R'");
    const id = askAbout(r, r.follow, 0, 4);
    await onNet(r.states[4].pos[id]);
    await said(/^Right:/);
    assert.equal(await now(page), 4, "the whole chunk was played");
    assert.equal((await saved(page)).ask, "chunk");
    await clean("questions");
    assert.ok(!/streak|said|done/.test(await page.evaluate(() => JSON.stringify({ ...localStorage }))), "what was answered isn't stored");

    // with the last layer beside it: the hidden faces come out, and the whole change, which would give it away, waits
    const two = await open({ saved: { ...at("cfop", "pll", "pll-Ua", "predict"), ...options({ netChange: true }) } }), p = two.page, ua = caseRun(resolve({ method: "cfop", step: "pll", case: "pll-Ua" }));
    assert.equal(await p.getAttribute("#road [data-k='2']", "aria-current"), "step", "the old Predict mode opens here");
    await p.waitForTimeout(500);
    const hidden = await pixels(p, SIDE);
    await p.click('#side [data-do="change"]');
    await frame(p);
    assert.equal(await pixels(p, SIDE), hidden, "asking for it changes nothing while a question is open");
    const q = askAbout(ua, ua.follow, 0, 1);
    await p.mouse.click(...await spot(p, ua.states[0], ua.states[1].pos[q], { out: 1 }));
    await p.waitForFunction(() => /^Right:/.test(document.getElementById("what").innerText));
    await shot(p, "question-hidden-faces");
    await two.clean("questions with the faces out");
  },

  async "on your cube"() {
    const { page, clean } = await open({ saved: { ...RIGHT, ...options({ full: true }) } });
    const r = caseRun(resolve(RIGHT["cubetrace.sel"]));
    await rung(page, 3);
    for (let i = 0; i < r.n; i++) {
      assert.equal(await what(page), "Make this turn on your cube.");
      assert.equal(await big(page), moveText(r.moves[i]));
      await press(page, "Check");
      await page.waitForFunction((n) => !document.querySelector(`#frames [data-i="${n - 1}"]`).disabled && !/turning/.test(document.getElementById("sideCanvas").getAttribute("aria-label")), i + 1);
      await netShows(page, r.states[i + 1], `check ${i + 1}`);
    }
    assert.match(await what(page), /^Finished/);
    const [, next] = await bar(page);
    assert.match(next, /^Next: /, "the next case is offered");
    await page.click("#next");
    await frame(page);
    assert.equal("Next: " + await text(page, "#caseName"), next);
    assert.equal(await page.getAttribute("#road [data-k='0']", "aria-current"), "step");
    await clean("on your cube");
  },

  async "save a picture"() {
    const { page, clean } = await open({ saved: { ...RIGHT, "cubetrace.image": { views: ["net", "cube", "gone"], size: "s", later: 1 } } });
    const P = "#sheet .shot", r = resolve(RIGHT["cubetrace.sel"]);
    const take = async (name) => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 90000 }), page.click(`#sheet .row button:text-is("${name}")`)]); return [d.suggestedFilename(), fs.readFileSync(await d.path())]; };
    const corner = () => page.$eval(P, (cv) => [...cv.getContext("2d").getImageData(2, 2, 1, 1).data]);
    await sheet(page, "save");
    assert.ok((await painted(page, P)) > 8, "the preview is drawn");
    assert.equal(await pressed(page, "Size", "s"), "true", "an old choice still holds");
    await page.click("#sheet summary");
    await choose(page, "Colours", "light");
    assert.ok((await corner())[0] > 200);
    await choose(page, "Colours", "dark");
    assert.ok((await corner())[0] < 100);
    await flip(page, "See-through background");
    assert.equal((await corner())[3], 0);
    await flip(page, "See-through background");
    await choose(page, "Colours", "current");
    const whole = await page.$eval(P, (cv) => cv.height / cv.width);
    await choose(page, "What to save", "now");
    assert.ok((await page.$eval(P, (cv) => cv.height / cv.width)) < whole, "one position has no strip under it");
    await choose(page, "What to save", "case");
    await choose(page, "Size", "s");
    let [name, bytes] = await take("PNG");
    assert.equal(name, "cube-trace-edge-goes-right.png");
    assert.equal(bytes.subarray(1, 4).toString(), "PNG");
    assert.equal(bytes.readUInt32BE(16), 960);
    await page.waitForFunction(() => /Saved/.test(document.querySelector("#sheet .status").textContent));
    [name, bytes] = await take("GIF");
    assert.equal(name, "cube-trace-edge-goes-right.gif");
    assert.equal(bytes.subarray(0, 6).toString(), "GIF89a");
    assert.equal(bytes.readUInt16LE(6), 480);
    let frames = 0;
    for (let i = 0; i < bytes.length - 3; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) frames++;
    assert.equal(frames, gifPlan(r.moves.length).length, "one frame for each moment of the algorithm");
    const kept = await saved(page, "cubetrace.image");
    assert.deepEqual([kept.views, kept.size, kept.format, kept.later], [["cube", "net"], "s", "gif", 1]);
    // nothing chosen: it says so, and can't be saved
    for (const v of ["cube", "net"]) await page.click(`#sheet [data-k="view${v}"]`);
    assert.match(await text(page, "#sheet .status"), /at least one view/);
    assert.ok(await page.isDisabled('#sheet .row button:text-is("PNG")'));
    await page.click('#sheet [data-k="viewcube"]');
    // Escape stops a GIF, and then closes
    await choose(page, "Size", "l");
    await page.click('#sheet .row button:text-is("GIF")');
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => /Stopped/.test(document.querySelector("#sheet .status").textContent));
    assert.ok(await page.$("#sheet[open]"));
    await shut(page);
    // during a question the picture is of this position, so it doesn't show the answers
    await rung(page, 2);
    await sheet(page, "save");
    assert.equal(await pressed(page, "What to save", "now"), "true");
    await clean("save a picture");
  },

  async "keyboard and names"() {
    const unnamed = (page) => page.evaluate(() => {
      const visible = (el) => el.getClientRects().length > 0 && !el.closest("[hidden], [inert]") && getComputedStyle(el).visibility !== "hidden";
      const nameOf = (el) => {
        const by = el.getAttribute("aria-labelledby")?.split(/\s+/).map((id) => document.getElementById(id)?.textContent || "").join(" ").trim();
        if (by || el.getAttribute("aria-label")?.trim()) return by || el.getAttribute("aria-label");
        if (el.labels?.length) return [...el.labels].map((l) => l.textContent).join(" ").trim();
        return ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) ? "" : el.textContent.trim();
      };
      return [...document.querySelectorAll('button, input, select, textarea, summary, a[href], [tabindex]:not([tabindex="-1"]), canvas, dialog[open], progress')].filter(visible).filter((el) => {
        if (el.tagName === "CANVAS") return el.getAttribute("aria-hidden") !== "true" && (!["img", "application"].includes(el.getAttribute("role")) || !nameOf(el));
        return !nameOf(el);
      }).map((el) => el.outerHTML.slice(0, 90));
    });
    // Tab all the way round: focus only lands on things you can see, each shows a ring, and it comes back to the start
    const round = async (page, what) => {
      await page.evaluate(() => document.activeElement?.blur());
      const seen = [], ids = new Set();
      for (let i = 0; i < 120; i++) {
        await page.keyboard.press("Tab");
        const look = () => page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const cs = getComputedStyle(el), r = el.getBoundingClientRect();
          el.__stop ??= (window.__stops = (window.__stops || 0) + 1);
          return { uid: el.__stop, id: el.id || el.dataset.k || el.className || el.textContent.slice(0, 20), shown: r.width > 0 && r.height > 0 && cs.visibility !== "hidden", ring: (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none", on: r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight };
        });
        let at = await look();
        if (!at) { if (seen.length > 5) break; continue; }
        if (!at.on) { await page.waitForTimeout(350); at = await look(); } // the skip link slides in
        if (ids.has(at.uid)) break;
        ids.add(at.uid);
        assert.ok(at.shown && at.on, `${what}: focus landed on something out of sight (${at.id})`);
        assert.ok(at.ring, `${what}: no focus ring on ${at.id}`);
        seen.push(at.id);
      }
      assert.ok(seen.length > 8 && seen.length < 60, `${what}: Tab goes round (${seen.length} stops)`);
      return seen;
    };
    const { page, clean } = await open({ saved: RIGHT });
    assert.deepEqual(await unnamed(page), [], "a case");
    const stops = await round(page, "a case");
    assert.equal(stops[0], "skip", "first, a way past the header");
    // the rungs are one stop too
    await page.focus("#road [aria-current]");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.k), "1");
    await rung(page, 2);
    assert.deepEqual(await unnamed(page), [], "a question");
    await round(page, "a question");
    await page.click('nav [data-do="explore"]');
    await type(page, "R U R' U'");
    assert.deepEqual(await unnamed(page), [], "your own moves");
    await round(page, "your own moves");
    for (const name of ["options", "help", "save"]) {
      await sheet(page, name);
      assert.deepEqual(await unnamed(page), [], name);
      assert.ok(await page.evaluate(() => document.getElementById("sheet").contains(document.activeElement)));
      await shut(page);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.sheet), name, `${name}: back to its button`);
    }
    await page.click("#btnCase");
    assert.deepEqual(await unnamed(page), [], "find your case");
    await shut(page);
    assert.equal(await page.evaluate(() => document.activeElement.id), "btnCase");
    // Next keeps the keyboard from one move to the next
    await page.click('nav [data-do="explore"]');
    await rung(page, 0);
    await page.focus("#next");
    await page.keyboard.press("Enter");
    await rest(page, 1);
    await page.keyboard.press("Enter");
    await rest(page, 2);
    await clean("keyboard and names");
  },

  async "a phone"() {
    const { page, clean } = await open({ w: 390, h: 844, saved: RIGHT, deviceScaleFactor: 2 });
    await shot(page, "390-light");
    const parts = await page.evaluate(() => ["#road", "#stage", "#cap", "#strip", "#go"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom]; }));
    parts.reduce((a, b) => { assert.ok(a[1] <= b[0] + 1, `one under another: ${JSON.stringify(parts)}`); return b; });
    assert.ok(parts.at(-1)[1] <= 844, "the buttons are at the bottom, on screen");
    const small = await page.$$eval("button", (bs) => bs.filter((b) => b.getClientRects().length).map((b) => [b.outerHTML.slice(0, 60), b.getBoundingClientRect()]).filter(([, r]) => r.height < 24 || r.width < 24).map(([t]) => t));
    assert.deepEqual(small, [], "nothing too small to press");
    // an answer by touch, on a hidden face that has come out
    await page.tap('#road [data-k="2"]');
    await page.waitForTimeout(600);
    await shot(page, "390-question");
    const r = caseRun(resolve(RIGHT["cubetrace.sel"])), id = askAbout(r, r.follow, 0, 1);
    await page.touchscreen.tap(...await spot(page, r.states[0], r.states[1].pos[id], { out: 1, phone: true, face: "L" }));
    await page.waitForFunction(() => /^Right:/.test(document.getElementById("what").innerText));
    // More holds what the header has no room for
    await page.tap('[data-sheet="more"]');
    await page.tap("#sheet .switch");
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
    await page.tap('#sheet .line:has-text("Your own moves")');
    await page.fill("#moves", "R U R' U' R'2");
    await page.waitForTimeout(300);
    assert.notEqual(await text(page, "#movesError"), "");
    await clean("a phone, with a mistake");
    await type(page, "R U R' U'");
    await shot(page, "390-dark-own-moves");
    await page.tap("#btnCase");
    await page.selectOption("#picker select", "cfop/pll");
    await frame(page);
    await shot(page, "390-find");
    await page.tap('#picker [data-case="pll-Ua"]');
    assert.equal(await text(page, "#caseShort"), "Ua perm");
    await page.tap('.top [data-sheet="options"].icon');
    await clean("a phone");
  },

  async "no storage"() {
    const { page, clean } = await open({ w: 1280, h: 720, init: () => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("denied", "SecurityError"); } }) });
    await page.click('nav [data-do="explore"]');
    await type(page, "R");
    await netShows(page, after("R"), "without storage");
    await sheet(page, "options");
    await flip(page, "Letters");
    await shut(page);
    await page.click(".top .switch");
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
    await clean("without storage");
  },

  async "saved data that makes no sense"() {
    const { page, clean } = await open({ w: 1280, h: 720, saved: { "cubetrace.options": '{"v":1,"letters":"yes","speed":99,"beside":4,"roleSet":"nope"}', "cubetrace.sel": '{"v":1,"mode":7,"method":"cfop","step":"gone"}', "cubetrace.image": "[1]", "design.settings": "{not json", "cubetrace.layout": "x" } });
    assert.equal(await text(page, "#caseName"), resolve(firstSel("cfop")).name, "as much as still exists");
    await sheet(page, "options");
    assert.equal(await page.getAttribute('#sheet .onoff:has-text("Letters")', "aria-checked"), "false");
    assert.equal(await pressed(page, "Speed", 1), "true");
    await shut(page);
    await sheet(page, "save");
    await clean("with broken saved data");
  },
};

// every size in the spec, and some between
for (const [w, h] of [[320, 568], [320, 800], [360, 640], [390, 664], [844, 390], [720, 450], [768, 1024], [1024, 768], [1920, 1080]]) SECTIONS[`${w}×${h}`] = async () => {
  const { page, clean } = await open({ w, h, saved: { ...at("cfop", "f2l", "f2l-17"), ...options({ speed: 2 }) } });
  const fits = async (what) => {
    await clean(`${w}×${h} ${what}`);
    const cut = await page.$$eval(".top button, .info :is(h1, p), .road button, .cap .say, .cap .say p, .bar button, .entry .err, .entry button", (els) => els.filter((e) => e.getClientRects().length).filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map((e) => e.outerHTML.slice(0, 80)));
    assert.deepEqual(cut, [], `${w}×${h} ${what}: off the window`);
    const over = await page.evaluate(() => { const c = document.querySelector(".cap .say").getBoundingClientRect(), s = document.querySelector(".strip").getBoundingClientRect(); return c.height > 0 && s.top > 0 && c.bottom > s.top + 1 && c.top < s.top; });
    assert.ok(!over, `${w}×${h} ${what}: the sentence runs into the strip`);
  };
  await fits("at the start");
  for (let i = 1; i <= 3; i++) await press(page, "Next");
  await rest(page, 3);
  await fits("three moves in");
  await rung(page, 2);
  await press(page, "Show me");
  await page.waitForFunction(() => /went to/.test(document.getElementById("what").innerText));
  await fits("an answer shown");
  await shot(page, `size-${w}x${h}`);
};

// ── run them, four at a time ──
const only = process.argv.slice(2).join(" "), queue = Object.entries(SECTIONS).filter(([name]) => name.includes(only)), failed = [];
assert.ok(queue.length, `no section has "${only}" in its name`);
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let next; (next = queue.shift());) {
    const [name, run] = next, t = Date.now();
    try { await run(); console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { failed.push(name); console.error(`FAIL  ${name}\n${e.stack}`); }
  }
}));
await browser.close();
server.close();
console.log(failed.length ? `browser check failed: ${failed.join(", ")}` : "browser check passed");
process.exit(failed.length ? 1 : 0);
