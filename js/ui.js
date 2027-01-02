// Small DOM helpers. Nothing here writes a style attribute: sizes and positions go
// through el.style.setProperty, which the page's security policy allows.
import { BODY, STICKERS, CUTS } from "./palette.js";
import { facesAt } from "./lib/pieces.js";

const SVGNS = "http://www.w3.org/2000/svg";

function put(el, props) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "text") el.textContent = v;
    else if (k === "on") for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === "vars") for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
    else if (k in el && !k.includes("-") && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
}
/** h("div", { class: "x", on: { click } }, child, "text", [more]) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  put(el, props);
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
/** A button. Most of the page is made of them. */
export const button = (props, ...children) => h("button", { type: "button", ...props }, ...children);
const svg = (tag, attrs, ...children) => {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
};

// One icon set. d is filled, l is stroked; circles are [cx, cy, r, stroked].
const ICONS = {
  play: { d: "M7 4.5v15l12-7.5z" }, pause: { d: "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" },
  back: { l: "M15.5 5 8 12l7.5 7" }, down: { l: "M6 9.5l6 6 6-6" }, close: { l: "M6 6l12 12M18 6 6 18" }, tick: { l: "M5 12.5l5 5L19 7.5" },
  again: { l: "M18.5 12a6.5 6.5 0 1 1-2-4.7M17 3.5v4.3h-4.3" }, swap: { l: "M4 9h13l-3.5-4M20 15H7l3.5 4" },
  more: { c: [[5, 12, 1.9], [12, 12, 1.9], [19, 12, 1.9]] }, sliders: { l: "M4 7h9M19 7h1M4 17h1M11 17h9", c: [[16, 7, 2.6, 1], [8, 17, 2.6, 1]] },
  sun: { c: [[12, 12, 4.5]], l: "M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7" },
  moon: { d: "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" },
};
export function icon(name) {
  const i = ICONS[name], el = svg("svg", { class: "ico", viewBox: "0 0 24 24", "aria-hidden": "true" });
  if (i.d) el.append(svg("path", { d: i.d }));
  if (i.l) el.append(svg("path", { d: i.l, "data-line": "" }));
  for (const [cx, cy, r, line] of i.c || []) el.append(svg("circle", { cx, cy, r, ...(line ? { "data-line": "" } : {}) }));
  return el;
}

/** Stickers laid flat and joined: a piece's tag, or one colour's. size: a sticker's side in pixels. */
function tagOf(homes, size) {
  const w = homes.length * 20 + 2, el = svg("svg", { class: "tag", viewBox: `0 0 ${w} 22`, width: (w * size) / 20, height: (22 * size) / 20, "aria-hidden": "true" }, svg("rect", { width: w, height: 22, rx: 5, fill: BODY }));
  homes.forEach((home, i) => {
    const x = 2 + i * 20, cx = x + 9, cut = CUTS[home];
    el.append(svg("rect", { x, y: 2, width: 18, height: 18, rx: 3, fill: STICKERS[home] }));
    if (cut === "dot") el.append(svg("circle", { cx, cy: 11, r: 2, fill: BODY }));
    else for (const [a, b, c, d] of cut) el.append(svg("path", { d: `M${cx + a * 20} ${11 - b * 20}L${cx + c * 20} ${11 - d * 20}`, stroke: BODY, "stroke-width": 1.8, "stroke-linecap": "round" }));
  });
  return el;
}
export const tag = (id, size = 16) => tagOf(facesAt(id), size);
export const colourTag = (home, size = 20) => tagOf([home], size);

/**
 * Rebuilds el's children only when `key` changes, and keeps the keyboard where it was: on
 * the control with the same data-k, else on the one marked data-main.
 */
const keys = new WeakMap();
export function fill(el, key, build) {
  if (keys.get(el) === key) return false;
  keys.set(el, key);
  const held = el.contains(document.activeElement) ? document.activeElement : null, k = held?.dataset.k;
  el.replaceChildren(...[build()].flat(Infinity).filter((c) => c != null && c !== false));
  if (held) ((k && el.querySelector(`[data-k="${CSS.escape(k)}"]:not(:disabled)`)) || el.querySelector("[data-main]:not(:disabled)") || el.querySelector("button:not(:disabled)"))?.focus({ preventScroll: true });
  return true;
}

/** A row of controls that is one Tab stop: left and right (Home, End) move along it. */
export function oneStop(row) {
  row.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const all = [...row.querySelectorAll("button:not(:disabled)")], i = all.indexOf(document.activeElement);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (i < 0 || to == null) return;
    e.preventDefault();
    e.stopPropagation();
    all[to]?.focus();
  });
}

/** Storage that may be missing or blocked: reads give null, writes are dropped. */
export const storage = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode, or full */ } },
};

/** A canvas sized to its box at the screen's sharpness, cleared and ready: { ctx, w, h }, or null while it has no size. */
export function surface(canvas, w = canvas.clientWidth, h = canvas.clientHeight) {
  if (!w || !h) return null;
  const d = Math.min(3, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}
