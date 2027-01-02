/* Light or dark, before the first paint. A classic script in <head>, not an inline one,
   because the page's security policy forbids those.

   The choice lives in localStorage's "design.settings", an entry every site on
   areeb-ece.github.io shares. Only its theme field is ours to write, as "light" or "dark":
   the other fields belong to sites that still read them. With no choice saved the page
   follows the system. */
(function () {
  var KEY = "design.settings";
  var OLD_KEY = "cubetrace.theme"; // this site's own light/dark, from before it shared the entry
  // The shared design's named themes, by their color-scheme.
  var SCHEME = {
    light: "light", ink: "light", sepia: "light", "solar-light": "light", rose: "light",
    dark: "dark", void: "dark", console: "dark", amber: "dark", arctic: "dark", ocean: "dark", forest: "dark", retro: "dark", "solar-dark": "dark", synthwave: "dark",
  };
  var root = document.documentElement, system = matchMedia("(prefers-color-scheme: dark)"), subs = [];
  var known = function (name) { return typeof name === "string" && Object.prototype.hasOwnProperty.call(SCHEME, name) ? SCHEME[name] : null; };

  function settings() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      return s && typeof s === "object" && !Array.isArray(s) ? s : null;
    } catch (e) { return null; }
  }
  function saved() {
    var s = settings();
    if (s && s.theme != null) return known(s.theme); // "auto" and unknown names follow the system
    try { return known(localStorage.getItem(OLD_KEY)); } catch (e) { return null; }
  }
  var unsaved = null; // a choice that couldn't be stored: kept for this visit
  function current() { return unsaved || saved() || (system.matches ? "dark" : "light"); }
  function apply() {
    var now = current();
    if (root.getAttribute("data-theme") === now) return;
    root.setAttribute("data-theme", now);
    subs.forEach(function (fn) { fn(now); });
  }
  apply();
  system.addEventListener("change", apply);
  addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) apply(); });

  window.Scheme = {
    get current() { return root.getAttribute("data-theme"); },
    set: function (next) {
      unsaved = next;
      try {
        var s = settings() || {};
        s.theme = next;
        localStorage.setItem(KEY, JSON.stringify(s));
        unsaved = null;
      } catch (e) { /* this visit only */ }
      apply();
    },
    onChange: function (fn) { subs.push(fn); },
  };
})();
