// The sheets: Options, Follow a piece, Help, More and Save a picture. One dialog, filled
// again each time the page is rendered, so a switch always shows what is true now.
import { button, fill, h, icon, tag } from "./ui.js";
import { kindOf } from "./lib/cube.js";
import { pieceName } from "./lib/pieces.js";
import { alsoTarget } from "./lib/lesson.js";
import { ROLE_NAMES } from "./lib/roles.js";
import { capital } from "./lib/say.js";
import { asks } from "./moment.js";
import { SPEEDS } from "./timing.js";
import { keysHelp, marksHelp, movesHelp } from "./help.js";
import { saveSheet } from "./export/dialog.js";

const SPEED_NAME = { 0.25: "¼×", 0.5: "½×", 1: "1×", 2: "2×" };

/** A row of buttons, one of them pressed. options: [[value, text], …] */
export const choice = (name, options, now, pick) => h("div", { class: "choice", role: "group", "aria-label": name },
  options.map(([v, text]) => button({ "data-k": name + v, "aria-pressed": String(v === now), on: { click: () => pick(v) } }, text)));
export const onOff = (name, on, flip) => button({ class: "onoff", role: "switch", "data-k": name, "aria-checked": String(!!on), on: { click: flip } }, h("span", { text: name }), h("i"));
const line = (text, go, props = {}) => button({ class: "line", "data-k": text, ...props, on: { click: go } }, text);

export function mountSheets(el, api) {
  const { s } = api, switches = [];
  const sync = () => { for (const b of switches) b.setAttribute("aria-checked", String(window.Scheme.current === "dark")); };
  /** The light/dark switch: one in the header, one in More. */
  function schemeSwitch() {
    const b = button({ class: "switch", role: "switch", "aria-label": "Dark scheme", on: { click: () => window.Scheme.set(window.Scheme.current === "dark" ? "light" : "dark") } }, icon("sun"), icon("moon"), h("b"));
    switches.push(b);
    sync();
    return b;
  }

  /** Only what does something now. */
  function options() {
    const { opts, view } = s, learn = s.mode === "learn", beside = api.besideNow(), own = api.ownBeside(), flat = [["net", "Net"], ["top", "From above"]], twists = own === "twists" ? [["twists", "Twists"]] : [];
    const row = (name, control) => h("div", { class: "set" }, h("span", { text: name }), control), flip = (key) => () => api.setOption(key, !opts[key]);
    const show = !learn && !document.getElementById("roleSet").offsetParent && h("select", { "aria-label": "Show", "data-k": "show", on: { change: (e) => api.setOption("roleSet", e.target.value) } }, Object.entries(ROLE_NAMES).map(([id, name]) => h("option", { value: id, text: name, selected: id === opts.roleSet })));
    const mirror = learn && s.lesson.mirror;
    return [
      row("Speed", choice("Speed", SPEEDS.map((v) => [v, SPEED_NAME[v]]), opts.speed, (v) => api.setOption("speed", v))),
      asks(s) && row("Ask after each", choice("Ask after each", [["move", "Move"], ["chunk", "Chunk"]], opts.ask, (v) => api.setOption("ask", v))),
      row("Main view", choice("Main view", [["cube", "Cube"], ...flat, ...twists], view, api.setView)),
      view === "cube" && row("Beside it", choice("Beside it", [...flat, ...twists, ["none", "Nothing"]], beside, (v) => api.setOption("beside", v === own ? "auto" : v))),
      show && row("Show", show),
      mirror && onOff("Mirror for the other hand", mirror.pressed, api.mirror),
      learn && onOff("Full colour on every piece", opts.full, flip("full")),
      onOff("Letters instead of cut marks", opts.letters, flip("letters")),
      onOff("Hidden faces always out", opts.hidden, flip("hidden")),
      onOff("Spring back after looking round", opts.spring, flip("spring")),
      learn && onOff("Name the marks at the start", opts.names, flip("names")),
    ];
  }
  function follow() {
    const { run } = s, ids = run.matter.includes(s.follow) ? run.matter : [s.follow, ...run.matter], one = ids.every((id) => kindOf(id) === kindOf(ids[0]));
    const also = s.mode === "learn" && alsoTarget(s.lesson.case.also), then = (act) => () => { el.close(); act(); };
    return [
      h("p", { text: "Or pick any piece on the cube." }),
      h("div", { class: "pieces" }, ids.map((id) => button({ "data-k": id, "aria-pressed": String(id === s.follow), "aria-label": one ? capital(pieceName(id)) : null, on: { click: then(() => api.follow(id)) } }, tag(id, 20), h("span", { text: capital(one ? pieceName(id).split(" ")[0] : pieceName(id)) })))),
      run.half && line("Where the two halves meet", then(() => api.setMeet(!s.meet)), { "aria-pressed": String(s.meet) }),
      also && line(`Also used in ${also.label}`, then(() => api.openCase(also.sel))),
    ];
  }
  // A sheet: its title, its contents, and what they depend on. A page of Help is made once
  // each time it opens, since it holds canvases that are in the middle of something.
  let page = null;
  const paged = (make) => ({ key: () => "", build: () => { page = make(s); return page.nodes; } });
  const SHEETS = {
    options: { title: "Options", key: () => JSON.stringify([s.opts, s.view, s.mode, s.rung, s.sel, s.mirrored]), build: options },
    follow: { title: "Follow a piece", key: () => JSON.stringify([s.follow, s.meet, s.sel]), build: follow },
    help: {
      title: "What the marks mean", key: () => "",
      build: () => { page = marksHelp(s); return [page.nodes, line("Reading the moves", () => open("moves")), line("Keys", () => open("keys")), h("p", { class: "by" }, "Cube Trace by ", h("a", { href: "https://areeb-ece.github.io/", text: "areeb" }))]; },
    },
    moves: { title: "Reading the moves", back: "help", ...paged(movesHelp) },
    keys: { title: "Keys", back: "help", ...paged(keysHelp) },
    more: {
      title: "More", key: () => s.mode,
      build: () => [line(s.mode === "explore" ? "Back to the case" : "Your own moves", () => { el.close(); api.toggleExplore(); }), line("Save a picture", () => open("save")), line("Help", () => open("help"))],
    },
    save: { title: "Save a picture", ...paged(() => saveSheet(api)) },
  };

  let name = null;
  const title = h("h2", { id: "sheetTitle" }), body = h("div", { class: "body" }), lead = h("span", { class: "lead" }), ownSwitch = schemeSwitch();
  const back = button({ class: "icon", "aria-label": "Back to the marks", on: { click: () => open("help") } }, icon("back"));
  const shut = button({ class: "icon", "aria-label": "Close", on: { click: () => el.close() } }, icon("close"));
  el.append(h("header", null, lead, title, shut), body);

  function leave() { page?.close?.(); page = null; }
  function open(next) {
    leave();
    name = next;
    const sheet = SHEETS[name];
    title.textContent = sheet.title;
    title.hidden = name === "more"; // it still names the sheet
    lead.replaceChildren(...(name === "more" ? [ownSwitch] : sheet.back ? [back] : []));
    if (!el.open) el.showModal();
    fill(body, "", () => []); // a page of Help starts afresh each time
    fill(body, name + sheet.key(), sheet.build);
    body.scrollTop = 0;
    page?.draw();
    (sheet.back ? back : shut).focus({ preventScroll: true });
  }
  function render() {
    sync();
    if (!el.open) return;
    fill(body, name + SHEETS[name].key(), SHEETS[name].build);
    page?.draw();
  }
  el.addEventListener("close", () => { leave(); name = null; });
  el.addEventListener("cancel", (e) => { if (page?.busy?.()) { page.stop(); e.preventDefault(); } }); // Escape stops a GIF in the making first
  el.addEventListener("pointerdown", (e) => { if (e.target === el && outside(e)) el.close(); });
  const outside = (e) => { const r = el.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  return { open, render, schemeSwitch };
}
