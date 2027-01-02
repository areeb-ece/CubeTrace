// The pieces of a state as the drawings want them: where each sits, and each sticker's
// outward normal with the sticker's own right and up, which turn with the piece. So a
// mark drawn on a sticker stays put on it. Pure.
import { POS, ROTS, apply } from "./rot.js";
import { IDS, NORMALS } from "./cube.js";

/** How each face is read flat, as on the net: [its right, its up]. */
export const READ = {
  U: [[1, 0, 0], [0, 0, -1]], F: [[1, 0, 0], [0, 1, 0]], R: [[0, 0, -1], [0, 1, 0]],
  B: [[-1, 0, 0], [0, 1, 0]], L: [[0, 0, 1], [0, 1, 0]], D: [[1, 0, 0], [0, 0, 1]],
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The face with this normal. */
export const faceOf = (n) => Object.keys(NORMALS).find((f) => dot(NORMALS[f], n) === 1);

const memo = new WeakMap();
/**
 * [{ id, pos (grid index), at ([x, y, z]), stickers: [{ home, face, n, u, v }] }]
 * home: the sticker's colour, as its home face; face: the face it is on now; n, u, v: its
 * normal, right and up. A state never changes once traced, so each is worked out once.
 */
export function cubies(s) {
  if (memo.has(s)) return memo.get(s);
  const out = IDS.map((id) => {
    const r = ROTS[s.ori[id]];
    const stickers = Object.keys(NORMALS).filter((f) => dot(NORMALS[f], POS[id]) === 1)
      .map((f) => { const n = apply(r, NORMALS[f]); return { home: f, face: faceOf(n), n, u: apply(r, READ[f][0]), v: apply(r, READ[f][1]) }; });
    return { id, pos: s.pos[id], at: POS[s.pos[id]], stickers };
  });
  memo.set(s, out);
  return out;
}
