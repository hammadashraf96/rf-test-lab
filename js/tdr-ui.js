// TDR lab: user interface, plot, cursors and exercises.
(function () {
  const { fmt, parseSI } = Lab;
  const T = TdrSim;
  const $ = id => document.getElementById(id);

  const st = { tr: 35e-12, unit: 'ohm', xaxis: 'time', er: 4, x0: 0, x1: null, cA: null, cB: null };
  let ex = null, res = null;

  const cv = $('plot'), ctx = cv.getContext('2d');
  const W = 1000, H = 520, ML = 64, MR = 20, MT = 20, MB = 44;
  (function size() { const r = window.devicePixelRatio || 1; cv.width = W * r; cv.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0); })();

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
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const [ya, yb] = yRange();
    ctx.font = '12px system-ui, sans-serif';
    ctx.strokeStyle = '#e6e3da'; ctx.fillStyle = '#5f5e5a'; ctx.lineWidth = 1;
    // y grid
    const ySteps = st.unit === 'ohm' ? [0, 25, 50, 75, 100, 125, 150] : st.unit === 'rho' ? [-1, -0.5, 0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
    for (const y of ySteps) {
      const py = yOf(y);
      ctx.beginPath(); ctx.moveTo(ML, py + .5); ctx.lineTo(W - MR, py + .5); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(st.unit === 'ohm' ? y + ' Ω' : st.unit === 'v' ? y + ' V' : String(y), ML - 6, py + 4);
    }
    // x grid
    for (let i = 0; i <= 10; i++) {
      const t = st.x0 + i / 10 * (st.x1 - st.x0), px = xOf(t);
      ctx.beginPath(); ctx.moveTo(px + .5, MT); ctx.lineTo(px + .5, H - MB); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(xLabel(t), px, H - MB + 16);
    }
    ctx.textAlign = 'center';
    ctx.fillText(st.xaxis === 'time' ? 'Round-trip time since the step left the TDR' : 'Distance along the line (one way), using εr = ' + st.er, (ML + W - MR) / 2, H - 8);
    // 50 ohm reference
    ctx.strokeStyle = '#b9b5a8'; ctx.setLineDash([4, 4]);
    const yref = yOf(st.unit === 'ohm' ? 50 : st.unit === 'rho' ? 0 : 0.5);
    ctx.beginPath(); ctx.moveTo(ML, yref); ctx.lineTo(W - MR, yref); ctx.stroke(); ctx.setLineDash([]);
    // trace
    ctx.strokeStyle = '#2b6fd6'; ctx.lineWidth = 2; ctx.beginPath();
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
    if (clipped && st.unit === 'ohm') { ctx.fillStyle = '#b3261e'; ctx.textAlign = 'left'; ctx.fillText('↑ off the top: impedance → very high (open)', ML + 8, MT + 14); }
    // cursors
    ctx.lineWidth = 1.3; ctx.setLineDash([6, 4]);
    [['A', st.cA, '#c2185b'], ['B', st.cB, '#6a1b9a']].forEach(([lab, t, col]) => {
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
        { p: 'Is the far end open or shorted?', type: 'choice', options: ['open', 'short'], truth: () => ex.answers.end },
        { p: 'How long is the cable, in metres?', type: 'num', unit: 'm', tol: 0.05, truth: () => ex.answers.len },
        { p: 'What reflection coefficient ρ does the end show?', type: 'choice', options: ['+1', '0', '-1'], truth: () => ex.answers.end === 'open' ? '+1' : '-1' },
      ],
    },
    thru: {
      intro: 'A 1 m, 50 Ω coax cable (εr = 2.25) ends in an unknown load. If it ends in the 50 Ω input of another port, it is a good "thru".',
      qs: [
        { p: 'What is the load resistance, in ohms? (Read ρ after the end of the cable, then Z = 50 × (1 + ρ) ÷ (1 − ρ).)', type: 'num', unit: 'Ω', tol: 0.05, truth: () => ex.answers.r },
        { p: 'Is the cable matched (a good thru to 50 Ω)?', type: 'choice', options: ['yes', 'no'], truth: () => ex.answers.matched },
      ],
    },
    step: {
      intro: 'A circuit board trace (FR-4, use εr = 4, so v = 15 cm/ns) has one section with the wrong width. The rest is 50 Ω, ending in a 50 Ω load.',
      qs: [
        { p: 'What is the impedance of the bad section, in ohms?', type: 'num', unit: 'Ω', tol: 0.05, truth: () => ex.answers.zx },
        { p: 'Is it too narrow or too wide? (Narrow traces have higher impedance.)', type: 'choice', options: ['too narrow', 'too wide'], truth: () => ex.answers.zx > 50 ? 'too narrow' : 'too wide' },
        { p: 'How far from the start does it begin, in cm?', type: 'num', unit: 'cm', tol: 0.08, truth: () => ex.answers.pos * 100 },
        { p: 'How long is the bad section, in cm?', type: 'num', unit: 'cm', tol: 0.15, truth: () => ex.answers.lx * 100 },
      ],
    },
    lumped: {
      intro: 'A 50 Ω board trace (εr = 4) has one small feature: either a via (a capacitive pad) or a bond wire (an inductive wire).',
      qs: [
        { p: 'Is the feature capacitive or inductive?', type: 'choice', options: ['capacitive', 'inductive'], truth: () => ex.answers.kind },
        { p: 'How far along the trace is it, in cm?', type: 'num', unit: 'cm', tol: 0.08, truth: () => ex.answers.pos * 100 },
      ],
    },
    resolution: {
      intro: 'A trace with two small vias close together. Change the TDR rise time and watch what you can and cannot see.',
      qs: [
        { p: 'At 200 ps rise time, how many dips do you see?', type: 'choice', options: ['1', '2'], truth: () => '1' },
        { p: 'At 25 ps rise time, how many dips do you see?', type: 'choice', options: ['1', '2'], truth: () => '2' },
        { p: 'What is the rule?', type: 'choice', options: ['faster edges resolve smaller features', 'slower edges resolve smaller features', 'rise time does not matter'], truth: () => 'faster edges resolve smaller features' },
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
      d.querySelector('.reveal').onclick = () => { const t = qq.truth(); fb.textContent = 'Answer: ' + (typeof t === 'number' ? Number(t.toPrecision(3)) + ' ' + qq.unit : t); fb.className = 'fb shown'; };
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
