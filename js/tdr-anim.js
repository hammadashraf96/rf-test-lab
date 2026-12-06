// Animated TDR diagram: the step travelling down a cable, reflecting at the load,
// and the trace the TDR records at its own port.
(function () {
  const $ = id => document.getElementById(id);
  const cv = $('anim'), ctx = cv.getContext('2d');
  const W = 1000, H = 430;
  (function size() { const r = window.devicePixelRatio || 1; cv.width = W * r; cv.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0); })();

  const LOADS = {
    open: { z: Infinity, name: 'Open (nothing connected)' },
    short: { z: 0, name: 'Short (tied to ground)' },
    match: { z: 50, name: '50 Ω load, or a thru into a 50 Ω port' },
    r100: { z: 100, name: '100 Ω resistor' },
    r25: { z: 25, name: '25 Ω resistor' },
  };
  let load = 'open', t = 0, playing = true, speed = 1, last = null;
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
    ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, (x1 + x2) / 2, y - 10);
  }

  function zigzag(x, y, len) {
    ctx.beginPath(); ctx.moveTo(x, y);
    const n = 6, s = len / (n + 1);
    ctx.lineTo(x + s / 2, y - 9);
    for (let i = 1; i < n; i++) ctx.lineTo(x + s / 2 + i * s, i % 2 ? y + 9 : y - 9);
    ctx.lineTo(x + len - s / 2, y + 9 * (n % 2 ? 1 : -1)); ctx.lineTo(x + len, y); ctx.stroke();
  }

  function draw() {
    const g = gamma();
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.font = '13px system-ui, sans-serif'; ctx.lineWidth = 2; ctx.strokeStyle = '#1f1f1d'; ctx.fillStyle = '#1f1f1d';

    // ---- block diagram (y ~ 40..120) ----
    const yW = 80;
    // instrument outline
    ctx.strokeStyle = '#8a877d'; ctx.setLineDash([5, 4]); ctx.strokeRect(14, 22, 262, 120); ctx.setLineDash([]);
    ctx.fillStyle = '#5f5e5a'; ctx.textAlign = 'left'; ctx.fillText('The TDR instrument', 22, 38);
    // step generator
    ctx.strokeStyle = '#1f1f1d'; ctx.fillStyle = '#f0efec'; ctx.fillRect(28, 56, 92, 50); ctx.strokeRect(28, 56, 92, 50);
    ctx.fillStyle = '#1f1f1d'; ctx.textAlign = 'center'; ctx.fillText('Step', 74, 76); ctx.fillText('generator 1 V', 74, 94);
    ctx.beginPath(); ctx.moveTo(120, yW); ctx.lineTo(140, yW); ctx.stroke();
    zigzag(140, yW, 60); ctx.fillText('50 Ω', 170, yW + 28);
    ctx.beginPath(); ctx.moveTo(200, yW); ctx.lineTo(X0, yW); ctx.stroke();
    // sampler
    ctx.fillStyle = '#e65100'; ctx.beginPath(); ctx.arc(240, yW, 6, 0, 2 * Math.PI); ctx.fill();
    ctx.beginPath(); ctx.strokeStyle = '#e65100'; ctx.moveTo(240, yW + 6); ctx.lineTo(240, 128); ctx.stroke();
    ctx.fillStyle = '#e65100'; ctx.fillText('Sampler: measures', 240, 162); ctx.fillText('the voltage here', 240, 178);
    // cable (coax: two lines)
    ctx.strokeStyle = '#1f1f1d'; ctx.lineWidth = 2;
    ctx.fillStyle = '#eef3fb'; ctx.fillRect(X0, yW - 14, X1 - X0, 28);
    ctx.strokeRect(X0, yW - 14, X1 - X0, 28);
    ctx.beginPath(); ctx.moveTo(X0, yW); ctx.lineTo(X1, yW); ctx.stroke();
    ctx.fillStyle = '#5f5e5a'; ctx.fillText('50 Ω cable or trace: the step takes time T to cross it', (X0 + X1) / 2, yW + 34);
    // load
    ctx.strokeStyle = '#1f1f1d'; ctx.fillStyle = '#f9eeda'; ctx.fillRect(X1 + 10, 50, 140, 60); ctx.strokeRect(X1 + 10, 50, 140, 60);
    ctx.beginPath(); ctx.moveTo(X1, yW); ctx.lineTo(X1 + 10, yW); ctx.stroke();
    ctx.fillStyle = '#1f1f1d'; ctx.font = '600 13px system-ui, sans-serif'; ctx.fillText('Load / fault', X1 + 80, 72);
    ctx.font = '13px system-ui, sans-serif';
    const zl = LOADS[load].z;
    ctx.fillText(zl === Infinity ? 'Z = ∞ (open)' : 'Z = ' + zl + ' Ω', X1 + 80, 90);
    ctx.fillText('Γ = ' + (Math.round(g * 1000) / 1000), X1 + 80, 106);

    // travelling-wave arrows
    if (t > 0 && t < 1) arrow(X0 + 10, 30, X0 + (X1 - X0) * t, '#2b6fd6', 'incident step →');
    if (t >= 1 && t < 2 && Math.abs(g) > 1e-6) arrow(X1 - 10, 30, X1 - (X1 - X0) * (t - 1), '#c2185b', '← reflection (Γ × 0.5 V)');
    if (t >= 1 && t < 2 && Math.abs(g) <= 1e-6) { ctx.fillStyle = '#1d7a3a'; ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('matched: the load absorbs it all, nothing comes back', (X0 + X1) / 2, 30); }

    // ---- voltage along the cable (y 200..290) ----
    const ya = 290, yb = 205; // y for 0 V and 1 V
    const Yv = v => ya - v * (ya - yb);
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = '#5f5e5a'; ctx.textAlign = 'right';
    ctx.strokeStyle = '#e6e3da'; ctx.lineWidth = 1;
    [0, 0.5, 1].forEach(v => { ctx.beginPath(); ctx.moveTo(X0, Yv(v)); ctx.lineTo(X1, Yv(v)); ctx.stroke(); ctx.fillText(v + ' V', X0 - 6, Yv(v) + 4); });
    ctx.textAlign = 'left'; ctx.fillStyle = '#1f1f1d'; ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('Voltage along the cable right now', 14, 228);
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = '#5f5e5a';
    ctx.fillText('(start of cable at left,', 14, 246); ctx.fillText('load at right)', 14, 262);
    ctx.fillStyle = 'rgba(43,111,214,0.18)'; ctx.strokeStyle = '#2b6fd6'; ctx.lineWidth = 2.5;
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
    ctx.strokeStyle = '#e6e3da'; ctx.lineWidth = 1; ctx.fillStyle = '#5f5e5a'; ctx.textAlign = 'right';
    [0, 0.5, 1].forEach(v => { ctx.beginPath(); ctx.moveTo(TX0, Yt(v)); ctx.lineTo(TX1, Yt(v)); ctx.stroke(); ctx.fillText(v + ' V', TX0 - 6, Yt(v) + 4); });
    ctx.textAlign = 'center';
    [[0, '0'], [1, 'T'], [2, '2T (round trip)']].forEach(([s, lab]) => { ctx.beginPath(); ctx.moveTo(Xt(s), tt - 4); ctx.lineTo(Xt(s), tb); ctx.stroke(); ctx.fillText(lab, Xt(s), tb + 15); });
    ctx.textAlign = 'left'; ctx.fillStyle = '#1f1f1d'; ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('What the TDR screen shows', 14, 350);
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = '#5f5e5a';
    ctx.fillText('(voltage at the sampler', 14, 368); ctx.fillText('against time)', 14, 384);
    ctx.strokeStyle = '#e65100'; ctx.lineWidth = 2.5; ctx.beginPath();
    for (let i = 0; i <= 500; i++) { const s = Math.min(t, T_END) * i / 500; const x = Xt(s), y = Yt(vPort(s)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.fillStyle = '#e65100'; ctx.beginPath(); ctx.arc(Xt(Math.min(t, T_END)), Yt(vPort(Math.min(t, T_END))), 4, 0, 2 * Math.PI); ctx.fill();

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
    requestAnimationFrame(tick);
  }

  $('animLoad').innerHTML = Object.entries(LOADS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
  $('animLoad').onchange = e => { load = e.target.value; t = 0; };
  $('animPlay').onclick = () => { playing = !playing; $('animPlay').textContent = playing ? 'Pause' : 'Play'; };
  $('animRestart').onclick = () => { t = 0; };
  $('animSpeed').onchange = e => { speed = +e.target.value; };
  draw();
  requestAnimationFrame(tick);
})();
