// Turns a list, a slider or a number box into a trimmer you can turn. Drag it, or click its left or right half.
// The list or slider underneath stays and does the work, so keyboards and screen readers use that.
(function () {
  const all = [], ART = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#6a40a8" d="M20 14h60a6 6 0 0 1 6 6v60a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z"/><path fill="#f2b632" d="M4 40h10v8H4zM4 54h10v8H4zM86 47h10v8H86z"/><circle cx="50" cy="50" r="32" fill="#a86e10"/><circle cx="50" cy="50" r="29" fill="#f2b632"/><g class="cap"><path fill="#240c45" d="M45.500 72V37h-7.500L50 23l12 14h-7.500v35z"/></g></svg>';
  function knob(el) {
    const list = el.tagName === "SELECT", ends = el.dataset.knob ? el.dataset.knob.split(" ").map((id) => document.getElementById(id)) : null, box = document.createElement("span"); box.className = "dial"; box.innerHTML = ART; const svg = box.firstChild, cap = svg.querySelector(".cap"); el.before(box); let spin = 0;
    const lo = () => (list ? 0 : +el.min), step = () => (list ? 1 : +el.step), last = () => (list ? el.options.length - 1 : (+el.max - +el.min) / +el.step), at = () => (list ? el.selectedIndex : (+el.value - lo()) / step());
    const draw = () => { cap.setAttribute("transform", `rotate(${ends ? spin * 12 : -135 + 270 * at() / Math.max(1, last())} 50 50)`); };
    function turn(by) { if (!by) return; if (ends) { spin += by; for (let i = 0; i < Math.min(40, Math.abs(by)); i++) ends[by > 0 ? 1 : 0].click(); draw(); return; } const to = Math.max(0, Math.min(last(), at() + by)); if (to === at()) return; if (list) { el.selectedIndex = to; el.dispatchEvent(new Event("change", { bubbles: true })); } else { el.value = lo() + to * step(); el.dispatchEvent(new Event("input", { bubbles: true })); } draw(); }
    let hand = null; const notch = () => (list ? 16 : ends ? 5 : 190 / last());
    svg.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); svg.setPointerCapture(e.pointerId); hand = { x: e.clientX, y: e.clientY, rest: 0, moved: false }; if (e.pointerType === "mouse") el.focus({ preventScroll: true }); });
    svg.addEventListener("pointermove", (e) => { if (!hand) return; hand.rest += (e.clientX - hand.x) - (e.clientY - hand.y); hand.x = e.clientX; hand.y = e.clientY; const n = Math.trunc(hand.rest / notch()); if (n) { hand.moved = true; hand.rest -= n * notch(); turn(n); } });
    svg.addEventListener("pointerup", (e) => { if (hand && !hand.moved && Math.abs(hand.rest) < 4) { const r = svg.getBoundingClientRect(); turn((e.clientX > r.left + r.width / 2 ? 1 : -1) * (list || ends ? 1 : Math.max(1, Math.round(last() / 40)))); } hand = null; }); svg.addEventListener("pointercancel", () => { hand = null; }); svg.addEventListener("click", (e) => e.preventDefault());
    el.addEventListener("change", draw); el.addEventListener("input", draw); all.push(draw); draw();
  }
  document.querySelectorAll("[data-knob]").forEach(knob); window.Knob = { sync() { all.forEach((d) => d()); } };
})();
