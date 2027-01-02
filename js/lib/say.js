// What the page says about a run: where a move took the followed piece, which other pieces
// it carried, and why an answer was wrong. Words and plain data; the page lays them out.
import { POS } from "./rot.js";
import { kindOf, applyMoves } from "./cube.js";
import { move, moveText } from "./moves.js";
import { pieceName, slotWords } from "./pieces.js";

export const capital = (s) => s[0].toUpperCase() + s.slice(1);
const A_KIND = { edge: "an edge", corner: "a corner", centre: "a centre" };

/** Steps where everything on top matters: too many lines to read between two turns. */
const LAST_LAYER = new Set(["yellow-cross", "yellow-edges", "yellow-corners", "oll", "pll"]);
/**
 * The pieces besides `id` that move number i (from 1) carried and that the step is about:
 * [{ id, from, to }]. None when there would be more than two, or in a last-layer step.
 */
export function alsoCarried(run, i, id) {
  if (!i || run.roleSet === "all" || LAST_LAYER.has(run.roleSet)) return [];
  const a = run.states[i - 1], b = run.states[i];
  const list = run.matter.filter((x) => x !== id && a.pos[x] !== b.pos[x]).map((x) => ({ id: x, from: a.pos[x], to: b.pos[x] }));
  return list.length > 2 ? [] : list;
}
/** "up-front to up-left", "up-back to front-right, its home", or "stays". home: say so when it gets there. */
export function whereTo(run, i, id, home = true) {
  const from = run.states[i - 1].pos[id], to = run.states[i].pos[id];
  if (from === to) return run.states[i - 1].ori[id] === run.states[i].ori[id] ? "stays" : "turns on the spot";
  return `${slotWords(from)} to ${slotWords(to)}${home && run.isHome(i, id) ? ", its home" : ""}`;
}

/** The sentence after an answer. outcome: "right", "wrong" or "shown". */
export const outcomeWords = (outcome, id, to) => outcome === "shown" ? ["", `The ${pieceName(id)} went to ${slotWords(to)}.`] : [outcome === "right" ? "Right:" : "Not quite:", `the ${pieceName(id)} went to ${slotWords(to)}.`];
/** A place a piece of this kind can't be: not an answer, so it isn't marked. */
export const wrongKind = (id) => `The ${pieceName(id)} can only sit where ${A_KIND[kindOf(id)]} sits.`;

/**
 * What a wrong answer would have been right for, worked out by turning the same layers the
 * other ways. state: before the move; id: the piece; guess: the place answered. "" when
 * there is nothing true to say.
 */
export function lesson(state, m, id, guess) {
  const name = capital(slotWords(guess)), at = state.pos[id];
  if (guess === at) return `${name} is where it started. ${moveText(m)} carries it along.`;
  for (const amount of [1, -1, 2]) {
    const other = move(m.name, amount, m.w);
    if (other.q !== m.q && applyMoves(state, [other]).pos[id] === guess) return `${name} is where ${moveText(other)} would take it.`;
  }
  if (!m.layers.includes(POS[guess][m.axis])) return `${name} isn't in the ${m.layers.length > 1 ? "layers" : "layer"} that ${moveText(m)} turns.`;
  return "";
}
