// Animated TDR diagram: the step travelling down a cable, reflecting at the load,
// and the trace the TDR records at its own port.
(function () {
  const $ = id => document.getElementById(id);
  const cv = $('anim'), ctx = cv.getContext('2d');
  let W = 1000, H = 430, slim = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const F = (n, bold) => (bold ? '600 ' : '') + (n + (slim ? 1.5 : 0.5)) + 'px Sono, Sono Greek, sans-serif';
  const size = () => { const r = Math.min(devicePixelRatio || 1, 3); cv.width = W * r; cv.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0); cv.style.maxWidth = slim ? '460px' : ''; }; size();
  new ResizeObserver(() => { const w = cv.parentElement.clientWidth; if (w && slim !== w < 620) { slim = w < 620; [W, H] = slim ? [400, 500] : [1000, 430]; size(); draw(); } }).observe(cv.parentElement);

  const LOADS = {
    open: { z: Infinity, name: 'Open (nothing connected)' },
    short: { z: 0, name: 'Short (tied to ground)' },
    match: { z: 50, name: '50 Ω load, or a thru into a 50 Ω port' },
    r100: { z: 100, name: '100 Ω resistor' },
    r25: { z: 25, name: '25 Ω resistor' },
  };
  let load = 'open', t = 0, playing = !still, speed = 1, last = null;
  const T_END = 2.6, VINC = 0.5;
  const gamma = () => { const z = LOADS[load].z; return z === Infinity ? 1 : (z - 50) / (z + 50); };

  // cable geometry (x positions on the canvas)
  const X0 = 300, X1 = 840;

  // voltage along the cable, position u in 0..1, time t in units of one-way delay T
  function vLine(u, tt) {
    const g = gamma();
    if (tt < 1) return u < tt ? VINC : 0;
    if (tt < 2) return u < 2 - tt ? VINC : VINC * (1 + g);
    return VINC * (1 + g);
  }
  const vPort = tt => (tt <= 0 ? 0 : tt < 2 ? VINC : VINC * (1 + gamma()));

  function arrow(x1, y, x2, col, label) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
    const d = Math.sign(x2 - x1);
    ctx.beginPath(); ctx.moveTo(x2, y); ctx.lineTo(x2 - 12 * d, y - 7); ctx.lineTo(x2 - 12 * d, y + 7); ctx.fill();
    ctx.font = F(13, 1); ctx.textAlign = 'center'; ctx.fillText(label, (x1 + x2) / 2, y - 10);
  }

  function zigzag(x, y, len) {
    ctx.beginPath(); ctx.moveTo(x, y);
    const n = 6, s = len / (n + 1);
    ctx.lineTo(x + s / 2, y - 9);
    for (let i = 1; i < n; i++) ctx.lineTo(x + s / 2 + i * s, i % 2 ? y + 9 : y - 9);
    ctx.lineTo(x + len - s / 2, y + 9 * (n % 2 ? 1 : -1)); ctx.lineTo(x + len, y); ctx.stroke();
  }

  // For a phone: the same three pictures, one under the other, and narrow.
  function drawSlim(g) {
    const text = (t, x, y, c = '#f8f4ff', a = 'left', n = 13, b = 0) => { ctx.font = F(n, b); ctx.fillStyle = c; ctx.textAlign = a; ctx.fillText(t, x, y); }, a = 104, b = 296, y = 92, zl = LOADS[load].z;
    ctx.fillStyle = '#1a0833'; ctx.fillRect(0, 0, W, H); ctx.lineWidth = 2; ctx.strokeStyle = '#f8f4ff';
    for (const [x, w] of [[8, 88], [304, 88]]) { ctx.fillStyle = '#47217b'; ctx.fillRect(x, 58, w, 68); ctx.strokeRect(x, 58, w, 68); }
    ctx.fillStyle = '#2b1150'; ctx.fillRect(a, y - 13, b - a, 26); ctx.strokeRect(a, y - 13, b - a, 26); ctx.beginPath(); ctx.moveTo(96, y); ctx.lineTo(304, y); ctx.stroke();
    text('TDR', 52, 80, undefined, 'center', 13, 1); text('1 V step,', 52, 99, undefined, 'center', 12); text('50 Ω source', 52, 116, undefined, 'center', 12);
    text('Load', 348, 80, undefined, 'center', 13, 1); text(zl === Infinity ? 'open' : zl === 0 ? 'short' : zl + ' Ω', 348, 99, undefined, 'center', 12); text('Γ = ' + Math.round(g * 1000) / 1000, 348, 116, undefined, 'center', 12); text('50 Ω cable', 200, 126, '#d3c4ea', 'center', 12);
    ctx.fillStyle = '#6fe3f5'; ctx.beginPath(); ctx.arc(100, y, 5, 0, 7); ctx.fill(); text('Sampler', 104, 148, '#6fe3f5', 'center', 12);
    if (t > 0 && t < 1) arrow(a, 40, a + (b - a) * t, '#ffc94a', t > 0.5 ? 'step' : ''); if (t >= 1 && t < 2) { if (Math.abs(g) > 1e-6) arrow(b, 40, b - (b - a) * (t - 1), '#ff7ab8', t > 1.5 ? 'reflection' : ''); else text('matched: nothing comes back', 200, 40, '#8ff0b4', 'center', 13, 1); }
    const plot = (top, title, line, x0, x1, marks) => { const Y = v => top + 104 - v * 84; text(title, 12, top, undefined, 'left', 13, 1); ctx.strokeStyle = '#43246d'; ctx.lineWidth = 1; for (const v of [0, 0.5, 1]) { ctx.beginPath(); ctx.moveTo(x0, Y(v)); ctx.lineTo(x1, Y(v)); ctx.stroke(); text(v + ' V', x0 - 6, Y(v) + 5, '#d3c4ea', 'right', 12); } for (const [x, l] of marks) { ctx.beginPath(); ctx.moveTo(x, Y(1)); ctx.lineTo(x, Y(0)); ctx.stroke(); text(l, x, Y(0) + 18, '#d3c4ea', 'center', 12); } line(Y); };
    plot(186, 'Voltage along the cable now', Y => { ctx.beginPath(); for (let i = 0; i <= 300; i++) ctx.lineTo(a + i / 300 * (b - a), Y(vLine(i / 300, t))); ctx.strokeStyle = '#ffc94a'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.lineTo(b, Y(0)); ctx.lineTo(a, Y(0)); ctx.fillStyle = 'rgba(255,201,74,0.22)'; ctx.fill(); }, a, b, [[a, 'start'], [b, 'load']]);
    const X = s => 58 + s / T_END * 328, now = Math.min(t, T_END); plot(360, 'What the TDR screen shows', Y => { ctx.beginPath(); for (let i = 0; i <= 400; i++) ctx.lineTo(X(now * i / 400), Y(vPort(now * i / 400))); ctx.strokeStyle = '#6fe3f5'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = '#6fe3f5'; ctx.beginPath(); ctx.arc(X(now), Y(vPort(now)), 4.5, 0, 7); ctx.fill(); }, 58, 386, [[X(0), '0'], [X(1), 'T'], [X(2), '2T']]);
  }

  function draw() {
    const g = gamma();
    if (slim) { drawSlim(g); words(g); return; }
    ctx.fillStyle = '#1a0833'; ctx.fillRect(0, 0, W, H);
    ctx.font = F(13); ctx.lineWidth = 2; ctx.strokeStyle = '#f8f4ff'; ctx.fillStyle = '#f8f4ff';

    // ---- block diagram (y ~ 40..120) ----
    const yW = 80;
    // instrument outline
    ctx.strokeStyle = '#a58cc9'; ctx.setLineDash([5, 4]); ctx.strokeRect(14, 22, 262, 120); ctx.setLineDash([]);
    ctx.fillStyle = '#d3c4ea'; ctx.textAlign = 'left'; ctx.fillText('The TDR instrument', 22, 38);
    // step generator
    ctx.strokeStyle = '#f8f4ff'; ctx.fillStyle = '#47217b'; ctx.fillRect(28, 56, 92, 50); ctx.strokeRect(28, 56, 92, 50);
    ctx.fillStyle = '#f8f4ff'; ctx.textAlign = 'center'; ctx.fillText('1 V step', 74, 77); ctx.fillText('source', 74, 95);
    ctx.beginPath(); ctx.moveTo(120, yW); ctx.lineTo(140, yW); ctx.stroke();
    zigzag(140, yW, 60); ctx.fillText('50 Ω', 170, yW + 28);
    ctx.beginPath(); ctx.moveTo(200, yW); ctx.lineTo(X0, yW); ctx.stroke();
    // sampler
    ctx.fillStyle = '#6fe3f5'; ctx.beginPath(); ctx.arc(240, yW, 6, 0, 2 * Math.PI); ctx.fill();
    ctx.beginPath(); ctx.strokeStyle = '#6fe3f5'; ctx.moveTo(240, yW + 6); ctx.lineTo(240, 128); ctx.stroke();
    ctx.fillStyle = '#6fe3f5'; ctx.fillText('Sampler: measures', 240, 162); ctx.fillText('the voltage here', 240, 178);
    // cable (coax: two lines)
    ctx.strokeStyle = '#f8f4ff'; ctx.lineWidth = 2;
    ctx.fillStyle = '#2b1150'; ctx.fillRect(X0, yW - 14, X1 - X0, 28);
    ctx.strokeRect(X0, yW - 14, X1 - X0, 28);
    ctx.beginPath(); ctx.moveTo(X0, yW); ctx.lineTo(X1, yW); ctx.stroke();
    ctx.fillStyle = '#d3c4ea'; ctx.fillText('50 Ω cable or trace: the step takes time T to cross it', (X0 + X1) / 2, yW + 34);
    // load
    ctx.strokeStyle = '#f8f4ff'; ctx.fillStyle = '#47217b'; ctx.fillRect(X1 + 10, 48, 140, 68); ctx.strokeRect(X1 + 10, 48, 140, 68);
    ctx.beginPath(); ctx.moveTo(X1, yW); ctx.lineTo(X1 + 10, yW); ctx.stroke();
    ctx.fillStyle = '#f8f4ff'; ctx.font = F(13, 1); ctx.fillText('Load / fault', X1 + 80, 72);
    ctx.font = F(13);
    const zl = LOADS[load].z;
    ctx.fillText(zl === Infinity ? 'Z = ∞ (open)' : 'Z = ' + zl + ' Ω', X1 + 80, 90);
    ctx.fillText('Γ = ' + (Math.round(g * 1000) / 1000), X1 + 80, 106);

    // travelling-wave arrows
    if (t > 0 && t < 1) arrow(X0 + 10, 30, X0 + (X1 - X0) * t, '#ffc94a', 'incident step →');
    if (t >= 1 && t < 2 && Math.abs(g) > 1e-6) arrow(X1 - 10, 30, X1 - (X1 - X0) * (t - 1), '#ff7ab8', '← reflection (Γ × 0.5 V)');
    if (t >= 1 && t < 2 && Math.abs(g) <= 1e-6) { ctx.fillStyle = '#8ff0b4'; ctx.font = F(13, 1); ctx.textAlign = 'center'; ctx.fillText('matched: the load absorbs it all, nothing comes back', (X0 + X1) / 2, 30); }

    // ---- voltage along the cable (y 200..290) ----
    const ya = 290, yb = 205; // y for 0 V and 1 V
    const Yv = v => ya - v * (ya - yb);
    ctx.font = F(12); ctx.fillStyle = '#d3c4ea'; ctx.textAlign = 'right';
    ctx.strokeStyle = '#43246d'; ctx.lineWidth = 1;
    [0, 0.5, 1].forEach(v => { ctx.beginPath(); ctx.moveTo(X0, Yv(v)); ctx.lineTo(X1, Yv(v)); ctx.stroke(); ctx.fillText(v + ' V', X0 - 6, Yv(v) + 4); });
    ctx.textAlign = 'left'; ctx.fillStyle = '#f8f4ff'; ctx.font = F(13, 1);
    ctx.fillText('Voltage along the cable right now', 14, 228);
    ctx.font = F(12); ctx.fillStyle = '#d3c4ea';
    ctx.fillText('(start of cable at left,', 14, 246); ctx.fillText('load at right)', 14, 262);
    ctx.fillStyle = 'rgba(255,201,74,0.22)'; ctx.strokeStyle = '#ffc94a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(X0, ya);
    for (let i = 0; i <= 400; i++) { const u = i / 400; ctx.lineTo(X0 + u * (X1 - X0), Yv(vLine(u, t))); }
    ctx.lineTo(X1, ya); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    for (let i = 0; i <= 400; i++) { const u = i / 400, x = X0 + u * (X1 - X0), y = Yv(vLine(u, t)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();

    // ---- trace recorded at the TDR (y 320..410) ----
    const tb = 410, tt = 325, TX0 = X0, TX1 = X1 + 150;
    const Yt = v => tb - v * (tb - tt);
    const Xt = s => TX0 + s / T_END * (TX1 - TX0);
    ctx.strokeStyle = '#43246d'; ctx.lineWidth = 1; ctx.fillStyle = '#d3c4ea'; ctx.textAlign = 'right';
    [0, 0.5, 1].forEach(v => { ctx.beginPath(); ctx.moveTo(TX0, Yt(v)); ctx.lineTo(TX1, Yt(v)); ctx.stroke(); ctx.fillText(v + ' V', TX0 - 6, Yt(v) + 4); });
    ctx.textAlign = 'center';
    [[0, '0'], [1, 'T'], [2, '2T (round trip)']].forEach(([s, lab]) => { ctx.beginPath(); ctx.moveTo(Xt(s), tt - 4); ctx.lineTo(Xt(s), tb); ctx.stroke(); ctx.fillText(lab, Xt(s), tb + 15); });
    ctx.textAlign = 'left'; ctx.fillStyle = '#f8f4ff'; ctx.font = F(13, 1);
    ctx.fillText('What the TDR screen shows', 14, 350);
    ctx.font = F(12); ctx.fillStyle = '#d3c4ea';
    ctx.fillText('(voltage at the sampler', 14, 368); ctx.fillText('against time)', 14, 384);
    ctx.strokeStyle = '#6fe3f5'; ctx.lineWidth = 2.5; ctx.beginPath();
    for (let i = 0; i <= 500; i++) { const s = Math.min(t, T_END) * i / 500; const x = Xt(s), y = Yt(vPort(s)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.fillStyle = '#6fe3f5'; ctx.beginPath(); ctx.arc(Xt(Math.min(t, T_END)), Yt(vPort(Math.min(t, T_END))), 4, 0, 2 * Math.PI); ctx.fill();

    words(g);
  }

  function words(g) {
    $('animT').textContent = `t = ${Math.min(t, T_END).toFixed(2)} T`;
    $('animMsg').textContent =
      t < 1 ? 'The step travels down the cable. The TDR sees 0.5 V: the 50 Ω source and the 50 Ω cable split the 1 V in half.'
        : t < 2 ? (Math.abs(g) < 1e-6 ? 'The 50 Ω load matches the cable, so nothing reflects. The TDR still sees 0.5 V.' : `The step hit the load at time T and a reflection of ${(g * 0.5).toFixed(3)} V is travelling back. The TDR has not seen it yet.`)
          : `At 2T the reflection reaches the TDR, which now reads 0.5 × (1 + Γ) = ${(VINC * (1 + g)).toFixed(3)} V. The delay tells you the distance (d = v × 2T ÷ 2), and the new level tells you the load.`;
  }

  function tick(ts) {
    if (last === null) last = ts;
    const dt = (ts - last) / 1000; last = ts;
    if (playing) { t += dt * 0.45 * speed; if (t > T_END + 1.2) t = 0; }
    draw();
  }

  $('animLoad').innerHTML = Object.entries(LOADS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
  $('animLoad').onchange = e => { load = e.target.value; t = 0; };
  $('animPlay').onclick = () => { playing = !playing; $('animPlay').textContent = playing ? 'Pause' : 'Play'; };
  $('animRestart').onclick = () => { t = 0; };
  $('animSpeed').onchange = e => { speed = +e.target.value; };
  if (!playing) $('animPlay').textContent = 'Play';
  draw();
  Lab.whileSeen(cv, tick, () => { last = null; });
})();
