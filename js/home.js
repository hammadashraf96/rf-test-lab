// The front page: the gold line and its buttons.
(function () {
  const $ = (id) => document.getElementById(id), still = matchMedia("(prefers-reduced-motion: reduce)").matches; document.querySelectorAll("[data-js]").forEach((e) => { e.hidden = false; });
  const line = Line($("line"), { say: (l) => { $("say").textContent = l.join(" "); } }), bump = (a, z, to) => (t, w) => (t > a && t < z ? to : w), SHAPES = { neck: bump(.38, .62, .9), pad: bump(.38, .62, 11), even: (t, w) => w }, ENDS = { open: Infinity, short: 0, load: 50 };
  $("fire").addEventListener("click", () => line.fire()); document.querySelectorAll("[data-shape]").forEach((b) => b.addEventListener("click", () => line.shape(SHAPES[b.dataset.shape])));
  document.querySelectorAll("[data-end]").forEach((b) => b.addEventListener("click", () => { document.querySelectorAll("[data-end]").forEach((o) => o.setAttribute("aria-pressed", o === b)); line.end(ENDS[b.dataset.end]); }));
  line.set((t, w) => (t > .3 && t < .44 ? .9 : t > .6 && t < .72 ? 9 : w)); if (still) line.fire(); else setTimeout(() => { if (!line.busy) line.fire(); }, 700);
})();
