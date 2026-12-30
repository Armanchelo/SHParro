/*
 * Runs synchronously in <head> before the first paint, in the shell and in every tool:
 * marks pages loaded inside the shell iframe with html[data-embedded].
 */
(function () {
  try {
    if (window.self === window.top) return;
  } catch (error) { /* cross-origin parent: embedded */ }
  document.documentElement.setAttribute("data-embedded", "");
})();
