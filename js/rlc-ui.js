// The RLC circuit: its plots, the DC and AC view, and the exercises.
(function () {
  const { fmt, pick } = Lab;
  const $ = id => document.getElementById(id);
  const st = { R: 10, L: 100e-9, C: 100e-12 }; window.rlcState = st;
  const box = {}, plot = (id, tall) => { box[id] = [900, tall]; Lab.fit($(id), w => Math.max(270, w * tall / 900), (w, h) => { box[id] = [w, h]; draw(); }); return $(id).getContext('2d'); };
  const fx = plot('freq', 360), sx = plot('step', 360);
  const ML = 66, MR = 30, MT = 16, MB = 36;
  let W, H;

  function sync() {
    $('r').value = Math.log10(st.R); $('l').value = Math.log10(st.L); $('c').value = Math.log10(st.C);
    $('rv').textContent = fmt(st.R, 'Ω'); $('lv').textContent = fmt(st.L, 'H'); $('cv').textContent = fmt(st.C, 'F');
    draw();
  }
  ['r', 'l', 'c'].forEach(k => $(k).oninput = e => { st[k.toUpperCase()] = Math.pow(10, +e.target.value); sync(); });
  $('probe').onclick = () => { st.R = 2; st.L = 15e-9; st.C = 10e-12; sync(); };

  function axes(x, xa, xb, ya, yb, xlab, ylab, logx) {
    x.fillStyle = '#1a0833'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#43246d'; x.fillStyle = '#d3c4ea'; x.font = '13px Sono, Sono Greek, sans-serif';
    for (let i = 0; i <= 8; i++) {
      const v = ya + (yb - ya) * i / 8, y = MT + (1 - i / 8) * (H - MT - MB);
      x.beginPath(); x.moveTo(ML, y); x.lineTo(W - MR, y); x.stroke();
      x.textAlign = 'right'; x.fillText(ylab(v), ML - 6, y + 4);
    }
    const nx = W < 460 ? 4 : W < 760 ? 5 : 10;
    for (let i = 0; i <= nx; i++) {
      const v = logx ? Math.pow(10, Math.log10(xa) + (Math.log10(xb) - Math.log10(xa)) * i / nx) : xa + (xb - xa) * i / nx;
      const px = ML + i / nx * (W - ML - MR);
      x.beginPath(); x.moveTo(px, MT); x.lineTo(px, H - MB); x.stroke();
      x.textAlign = 'center'; x.fillText(xlab(v), px, H - MB + 16);
    }
  }

  function draw() {
    const { R, L, C } = st;
    const w0 = 1 / Math.sqrt(L * C), f0 = w0 / (2 * Math.PI), z = R / 2 * Math.sqrt(C / L), Q = Math.sqrt(L / C) / R;
    $('out').textContent = `f₀ = ${fmt(f0, 'Hz')}\nζ (damping ratio) = ${z.toPrecision(3)}   Q = ${Q.toPrecision(3)}\nCritical damping at R = ${fmt(2 * Math.sqrt(L / C), 'Ω')}\nWater twin: R = valve, L = water wheel, C = membrane\n${z < 1 ? 'Underdamped: it rings' : z === 1 ? 'Critically damped' : 'Overdamped: no ringing'}`;
    // frequency response
    [W, H] = box.freq;
    const fa = f0 / 100, fb = f0 * 100;
    const pts = [];
    let mx = -Infinity;
    for (let i = 0; i <= 600; i++) {
      const f = Math.pow(10, Math.log10(fa) + (Math.log10(fb) - Math.log10(fa)) * i / 600), w = 2 * Math.PI * f;
      const zm = Math.hypot(R, w * L - 1 / (w * C));
      const db = 20 * Math.log10(1 / zm);
      pts.push(db); if (db > mx) mx = db;
    }
    const yb = Math.ceil(mx / 10) * 10 + 10, ya = yb - 80;
    axes(fx, fa, fb, ya, yb, v => fmt(v, 'Hz', 2), v => v.toFixed(0) + ' dB', true);
    fx.strokeStyle = '#ffc94a'; fx.lineWidth = 2; fx.beginPath();
    pts.forEach((p, i) => { const x = ML + i / 600 * (W - ML - MR), y = MT + (1 - (Math.max(ya, p) - ya) / (yb - ya)) * (H - MT - MB); i ? fx.lineTo(x, y) : fx.moveTo(x, y); });
    fx.stroke();
    // step response of the capacitor voltage
    [W, H] = box.step;
    const tEnd = Math.min(60, 12 / Math.max(z, 0.05)) / w0;
    const ys = [];
    for (let i = 0; i <= 800; i++) {
      const t = tEnd * i / 800;
      let v;
      if (Math.abs(z - 1) < 1e-3) v = 1 - (1 + w0 * t) * Math.exp(-w0 * t);
      else if (z < 1) { const wd = w0 * Math.sqrt(1 - z * z); v = 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + z / Math.sqrt(1 - z * z) * Math.sin(wd * t)); }
      else { const s = Math.sqrt(z * z - 1), p1 = -w0 * (z - s), p2 = -w0 * (z + s); v = 1 - (p2 * Math.exp(p1 * t) - p1 * Math.exp(p2 * t)) / (p2 - p1); }
      ys.push(v);
    }
    axes(sx, 0, tEnd, 0, 2, v => fmt(v, 's', 2), v => v.toFixed(2) + ' V', false);
    sx.strokeStyle = '#ff7ab8'; sx.lineWidth = 2; sx.beginPath();
    ys.forEach((v, i) => { const x = ML + i / 800 * (W - ML - MR), y = MT + (1 - Math.max(0, Math.min(2, v)) / 2) * (H - MT - MB); i ? sx.lineTo(x, y) : sx.moveTo(x, y); });
    sx.stroke();
    drawAC();
  }

  // ---------- DC vs AC ----------
  const ac = { mode: 'ac', k: -0.5 };   // k = log10(f / f0)
  const zx = plot('zplot', 340), wx = plot('wave', 340);
  $('srcMode').onchange = e => { ac.mode = e.target.value; drawAC(); };
  $('fk').oninput = e => { ac.k = +e.target.value; drawAC(); };
  $('fRes').onclick = () => { ac.k = 0; $('fk').value = 0; ac.mode = 'ac'; $('srcMode').value = 'ac'; drawAC(); };
  const ohm = v => !isFinite(v) ? '∞ Ω' : fmt(v, 'Ω', 3);

  function drawAC() {
    const { R, L, C } = st, dc = ac.mode === 'dc';
    const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C)), f = f0 * Math.pow(10, ac.k), w = 2 * Math.PI * f;
    const XL = dc ? 0 : w * L, XC = dc ? Infinity : 1 / (w * C);
    const X = XL - XC, Zm = dc ? Infinity : Math.hypot(R, X);
    const I = dc ? 0 : 1 / Zm;                       // amplitude, 1 V source
    const ph = dc ? 0 : -Math.atan2(X, R);           // current phase vs source
     $('fk').disabled = dc;
    $('fVal').textContent = dc ? 'f = 0 Hz' : `f = ${fmt(f, 'Hz', 3)} (${f > f0 * 1.02 ? 'above' : f < f0 / 1.02 ? 'below' : 'at'} resonance, f₀ = ${fmt(f0, 'Hz', 3)})`;

    // schematic labels
    $('srcAC').style.display = dc ? 'none' : ''; $('srcDC').style.display = dc ? '' : 'none';
    $('srcLbl').textContent = dc ? '1 V DC' : '1 V AC';
    $('zR').textContent = ohm(R);
    $('zL').innerHTML = dc ? '0 Ω: just a wire' : 'X<tspan font-size="12" dy="3">L</tspan><tspan dy="-3"> = ' + ohm(XL) + '</tspan>';
    $('zC').innerHTML = dc ? '∞: an open gap' : 'X<tspan font-size="12" dy="3">C</tspan><tspan dy="-3"> = ' + ohm(XC) + '</tspan>';
    $('iLbl').textContent = dc ? 'current = 0 once settled (the gap blocks it)' : `current = ${fmt(I, 'A', 3)} peak`;
    $('iArrow').style.opacity = dc ? 0.2 : 1;

    const vR = I * R, vL = I * XL, vC = dc ? 1 : I * XC;
    $('acTable').innerHTML = `<tr><th>Part</th><th>Opposition</th><th>Voltage across it (peak)</th><th>Acts like</th></tr>
      <tr><td><b>R</b></td><td>${ohm(R)}</td><td>${fmt(vR, 'V', 3)}</td><td>a resistor, the same at any frequency</td></tr>
      <tr><td><b>L</b></td><td>${dc ? '0 Ω' : ohm(XL)}</td><td>${fmt(vL, 'V', 3)}</td><td>${dc ? 'a plain wire' : XL > 10 * R && XL > XC ? 'a block (high frequency)' : 'a small opposition'}</td></tr>
      <tr><td><b>C</b></td><td>${dc ? '∞' : ohm(XC)}</td><td>${fmt(vC, 'V', 3)}</td><td>${dc ? 'an open gap: it charges to 1 V and holds' : XC > 10 * R && XC > XL ? 'a block (low frequency)' : 'a small opposition'}</td></tr>
      <tr><td><b>Total</b></td><td>${dc ? '∞' : ohm(Zm)}</td><td>source 1 V</td><td>${dc ? 'no current flows' : Math.abs(ac.k) < 0.02 ? 'L and C cancel: only R is left, the current is largest' : XL > XC ? 'mostly inductive (current lags)' : 'mostly capacitive (current leads)'}</td></tr>`;

    // impedance plot, log-log
    let [W2, H2] = box.zplot;
    const ml = 70, mr = 30, mb = 40, slim = w => w < 700, mt = slim(W2) ? 50 : 34, key = (i, w, wide) => (slim(w) ? [i % 2 * (w - ml - mr) / 2, 16 + (i >> 1) * 18] : [i * wide, 20]);
    const fa = f0 / 100, fb = f0 * 100;
    const curves = [['R', () => R, '#ffc94a'], ['L', x => 2 * Math.PI * x * L, '#ff7ab8'], ['C', x => 1 / (2 * Math.PI * x * C), '#8ff0b4'], ['Total', x => Math.hypot(R, 2 * Math.PI * x * L - 1 / (2 * Math.PI * x * C)), '#f8f4ff']];
    let lo = Infinity, hi = -Infinity;
    for (const [, fn] of curves) for (const x of [fa, f0, fb]) { const v = fn(x); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const ya = Math.floor(Math.log10(lo)), yb = Math.ceil(Math.log10(hi));
    const X2 = x => ml + (Math.log10(x) - Math.log10(fa)) / 4 * (W2 - ml - mr);
    const Y2 = v => mt + (1 - (Math.log10(v) - ya) / (yb - ya)) * (H2 - mt - mb);
    zx.fillStyle = '#1a0833'; zx.fillRect(0, 0, W2, H2);
    zx.font = '13px Sono, Sono Greek, sans-serif'; zx.strokeStyle = '#43246d'; zx.fillStyle = '#d3c4ea';
    for (let e = ya; e <= yb; e++) { zx.beginPath(); zx.moveTo(ml, Y2(10 ** e)); zx.lineTo(W2 - mr, Y2(10 ** e)); zx.stroke(); zx.textAlign = 'right'; zx.fillText(fmt(10 ** e, 'Ω', 2), ml - 6, Y2(10 ** e) + 4); }
    for (let i = 0; i <= 4; i++) { const x = fa * 10 ** i; zx.beginPath(); zx.moveTo(X2(x), mt); zx.lineTo(X2(x), H2 - mb); zx.stroke(); zx.textAlign = 'center'; zx.fillText(fmt(x, 'Hz', 2), X2(x), H2 - mb + 16); }
    zx.fillText(slim(W2) ? 'Frequency (log scale)' : 'Frequency (log scale). DC, 0 Hz, is far off the left edge.', (ml + W2 - mr) / 2, H2 - 6);
    curves.forEach(([name, fn, col], ci) => {
      zx.strokeStyle = col; zx.lineWidth = name === 'Total' ? 2.5 : 1.8; zx.setLineDash(name === 'Total' ? [6, 4] : []); zx.beginPath();
      for (let i = 0; i <= 300; i++) { const x = fa * 10 ** (4 * i / 300); const y = Y2(Math.min(10 ** yb, Math.max(10 ** ya, fn(x)))); i ? zx.lineTo(X2(x), y) : zx.moveTo(X2(x), y); }
      zx.stroke(); zx.setLineDash([]);
      zx.fillStyle = col; zx.textAlign = 'left'; zx.fillText(name === 'Total' ? 'Total |Z| (series)' : name === 'R' ? 'R' : name === 'L' ? 'L: X = 2πfL' : 'C: X = 1/(2πfC)', ml + key(ci, W2, 190)[0], key(ci, W2, 190)[1]);
    });
    if (dc) { zx.fillStyle = '#ff9f8f'; zx.textAlign = 'left'; zx.fillText(slim(W2) ? '← DC is far to the left' : '← DC is here, far to the left: L → 0 Ω, C → ∞', ml + 6, H2 - mb - 10); }
    else { zx.strokeStyle = '#6fe3f5'; zx.lineWidth = 1.5; zx.beginPath(); zx.moveTo(X2(f), mt); zx.lineTo(X2(f), H2 - mb); zx.stroke(); zx.fillStyle = '#6fe3f5'; zx.textAlign = X2(f) > W2 * .7 ? 'right' : 'left'; zx.fillText('your frequency', X2(f) + (X2(f) > W2 * .7 ? -5 : 5), H2 - mb - 8); }

    // waveforms
    [W2, H2] = box.wave; const mlw = 70;
    const vmax = Math.max(1, vR, vL, vC) * 1.15;
    const Xw = t => mlw + t * (W2 - mlw - mr), Yw = v => mt + (1 - (v + vmax) / (2 * vmax)) * (H2 - mt - mb);
    wx.fillStyle = '#1a0833'; wx.fillRect(0, 0, W2, H2);
    wx.font = '13px Sono, Sono Greek, sans-serif'; wx.strokeStyle = '#43246d'; wx.fillStyle = '#d3c4ea';
    for (let i = -4; i <= 4; i++) { const v = vmax * i / 4; wx.beginPath(); wx.moveTo(mlw, Yw(v)); wx.lineTo(W2 - mr, Yw(v)); wx.stroke(); wx.textAlign = 'right'; wx.fillText(v.toFixed(2) + ' V', mlw - 6, Yw(v) + 4); }
    wx.textAlign = 'center'; wx.fillText(slim(W2) ? 'Time' : dc ? 'Time, long after switching on (nothing changes any more)' : 'Time: two full cycles of the source', (mlw + W2 - mr) / 2, H2 - 8);
    const sigs = dc
      ? [['Source', () => 1, '#c9b9e2'], ['V across R', () => 0, '#ffc94a'], ['V across L', () => 0, '#ff7ab8'], ['V across C', () => 1, '#8ff0b4']]
      : [['Source', t => Math.cos(t), '#c9b9e2'], ['V across R', t => vR * Math.cos(t + ph), '#ffc94a'], ['V across L', t => vL * Math.cos(t + ph + Math.PI / 2), '#ff7ab8'], ['V across C', t => vC * Math.cos(t + ph - Math.PI / 2), '#8ff0b4']];
    sigs.forEach(([name, fn, col], si) => {
      wx.strokeStyle = col; wx.lineWidth = name === 'Source' ? 3 : 2; wx.setLineDash(name === 'Source' ? [7, 5] : []); wx.beginPath();
      for (let i = 0; i <= 400; i++) { const u = i / 400, y = Yw(fn(u * 4 * Math.PI) + (dc ? (si - 1.5) * vmax * 0.01 : 0)); i ? wx.lineTo(Xw(u), y) : wx.moveTo(Xw(u), y); }
      wx.stroke(); wx.setLineDash([]);
      wx.fillStyle = col; wx.textAlign = 'left'; wx.fillText(name, mlw + key(si, W2, 160)[0], key(si, W2, 160)[1]);
    });
    $('acNote').innerHTML = dc
      ? 'With a steady DC source, current flows only briefly while the capacitor charges (that is the step response above). Once settled, no current flows, so R and L have no voltage across them and the capacitor holds the full 1 V. <b>Water twin:</b> a steady pump pushes water against the membrane. Water flows until the membrane is stretched, then the flow stops and the membrane holds the pressure.'
      : `The voltages across L and C always point opposite ways (half a cycle apart), so they partly cancel. ${Math.abs(ac.k) < 0.05 ? `At resonance they cancel completely, and each can be much bigger than the source: here ${fmt(vL, 'V', 3)}, about Q times the source.` : 'Move to resonance to see them cancel completely.'} The voltage across R is in step with the current.`;
  }

  // exercises
  let ex;
  function newEx() {
    ex = { L: pick([10e-9, 22e-9, 47e-9, 100e-9]), C: pick([1e-12, 4.7e-12, 10e-12, 47e-12]) };
  }
  newEx();
  function f0Work(L, C) {
    const lc = L * C, sq = Math.sqrt(lc), den = 2 * Math.PI * sq;
    return `Resonance is where the inductor's and capacitor's oppositions are equal and cancel: 2πfL = 1 ÷ (2πfC), which gives f₀ = 1 ÷ (2π√(LC)).<br>L × C = ${fmt(L, 'H', 3)} × ${fmt(C, 'F', 3)} = ${lc.toExponential(3)} s²<br>√(L × C) = ${fmt(sq, 's', 4)}<br>2π × ${fmt(sq, 's', 4)} = ${fmt(den, 's', 4)}<br>f₀ = 1 ÷ ${fmt(den, 's', 4)} = <b>${fmt(1 / den, 'Hz', 3)}</b>.`;
  }
  const QS = [
    { p: () => `L = ${fmt(ex.L, 'H')} and C = ${fmt(ex.C, 'F')}. What is the resonant frequency?`, unit: 'Hz', tol: 0.03, truth: () => 1 / (2 * Math.PI * Math.sqrt(ex.L * ex.C)), how: () => f0Work(ex.L, ex.C) },
    { p: () => `For the same L and C, what resistance gives critical damping (no overshoot, fastest rise)?`, unit: 'Ω', tol: 0.04, truth: () => 2 * Math.sqrt(ex.L / ex.C), how: () => { const r = ex.L / ex.C; return `Critical damping means damping ratio ζ = 1. For a series RLC, ζ = (R ÷ 2) × √(C ÷ L), so R = 2 × √(L ÷ C).<br>L ÷ C = ${fmt(ex.L, 'H', 3)} ÷ ${fmt(ex.C, 'F', 3)} = ${Number(r.toPrecision(4))} Ω²<br>√(${Number(r.toPrecision(4))}) = ${fmt(Math.sqrt(r), 'Ω', 3)}<br>R = 2 × ${fmt(Math.sqrt(r), 'Ω', 3)} = <b>${fmt(2 * Math.sqrt(r), 'Ω', 3)}</b>.<br>Water twin: the valve opening that stops the sloshing fastest without overshooting. A more open valve (less R) rings; a more closed valve (more R) is slow.`; } },
    { p: () => `A scope probe's long ground lead is about 15 nH, and the probe tip is about 10 pF. At what frequency will it ring?`, unit: 'Hz', tol: 0.04, truth: () => 1 / (2 * Math.PI * Math.sqrt(15e-9 * 10e-12)), how: () => f0Work(15e-9, 10e-12) + '<br>That is why a long ground lead adds ringing at a few hundred MHz on fast edges.' },
  ];
  function renderQs() {
    const qd = $('questions'); qd.innerHTML = '';
    QS.forEach((q, i) => {
      const d = document.createElement('div'); d.className = 'q';
      d.innerHTML = `<p>${i + 1}. ${q.p()}</p><div class="row"><input type="text" placeholder="value in ${q.unit}"><button class="check">Check</button><button class="reveal">Show answer</button></div><div class="fb"></div>`;
      const inp = d.querySelector('input'), fb = d.querySelector('.fb');
      d.querySelector('.check').onclick = () => { const r = Lab.checkNumber(inp.value, q.truth(), q.tol, q.unit); fb.textContent = r.msg; fb.className = 'fb ' + (r.ok ? 'good' : 'bad'); };
      d.querySelector('.reveal').onclick = () => Lab.showAnswer(fb, fmt(q.truth(), q.unit, 3), q.how ? q.how() : '');
      qd.appendChild(d);
    });
  }
  $('newvals').onclick = () => { newEx(); renderQs(); };
  renderQs();
  sync();
})();
