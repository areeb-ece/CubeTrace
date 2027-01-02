// What the page reads from the roles: the chooser's names, how each sticker is painted,
// which solved pieces are drawn small, and which pieces the sentence names.
import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_SETS, ROLE_NAMES, HOLDINGS, roles, upColour } from "../js/lib/roles.js";
import { parseMoves } from "../js/lib/notation.js";
import { makeRun } from "../js/lib/run.js";
import { alsoCarried, whereTo } from "../js/lib/say.js";
import { STICKERS, BODY, stickerPaint, mutedColour } from "../js/palette.js";
import { posIndex } from "../js/lib/rot.js";

test("every role set has a readable name, and no name is left over", () => {
  assert.deepEqual(Object.keys(ROLE_NAMES).sort(), Object.keys(ROLE_SETS).sort());
  assert.equal(ROLE_NAMES.all, "All pieces");
  assert.equal(new Set(Object.values(ROLE_NAMES)).size, Object.keys(ROLE_NAMES).length);
});

const run = (roleSet, moves) => makeRun({ start: HOLDINGS[ROLE_SETS[roleSet].holding], moves: parseMoves(moves), roleSet });
const pal = { blank: "GREY", mute: "#CFCFCB", light: true };

test("solved pieces an F2L pair takes out are away; once they come back none is", () => {
  const out = run("f2l", "R U");
  assert.ok(out.away(2).size > 0);
  assert.equal(out.restored, false);
  const back = run("f2l", "R U U' R'");
  assert.ok(back.away(2).size > 0);
  assert.equal(back.away(4).size, 0);
  assert.equal(back.restored, true);
  const none = run("all", "R U");
  assert.equal(none.away(2).size, 0, "no kept pieces, nothing to restore");
});

test("turning the whole cube takes nothing away from its place", () => {
  const turned = run("pll", "y x2 z'");
  for (let i = 0; i <= 3; i++) assert.equal(turned.away(i).size, 0, `after ${i}`);
});

test("stickers are coloured by role; Full colour restores them", () => {
  const paint = (set, id, home, full) => stickerPaint(pal, home, roles(set)[id], upColour(set), full);
  const edge = posIndex([0, 1, 1]), corner = posIndex([1, 1, 1]), topCorner = posIndex([1, -1, 1]);
  assert.deepEqual(paint("white-cross", edge, "U"), [STICKERS.U, BODY]);
  assert.deepEqual(paint("white-cross", corner, "U"), ["GREY", null], "a grey sticker has no mark: its colour doesn't matter");
  assert.equal(paint("white-cross", posIndex([0, 1, 0]), "U")[0], STICKERS.U, "centres keep their colour");
  assert.equal(paint("white-cross", corner, "U", true)[0], STICKERS.U);
  // yellow up: the white corners are at the bottom, kept
  assert.equal(paint("pll", corner, "U")[0], mutedColour(STICKERS.U, pal.mute));
  assert.notEqual(paint("pll", corner, "U")[0], STICKERS.U, "the kept colour is quieter than the sticker's own");
  // yellow up: the up face shows D's colour; a top-only piece's side stickers are ignored
  assert.equal(paint("oll", topCorner, "D")[0], STICKERS.D);
  assert.equal(paint("oll", topCorner, "F")[0], "GREY");
});

test("the sentence names the other pieces a move carried, two at most", () => {
  const red = posIndex([1, 1, 0]), green = posIndex([0, 1, 1]), names = (r, i, id) => alsoCarried(r, i, id).map((c) => c.id);
  const wc = run("white-cross", "B");
  assert.deepEqual(names(wc, 1, green), [posIndex([0, 1, -1])]);
  assert.equal(whereTo(wc, 1, posIndex([0, 1, -1]), false), "up-back to back-left");
  assert.deepEqual(names(run("white-cross", "U"), 1, green), [], "three others would be too many to read");
  assert.deepEqual(names(run("all", "B"), 1, green), [], "with every piece in play, only the followed one is named");
  assert.equal(whereTo(wc, 1, green), "stays", "a piece the move doesn't touch");
  assert.equal(names(wc, 1, green).includes(red), false);
  assert.deepEqual(names(run("pll", "U"), 1, posIndex([0, -1, 1])), [], "on the last layer everything matters, so only the followed one is named");
});
