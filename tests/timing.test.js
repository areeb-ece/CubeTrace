import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { turnAt, dwellMs, boundaries, boundariesOf, nextStop, prevStop, DWELL } from "../js/timing.js";
import { parseMoves } from "../js/lib/notation.js";

const css = fs.readFileSync(new URL("../css/tokens.css", import.meta.url), "utf8");
const ms = (name) => Number(css.match(new RegExp(`--${name}: ([\\d.]+)ms`))[1]);

test("a turn lifts, turns and drops, in the tokens' time; a half turn takes longer", () => {
  const times = { lift: ms("lift"), turn: ms("turn"), drop: ms("drop") }, all = times.lift + times.turn + times.drop;
  assert.deepEqual([times.lift, times.turn, times.drop, ms("turn-half"), ms("gap")], [160, 460, 160, 640, 620]);
  assert.deepEqual(turnAt(0, times), { rise: 0, t: 0, done: false });
  assert.deepEqual(turnAt(times.lift, times), { rise: 1, t: 0, done: false }, "lifted before it turns");
  assert.deepEqual(turnAt(times.lift + times.turn, times), { rise: 1, t: 1, done: false }, "round before it drops");
  assert.deepEqual(turnAt(all, times), { rise: 0, t: 1, done: true });
  let last = 0;
  for (let at = 0; at <= all; at += 10) { const { t, rise } = turnAt(at, times); assert.ok(t >= last && t <= 1 && rise >= 0 && rise <= 1); last = t; }
  assert.equal(dwellMs(1), DWELL);
  assert.equal(dwellMs(2), DWELL / 2);
});

test("playback stops at every chunk boundary", () => {
  const moves = parseMoves("U R U R' U' F");     // a lone move, the sexy move's R U R' U', a lone move
  const stops = boundariesOf(moves);
  assert.ok(stops.includes(0) && stops.includes(moves.length));
  assert.deepEqual(stops, [...new Set(stops)].sort((a, b) => a - b));
  assert.equal(nextStop(stops, 0) > 0, true);
  assert.equal(nextStop(stops, moves.length), moves.length);
  assert.equal(prevStop(stops, 0), 0);
  assert.equal(prevStop(stops, moves.length) < moves.length, true);
  assert.deepEqual(boundaries([{ start: 0, end: 2 }, { start: 2, end: 5 }], 5), [0, 2, 5]);
  assert.equal(nextStop([0, 2, 5], 2), 5);
  assert.equal(prevStop([0, 2, 5], 5), 2);
  assert.equal(prevStop([0, 2, 5], 3), 2);
});
