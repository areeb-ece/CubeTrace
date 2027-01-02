// The drawing colours. Canvas can't read CSS variables, so the tokens the drawings use are
// read from css/tokens.css here, once per scheme.
//
// The sticker colours and the cube's body are the one exception to "no raw colours": they
// are the cube's own, the same in both schemes, and never reach CSS. tests/themes.test.js
// checks them against the body, the grounds and each other. Nothing here touches the
// document until palette() is called, so Node can import the rest.
import { blend } from "./lib/colour.js";

/** The plastic. Marks on the cube are drawn in it too, as if cut through the sticker. */
export const BODY = "#101114";
/** The core of every mark on the cube, in a casing of BODY. */
export const CORE = "#FFFFFF";
/** Sticker colour by home face: white U, yellow D, green F, blue B, red R, orange L. */
export const STICKERS = { U: "#F2F2EE", D: "#FFD60A", F: "#18A957", B: "#2A62D6", R: "#D4261E", L: "#FF7F11" };
/** The letter written on a sticker when letters are on. */
export const LETTERS = { U: "W", D: "Y", F: "G", B: "B", R: "R", L: "O" };

/**
 * The cut marks, the second cue for colour: "dot", or strokes [x0, y0, x1, y1] in sticker
 * widths from its middle. Opposite faces share a family, one stroke or two, and no mark
 * becomes another when it is turned.
 */
export const CUTS = {
  D: [], U: "dot",
  F: [[0, -0.23, 0, 0.23]], B: [[-0.12, -0.23, -0.12, 0.23], [0.12, -0.23, 0.12, 0.23]],
  L: [[-0.22, -0.22, 0.22, 0.22]], R: [[-0.22, -0.22, 0.22, 0.22], [-0.22, 0.22, 0.22, -0.22]],
};

const MUTED = 0.56;
/** A kept piece's sticker: its colour moved most of the way to the scheme's --mute. */
export const mutedColour = (hex, mute) => blend(hex, mute, MUTED);
/** The mark on a muted sticker: a little softer in light, where the sticker is pale. */
export const mutedMark = (muted, light) => (light ? blend(BODY, muted, 0.25) : BODY);

/**
 * A sticker's colour and its mark's ([fill, mark], mark null for a grey one). home: the
 * sticker's home face; role: its piece's (lib/roles.js); up: the face whose colour a
 * top-only piece is judged by; full: every sticker in its own colour.
 */
export function stickerPaint(pal, home, role, up, full) {
  if (full || role === "focus" || role === "centre" || (role === "top-only" && home === up)) return [STICKERS[home], BODY];
  if (role !== "kept") return [pal.blank, null];
  const muted = mutedColour(STICKERS[home], pal.mute);
  return [muted, mutedMark(muted, pal.light)];
}

const TOKENS = ["stage", "band", "ink", "ink2", "line", "blank", "mute", "tint", "paper", "rim"];
const made = new Map();
/** The colours to draw with, for "light" or "dark" (default: what the page shows). */
export function palette(scheme = document.documentElement.dataset.theme) {
  if (made.has(scheme)) return made.get(scheme);
  const probe = document.createElement("i");
  probe.hidden = true;
  probe.dataset.theme = scheme;
  document.body.append(probe);
  const css = getComputedStyle(probe), p = { scheme, light: scheme === "light" };
  for (const t of TOKENS) p[t] = css.getPropertyValue("--" + t).trim();
  if (p.rim === "none") p.rim = null;
  p.font = css.getPropertyValue("--f").trim();
  probe.remove();
  made.set(scheme, p);
  return p;
}
