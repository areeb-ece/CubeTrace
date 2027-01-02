// What to draw at this moment: which marks the state of the page calls for, as props for
// the paint functions. The page and the saved pictures both ask here, so they can't
// disagree. No DOM and no cube maths: the run (lib/run.js) has the answers.
//
// At most four kinds of mark show at once (PRODUCT.md): "now" and "next" never together,
// "home" never with the corners of a question.
import { HOLDINGS } from "./lib/roles.js";
import { topLayerChange } from "./lib/trace.js";
import { stageView, standOff } from "./views/cube.js";

const NONE = new Set();
/** Is a question waiting for its answer? (While the cube turns to show it, the phase is "turn".) */
export const asking = (s) => s.q?.phase === "ask";
/** The rungs that ask: With a hint, From memory. */
export const asks = (s) => s.mode === "learn" && (s.rung === 1 || s.rung === 2);
/** On your cube: the moves ahead aren't shown. */
export const byHand = (s) => s.mode === "learn" && s.rung === 3;
export const finished = (s) => s.mode === "learn" && !s.anim && s.run.n > 0 && s.pos === s.run.n && !["ask", "turn", "wrong"].includes(s.q?.phase);
/** The piece the marks are on: the one asked about, else the one being followed. */
export const pieceNow = (s) => s.q?.piece ?? s.follow;
/** The move number the sentence and the open frame are about (0: the start). */
export const moveNow = (s) => (s.q ? s.q.to : s.anim ? s.anim.i + 1 : byHand(s) && s.pos < s.run.n ? s.pos + 1 : s.pos);
/** The last frame of the strip that may be seen. */
export const drawnTo = (s) => (asks(s) || byHand(s) ? s.pos : s.run.n);
/** The state the flat views show: a turn belongs to them once it is half way. */
const settled = (s) => (s.anim ? (s.anim.t > 0.5 ? s.anim.i + 1 : s.anim.i) : s.pos);

const common = (s, i) => ({
  roleOf: s.run.roleOf, up: s.run.up, full: s.opts.full && s.mode === "learn", letters: s.opts.letters,
  small: s.opts.full && s.mode === "learn" ? NONE : s.run.away(i),
});

/** The move the hollow arrow is for, or null. */
function nextMove(s) {
  const q = s.q;
  if (asking(s)) return q.hint && q.to - q.from === 1 ? s.run.moves[q.from] : null;
  if (q || asks(s) || byHand(s) || finished(s)) return null;
  return s.run.moves[s.pos] ?? null;
}

/**
 * The cube on a stage of w × h. o: { phone, out (0 to 1: hidden faces), look, held (being
 * dragged round: the arrow waits) }. → props for paintStage.
 */
export function stageMoment(s, w, h, { phone = false, out = 0, look = {}, held = false } = {}) {
  const { run } = s, a = s.anim, piece = pieceNow(s), ask = asking(s), fin = finished(s), base = a ? a.i : s.pos;
  const next = a || look.roll ? null : nextMove(s), move = a ? run.moves[a.i] : next;
  const p = {
    ...common(s, settled(s)), state: run.states[base], view: stageView(w, h, { phone, out, look }), out,
    turn: move ? { move, t: a ? a.t : 0, rise: standOff(a ? a.rise : 0) } : null,
  };
  if (look.roll) return p;
  // the thread: the turn so far, the whole of it at the end, else the last hop
  const hop = (i, t = 1) => ({ pos: run.states[i].pos[piece], move: run.moves[i], t });
  const carried = (i) => run.moves[i].layers.length === 3 ? false : run.states[i].pos[piece] !== run.states[i + 1].pos[piece];
  const range = (from, to) => Array.from({ length: to - from }, (_, k) => from + k).filter(carried).map((i) => hop(i));
  const hops = ask ? [] : fin && !s.q ? range(0, run.n) : a ? (carried(a.i) ? [hop(a.i, a.t)] : []) : range(s.q ? s.q.from : Math.max(0, s.pos - 1), s.pos);
  // its home: in Watch, until it is there, and only if these moves take it there
  const home = run.homePos(base, piece), shown = s.mode === "learn" && s.rung === 0 && !fin && run.arrives(piece);
  const arriving = a && a.t > 0.8 && run.states[a.i + 1].pos[piece] === run.homePos(a.i + 1, piece);
  const start = s.mode === "learn" && !a && !s.pos && !s.q && s.rung === 0;
  p.marks = {
    phone, piece, hops, knot: fin && !s.q,
    home: shown && run.states[base].pos[piece] !== home && !arriving ? home : null,
    point: a ? null : s.hover, guess: s.q?.guess != null ? { pos: s.q.guess, wrong: s.q.phase === "wrong" } : null,
    arrow: move && !held ? { move, solid: !!a } : null,
    names: start && s.opts.names, outlined: s.meet && run.half ? run.half.ids : null,
  };
  return p;
}

/** A flat view: props for paintNet or paintTop. main: it is on the stage, so it carries the arrow and the home. */
export function flatMoment(s, kind, main) {
  const { run } = s, i = settled(s), piece = pieceNow(s), ask = asking(s), a = s.anim, state = run.states[i];
  if (kind === "top" && s.opts.netChange && !ask) return { ...common(s, 0), small: NONE, state: run.states[0], change: topLayerChange(run.states[0], run.states[run.n]) };
  const from = ask || !i ? null : run.states[s.q ? s.q.from : i - 1].pos[piece], home = run.homePos(i, piece);
  const move = a ? run.moves[a.i] : nextMove(s);
  return {
    ...common(s, i), state,
    flat: {
      slot: state.pos[piece], from, last: i && !(s.q && s.q.to - s.q.from > 1) ? run.moves[i - 1] : null,
      home: main && s.mode === "learn" && s.rung === 0 && !s.q && run.arrives(piece) && state.pos[piece] !== home ? home : null,
      arrow: main && move ? { move, solid: !!a } : null,
      point: s.q?.guess ?? (a ? null : s.hover),
      outlined: s.meet && run.half ? run.half.ids.map((id) => state.pos[id]) : null,
    },
  };
}

/** The view that goes beside the cube for a run, when Options doesn't say. */
export const VIEW_FOR = {
  "yellow-cross": "top", "yellow-edges": "top", "yellow-corners": "top", "yellow-twist": "twists",
  oll2: "top", pll2: "top", oll: "top", pll: "top",
};
export const holdingOf = (s) => HOLDINGS[s.run.holding];
