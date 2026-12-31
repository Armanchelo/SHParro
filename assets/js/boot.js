/*
 * Runs synchronously in <head> before the first paint, in the shell and in every tool:
 * registers the offline copy and marks pages loaded inside the shell iframe with html[data-embedded].
 */
(function () {
  // Copy for opening without connection (sw.js). Only exists over HTTPS or on localhost.
  navigator.serviceWorker?.register(new URL("../../sw.js", document.currentScript.src)).catch(error => console.warn(error));
  try {
    if (window.self === window.top) return;
  } catch (error) { /* cross-origin parent: embedded */ }
  document.documentElement.setAttribute("data-embedded", "");
})();
