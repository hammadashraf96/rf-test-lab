// One thing at a time. A block with data-tabs gets a row of buttons, one for each child that has a data-name.
// Without this script everything simply shows, one under the other.
(function () {
  let made = 0;
  function tabs(box) {
    const parts = [...box.children].filter((c) => c.dataset.name), row = document.createElement("div"); if (parts.length < 2) return; row.className = "choices"; row.setAttribute("role", "tablist"); row.setAttribute("aria-label", box.dataset.tabs);
    const keys = parts.map((part) => { const own = !!part.id, b = document.createElement("button"); if (!own) part.id = `part-${++made}`; b.type = "button"; b.id = `${part.id}-key`; b.textContent = part.dataset.name; b.setAttribute("role", "tab"); b.setAttribute("aria-controls", part.id); part.setAttribute("role", "tabpanel"); part.setAttribute("aria-labelledby", b.id); b.addEventListener("click", () => { show(part); if (own) history.replaceState(null, "", `#${part.id}`); }); row.append(b); return b; });
    function show(part) { parts.forEach((p, i) => { const on = p === part; p.hidden = !on; keys[i].setAttribute("aria-selected", on); keys[i].tabIndex = on ? 0 : -1; if (on && row.scrollWidth > row.clientWidth) row.scrollTo({ left: keys[i].offsetLeft - 40 }); }); }
    row.addEventListener("keydown", (e) => { const n = keys.length, i = keys.indexOf(document.activeElement), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key]; if (i < 0 || to === undefined) return; e.preventDefault(); const k = keys[(to + n) % n]; k.focus(); k.click(); });
    const asked = () => parts.find((p) => `#${p.id}` === location.hash); addEventListener("hashchange", () => { const p = asked(); if (p) show(p); }); box.prepend(row); box.classList.add("choose"); show(asked() || parts[0]);
  }
  document.querySelectorAll("[data-tabs]").forEach(tabs);
  // The labs write new questions into #questions: show them one by one, name their boxes, and let Enter check the answer.
  const qs = document.getElementById("questions"); if (!qs) return;
  function questions() { const all = [...qs.querySelectorAll(":scope > .q")]; if (!all.length || qs.querySelector(":scope > .choices")) return; all.forEach((q, i) => { q.dataset.name = i + 1; const box = q.querySelector("input, select"), p = q.querySelector("p"), fb = q.querySelector(".fb"); if (box && p) box.setAttribute("aria-label", p.textContent.trim()); if (fb) fb.setAttribute("role", "status"); }); qs.dataset.tabs = "Questions"; tabs(qs); }
  new MutationObserver(questions).observe(qs, { childList: true }); questions(); qs.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("input")) e.target.closest(".q").querySelector(".check")?.click(); });
})();
