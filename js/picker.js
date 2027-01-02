// Find your case: every step of both methods, its cases as pictures, and for the big steps
// two questions about what you see. A picture is the case's start, drawn by the painters
// the stage uses.
import { button, fill, h, icon, surface } from "./ui.js";
import { METHODS } from "./lib/content/index.js";
import { caseForAlg, resolve } from "./lib/lesson.js";
import { LOOK, fits } from "./lib/look.js";
import { caseRun } from "./lib/run.js";
import { DEFAULT_CAMERA, projector, slotOutline } from "./lib/scene.js";
import { paintCube } from "./views/cube.js";
import { paintTop } from "./views/top.js";
import { cased, path } from "./views/marks.js";
import { palette } from "./palette.js";

const FROM_ABOVE = ["oll2", "pll2", "oll", "pll"];
const stepsOf = METHODS.flatMap((m) => m.steps.map((step) => ({ method: m, step })));
const SVGNS = "http://www.w3.org/2000/svg";

/** A side's pattern as three squares: full, half or empty. Shapes, not colours: any colours will do. */
function bars(kinds) {
  const el = document.createElementNS(SVGNS, "svg");
  el.setAttribute("viewBox", "0 0 46 14");
  el.setAttribute("aria-hidden", "true");
  const add = (tag, attrs) => { const x = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, v); el.append(x); };
  [...kinds].forEach((k, i) => {
    add("rect", { x: i * 16 + 1, y: 1, width: 12, height: 12, rx: 2.5, "data-sq": k === "1" ? "full" : "" });
    if (k === "h") add("path", { d: `M${i * 16 + 1} 11V3.5A2.5 2.5 0 0 1 ${i * 16 + 3.5} 1H${i * 16 + 11}z`, "data-half": "" });
  });
  return el;
}

/** api: app.js's. → { open(), draw() } */
export function mountPicker(el, api) {
  const { s } = api, runs = new Map(); // a case's run, made the first time it is drawn
  let here = null, answers = {}, drawn = "";
  const runOf = (c) => { if (!runs.has(c.id)) runs.set(c.id, caseRun(resolve({ method: here.method.id, step: here.step.id, case: c.id }))); return runs.get(c.id); };
  const inStep = (id) => stepsOf.find((x) => x.method.id + "/" + x.step.id === id);
  const idOf = ({ method, step }) => method.id + "/" + step.id;
  const asked = () => Object.values(answers).some(Boolean);

  function choose(c) {
    const same = s.sel.step === here.step.id && s.sel.method === here.method.id && s.sel.case === c.id;
    el.close();
    if (!same) api.openCase({ method: here.method.id, step: here.step.id, case: c.id });
    else if (s.mode === "explore") api.toggleExplore();
  }
  function go(id) {
    here = inStep(id);
    answers = {};
    render();
    el.querySelector(".shelf").scrollTop = 0;
  }

  const nav = h("nav", { class: "steps", "aria-label": "Steps" }), select = h("select", { on: { change: () => go(select.value) } }), shelf = h("div", { class: "shelf" });
  const tell = h("p", { class: "tell", role: "status" }), text = h("div"), questions = h("div", { class: "match" }), cases = h("div");
  for (const m of METHODS) {
    nav.append(h("h3", { text: m.name }), ...m.steps.map((step) => button({ "data-step": idOf({ method: m, step }), on: { click: () => go(idOf({ method: m, step })) } }, step.name)));
    select.append(h("optgroup", { label: m.name }, m.steps.map((step) => h("option", { value: idOf({ method: m, step }), text: step.name }))));
  }
  shelf.append(text, questions, tell, cases);
  el.append(h("header", null, h("h2", { id: "pickerTitle", text: "Find your case" }), button({ class: "icon", "aria-label": "Close", on: { click: () => el.close() } }, icon("close"))),
    nav, h("label", { class: "steppick" }, h("span", { class: "sr", text: "Step" }), select, icon("down")), shelf);

  function questionRow(q) {
    return h("div", { class: "pats", role: "group", "aria-label": q.text, "data-five": q.options.length > 4 }, h("span", { text: q.text }),
      q.options.map((o) => button({
        "data-k": q.id + o.id, "aria-pressed": String(answers[q.id] === o.id), "aria-label": o.bars && o.text, title: o.bars && o.text,
        on: { click: () => { answers[q.id] = answers[q.id] === o.id ? null : o.id; render(); } },
      }, o.bars ? bars(o.bars) : o.text)));
  }
  function ideas(step) {
    return h("details", { class: "ideas" }, h("summary", null, "Four ideas to learn first", icon("down")), step.concepts.map((k) => h("article", null, h("h3", { text: k.title }), h("p", { text: k.text }),
      h("div", { class: "row" }, k.algs.map((alg) => button({ on: { click: () => choose(caseForAlg(step, alg)) } }, alg))))));
  }
  function picture(c, sides) {
    const big = !FROM_ABOVE.includes(here.step.id), now = here.method.id === s.sel.method && here.step.id === s.sel.step && c.id === s.sel.case;
    return h("li", null, button({ class: "pic", "data-big": big, "data-case": c.id, "data-sides": sides.join(""), "aria-current": now && "true", "aria-label": c.label && c.label !== c.name ? c.name : null, tabindex: "-1", on: { click: () => choose(c) } },
      h("canvas", { "aria-hidden": "true" }), h("span", { text: c.label || c.name })));
  }
  function render() {
    const { step } = here, look = LOOK[step.id], id = idOf(here), key = id + JSON.stringify(answers) + s.sel.case;
    for (const b of nav.querySelectorAll("button")) if (b.dataset.step === id) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    select.value = id;
    fill(text, id + asked(), () => (asked() ? [] : [h("p", { class: "steptext", text: step.intro }), step.also && h("p", { class: "steptext", text: step.also }), step.concepts && ideas(step)]));
    questions.hidden = !look;
    fill(questions, id + JSON.stringify(answers), () => look && [look.ask && h("p", { text: look.ask }), look.questions.map(questionRow)]);
    const found = step.cases.map((c) => [c, look ? fits(step.id, c, answers) : { sides: [] }]).filter(([, hit]) => hit);
    tell.textContent = !asked() ? "" : !found.length ? look.none : step.id === "pll" ? "Hold your cube so the marked sides match." : "";
    tell.hidden = !tell.textContent;
    fill(cases, key, () => (step.groups || [{ id: undefined, name: "" }]).map((g) => {
      const list = found.filter(([c]) => c.group === g.id);
      return list.length && h("section", null, g.name && h("h3", { text: g.name }), h("ul", { class: "pics" }, list.map(([c, hit]) => picture(c, hit.sides))));
    }).filter(Boolean));
    drawn = "";
    const all = pics();
    rove(all.find((b) => b.hasAttribute("aria-current")) || all[0]);
    draw();
  }

  // ── the pictures ──
  function paint(canvas, c, sides) {
    const g = surface(canvas), run = runOf(c);
    if (!g) return;
    const pal = palette(), p = { state: run.states[0], roleOf: run.roleOf, up: run.up, letters: s.opts.letters, rim: 1.5 };
    if (FROM_ABOVE.includes(here.step.id)) { paintTop({ ...g, pal }, { ...p, margin: g.w * 0.09, sides }); return; }
    const view = projector({ camera: DEFAULT_CAMERA, unit: g.w / 5.1, cx: g.w / 2, cy: g.h / 2 }), loop = slotOutline(p.state.pos[run.follow], view);
    paintCube({ ...g, pal }, { ...p, view });
    if (loop) { path(g.ctx, loop); cased(g.ctx, 2.2, { casing: 2.2 }); }
  }
  /** Draws what is on the page, when it isn't drawn already. */
  function draw() {
    if (!el.open) return;
    const first = cases.querySelector("canvas"), key = [idOf(here), JSON.stringify(answers), palette().scheme, s.opts.letters, first?.clientWidth, devicePixelRatio].join("|");
    if (key === drawn) return;
    drawn = key;
    const { cases: all } = here.step;
    for (const b of pics()) paint(b.querySelector("canvas"), all.find((c) => c.id === b.dataset.case), [...b.dataset.sides]);
  }
  new ResizeObserver(draw).observe(shelf);

  // The pictures are one Tab stop: the case that is open, or the first. The arrow keys move
  // between them, across groups too.
  const pics = () => [...cases.querySelectorAll(".pic")];
  const rove = (to) => { for (const b of pics()) b.tabIndex = b === to ? 0 : -1; };
  cases.addEventListener("focusin", (e) => { if (e.target.matches(".pic")) rove(e.target); });
  cases.addEventListener("keydown", (e) => {
    if (!e.target.matches(".pic") || e.ctrlKey || e.metaKey || e.altKey) return;
    const all = pics(), i = all.indexOf(e.target), box = (b) => b.getBoundingClientRect(), me = box(e.target), mid = (r) => r.left + r.width / 2;
    let to = { ArrowRight: all[i + 1], ArrowLeft: all[i - 1], Home: all[0], End: all.at(-1) }[e.key];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const down = e.key === "ArrowDown", rest = all.filter((b) => (down ? box(b).top >= me.bottom - 1 : box(b).bottom <= me.top + 1));
      const edge = down ? Math.min(...rest.map((b) => box(b).top)) : Math.max(...rest.map((b) => box(b).bottom));
      // the nearest row, and in it the picture closest across
      to = rest.filter((b) => Math.abs((down ? box(b).top : box(b).bottom) - edge) < 2).sort((a, b) => Math.abs(mid(box(a)) - mid(me)) - Math.abs(mid(box(b)) - mid(me)))[0];
    } else if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    to?.focus();
  });

  function open() {
    const now = inStep(s.sel.method + "/" + s.sel.step);
    if (here !== now) { here = now; answers = {}; }
    // answers that would hide the case that is open belong to an earlier look
    if (LOOK[here.step.id] && !fits(here.step.id, here.step.cases.find((c) => c.id === s.sel.case), answers)) answers = {};
    if (!el.open) el.showModal();
    render();
    cases.querySelector("[aria-current]")?.scrollIntoView({ block: "center" });
    el.querySelector("header button").focus({ preventScroll: true });
  }
  return { open, draw };
}
