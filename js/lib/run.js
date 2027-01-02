// One run of moves, ready to be shown: the cube after every move, what each piece is for,
// where its home is, and which piece to follow. Everything here is about the pieces, so the
// views and the sentences ask it and do no cube maths of their own. Pure.
import { POS, PERM, MUL, TURN, posIndex } from "./rot.js";
import { IDS, kindOf, occupant, stickerHome } from "./cube.js";
import { trace } from "./trace.js";
import { roles, upColour, HOLDINGS, ROLE_SETS } from "./roles.js";
import { chunksFor, bracketLevels, commutatorNote } from "./chunks.js";
import { inversePairs, overlap } from "./structure.js";

const CENTRES = IDS.filter((id) => kindOf(id) === "centre");

const turnOf = (s, holding) => MUL.findIndex((_, r) => CENTRES.every((id) => PERM[r][holding.pos[id]] === s.pos[id]));
/**
 * How the whole cube is turned from `holding` at each state, as rotation indices: it
 * changes when x, y or z is played. settle: an algorithm that ends with its centres
 * elsewhere (V perm's d') turned the cube by a wide move or a slice; count that move as the
 * turn, so the pieces it left behind are the ones that moved.
 */
export function frames(states, moves, holding, settle = false) {
  const first = turnOf(states[0], holding), last = turnOf(states.at(-1), holding);
  const whole = (upTo) => {
    const out = [first];
    moves.forEach((m, i) => out.push(m.layers.length === 3 || i === upTo ? MUL[TURN[m.axis][m.q]][out[i]] : out[i]));
    return out;
  };
  const plain = whole(-1);
  if (!settle || plain.at(-1) === last) return plain;
  for (let k = 0; k < moves.length; k++) {
    if (moves[k].layers.length === 3 || !moves[k].layers.includes(0)) continue;
    const f = whole(k);
    if (f.at(-1) === last) return f;
  }
  return plain;
}

/** What each step is about, for the piece its cases open following (none: edges first). */
const ABOUT = { "white-corners": "corners", f2l: "corners", "yellow-corners": "corners", "yellow-twist": "corners" };
/** Steps whose cases are held so that the piece they're about starts here. */
const HELD_AT = { "yellow-twist": [1, 1, 1] };
/** A run of a lesson's case, from resolve() (lesson.js). */
export const caseRun = (r) => makeRun({
  start: r.start, moves: r.moves, parts: r.parts, roleSet: r.roles, settle: true,
  about: ABOUT[r.step.id] ?? null, followAt: HELD_AT[r.step.id] ? posIndex(HELD_AT[r.step.id]) : null,
});

/**
 * The piece a run opens following: the one it is about. about: "edges", "corners", or null
 * for the first piece, edges first, that isn't where (or how) it should be. In the order the
 * cube is read: front, right, back, left.
 */
export function pieceToFollow(run, about = null) {
  const TURN_ORDER = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
  const home = (id) => POS[HOLDINGS[run.holding].pos[id]];
  const order = (id) => TURN_ORDER.findIndex(([x, z]) => x === home(id)[0] && z === home(id)[2]);
  const all = run.matter.slice().sort((a, b) => order(a) - order(b));
  const kinds = about === "corners" ? ["corner", "edge"] : ["edge", "corner"];
  const moved = (id) => run.states[0].pos[id] !== run.states.at(-1).pos[id] || run.states[0].ori[id] !== run.states.at(-1).ori[id];
  const yellowUp = (id) => stickerHome(run.states[0], id, "U") === run.up;
  const wrong = run.roleOf.includes("top-only") ? (id) => !yellowUp(id) : (id) => !run.isHome(0, id) && moved(id);
  const pools = [wrong, moved, () => true];
  for (const fits of pools) for (const k of kinds) { const hit = all.find((id) => kindOf(id) === k && fits(id)); if (hit != null) return hit; }
  return null;
}

/**
 * start: the cube the moves are played from. parts: hand-written chunks. roleSet: a name
 * from roles.js. settle: see frames(). follow: "edges" or "corners" to prefer, or a grid
 * position whose piece at the start is the one.
 * → { moves, states, steps, n, roleSet, roleOf, holding, up, matter, chunks, ties, half,
 *     homePos(i, id), isHome(i, id), away(i), arrives(id), restored, follow }
 */
export function makeRun({ start, moves, parts = null, roleSet = "all", settle = false, about = null, followAt = null }) {
  const { states, steps } = trace(start, moves), roleOf = roles(roleSet), holding = ROLE_SETS[roleSet].holding, H = HOLDINGS[holding];
  const turned = frames(states, moves, H, settle), n = moves.length;
  const run = {
    moves, states, steps, n, roleSet, roleOf, holding, up: upColour(roleSet),
    /** The pieces the step is about: the ones worth following. */
    matter: IDS.filter((id) => kindOf(id) !== "centre" && (roleOf[id] === "focus" || roleOf[id] === "top-only")),
    chunks: chunksFor(moves, parts),
    /** Moves that undo each other: [{ i, j, level }]. */
    ties: bracketLevels(inversePairs(moves)),
    /** Where piece id belongs, with the cube as it is held at state i. */
    homePos: (i, id) => PERM[turned[i]][H.pos[id]],
    isHome: (i, id) => states[i].pos[id] === run.homePos(i, id) && (kindOf(id) === "centre" || states[i].ori[id] === MUL[turned[i]][H.ori[id]]),
    /** Does the run take piece id to its home? (OLL only turns yellow up, so there it may not.) */
    arrives: (id) => states[n].pos[id] === run.homePos(n, id),
  };
  const kept = IDS.filter((id) => roleOf[id] === "kept" && kindOf(id) !== "centre"), sets = [];
  /** The solved pieces that are out of their place at state i. */
  run.away = (i) => (sets[i] ??= new Set(kept.filter((id) => !run.isHome(i, id))));
  /** Did solved pieces move away, and are they all back at the end? */
  run.restored = n > 0 && run.away(n).size === 0 && states.some((_, i) => run.away(i).size > 0);
  const c = n ? commutatorNote(moves) : null;
  /** [X, Y]: { x, y, ids: the pieces both halves move }, or null. */
  run.half = c && { x: c.x, y: c.y, ids: overlap(c.xMoves, c.yMoves).filter((id) => kindOf(id) !== "centre") };
  run.follow = followAt != null ? occupant(states[0])[followAt] : pieceToFollow(run, about);
  return run;
}
/** The chunk that move number i (from 1) belongs to. */
export const chunkOfMove = (run, i) => run.chunks.find((c) => i > c.start && i <= c.end) ?? null;
