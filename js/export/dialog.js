// Save a picture: what goes in it, how big, and a PNG or a GIF. The preview is the picture
// itself, drawn smaller by the same renderer.
import { button, h, icon, storage } from "../ui.js";
import { choice, onOff } from "../sheets.js";
import { asks, byHand } from "../moment.js";
import { frameState, nowState, planPicture, renderFrame, startState } from "./render.js";
import { histogramOf, buildPalette, GifWriter } from "../lib/gif.js";
import { MOST_MOVES, WIDTHS, gifPlan } from "../lib/picture.js";

const KEY = "cubetrace.image";
const VIEWS = [["cube", "Cube"], ["net", "Net"], ["ll", "From above"]];
const tick = () => new Promise((r) => setTimeout(r));

/** The choices as saved, kept to what exists: a stale or hand-edited entry falls back to the default. */
export function cleanPrefs(raw) {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}, ids = VIEWS.map((v) => v[0]);
  const one = (list, v, fallback) => (list.includes(v) ? v : fallback), bool = (v, fallback) => (typeof v === "boolean" ? v : fallback);
  return {
    ...o,
    views: Array.isArray(o.views) ? ids.filter((id) => o.views.includes(id)) : ["cube"],
    size: one(["s", "m", "l"], o.size, "m"), theme: one(["current", "dark", "light"], o.theme, "current"), format: one(["png", "gif"], o.format, "png"),
    what: one(["case", "now"], o.what, "case"), transparent: bool(o.transparent, false), title: bool(o.title, true),
  };
}

/** api: app.js's. → { nodes, draw(), busy(), stop(), close() } */
export function saveSheet(api) {
  const { s } = api, prefs = cleanPrefs(storage.get(KEY));
  // while the moves are still to be worked out, the whole case would give them away
  let what = asks(s) || byHand(s) || !s.run.n ? "now" : prefs.what, job = null;
  const canvas = h("canvas", { class: "shot", role: "img", "aria-label": "The picture that will be saved" }), rows = h("div", { class: "picks" }), more = h("div");
  const say = h("p", { class: "status", role: "status" }), progress = h("progress", { max: 1, value: 0, hidden: true, "aria-label": "Making the GIF" });
  const gif = button({ on: { click: () => save("gif") } }, "GIF"), png = button({ class: "main", on: { click: () => save("png") } }, "PNG"), halt = button({ hidden: true, on: { click: () => { if (job) job.stop = true; } } }, "Stop");

  const learn = () => s.mode === "learn", out = () => api.layout().out === 1;
  const spec = (format, width = WIDTHS[format][prefs.size]) => ({
    views: prefs.views, width, theme: prefs.theme, transparent: prefs.transparent, name: prefs.title && learn() ? s.lesson.name : null,
    strip: format === "png" && what === "case", letter: format === "gif",
  });
  const moment = () => (what === "case" ? startState(s) : nowState(s));
  const problem = () => (!prefs.views.length ? "Choose at least one view." : what === "case" && s.run.n > MOST_MOVES ? `More than ${MOST_MOVES} moves don't fit one picture.` : "");
  const set = (key, value) => { prefs[key] = value; if (key === "what") what = value; storage.set(KEY, prefs); controls(); draw(); };

  function controls() {
    const held = document.activeElement?.dataset.k;
    rows.replaceChildren(
      choice("What to save", [["now", "This position"], ["case", learn() ? "The whole case" : "All the moves"]], what, (v) => set("what", v)),
      choice("Size", [["s", "Small"], ["m", "Medium"], ["l", "Large"]], prefs.size, (v) => set("size", v)));
    if (!s.run.n) rows.querySelector('[data-k="What to savecase"]').disabled = true;
    const toggle = (id) => set("views", VIEWS.map((v) => v[0]).filter((v) => (v === id ? !prefs.views.includes(v) : prefs.views.includes(v))));
    const views = h("div", { class: "choice", role: "group", "aria-label": "Views" }, VIEWS.map(([id, name]) => button({ "data-k": "view" + id, "aria-pressed": String(prefs.views.includes(id)), on: { click: () => toggle(id) } }, name)));
    more.replaceChildren(
      h("div", { class: "set" }, h("span", { text: "Views" }), views),
      h("div", { class: "set" }, h("span", { text: "Colours" }), choice("Colours", [["current", "As now"], ["light", "Light"], ["dark", "Dark"]], prefs.theme, (v) => set("theme", v))),
      onOff("See-through background", prefs.transparent, () => set("transparent", !prefs.transparent)),
      ...(learn() ? [onOff("The case's name", prefs.title, () => set("title", !prefs.title))] : []));
    if (held) (rows.querySelector(`[data-k="${held}"]`) || more.querySelector(`[data-k="${held}"]`))?.focus({ preventScroll: true });
    say.textContent = problem();
    png.disabled = !!job || !!problem();
    gif.disabled = !!job || !prefs.views.length || !s.run.n;
    canvas.toggleAttribute("data-clear", prefs.transparent);
  }
  function draw() {
    if (job || !canvas.clientWidth) return;
    if (problem()) { canvas.width = canvas.height = 1; return; }
    const sp = spec("png", Math.round(canvas.clientWidth * Math.min(3, devicePixelRatio || 1))), at = moment();
    renderFrame(canvas, sp, at, planPicture(canvas, sp, at, out()), api.stage.look());
  }

  const slug = () => ["cube-trace", (learn() ? s.lesson.name : "your own moves").toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")].join("-").slice(0, 70);
  function download(blob, name) {
    const url = URL.createObjectURL(blob), a = h("a", { href: url, download: name, hidden: true });
    rows.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  async function save(format) {
    if (job) return;
    const mine = job = { stop: false }, isGif = format === "gif", name = `${slug()}.${format}`, sheet = document.createElement("canvas"), sp = spec(format);
    if (prefs.format !== format) { prefs.format = format; storage.set(KEY, prefs); }
    controls();
    progress.hidden = halt.hidden = !isGif;
    progress.value = 0;
    if (isGif) halt.focus({ preventScroll: true });
    let said = "";
    try {
      if (isGif) {
        const bytes = await play(sheet, sp, mine, { ...s });
        if (bytes) { download(new Blob([bytes], { type: "image/gif" }), name); said = `Saved ${name}`; } else said = "Stopped. Nothing was saved.";
      } else {
        const at = moment();
        renderFrame(sheet, sp, at, planPicture(sheet, sp, at, out()), api.stage.look());
        const blob = await new Promise((done) => sheet.toBlob(done, "image/png"));
        if (!blob) throw new Error("the picture is too big for this browser. Try a smaller size.");
        download(blob, name);
        said = `Saved ${name}`;
      }
    } catch (e) { said = "That didn't work: " + e.message; }
    const held = document.activeElement === halt;
    job = null;
    progress.hidden = halt.hidden = true;
    controls();
    say.textContent = said;
    if (held) gif.focus({ preventScroll: true });
    draw();
  }
  // The moves from the first position to the last: a few frames a turn, a hold at each end.
  async function play(sheet, sp, mine, at) {
    const plan = gifPlan(at.run.n), shape = planPicture(sheet, sp, at, at.opts.hidden), ctx = sheet.getContext("2d", { willReadFrequently: true });
    const pixels = (f) => { renderFrame(sheet, sp, frameState(at, f.index, f.t), shape); return ctx.getImageData(0, 0, shape.width, shape.height).data; };
    // choose the colours from a few frames spread across the clip
    const probes = Math.min(plan.length, 8);
    let hist;
    for (let i = 0; i < probes; i++) {
      hist = histogramOf([pixels(plan[Math.round((i * (plan.length - 1)) / Math.max(1, probes - 1))])], hist);
      await tick();
      if (mine.stop) return null;
    }
    const file = new GifWriter(shape.width, shape.height, buildPalette(hist, 255), { loop: true, transparent: sp.transparent, dither: false });
    for (const [k, f] of plan.entries()) {
      file.addFrame(pixels(f), { delay: f.delay });
      progress.value = (k + 1) / plan.length;
      await tick();
      if (mine.stop) return null;
    }
    return file.finish();
  }

  controls();
  return {
    nodes: [canvas, rows, h("details", { class: "ideas" }, h("summary", null, "More choices", icon("down")), more), progress, say, h("div", { class: "row" }, halt, gif, png)],
    draw, busy: () => !!job, stop() { if (job) job.stop = true; }, close() { if (job) job.stop = true; },
  };
}
