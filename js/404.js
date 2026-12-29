// The page for a wrong address: a pulse on a line with nothing at its end.
(function () {
  document.querySelectorAll("[data-js]").forEach((e) => { e.hidden = false; }); const line = Line(document.getElementById("line")); document.getElementById("fire").addEventListener("click", () => line.fire()); line.set((t, w) => w); setTimeout(() => { if (!line.busy) line.fire(); }, 500);
})();
