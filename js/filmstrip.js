// The strip on the page: the frames' buttons, the chunk names and the open frame's box over
// one canvas (views/strip.js). The canvas is redrawn only when what it shows changes, not on
// every frame of a turn.
import { h, button, icon, fill, oneStop, surface } from "./ui.js";
import { asks, asking, byHand, drawnTo, moveNow, pieceNow } from "./moment.js";
import { filmLayout } from "./lib/film.js";
import { BAND_LABEL } from "./lib/chunks.js";
import { moveText } from "./lib/moves.js";
import { paintStrip } from "./views/strip.js";
import { palette } from "./palette.js";
import { still } from "./timing.js";

const MANY = 200;        // frames: past this only the ones near the view are on the page
const WIDE = 5000;       // pixels: past this the canvas covers the view, not the whole strip

/** els: { strip, film, opens, canvas, chunks, frames }; act: { frame(i), chunk(k) }. */
export function mountStrip(els, s, act) {
  const { strip, film, opens, canvas, chunks, frames } = els;
  let f = null, run = null, size = "", painted = "", now = -1, settled = false;
  const open = (i) => (asking(s) || s.q?.phase === "turn" ? i > s.q.from && i <= s.q.to : i === moveNow(s));
  const ahead = (i) => (asks(s) || byHand(s)) && i > s.pos;
  const seen = () => { // the frames to have on the page
    if (run.n <= MANY) return [0, run.n];
    const at = (x) => { let a = 0, b = run.n; while (a < b) { const m = (a + b + 1) >> 1; if (f.x[m] <= x) a = m; else b = m - 1; } return a; };
    return [Math.max(0, at(strip.scrollLeft) - 8), Math.min(run.n, at(strip.scrollLeft + strip.clientWidth) + 8)];
  };

  function frameButton(i) {
    const said = s.said[i], blank = ahead(i), here = i === moveNow(s), can = !blank || open(i) || !!said;
    const words = i ? `Move ${i}, ${moveText(run.moves[i - 1])}${said === "right" ? ", you said it" : said === "wrong" ? ", to try again" : ""}` : "The start";
    return button({
      "data-i": i, "data-k": i, "data-blank": blank && open(i), "data-main": here, tabindex: here ? "0" : "-1", "aria-current": here && "true", "aria-label": words,
      disabled: !!s.error || !can, vars: { "--x": f.x[i] + "px", "--w": f.w + "px" }, on: { click: () => act.frame(i) },
    }, i ? moveText(run.moves[i - 1]) : "Start", said && !here && h("em", null, icon(said === "right" ? "tick" : "again")));
  }
  function chunkButton(c, k) {
    const quiet = asks(s) || byHand(s), name = c.name || BAND_LABEL[c.role] || "";
    if (!name && (quiet || (c.start === 0 && c.end === run.n))) return null;
    const words = `Play ${name || "this chunk"}, moves ${c.start + 1} to ${c.end}`;
    return button({ "data-k": "c" + k, "aria-label": quiet ? name : words, disabled: !!s.error || quiet, vars: { "--x": f.x[c.start + 1] + "px", "--w": f.x[c.end] + f.w - f.x[c.start + 1] + "px" }, on: { click: () => act.chunk(k) } },
      h("span", null, !quiet && icon("play"), name));
  }
  function buttons() {
    const [a, b] = seen(), i = moveNow(s), list = Array.from({ length: b - a + 1 }, (_, k) => a + k);
    if (i < a) list.unshift(i); else if (i > b) list.push(i);
    const key = [size, a, b, i, s.pos, s.rung, s.mode, s.q?.phase, s.q?.from, !!s.error, s.said.join()].join("|");
    fill(frames, key, () => list.map(frameButton));
    fill(opens, key, () => (run.n ? list.filter(open).map((k) => h("i", { vars: { "--x": f.x[k] + "px", "--w": f.w + "px" } })) : []));
    fill(chunks, [size, s.rung, s.mode, !!s.error, a, b].join("|"), () => run.chunks.map((c, k) => (c.end >= a && c.start <= b ? chunkButton(c, k) : null)));
  }
  /** Bring the open frame to the middle. */
  function toNow(jump) {
    const i = moveNow(s), to = f.x[i] + f.w / 2 - strip.clientWidth / 2;
    strip.scrollTo({ left: to, behavior: jump || still() ? "instant" : "smooth" });
  }
  function draw() {
    if (!f) return;
    const whole = f.W <= WIDE, left = whole ? 0 : strip.scrollLeft, w = whole ? f.W : strip.clientWidth, pal = palette();
    const p = { run, film: f, piece: pieceNow(s), drawn: drawnTo(s), now: moveNow(s), ask: asking(s) ? s.q.from + 1 : 0, knot: s.mode === "learn" && run.arrives(pieceNow(s)), letters: s.opts.letters, left, right: left + w };
    const key = [size, p.piece, p.drawn, p.now, p.ask, p.letters, left, w, pal.scheme, devicePixelRatio].join("|");
    if (key === painted) return;
    painted = key;
    canvas.style.setProperty("width", w + "px");
    canvas.style.setProperty("height", f.H + "px");
    const g = surface(canvas, w, f.H);
    if (!g) return;
    g.ctx.translate(-left, 0);
    paintStrip({ ...g, pal }, p);
  }

  oneStop(frames);
  strip.addEventListener("scroll", () => { if (!f) return; if (run.n > MANY) buttons(); if (f.W > WIDE) draw(); }, { passive: true });
  let serial = 0;
  return {
    /** w, h: the app's box. → is there room for the drawings? */
    render(w, h) {
      const fresh = run !== s.run;
      if (fresh) { run = s.run; serial++; }
      f = filmLayout(run.n, run.chunks, w, h);
      size = [serial, w, h].join("x");
      for (const [k, v] of [["--film-w", f.W], ["--film-h", f.H], ["--film-top", f.lab]]) film.style.setProperty(k, v + "px");
      const at = moveNow(s);
      if (fresh || at !== now) { toNow(fresh || !settled); settled = true; }
      now = at;
      buttons();
      return !f.tiny;
    },
    draw,
    /** Forget what is drawn: the font has loaded. */
    stale() { painted = ""; },
  };
}
