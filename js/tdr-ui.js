// TDR lab: user interface, plot, cursors and exercises.
(function () {
  const { fmt, parseSI } = Lab;
  const T = TdrSim;
  const $ = id => document.getElementById(id);

  const st = { tr: 35e-12, unit: 'ohm', xaxis: 'time', er: 4, x0: 0, x1: null, cA: null, cB: null };
  let ex = null, res = null;

  const cv = $('plot'), ctx = cv.getContext('2d');
  const ML = 62, MR = 32, MT = 20, MB = 46;
  let W = 1000, H = 520;
  Lab.fit(cv, w => Math.max(300, w * 0.52), (w, h) => { W = w; H = h; if (res) draw(); });

  function run() {
    const load = ex.load;
    res = T.simulate(ex.segments, load, { tr: st.tr });
    if (st.x1 === null || st.x1 > res.tEnd) { st.x0 = 0; st.x1 = res.tEnd; }
    if (st.cA === null) { st.cA = res.tEnd * 0.05; st.cB = res.tEnd / 2; }
    draw();
  }

  function yVal(v) {
    const rho = T.rhoFromV(v, res.vinc);
    if (st.unit === 'v') return v;
    if (st.unit === 'rho') return rho;
    return T.zFromRho(rho);
  }
  function yRange() {
    if (st.unit === 'v') return [0, 1.1];
    if (st.unit === 'rho') return [-1.1, 1.1];
    return [0, 150];
  }
  function xOf(t) { return ML + (t - st.x0) / (st.x1 - st.x0) * (W - ML - MR); }
  function tOf(x) { return st.x0 + (x - ML) / (W - ML - MR) * (st.x1 - st.x0); }
  function yOf(y) { const [a, b] = yRange(); return MT + (1 - (y - a) / (b - a)) * (H - MT - MB); }
  function vAt(t) { const k = Math.max(0, Math.min(res.v.length - 1, Math.round(t / res.dt))); return res.v[k]; }
  function xLabel(t) { return st.xaxis === 'time' ? fmt(t, 's') : fmt(T.distance(t, st.er), 'm'); }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#1a0833'; ctx.fillRect(0, 0, W, H);
    const [ya, yb] = yRange();
    ctx.font = '13px Sono, Sono Greek, sans-serif';
    ctx.strokeStyle = '#43246d'; ctx.fillStyle = '#d3c4ea'; ctx.lineWidth = 1;
    // y grid
    const ySteps = st.unit === 'ohm' ? [0, 25, 50, 75, 100, 125, 150] : st.unit === 'rho' ? [-1, -0.5, 0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
    for (const y of ySteps) {
      const py = yOf(y);
      ctx.beginPath(); ctx.moveTo(ML, py + .5); ctx.lineTo(W - MR, py + .5); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(st.unit === 'ohm' ? y + ' Ω' : st.unit === 'v' ? y + ' V' : String(y), ML - 6, py + 4);
    }
    // x grid
    const nx = W < 460 ? 4 : W < 760 ? 5 : 10;
    for (let i = 0; i <= nx; i++) {
      const t = st.x0 + i / nx * (st.x1 - st.x0), px = xOf(t);
      ctx.beginPath(); ctx.moveTo(px + .5, MT); ctx.lineTo(px + .5, H - MB); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(xLabel(t), px, H - MB + 16);
    }
    ctx.textAlign = 'center';
    ctx.fillText(st.xaxis === 'time' ? (W < 560 ? 'Round-trip time' : 'Round-trip time since the step left the TDR') : (W < 560 ? 'Distance one way, εr = ' : 'Distance along the line (one way), using εr = ') + st.er, (ML + W - MR) / 2, H - 8);
    // 50 ohm reference
    ctx.strokeStyle = '#7650ad'; ctx.setLineDash([4, 4]);
    const yref = yOf(st.unit === 'ohm' ? 50 : st.unit === 'rho' ? 0 : 0.5);
    ctx.beginPath(); ctx.moveTo(ML, yref); ctx.lineTo(W - MR, yref); ctx.stroke(); ctx.setLineDash([]);
    // trace
    ctx.strokeStyle = '#ffc94a'; ctx.lineWidth = 2; ctx.beginPath();
    const n = 1200;
    let clipped = false;
    for (let i = 0; i <= n; i++) {
      const t = st.x0 + i / n * (st.x1 - st.x0);
      let y = yVal(vAt(t));
      if (!isFinite(y) || y > yb) { y = yb; clipped = true; }
      if (y < ya) y = ya;
      const px = xOf(t), py = yOf(y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    if (clipped && st.unit === 'ohm') { ctx.fillStyle = '#ff9f8f'; ctx.textAlign = 'right'; ctx.fillText(W < 560 ? '↑ off the top: open' : '↑ off the top: impedance → very high (open)', W - MR - 8, MT + 34); }
    // cursors
    ctx.lineWidth = 1.3; ctx.setLineDash([6, 4]);
    [['A', st.cA, '#ff7ab8'], ['B', st.cB, '#8ff0b4']].forEach(([lab, t, col]) => {
      if (t < st.x0 || t > st.x1) return;
      const px = xOf(t);
      ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(px, MT); ctx.lineTo(px, H - MB); ctx.stroke();
      ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.fillText(lab, px + 4, MT + 12);
    });
    ctx.setLineDash([]);
    readout();
  }

  function info(t) {
    const v = vAt(t), rho = T.rhoFromV(v, res.vinc), z = T.zFromRho(rho);
    return { t, d: T.distance(t, st.er), v, rho, z };
  }
  function readout() {
    const a = info(st.cA), b = info(st.cB);
    const line = (n, i) => `${n}: t ${fmt(i.t, 's')}  d ${fmt(i.d, 'm')}  V ${i.v.toFixed(3)} V  ρ ${i.rho.toFixed(3)}  Z ${isFinite(i.z) ? i.z.toFixed(1) + ' Ω' : '∞ (open)'}`;
    $('curout').textContent = line('Cursor A', a) + '\n' + line('Cursor B', b) +
      `\nB − A: Δt ${fmt(b.t - a.t, 's')}   Δd ${fmt(b.d - a.d, 'm')}   (distance uses εr = ${st.er}, v = ${fmt(T.C0 / Math.sqrt(st.er) / 1e9 * 100, '')} cm/ns)`;
  }

  // drag cursors
  let drag = null;
  const evX = ev => { const r = cv.getBoundingClientRect(); return (ev.clientX - r.left) / r.width * W; };
  cv.addEventListener('pointerdown', ev => {
    const t = Math.max(st.x0, Math.min(st.x1, tOf(evX(ev))));
    drag = Math.abs(t - st.cA) < Math.abs(t - st.cB) ? 'cA' : 'cB';
    st[drag] = t; cv.setPointerCapture(ev.pointerId); draw();
  });
  cv.addEventListener('pointermove', ev => { if (!drag) return; st[drag] = Math.max(st.x0, Math.min(st.x1, tOf(evX(ev)))); draw(); });
  cv.addEventListener('pointerup', () => { drag = null; });

  // ---------- controls ----------
  $('tr').onchange = e => { st.tr = +e.target.value; run(); };
  $('unit').onchange = e => { st.unit = e.target.value; draw(); };
  $('xaxis').onchange = e => { st.xaxis = e.target.value; draw(); };
  $('er').onchange = e => { const v = parseFloat(e.target.value); if (v >= 1) st.er = v; draw(); };
  $('zoom').onclick = () => {
    const a = parseSI($('z0').value), b = parseSI($('z1').value);
    if (isFinite(a) && isFinite(b) && b > a) { st.x0 = Math.max(0, a); st.x1 = Math.min(res.tEnd, b); draw(); }
  };
  $('full').onclick = () => { st.x0 = 0; st.x1 = res.tEnd; $('z0').value = ''; $('z1').value = ''; draw(); };
  $('newvals').onclick = () => load(ex.id, true);

  // sandbox editor
  function renderSegs() {
    const tb = $('segs');
    tb.innerHTML = '<tr><th>#</th><th>Z (Ω)</th><th>Length (cm)</th><th>εr</th><th></th></tr>' +
      ex.segments.map((s, i) => `<tr><td>${i + 1}</td><td><input data-i="${i}" data-k="z" value="${s.z}"></td><td><input data-i="${i}" data-k="len" value="${+(s.len * 100).toFixed(2)}"></td><td><input data-i="${i}" data-k="er" value="${s.er}"></td><td><button data-del="${i}">✕</button></td></tr>`).join('');
    tb.querySelectorAll('input').forEach(inp => inp.setAttribute('aria-label', { z: 'Impedance', len: 'Length', er: 'Dielectric constant' }[inp.dataset.k] + ' of part ' + (+inp.dataset.i + 1)));
    tb.querySelectorAll('input').forEach(inp => inp.onchange = () => {
      const s = ex.segments[+inp.dataset.i], v = parseFloat(inp.value);
      if (!(v > 0)) return;
      if (inp.dataset.k === 'len') s.len = v / 100; else s[inp.dataset.k] = v;
      st.x1 = null; run();
    });
    tb.querySelectorAll('button[data-del]').forEach(b => b.onclick = () => {
      if (ex.segments.length > 1) { ex.segments.splice(+b.dataset.del, 1); renderSegs(); st.x1 = null; run(); }
    });
  }
  $('addseg').onclick = () => { ex.segments.push({ z: 50, len: 0.05, er: 4 }); renderSegs(); st.x1 = null; run(); };
  $('addvia').onclick = () => { ex.segments.push({ z: 25, len: 0.0025, er: 4 }, { z: 50, len: 0.05, er: 4 }); renderSegs(); st.x1 = null; run(); };
  $('addwire').onclick = () => { ex.segments.push({ z: 95, len: 0.003, er: 4 }, { z: 50, len: 0.05, er: 4 }); renderSegs(); st.x1 = null; run(); };
  $('loadsel').onchange = () => {
    const v = $('loadsel').value;
    ex.load = v === 'open' ? Infinity : v === 'short' ? 0 : v === 'custom' ? (parseFloat($('loadr').value) || 50) : +v;
    run();
  };
  $('loadr').onchange = () => { if ($('loadsel').value === 'custom') { ex.load = parseFloat($('loadr').value) || 50; run(); } };

  // ---------- exercises ----------
  const QS = {
    openshort: {
      intro: 'A coax cable with an unknown fault at its far end. The cable is solid polyethylene, εr = 2.25, so the signal travels at 20 cm/ns.',
      qs: [
        { p: 'Is the far end open or shorted?', type: 'choice', options: ['open', 'short'], truth: () => ex.answers.end, how: () => ex.answers.end === 'open' ? `Before the end, the trace sits at 0.5 V (50 Ω). At the end it jumps <b>up</b> to 1.0 V.<br>ρ = V ÷ V<sub>incident</sub> − 1 = 1.0 ÷ 0.5 − 1 = +1, and Z = 50 × (1 + 1) ÷ (1 − 1) = ∞. Infinite impedance means nothing is connected: an <b>open</b>.` : `Before the end, the trace sits at 0.5 V (50 Ω). At the end it drops <b>down</b> to 0 V.<br>ρ = V ÷ V<sub>incident</sub> − 1 = 0 ÷ 0.5 − 1 = −1, and Z = 50 × (1 − 1) ÷ (1 + 1) = 0 Ω. Zero impedance means the end is tied to ground: a <b>short</b>.` },
        { p: 'How long is the cable, in metres?', type: 'num', unit: 'm', tol: 0.05, truth: () => ex.answers.len, how: () => { const L = ex.answers.len, v = 0.2, dt = 2 * L / v; return `Speed in the cable: v = c ÷ √εr = 30 cm/ns ÷ √2.25 = 30 ÷ 1.5 = 20 cm/ns (0.2 m/ns).<br>Put cursor A at the start (time 0) and cursor B in the middle of the jump at the end. Δt = ${(dt).toFixed(2)} ns. That is the round trip, out and back.<br>d = v × Δt ÷ 2 = 0.2 m/ns × ${dt.toFixed(2)} ns ÷ 2 = <b>${L.toFixed(2)} m</b>.`; } },
        { p: 'What reflection coefficient ρ does the end show?', type: 'choice', options: ['+1', '0', '-1'], truth: () => ex.answers.end === 'open' ? '+1' : '-1', how: () => ex.answers.end === 'open' ? `ρ = V ÷ V<sub>incident</sub> − 1 = 1.0 ÷ 0.5 − 1 = <b>+1</b>: all of the step comes back, the same way up.` : `ρ = V ÷ V<sub>incident</sub> − 1 = 0 ÷ 0.5 − 1 = <b>−1</b>: all of the step comes back, flipped.` },
      ],
    },
    thru: {
      intro: 'A 1 m, 50 Ω coax cable (εr = 2.25) ends in an unknown load. If it ends in the 50 Ω input of another port, it is a good "thru".',
      qs: [
        { p: 'What is the load resistance, in ohms? (Read ρ after the end of the cable, then Z = 50 × (1 + ρ) ÷ (1 − ρ).)', type: 'num', unit: 'Ω', tol: 0.05, truth: () => ex.answers.r, how: () => { const r = ex.answers.r, rho = (r - 50) / (r + 50), v = 0.5 * (1 + rho); return `After the end of the cable (about 10 ns round trip for 1 m at 20 cm/ns), the trace settles at V = ${v.toFixed(3)} V.<br>ρ = V ÷ 0.5 − 1 = ${v.toFixed(3)} ÷ 0.5 − 1 = ${rho.toFixed(3)}<br>Z = 50 × (1 + ρ) ÷ (1 − ρ) = 50 × ${(1 + rho).toFixed(3)} ÷ ${(1 - rho).toFixed(3)} = <b>${r} Ω</b>.<br>(You can also read Z directly with the vertical axis set to Ω.)`; } },
        { p: 'Is the cable matched (a good thru to 50 Ω)?', type: 'choice', options: ['yes', 'no'], truth: () => ex.answers.matched, how: () => ex.answers.r === 50 ? `The trace stays flat at 0.5 V (ρ = 0, 50 Ω) past the end: nothing reflects, so the load is 50 Ω. <b>Yes</b>, it is a good thru.` : `The trace changes level at the end (ρ = ${((ex.answers.r - 50) / (ex.answers.r + 50)).toFixed(3)}), so part of the step reflects. The load is ${ex.answers.r} Ω, not 50 Ω. <b>No</b>.` },
      ],
    },
    step: {
      intro: 'A circuit board trace (FR-4, use εr = 4, so v = 15 cm/ns) has one section with the wrong width. The rest is 50 Ω, ending in a 50 Ω load.',
      qs: [
        { p: 'What is the impedance of the bad section, in ohms?', type: 'num', unit: 'Ω', tol: 0.05, truth: () => ex.answers.zx, how: () => { const z = ex.answers.zx, rho = (z - 50) / (z + 50), v = 0.5 * (1 + rho); return `Read the flat level in the middle of the bad section (not at its edges): V = ${v.toFixed(3)} V.<br>ρ = V ÷ 0.5 − 1 = ${rho.toFixed(3)}<br>Z = 50 × (1 + ρ) ÷ (1 − ρ) = 50 × ${(1 + rho).toFixed(3)} ÷ ${(1 - rho).toFixed(3)} = <b>${z} Ω</b>.`; } },
        { p: 'Is it too narrow or too wide? (Narrow traces have higher impedance.)', type: 'choice', options: ['too narrow', 'too wide'], truth: () => ex.answers.zx > 50 ? 'too narrow' : 'too wide', how: () => ex.answers.zx > 50 ? `The section is ${ex.answers.zx} Ω, higher than 50 Ω. A narrower trace has less capacitance to the ground plane, so its impedance (Z = √(L ÷ C)) goes up: <b>too narrow</b>.` : `The section is ${ex.answers.zx} Ω, lower than 50 Ω. A wider trace has more capacitance to the ground plane, so its impedance (Z = √(L ÷ C)) goes down: <b>too wide</b>.` },
        { p: 'How far from the start does it begin, in cm?', type: 'num', unit: 'cm', tol: 0.08, truth: () => ex.answers.pos * 100, how: () => { const d = ex.answers.pos, dt = 2 * d / 0.15; return `On FR-4: v = 30 cm/ns ÷ √4 = 15 cm/ns.<br>The change starts at Δt = ${dt.toFixed(3)} ns (round trip).<br>d = v × Δt ÷ 2 = 15 × ${dt.toFixed(3)} ÷ 2 = <b>${(d * 100).toFixed(1)} cm</b>.`; } },
        { p: 'How long is the bad section, in cm?', type: 'num', unit: 'cm', tol: 0.15, truth: () => ex.answers.lx * 100, how: () => { const L = ex.answers.lx, dt = 2 * L / 0.15; return `Measure how long the trace stays at the wrong level: from the middle of its first edge to the middle of its last edge. Δt = ${(dt * 1000).toFixed(0)} ps (round trip).<br>Length = v × Δt ÷ 2 = 15 cm/ns × ${dt.toFixed(3)} ns ÷ 2 = <b>${(L * 100).toFixed(1)} cm</b>.`; } },
      ],
    },
    lumped: {
      intro: 'A 50 Ω board trace (εr = 4) has one small feature: either a via (a capacitive pad) or a bond wire (an inductive wire).',
      qs: [
        { p: 'Is the feature capacitive or inductive?', type: 'choice', options: ['capacitive', 'inductive'], truth: () => ex.answers.kind, how: () => ex.answers.kind === 'capacitive' ? `The trace shows a short <b>dip</b> below 50 Ω. A capacitor looks like a short to a fast edge for a moment (Z = 1 ÷ 2πfC is small at high frequency), so the impedance dips: <b>capacitive</b>, like a via pad.` : `The trace shows a short <b>bump</b> above 50 Ω. An inductor looks like an open to a fast edge for a moment (Z = 2πfL is large at high frequency), so the impedance bumps up: <b>inductive</b>, like a bond wire.` },
        { p: 'How far along the trace is it, in cm?', type: 'num', unit: 'cm', tol: 0.08, truth: () => ex.answers.pos * 100, how: () => { const d = ex.answers.pos, dt = 2 * d / 0.15; return `Put a cursor on the start of the dip or bump: Δt ≈ ${dt.toFixed(3)} ns (round trip).<br>d = v × Δt ÷ 2 = 15 cm/ns × ${dt.toFixed(3)} ÷ 2 = <b>${(d * 100).toFixed(1)} cm</b>.`; } },
      ],
    },
    resolution: {
      intro: 'A trace with two small vias close together. Change the TDR rise time and watch what you can and cannot see.',
      qs: [
        { p: 'At 200 ps rise time, how many dips do you see?', type: 'choice', options: ['1', '2'], truth: () => '1', how: () => `A TDR can only separate two features further apart than its resolution: about v × rise time ÷ 2.<br>At 200 ps on FR-4: 15 cm/ns × 0.2 ns ÷ 2 = 1.5 cm. The two vias are 1.0 cm apart, which is closer than 1.5 cm, so they blur into <b>1</b> dip.` },
        { p: 'At 25 ps rise time, how many dips do you see?', type: 'choice', options: ['1', '2'], truth: () => '2', how: () => `Resolution = 15 cm/ns × 0.025 ns ÷ 2 ≈ 0.19 cm. The vias are 1.0 cm apart, far more than 0.19 cm, so you see <b>2</b> separate dips. (At 100 ps: 0.75 cm, just enough to separate them.)` },
        { p: 'What is the rule?', type: 'choice', options: ['faster edges resolve smaller features', 'slower edges resolve smaller features', 'rise time does not matter'], truth: () => 'faster edges resolve smaller features', how: () => `Resolution ≈ v × rise time ÷ 2, so a shorter (faster) rise time means a smaller distance you can resolve: <b>faster edges resolve smaller features</b>.` },
      ],
    },
    sandbox: { intro: 'Build any line you like. Add segments, vias and bond wires, change the load, and predict the trace before you look (the PSMA course\'s Rule #9).', qs: [] },
  };

  function renderQs() {
    const q = QS[ex.id];
    $('exintro').textContent = q.intro;
    const qd = $('questions'); qd.innerHTML = '';
    q.qs.forEach((qq, i) => {
      const d = document.createElement('div'); d.className = 'q';
      const input = qq.type === 'choice' ? `<select><option value="">choose…</option>${qq.options.map(o => `<option>${o}</option>`).join('')}</select>` : `<input type="text" placeholder="value in ${qq.unit}">`;
      d.innerHTML = `<p>${i + 1}. ${qq.p}</p><div class="row">${input}<button class="check">Check</button><button class="reveal">Show answer</button></div><div class="fb"></div>`;
      const inp = d.querySelector('input, select'), fb = d.querySelector('.fb');
      d.querySelector('.check').onclick = () => {
        const truth = qq.truth();
        let ok, msg;
        if (qq.type === 'num') { const r = Lab.checkNumber(inp.value.replace(/cm|m$/i, ''), truth, qq.tol, qq.unit); ok = r.ok; msg = ok ? 'Correct. The true value is ' + Number(truth.toPrecision(3)) + ' ' + qq.unit + '.' : r.msg; }
        else { ok = inp.value === truth; msg = ok ? 'Correct.' : 'Not quite. Look again.'; }
        fb.textContent = msg; fb.className = 'fb ' + (ok ? 'good' : 'bad');
      };
      d.querySelector('.reveal').onclick = () => { const t = qq.truth(); Lab.showAnswer(fb, typeof t === 'number' ? Number(t.toPrecision(3)) + ' ' + qq.unit : t, qq.how ? qq.how() : ''); };
      qd.appendChild(d);
    });
  }

  function load(id, fresh) {
    ex = T.makeExercise(id);
    st.tr = ex.tr; st.er = ex.er; st.x1 = null; st.cA = null;
    $('tr').value = String(st.tr);
    $('er').value = st.er;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.id === id));
    const sb = id === 'sandbox';
    $('editor').style.display = sb ? '' : 'none';
    $('newvals').style.display = sb || id === 'resolution' ? 'none' : '';
    if (sb) { renderSegs(); $('loadsel').value = 'open'; }
    renderQs();
    run();
  }

  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => load(b.dataset.id));
  load('openshort');
})();
