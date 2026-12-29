// Writes formulas as text: {a}/{b} is a over b, √{x} a root, x_0 or x_{in} low, x^2 high.
(function (root) {
  const safe = (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c] || c);
  function formula(s) {
    let i = 0, out = ""; const group = () => { const from = ++i; for (let deep = 1; i < s.length && deep; i++) deep += s[i] === "{" ? 1 : s[i] === "}" ? -1 : 0; return s.slice(from, i - 1); };
    while (i < s.length) { const c = s[i];
      if (c === "{") { const a = group(); if (s[i] === "/" && s[i + 1] === "{") { i++; out += `<span class="over"><span>${formula(a)}</span><span class="hide"> over </span><span>${formula(group())}</span></span>`; } else out += formula(a); }
      else if (c === "√" && s[i + 1] === "{") { i++; out += `<span class="hide">the square root of </span><span class="root">${formula(group())}</span>`; }
      else if (c === "_" || c === "^") { i++; const t = c === "_" ? "sub" : "sup", a = s[i] === "{" ? group() : s[i++]; out += `<${t}>${formula(a)}</${t}>`; }
      else { out += safe(c); i++; } }
    return out;
  }
  if (typeof module !== "undefined" && module.exports) { module.exports = formula; return; }
  root.formula = (s) => `<span class="fx">${formula(s)}</span>`; document.querySelectorAll(".fx").forEach((e) => { e.innerHTML = formula(e.textContent); });
})(typeof window !== "undefined" ? window : globalThis);
