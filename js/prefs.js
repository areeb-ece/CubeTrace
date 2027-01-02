// What is remembered between visits. The keys and their fields stay as they are: old saved
// data must still open, and a field that is no longer used is kept as it was found.
//   cubetrace.options  the switches, below
//   cubetrace.sel      { v, mode: "learn" | "explore", method, step, case }
import { storage } from "./ui.js";
import { ROLE_SETS } from "./lib/roles.js";
import { SPEEDS } from "./timing.js";

const OPTIONS = "cubetrace.options", SEL = "cubetrace.sel", VERSION = 1;
const bool = (fallback) => (v) => (typeof v === "boolean" ? v : fallback);
const oneOf = (list, fallback) => (v) => (list.includes(v) ? v : fallback);

const FIELDS = {
  letters: bool(false),       // letters instead of cut marks
  spring: bool(true),         // spring back after looking round
  speed: oneOf(SPEEDS, 1),
  full: bool(false),          // full colour on every piece
  netChange: bool(false),     // the whole change, on the view from above
  roleSet: oneOf(Object.keys(ROLE_SETS), "all"), // the pieces shown in your own moves
  hidden: bool(false),        // hidden faces always out ("mirrors" was the old switch: on for everybody, so it says nothing now)
  beside: oneOf(["auto", "net", "top", "none"], "auto"), // auto: the step's own
  ask: oneOf(["move", "chunk"], "move"),
  names: bool(true),          // name the marks at the start
};
let found = {}; // the entry as it was read, with whatever else it holds

export function readOptions() {
  const o = storage.get(OPTIONS);
  found = o && typeof o === "object" && !Array.isArray(o) && o.v === VERSION ? o : {};
  return Object.fromEntries(Object.entries(FIELDS).map(([k, read]) => [k, read(found[k])]));
}
export const saveOptions = (opts) => storage.set(OPTIONS, { ...found, v: VERSION, ...opts });

/** → { mode, rung, sel }. The old Predict mode is the road's "From memory". */
export function readPlace() {
  const o = storage.get(SEL), ok = o && typeof o === "object" && o.v === VERSION ? o : null;
  return { mode: ok?.mode === "explore" ? "explore" : "learn", rung: ok?.mode === "predict" ? 2 : 0, sel: ok };
}
export const savePlace = (mode, sel) => storage.set(SEL, { v: VERSION, mode, method: sel.method, step: sel.step, case: sel.case });
