// The keys that turn the cube in your own moves. They act only while the cube has the
// focus, so typing in the moves box never turns it.
const TURNS = { KeyU: "U", KeyD: "D", KeyL: "L", KeyR: "R", KeyF: "F", KeyB: "B", KeyM: "M", KeyE: "E", KeyS: "S", KeyX: "x", KeyY: "y", KeyZ: "z" };

/** The move a key press writes ("R", "R'", "x'"), or null. Shift is the prime. */
export const moveForKey = (e) => (TURNS[e.code] ? TURNS[e.code] + (e.shiftKey ? "'" : "") : null);
