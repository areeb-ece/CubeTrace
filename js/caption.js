// The sentence under the cube: what it says at this moment, as plain data and as elements.
import { h, button, icon, tag } from "./ui.js";
import { asking, byHand, finished, moveNow } from "./moment.js";
import { moveText } from "./lib/moves.js";
import { format } from "./lib/notation.js";
import { pieceName } from "./lib/pieces.js";
import { captionFor } from "./lib/chunks.js";
import { chunkOfMove } from "./lib/run.js";
import { alsoCarried, capital, lesson, outcomeWords, whereTo } from "./lib/say.js";
import { goalMet } from "./lib/lesson.js";

/**
 * What the page says: { big (the move), bold, text, lines, why, piece (its button, with
 * `lead` before it at the start), ask, start, done }.
 * touch: the layout is a phone's, so places are tapped and there's no net beside the cube.
 */
export function caption(s, touch) {
  const { run, q } = s;
  if (q) {
    const big = format(run.moves.slice(q.from, q.to)), to = run.states[q.to].pos[q.piece];
    if (asking(s) || q.phase === "turn") return { big, ask: true, bold: `Where will the ${pieceName(q.piece)} go?`, why: q.note || (s.answered ? "" : touch ? "Tap its place on the cube." : "Click its place on the cube or the net.") };
    const [bold, text] = outcomeWords(q.phase, q.piece, to);
    return { big, bold, text, why: q.phase === "wrong" && q.to - q.from === 1 ? lesson(run.states[q.from], run.moves[q.from], q.piece, q.guess) : "" };
  }
  if (!run.n) return { start: true, piece: s.follow, lead: true };
  if (finished(s)) {
    if (!goalMet(s.lesson, run.states[run.n])) return { bold: "This algorithm didn't reach the step's goal from this case." };
    return { done: true, bold: "Finished", lines: run.restored ? ["Every solved piece that moved away is back."] : [] };
  }
  if (byHand(s) && !s.anim) return { big: moveText(run.moves[s.pos]), ask: true, bold: "Make this turn on your cube." };
  const i = moveNow(s);
  if (!i) return { start: true, lines: s.mode === "learn" && s.lesson.recognition ? [s.lesson.recognition] : [], piece: s.follow, lead: true };
  return {
    big: moveText(run.moves[i - 1]), piece: s.follow, text: whereTo(run, i, s.follow, s.mode === "learn"),
    lines: alsoCarried(run, i, s.follow).map((c) => `${capital(pieceName(c.id))}: ${whereTo(run, i, c.id, false)}`),
    why: captionFor(chunkOfMove(run, i)) || "",
  };
}

/** The piece's button: its tag and its name. It opens the list of pieces. */
const pieceButton = (id, lead, open) => button({ class: "tagbtn", "data-k": "follow", "aria-label": `Following the ${pieceName(id)}. Follow another piece`, "aria-haspopup": "dialog", on: { click: open } },
  lead && "Following ", tag(id), h("b", { text: lead ? pieceName(id) : capital(pieceName(id)) }), icon("down"));

/** The caption's elements, for #what. */
export function captionNodes(c, open) {
  const lines = (c.lines || []).map((text) => h("p", { text })), who = c.piece != null && pieceButton(c.piece, c.lead, open);
  if (c.start) return [...lines, who];
  if (who) return [h("p", { class: "me" }, who, h("span", { text: c.text })), ...lines];
  return [(c.bold || c.text) && h("p", null, c.bold && h("b", { class: c.done ? "done" : null, text: c.bold }), c.bold && c.text && " ", c.text), ...lines];
}
