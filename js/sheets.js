// The sheets: Options, Follow a piece, Help, More and Save a picture.
import { button, icon, h } from "./ui.js";
export function mountSheets(el, api, picker) {
  const switches = [];
  const sync = () => { for (const b of switches) b.setAttribute("aria-checked", String(window.Scheme.current === "dark")); };
  /** The light/dark switch: one in the header, one in More. */
  function schemeSwitch() {
    const b = button({ class: "switch", role: "switch", "aria-label": "Dark scheme", on: { click: () => window.Scheme.set(window.Scheme.current === "dark" ? "light" : "dark") } }, icon("sun"), icon("moon"), h("b"));
    switches.push(b);
    sync();
    return b;
  }
  return { open() {}, render: sync, schemeSwitch };
}
