// The moves box of "Your own moves": typing, Scramble, Reset and putting your moves back.
import { h } from "./ui.js";
import { parse, NotationError } from "./lib/notation.js";
import { scramble, cryptoRandom } from "./lib/scramble.js";
import { TYPING_DEBOUNCE } from "./timing.js";

/**
 * els: { box, under, error, scramble, reset, putBack }.
 * onMoves(moves, added): the box could be read; added: one move was written on its end.
 * onError(): it couldn't. The last moves that could be read stay.
 */
export function mountEntry(els, { onMoves, onError }) {
  const { box, under, error, putBack } = els;
  let typing = 0, written = "", rolled = "";

  /** The wrong move, underlined inside the box itself. */
  function mark(e) {
    under.replaceChildren();
    if (!e) return;
    const text = box.value, at = Math.min(e.at, text.length);
    let a = at, b = at;
    while (a > 0 && /\S/.test(text[a - 1])) a--;
    while (b < text.length && /\S/.test(text[b])) b++;
    under.append(text.slice(0, a), h("mark", { text: text.slice(a, b) || " " }), text.slice(b));
    under.scrollTop = box.scrollTop;
  }
  function read(added = false) {
    clearTimeout(typing);
    let moves = null, bad = null;
    try { moves = parse(box.value).moves; } catch (e) { if (!(e instanceof NotationError)) throw e; bad = e; }
    error.textContent = bad ? bad.message : "";
    box.setAttribute("aria-invalid", String(!!bad));
    mark(bad);
    if (bad) onError(bad); else onMoves(moves, added);
  }
  box.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(read, TYPING_DEBOUNCE); });
  box.addEventListener("scroll", () => { under.scrollTop = box.scrollTop; });

  // Scramble and Reset replace what is in the box. Moves the visitor wrote can be put back;
  // a scramble nobody has added to isn't worth keeping.
  function replace(text) {
    if (box.value.trim() && box.value !== rolled) written = box.value;
    box.value = text;
    putBack.hidden = !written;
    read();
  }
  els.scramble.addEventListener("click", () => { const next = scramble(cryptoRandom); replace(next); rolled = next; });
  els.reset.addEventListener("click", () => replace(""));
  putBack.addEventListener("click", () => {
    box.value = written;
    written = "";
    putBack.hidden = true;
    read();
    box.focus();
  });

  return {
    read,
    /** Stop a pending read: the page is showing something else. */
    leave() { clearTimeout(typing); },
    /** Write one more move on the end (on a new line after a comment, which would swallow it). */
    add(text) {
      const v = box.value, last = v.slice(v.lastIndexOf("\n") + 1);
      box.value = v + (last.includes("//") ? "\n" : v && !/\s$/.test(v) ? " " : "") + text;
      box.scrollTop = box.scrollHeight;
      read(true);
    },
  };
}
