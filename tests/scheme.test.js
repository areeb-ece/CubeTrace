// The light/dark choice (js/scheme.js), run as the page runs it but with a stand-in for
// the browser: what it reads, what it writes, and what it leaves alone.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const code = fs.readFileSync(new URL("../js/scheme.js", import.meta.url), "utf8");
function page({ stored = {}, dark = false, blocked = false } = {}) {
  const attrs = {}, data = { ...stored }, media = { matches: dark, addEventListener: (_, fn) => (media.fire = fn) };
  const refuse = () => { throw new Error("blocked"); };
  const win = {
    document: { documentElement: { getAttribute: (k) => attrs[k] ?? null, setAttribute: (k, v) => (attrs[k] = v) } },
    matchMedia: () => media, addEventListener: (_, fn) => (win.storageEvent = fn), JSON,
    localStorage: { getItem: (k) => (blocked ? refuse() : data[k] ?? null), setItem: (k, v) => (blocked ? refuse() : (data[k] = v)) },
  };
  win.window = win;
  vm.runInNewContext(code, win);
  return { win, attrs, data, media };
}
const saved = (o) => ({ "design.settings": JSON.stringify(o) });

test("with nothing saved it follows the system, and keeps following", () => {
  const p = page({ dark: true });
  assert.equal(p.attrs["data-theme"], "dark");
  p.media.matches = false;
  p.media.fire();
  assert.equal(p.attrs["data-theme"], "light");
  assert.deepEqual(p.data, {}, "following the system saves nothing");
});

test("a saved choice wins, and the old named themes become light or dark", () => {
  for (const t of ["light", "ink", "sepia", "solar-light", "rose"]) assert.equal(page({ stored: saved({ theme: t }), dark: true }).attrs["data-theme"], "light", t);
  for (const t of ["dark", "void", "console", "amber", "arctic", "ocean", "forest", "retro", "solar-dark", "synthwave"]) assert.equal(page({ stored: saved({ theme: t }) }).attrs["data-theme"], "dark", t);
});

test("\"auto\", an unknown name and damaged data follow the system", () => {
  for (const stored of [saved({ theme: "auto" }), saved({ theme: "toString" }), saved({ theme: 7 }), saved([]), { "design.settings": "{oops" }]) assert.equal(page({ stored, dark: true }).attrs["data-theme"], "dark", JSON.stringify(stored));
});

test("this site's own earlier choice still counts until the shared one is set", () => {
  assert.equal(page({ stored: { "cubetrace.theme": "light" }, dark: true }).attrs["data-theme"], "light");
  assert.equal(page({ stored: { "cubetrace.theme": "light", ...saved({ theme: "dark" }) } }).attrs["data-theme"], "dark");
});

test("choosing writes only the theme and leaves the other sites' fields alone", () => {
  const other = { accent: "#ff0000", motion: false, sky: { stars: true }, theme: "amber" }, p = page({ stored: saved(other) });
  const heard = [];
  p.win.Scheme.onChange((s) => heard.push(s));
  p.win.Scheme.set("light");
  assert.deepEqual(JSON.parse(p.data["design.settings"]), { ...other, theme: "light" });
  assert.equal(p.win.Scheme.current, "light");
  assert.deepEqual(heard, ["light"]);
});

test("with storage blocked the choice holds for the visit", () => {
  const p = page({ blocked: true });
  assert.equal(p.attrs["data-theme"], "light");
  p.win.Scheme.set("dark");
  assert.equal(p.attrs["data-theme"], "dark");
});

test("another tab's choice is taken up", () => {
  const p = page({ stored: saved({ theme: "light" }) });
  p.data["design.settings"] = JSON.stringify({ theme: "dark" });
  p.win.storageEvent({ key: "design.settings" });
  assert.equal(p.attrs["data-theme"], "dark");
});
