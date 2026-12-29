// Shared helpers for all labs. Works in the browser and in Node (for tests).
(function (root) {
  const PREFIXES = [
    [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''],
    [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'],
  ];

  // Format a number with an SI prefix, e.g. fmt(2.5e-9, 's') -> "2.5 ns"
  function fmt(v, unit = '', digits = 3) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    if (v === 0) return '0 ' + unit;
    const a = Math.abs(v);
    for (const [m, p] of PREFIXES) {
      if (a >= m * 0.9995 || m === 1e-12) {
        const n = Number((v / m).toPrecision(digits));
        return n + ' ' + p + unit;
      }
    }
    return String(v);
  }

  // Parse "3.3k", "2.5 MHz", "10n", "1e3", "-4.2 ns" -> number (NaN if invalid)
  const MULT = { G: 1e9, M: 1e6, k: 1e3, K: 1e3, m: 1e-3, u: 1e-6, 'µ': 1e-6, n: 1e-9, p: 1e-12 };
  function parseSI(str) {
    if (typeof str !== 'string') return NaN;
    const m = str.trim().replace(',', '.').match(/^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)\s*([GMkKmuµnp]?)/);
    if (!m) return NaN;
    const base = parseFloat(m[1]);
    const pre = m[2];
    // "5 m" is milli, but "5 MHz" is mega and "5 ms" is milli: the prefix letter decides.
    return pre ? base * MULT[pre] : base;
  }

  // 1-2-5 sequence between lo and hi
  function seq125(lo, hi) {
    const out = [];
    for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)) + 1; e++) {
      for (const d of [1, 2, 5]) {
        const v = Number((d * Math.pow(10, e)).toPrecision(3));
        if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v);
      }
    }
    return out;
  }

  // Error function (Abramowitz and Stegun 7.1.26, max error 1.5e-7)
  function erf(x) {
    const s = x < 0 ? -1 : 1;
    x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }

  // Smooth unit step whose 10-90% rise time is tr
  function smoothStep(t, tr) {
    if (tr <= 0) return t >= 0 ? 1 : 0;
    const sigma = tr / 2.563;
    const x = t / (sigma * Math.SQRT2);
    if (x > 5) return 1;
    if (x < -5) return 0;
    return 0.5 * (1 + erf(x));
  }

  // Gaussian random number (mean 0, sd 1)
  function randn() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function randRange(lo, hi, step) {
    const n = Math.round((hi - lo) / step);
    return lo + step * Math.floor(Math.random() * (n + 1));
  }

  // Check a numeric answer typed by the learner against the true value.
  // Returns {ok, msg}
  function checkNumber(text, truth, relTol, unit) {
    const v = parseSI(text);
    if (!isFinite(v)) return { ok: false, msg: 'Type a number, for example 2.5k or 3.3 or 10n.' };
    const err = Math.abs(v - truth) / Math.max(Math.abs(truth), 1e-30);
    if (err <= relTol) return { ok: true, msg: 'Correct. The true value is ' + fmt(truth, unit) + '.' };
    const dir = v > truth ? 'too high' : 'too low';
    return { ok: false, msg: 'Not quite: your answer is ' + dir + '. Check your settings and measure again.' };
  }

  // Wire up an exercise row: <div class="q" data-key="..."> with input + button + feedback.
  function bindQuestion(el, getTruth, relTol, unit) {
    const input = el.querySelector('input, select');
    const btn = el.querySelector('button.check');
    const fb = el.querySelector('.fb');
    const reveal = el.querySelector('button.reveal');
    btn.addEventListener('click', () => {
      const truth = getTruth();
      let res;
      if (input.tagName === 'SELECT' || typeof truth === 'string') {
        const ok = String(input.value).trim().toLowerCase() === String(truth).toLowerCase();
        res = { ok, msg: ok ? 'Correct.' : 'Not quite. Look again and think about why.' };
      } else {
        res = checkNumber(input.value, truth, relTol, unit);
      }
      fb.textContent = res.msg;
      fb.className = 'fb ' + (res.ok ? 'good' : 'bad');
    });
    if (reveal) reveal.addEventListener('click', () => {
      const truth = getTruth();
      fb.textContent = 'Answer: ' + (typeof truth === 'number' ? fmt(truth, unit) : truth);
      fb.className = 'fb shown';
    });
  }

  // Show the answer plus the worked calculation (HTML) under a question
  function showAnswer(fb, answer, work) {
    fb.innerHTML = '<b>Answer: ' + answer + '</b>' + (work ? '<div class="work"><div class="worklbl">How to work it out</div>' + work + '</div>' : '');
    fb.className = 'fb shown';
  }

  function clearFeedback(container) {
    container.querySelectorAll('.fb').forEach(f => { f.textContent = ''; f.className = 'fb'; });
    container.querySelectorAll('input').forEach(i => { i.value = ''; });
    container.querySelectorAll('select').forEach(i => { i.selectedIndex = 0; });
  }

  // Fill a <select> with values, labelled with SI prefixes
  function fillSelect(sel, values, unit, current) {
    sel.innerHTML = '';
    for (const v of values) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = fmt(v, unit);
      if (Math.abs(v - current) / v < 1e-6) o.selected = true;
      sel.appendChild(o);
    }
  }

  // Keep a plot at its real size on the page, so its writing stays readable on a phone. height(w) gives the height; then(w, h) redraws.
  function fit(cv, height, then) {
    let was = 0;
    new ResizeObserver(() => {
      const w = Math.round(cv.clientWidth); if (!w || w === was) return;
      const r = Math.min(devicePixelRatio || 1, 3), h = Math.round(height(w)); was = w;
      cv.width = w * r; cv.height = h * r; cv.style.height = h + 'px'; cv.getContext('2d').setTransform(r, 0, 0, r, 0, 0); then(w, h);
    }).observe(cv);
  }

  // Call frame(time) again and again, but only while the picture is on screen. gone() is told when it leaves.
  function whileSeen(cv, frame, gone) {
    let seen = false, id = 0;
    const go = (t) => { id = 0; if (!seen) return; frame(t); id = requestAnimationFrame(go); };
    new IntersectionObserver((list) => { seen = list[list.length - 1].isIntersecting; if (seen && !id) id = requestAnimationFrame(go); if (!seen && gone) gone(); }).observe(cv);
  }

  const api = { fit, whileSeen, fmt, parseSI, seq125, erf, smoothStep, randn, pick, randRange, checkNumber, bindQuestion, clearFeedback, fillSelect, showAnswer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Lab = api;
})(typeof window !== 'undefined' ? window : globalThis);
