// The page: one state, what can be done to it, and render(), which puts it on the page.
// The cube and the sentence follow from the state alone (moment.js, caption.js), so nothing
// here decides what to draw.
import { button, fill, h, icon, oneStop } from "./ui.js";
import { HOLDINGS, ROLE_NAMES, ROLE_SETS } from "./lib/roles.js";
import { posIndex } from "./lib/rot.js";
import { kindOf } from "./lib/cube.js";
import { moveText } from "./lib/moves.js";
import { nextCase, resolve, turnOverBetween, validSel } from "./lib/lesson.js";
import { caseRun, makeRun } from "./lib/run.js";
import { askAbout, judge, units } from "./lib/predict.js";
import { capital, wrongKind } from "./lib/say.js";
import { VIEW_FOR, asking, asks, byHand, finished } from "./moment.js";
import { caption, captionNodes } from "./caption.js";
import { createPlayer } from "./player.js";
import { mountStage } from "./stage.js";
import { mountStrip } from "./filmstrip.js";
import { mountEntry } from "./entry.js";
import { mountPicker } from "./picker.js";
import { mountSheets } from "./sheets.js";
import { twistTable } from "./views/twists.js";
import { boundaries, nextStop, prevStop } from "./timing.js";
import { readOptions, readPlace, saveOptions, savePlace } from "./prefs.js";

const $ = (id) => document.getElementById(id);
const app = $("app");
const RUNGS = ["Watch", "With a hint", "From memory", "On your cube"];
const TO_RUNG = ["", "Now with a hint", "Now from memory", "Now on your cube"];
const WHITE_GREEN_RED = posIndex([1, 1, 1]); // the piece followed first in your own moves

const place = readPlace();
/** Everything the page shows follows from this. */
const s = {
  mode: "learn", opts: readOptions(),
  sel: validSel(place.sel), mirrored: false, lesson: null, // lesson: resolve()'s answer, with its recognition
  run: null, rung: 0, pos: 0, anim: null, playing: false,  // the run, and where the cube is in it (player.js)
  follow: null, hover: null, meet: false,                  // a piece, a place, and whether the pieces two halves share are outlined
  q: null,       // the question: { phase: ask | turn | right | wrong | shown, from, to, piece, guess, note, hint }
  said: [], answered: false, done: [false, false, false, false],
  view: "cube", error: null,
};

// ── layout: what fits, from the app's own box ──
const layout = () => {
  const w = app.clientWidth, height = app.clientHeight, phone = w < 700, thumb = phone || height <= 620;
  const beside = besideNow(), side = s.view === "cube" ? (beside === "none" ? null : beside) : "cube";
  const shown = side && !(thumb && (s.error || (asks(s) && s.q && s.view === "cube"))) ? side : null;
  return { w, h: height, phone, thumb, beside: shown, out: s.view === "cube" && (s.opts.hidden || (asks(s) && !!s.q && (thumb || shown !== "net"))) ? 1 : 0 };
};
/** The view that goes with the cube: the step's own unless Options says another. */
const ownBeside = () => (s.mode === "learn" && VIEW_FOR[s.sel.step]) || "net";
const besideNow = () => (s.opts.beside === "auto" ? ownBeside() : s.opts.beside);

// ── rendering ──
const changed = () => render();
const player = createPlayer(s, { changed, draw: () => stage.draw() });
const stage = mountStage({ main: $("stageCanvas"), side: $("sideCanvas"), aim: $("aim") }, s, layout, {
  answer, follow, turn: (text) => entry.add(text),
});
const strip = mountStrip({ strip: $("strip"), film: $("film"), opens: $("opens"), canvas: $("stripCanvas"), chunks: $("chunks"), frames: $("frames") }, s, { frame: goTo, chunk: playChunk });
const attr = (el, name, on) => el.toggleAttribute(name, !!on);

function render() {
  const at = layout(), explore = s.mode === "explore", { w, h: height, phone, thumb } = at;
  if (!w || !height) return;
  if (finished(s) && !s.q) s.done[s.rung] = true;
  app.dataset.mode = s.mode;
  attr(app, "data-bad", s.error);
  attr(app, "data-thumb", thumb);

  // the phone's header is short: an F2L name's first half goes with the step
  const [half, rest] = explore ? [] : s.lesson.name.split(": ");
  $("caseStep").textContent = explore ? "" : s.lesson.step.name + (rest ? `, ${half.toLowerCase()}` : "");
  $("caseShort").textContent = explore ? "Your own moves" : rest ? capital(rest) : s.lesson.name;
  $("stepName").textContent = explore ? "" : s.lesson.step.name;
  $("caseName").textContent = explore ? "" : s.lesson.name;
  for (const b of document.querySelectorAll('[data-do="explore"]')) b.textContent = explore ? "Back to the case" : "Your own moves";

  fill($("road"), [s.rung, s.done].join(), () => RUNGS.map((name, i) => button({ "data-k": i, "aria-current": i === s.rung && "step", tabindex: i === s.rung ? "0" : "-1", on: { click: () => openRung(i) } },
    name, s.done[i] && [icon("tick"), h("span", { class: "sr", text: ", done" })])));

  const c = caption(s, phone || thumb), cap = $("cap");
  attr(cap, "data-ask", c.ask);
  attr(cap, "data-start", c.start);
  attr(cap, "data-long", c.big?.length > 4);
  $("big").textContent = c.big || "";
  fill($("what"), JSON.stringify({ ...c, why: 0 }), () => captionNodes(c, () => sheets.open("follow")));
  $("why").textContent = c.why || "";
  const list = bar();
  fill($("go"), list.map((b) => [b.k, b.text, b.letter, b.off]).join("|"), () => list.map(barButton));

  $("btnOver").hidden = explore || !s.lesson.step.turnOver || s.rung !== 0 || s.view !== "cube" || !!s.pos || !!s.anim;
  for (const b of document.querySelectorAll('[data-do="change"]')) {
    b.setAttribute("aria-pressed", String(s.opts.netChange));
    b.hidden = b.closest("#stage") ? s.view !== "top" : at.beside !== "top" || thumb;
  }
  $("side").hidden = !at.beside;
  attr(app, "data-alone", !at.beside);
  const other = at.beside ?? "net", names = { cube: "cube", net: "net", top: "view from above", twists: "twists" };
  $("btnSwap").title = `Swap the ${names[s.view]} and the ${names[other]}`;
  $("btnSwap").setAttribute("aria-label", $("btnSwap").title);
  // the twist ledger is a table, so it takes the canvas's place wherever it is read
  const state = s.run.states[s.anim?.t > 0.5 ? s.anim.i + 1 : s.anim ? s.anim.i : s.pos], onStage = s.view === "twists", table = onStage || (at.beside === "twists" && !thumb);
  for (const [canvas, here] of [[$("stageCanvas"), onStage], [$("sideCanvas"), table && !onStage]]) {
    canvas.hidden = here;
    const old = canvas.parentElement.querySelector(".twists");
    if (!here) { old?.remove(); continue; }
    const next = twistTable(state, s.run.holding);
    if (old?.textContent !== next.textContent) { if (old) old.replaceWith(next); else canvas.after(next); }
  }

  attr(app, "data-tiny", !strip.render(w, height));
  stage.render();
  sheets.render();
  draw();
}
function draw() { stage.draw(); strip.draw(); }

/** The buttons for this moment: [{ k, text, main, icon, off, go }]. */
function bar() {
  const { run, q } = s, explore = s.mode === "explore", back = { k: "back", icon: "back", text: "Back", off: !s.pos && !s.anim, go: () => player.step(-1) };
  if (explore && !run.n && !s.error) return [];
  if (q) {
    if (q.phase === "wrong" || q.phase === "shown") return [{ k: "on", text: "Go on", go: onward }, { k: "retry", text: q.phase === "wrong" ? "Try it again" : "Now you say it", main: true, go: retry }];
    if (q.phase === "right") return [{ k: "retry", text: "Ask again", go: retry }, { k: "on", text: nextUnit() ? "Next" : "Finish", main: true, go: onward }];
    return [!q.hint && q.to - q.from === 1 && { k: "hint", text: "Show the arrow", go: () => { if (asking(s)) { q.hint = true; render(); } } }, { k: "show", text: "Show me", go: show }].filter(Boolean);
  }
  if (finished(s)) {
    const again = { k: "again", text: s.rung ? "Once more" : "Watch again", go: () => (s.rung ? openRung(s.rung) : player.jump(0)) };
    if (s.rung < 3) return [again, { k: "rung", text: TO_RUNG[s.rung + 1], main: true, go: () => openRung(s.rung + 1) }];
    const to = nextCase(s.sel);
    return [again, to ? { k: "case", text: `Next: ${resolve(to).name}`, main: true, go: () => openCase(to) } : { k: "case", text: "Find your case", main: true, go: () => picker.open() }];
  }
  if (byHand(s)) return [back, { k: "next", text: "Check", main: true, go: () => player.step(1) }];
  const coming = run.moves[s.anim ? s.anim.i + (s.anim.dir > 0 ? 1 : 0) : s.pos], stuck = !!s.error;
  if (!coming && !s.anim && !stuck) return [back, { k: "next", text: "Watch again", main: true, go: () => player.jump(0) }];
  return [
    { ...back, off: back.off || stuck },
    { k: "play", icon: s.playing ? "pause" : "play", text: s.playing ? "Pause" : "Play to the end of this chunk", off: stuck, go: toggle },
    { k: "next", text: "Next", letter: coming && moveText(coming), main: true, off: stuck || !coming, go: () => player.step(1) },
  ];
}
const barButton = (b) => button({ class: b.icon ? "icon" : b.main ? "main next" : null, id: b.main ? "next" : null, "data-k": b.k, "data-main": b.main, disabled: !!b.off, "aria-label": b.icon ? b.text : null, title: b.icon ? b.text : null, on: { click: b.go } },
  b.icon ? icon(b.icon) : b.text, b.letter && [" ", h("span", { class: "letter", text: b.letter })]);

// ── moving through the run ──
const chunkFrom = (i) => s.run.chunks.find((c) => i >= c.start && i < c.end);
function toggle() {
  if (asks(s) || byHand(s) || s.error || !s.run.n) return;
  if (s.playing) { player.pause(); return; }
  const at = s.anim ? s.anim.i + (s.anim.dir > 0 ? 1 : 0) : s.pos, from = at >= s.run.n ? 0 : at;
  if (from !== at) player.jump(from);
  player.play(chunkFrom(from).end);
}
function playChunk(k) {
  const c = s.run.chunks[k];
  player.land();
  s.pos = c.start;
  player.play(c.end);
}
function step(dir) {
  if (s.error || (asks(s) && s.q)) return;
  if (dir > 0 && finished(s)) return;
  player.step(dir);
}
/** To where a chunk starts or ends. */
function toStop(find) {
  if (s.error || asks(s) || byHand(s)) return;
  player.land();
  player.jump(find(boundaries(s.run.chunks, s.run.n), s.pos));
}
function goTo(i) {
  if (asks(s)) { const u = unitOf(i); if (u) ask(u); else if (!i) ask(); return; }
  if (i === s.pos + 1 && !s.anim) player.step(1); else player.jump(i);
}

// ── the questions ──
const unitList = () => units(s.run.chunks, s.run.n, s.opts.ask);
const unitOf = (i) => unitList().find(([a, b]) => i > a && i <= b);
/** The next question: the first after this one that hasn't been answered right. */
const nextUnit = (from = s.q?.to ?? 0) => unitList().find(([a, b]) => a >= from && s.said[b] !== "right" && askAbout(s.run, s.follow, a, b) != null);
function ask(u = nextUnit(0)) {
  if (!u) { end(); return; }
  const [from, to] = u;
  player.land();
  s.hover = null;
  s.pos = from;
  s.q = { phase: "ask", from, to, piece: askAbout(s.run, s.follow, from, to), guess: null, note: "", hint: s.rung === 1 };
  render();
}
function end() {
  s.q = null;
  s.hover = null;
  player.jump(s.run.n);
}
const onward = () => { const u = nextUnit(); if (u) ask(u); else end(); };
const retry = () => ask([s.q.from, s.q.to]);
function reveal(outcome, said) {
  const { q } = s;
  q.phase = "turn";
  s.hover = null;
  player.run(q.to, () => { q.phase = outcome; s.said[q.to] = said; render(); });
}
function answer(pos) {
  const { q } = s;
  if (!asking(s)) return;
  if (kindOf(pos) !== kindOf(q.piece)) { q.note = wrongKind(q.piece); render(); return; }
  const { right } = judge(s.run.states[q.to], q.piece, pos);
  Object.assign(q, { guess: pos, note: "" });
  s.answered = true;
  reveal(right ? "right" : "wrong", right ? "right" : "wrong");
}
const show = () => { if (asking(s)) reveal("shown", "wrong"); };

// ── what is open ──
function openRung(i) {
  player.land();
  Object.assign(s, { rung: i, pos: 0, q: null, said: [], hover: null, view: "cube", meet: false });
  if (asks(s)) ask(); else render();
}
/** A case, from the picker or a link. Coming from white up to yellow up, the cube is turned over. */
function openCase(sel, { rung = 0, first = false } = {}) {
  const was = s.sel, over = !first && turnOverBetween(was, validSel(sel));
  s.sel = validSel(sel);
  s.mirrored = false;
  s.done = [false, false, false, false];
  load(rung);
  if (over) stage.turnOver();
}
function load(rung) {
  player.land();
  entry.leave();
  s.mode = "learn";
  s.error = null;
  s.lesson = resolve(s.sel, s.mirrored);
  s.run = caseRun(s.lesson);
  s.follow = s.run.follow;
  savePlace(s.mode, s.sel);
  openRung(rung);
}
function mirror() {
  const m = s.lesson.mirror;
  if (!m) return;
  if (m.kind === "case") { openCase({ ...s.sel, case: m.to }, { rung: s.rung }); return; }
  s.mirrored = !s.mirrored;
  load(s.rung);
}
function follow(id) {
  s.follow = id;
  render();
}

// ── your own moves ──
let typed = []; // the last moves that could be read
function runOwn() {
  const set = s.opts.roleSet;
  s.run = makeRun({ start: HOLDINGS[ROLE_SETS[set].holding], moves: typed, roleSet: set });
}
const entry = mountEntry({ box: $("moves"), under: $("under"), error: $("movesError"), scramble: $("btnScramble"), reset: $("btnReset"), putBack: $("btnPutBack") }, {
  onMoves(moves, added) {
    player.land();
    const grew = added && moves.length === typed.length + 1;
    typed = moves;
    s.error = null;
    runOwn();
    s.pos = grew ? moves.length - 1 : moves.length;
    if (grew) player.step(1); else render();
  },
  onError(e) { player.land(); s.error = e; render(); },
});
function explore() {
  player.land();
  Object.assign(s, { mode: "explore", rung: 0, q: null, said: [], hover: null, view: "cube", meet: false, follow: WHITE_GREEN_RED });
  runOwn();
  s.pos = typed.length;
  savePlace(s.mode, s.sel);
  entry.read();
}

// ── options ──
function setOption(key, value) {
  s.opts[key] = value;
  saveOptions(s.opts);
  if (key === "roleSet" && s.mode === "explore") { player.land(); const at = s.pos; runOwn(); s.pos = at; }
  if (key === "ask" && asks(s) && s.q) { ask(unitOf(s.q.from + 1)); return; }
  render();
}
const api = {
  s, layout, render, setOption, mirror, follow, openCase, openRung, ownBeside, besideNow, stage, strip,
  setView(v) { s.view = v; s.hover = null; render(); },
  setMeet(on) { s.meet = on; render(); },
  toggleExplore() { if (s.mode === "explore") load(s.rung); else explore(); },
};
const picker = mountPicker($("picker"), api), sheets = mountSheets($("sheet"), api, picker);
api.picker = picker;

// ── the fixed buttons ──
for (const el of document.querySelectorAll("[data-icon]")) el.append(icon(el.dataset.icon));
$("btnCase").append(icon("down"));
$("btnCase").addEventListener("click", () => picker.open());
$("btnSwap").append(icon("swap"), h("span", { text: "Swap" }));
$("btnSwap").addEventListener("click", () => { const b = besideNow(); api.setView(s.view !== "cube" ? "cube" : b === "none" ? "net" : b); });
$("btnOver").addEventListener("click", () => stage.turnOver());
$("switchTop").append(sheets.schemeSwitch());
$("skip").addEventListener("click", (e) => { e.preventDefault(); ($("go").querySelector("[data-main]:not(:disabled)") || $("go").querySelector("button:not(:disabled)") || $("moves")).focus(); });
for (const b of document.querySelectorAll("[data-sheet]")) b.addEventListener("click", () => sheets.open(b.dataset.sheet));
for (const b of document.querySelectorAll('[data-do="explore"]')) b.addEventListener("click", () => api.toggleExplore());
for (const b of document.querySelectorAll('[data-do="change"]')) b.addEventListener("click", () => setOption("netChange", !s.opts.netChange));
oneStop($("road"));
const roleSel = $("roleSet");
for (const [id, name] of Object.entries(ROLE_NAMES)) roleSel.append(h("option", { value: id, text: name }));
roleSel.value = s.opts.roleSet;
roleSel.addEventListener("change", () => setOption("roleSet", roleSel.value));

// Space plays and the left and right arrows step, from anywhere that isn't a control.
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
  const el = e.target, control = el.closest?.("button, select, textarea, input, a, summary");
  if (el.closest?.("select, textarea, input") || (control && e.key === " ")) return;
  if (e.key === " ") toggle();
  else if (e.key === "ArrowLeft") step(-1);
  else if (e.key === "ArrowRight") step(1);
  else if (e.key === "[" || e.key === "]") toStop(e.key === "]" ? nextStop : prevStop);
  else return;
  e.preventDefault();
});
window.Scheme.onChange(() => { sheets.render(); picker.draw(); draw(); });
new ResizeObserver(() => render()).observe(app);
// the letters on the canvases are in the page's own font: draw again once it is here
Promise.all([500, 700].map((w) => document.fonts.load(`${w} 16px "Zen Maru Gothic"`))).then(() => { strip.stale(); draw(); }, () => {});

if (place.mode === "explore") { s.lesson = resolve(s.sel); explore(); } else openCase(s.sel, { rung: place.rung, first: true });
