// Every duration the page uses, in one place. The lengths are tokens (css/tokens.css);
// what they mean for a turn is worked out here. tests/timing.test.js checks it.
import { chunksFor } from "./lib/chunks.js";

/** With motion reduced, playing shows one position for this long (ms at 1×). */
export const DWELL = 1400;
/** Typing in the moves box waits this long before it is read. */
export const TYPING_DEBOUNCE = 150;

export const SPEEDS = [0.25, 0.5, 1, 2];
export const dwellMs = (speed) => DWELL / speed;

/** A token's duration in ms ("180ms" or ".2s"), or 0. */
export function tokenMs(name) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(), n = parseFloat(v);
  return Number.isFinite(n) ? (v.endsWith("ms") ? n : n * 1000) : 0;
}
/** { lift, turn, drop, gap } in ms at 1× for a quarter or a half turn. */
export const turnTimes = (half) => ({ lift: tokenMs("--lift"), turn: tokenMs(half ? "--turn-half" : "--turn"), drop: tokenMs("--drop"), gap: tokenMs("--gap") });

/** Turns, lift and drop ease in and out; springs ease out. Both cubic. */
export const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
export const easeOut = (u) => 1 - (1 - u) ** 3;

/**
 * One turn, `ms` in (at 1×): the layer lifts, turns, and drops.
 * → { rise (0 to 1), t (0 to 1: how far round), done }
 */
export function turnAt(ms, { lift, turn, drop }) {
  const part = (from, len) => ease(Math.min(1, Math.max(0, (ms - from) / (len || 1))));
  const t = part(lift, turn), up = ms < lift ? part(0, lift) : 1 - part(lift + turn, drop);
  return { rise: up, t, done: ms >= lift + turn + drop };
}

/** With motion reduced, or animations switched off in the setting all the sites share, everything jumps. */
export function still() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  try { return JSON.parse(localStorage.getItem("design.settings"))?.motion === false; } catch (e) { return false; }
}

/** Calls step(u) every frame for ms, u from 0 to 1. Returns a cancel function. Jumps when motion is reduced. */
export function animate(ms, step) {
  if (!ms || still()) { step(1); return () => {}; }
  let raf = 0;
  const t0 = performance.now(), frame = (now) => {
    const u = Math.min(1, Math.max(0, (now - t0) / ms));
    raf = u < 1 ? requestAnimationFrame(frame) : 0;
    step(u);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

/**
 * The pause rule: playback stops at every chunk boundary, so a sequence is stepped
 * through a chunk at a time. → sorted indices 0..n that include every chunk start and end.
 */
export function boundaries(chunks, n) {
  const set = new Set([0, n]);
  for (const c of chunks) { set.add(c.start); set.add(c.end); }
  return [...set].filter((i) => i >= 0 && i <= n).sort((a, b) => a - b);
}
export const boundariesOf = (moves, parts) => boundaries(chunksFor(moves, parts), moves.length);
/** The first stop after index i (or the last one). */
export const nextStop = (stops, i) => stops.find((s) => s > i) ?? stops[stops.length - 1];
/** The last stop before index i (or the first one). */
export const prevStop = (stops, i) => [...stops].reverse().find((s) => s < i) ?? stops[0];
