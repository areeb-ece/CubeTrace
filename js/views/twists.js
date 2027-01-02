// The twist ledger: each top corner's twist in thirds of a turn, and the totals above and
// below (lib/ledger.js does the sums). A table on the page, and a small square of four
// numbers, laid out as the corners are from above, where a table can't be read.
import { h } from "../ui.js";
import { twistLedger } from "../lib/ledger.js";
import { HOLDINGS } from "../lib/roles.js";
import { POS } from "../lib/rot.js";
import { capital } from "../lib/say.js";
import { box } from "./marks.js";

const MINUS = "−", text = (n) => (n > 0 ? "+1" : n < 0 ? MINUS + "1" : "0");

/** The table, for a state held as `holding` ("yellowUp"). */
export function twistTable(state, holding) {
  const l = twistLedger(state, HOLDINGS[holding]), row = (name, n) => h("tr", null, h("th", { scope: "row", text: name }), h("td", { text: text(n) }));
  return h("div", { class: "twists" },
    h("table", null,
      h("caption", { text: `Each top corner's twist, in thirds of a turn: +1 clockwise, ${MINUS}1 anticlockwise.` }),
      h("tbody", null, l.corners.map((c) => row(capital(c.name), c.twist))),
      h("tfoot", null, row("Top corners together", l.top), row("Lower corners together", l.lower))),
    h("p", { text: "The two totals always cancel, so a twist up here is paid for below: the lower layers look broken until every corner is done." }));
}

export function paintTwistThumb({ ctx, w, h: height, pal }, state, holding) {
  const s = Math.min(w, height) * 0.84, x = (w - s) / 2, y = (height - s) / 2;
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1.5;
  box(ctx, x, y, s, s, 6);
  ctx.stroke();
  ctx.fillStyle = pal.ink;
  ctx.font = `700 ${Math.round(s * 0.26)}px ${pal.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const c of twistLedger(state, HOLDINGS[holding]).corners) ctx.fillText(text(c.twist), w / 2 + POS[c.pos][0] * s * 0.25, height / 2 + POS[c.pos][2] * s * 0.25);
}
