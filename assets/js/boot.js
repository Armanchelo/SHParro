/*
 * Runs synchronously in <head> before the first paint, in the shell and in every tool:
 * - marks pages loaded inside the shell iframe with html[data-embedded];
 * - applies the stored theme ("light" | "dark" | "auto"; dark when nothing is stored) to avoid a flash of the wrong theme.
 * Keep this file tiny and dependency-free. Theme logic after load lives in core/theme.js.
 */
(function () {
  var root = document.documentElement;
  try {
    if (window.self !== window.top) root.setAttribute("data-embedded", "");
  } catch (error) {
    root.setAttribute("data-embedded", "");
  }
  var preference = "dark";
  try { preference = localStorage.getItem("shparro.theme") || "dark"; } catch (error) { /* storage blocked */ }
  var dark = preference === "dark" ||
    (preference !== "light" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
  root.setAttribute("data-theme", dark ? "dark" : "light");
})();
