// Virtual oscilloscope: user interface, drawing and exercises.
(function () {
  const { fmt, parseSI, seq125 } = Lab;
  const S = ScopeSim;

  const VDIV = seq125(1e-3, 10);
  const TDIV = seq125(1e-9, 1);
  const BWS = [20e6, 100e6, 500e6, 1e9, 2e9];
  const MEM = 2500, MAXFS = 5e9, PROBE_REAL = 10;

  const st = {
    ch: [
      { on: true, vdiv: 1, offset: 0, coupling: 'DC', probe: 10 },
      { on: false, vdiv: 1, offset: 0, coupling: 'DC', probe: 10 },
    ],
    tdiv: 1e-3, hpos: 5,
    trig: { type: 'edge', src: 0, slope: 'rise', level: 0, mode: 'auto' },
    bw: 1e9, longGround: false,
    run: true, cursors: false, c1: 3, c2: 7, decode: false,
    status: '', statusCls: 'ok',
  };
  let scn = null, means = [0, 0];
  let data = null; // {y:[[],[]], dt, tTrig}

  // ---------- DOM ----------
  const $ = id => document.getElementById(id);
  const cv = $('screen'), ctx = cv.getContext('2d');
  const GX = 10, GY = 8;
  let W = 1000, H = 640, DW = W / GX, DH = H / GY, seen = true;
  Lab.fit(cv, w => w * (w < 560 ? 0.86 : 0.62), (w, h) => { W = w; H = h; DW = W / GX; DH = H / GY; if (scn) draw(); });
  new IntersectionObserver(l => { seen = l[l.length - 1].isIntersecting; }).observe(cv);

  // ---------- controls ----------
  function buildControls() {
    for (let i = 0; i < 2; i++) {
      const c = st.ch[i];
      Lab.fillSelect($('vdiv' + i), VDIV, 'V/div', c.vdiv);
    }
    Lab.fillSelect($('tdiv'), TDIV, 's/div', st.tdiv);
    $('bw').innerHTML = BWS.map(b => `<option value="${b}" ${b === st.bw ? 'selected' : ''}>${fmt(b, 'Hz')}</option>`).join('');
  }

  function syncControls() {
    for (let i = 0; i < 2; i++) {
      const c = st.ch[i];
      $('on' + i).checked = c.on;
      $('vdiv' + i).value = String(VDIV.find(v => Math.abs(v - c.vdiv) / v < 1e-6));
      $('off' + i).value = c.offset;
      $('offv' + i).textContent = c.offset.toFixed(1) + ' div';
      $('cpl' + i).value = c.coupling;
      $('prb' + i).value = String(c.probe);
    }
    $('tdiv').value = String(TDIV.find(v => Math.abs(v - st.tdiv) / v < 1e-6));
    $('hpos').value = st.hpos;
    $('hposv').textContent = st.hpos.toFixed(1) + ' div';
    $('ttype').value = st.trig.type;
    $('tsrc').value = String(st.trig.src);
    $('tslope').value = st.trig.slope;
    $('tlevel').value = +st.trig.level.toFixed(Math.min(6, Math.max(2, 2 - Math.floor(Math.log10(st.ch[st.trig.src].vdiv)))));
    $('tmode').value = st.trig.mode;
    $('bw').value = String(st.bw);
    $('gnd').value = st.longGround ? 'long' : 'short';
    $('run').textContent = st.run ? 'Stop' : 'Run';
    $('run').classList.toggle('on', !st.run);
    $('cur').classList.toggle('on', st.cursors);
    $('dec').classList.toggle('on', st.decode);
    $('cur').setAttribute('aria-pressed', st.cursors); $('dec').setAttribute('aria-pressed', st.decode);
    if (window.Knob) Knob.sync();
  }

  function bind() {
    for (let i = 0; i < 2; i++) {
      $('on' + i).onchange = e => { st.ch[i].on = e.target.checked; };
      $('vdiv' + i).onchange = e => { st.ch[i].vdiv = +e.target.value; };
      $('off' + i).oninput = e => { st.ch[i].offset = +e.target.value; $('offv' + i).textContent = st.ch[i].offset.toFixed(1) + ' div'; };
      $('cpl' + i).onchange = e => { st.ch[i].coupling = e.target.value; };
      $('prb' + i).onchange = e => { st.ch[i].probe = +e.target.value; };
    }
    $('tdiv').onchange = e => { st.tdiv = +e.target.value; };
    $('hpos').oninput = e => { st.hpos = +e.target.value; $('hposv').textContent = st.hpos.toFixed(1) + ' div'; };
    $('ttype').onchange = e => { st.trig.type = e.target.value; };
    $('tsrc').onchange = e => { st.trig.src = +e.target.value; };
    $('tslope').onchange = e => { st.trig.slope = e.target.value; };
    $('tlevel').onchange = e => { const v = parseSI(e.target.value); if (isFinite(v)) st.trig.level = v; syncControls(); };
    $('tup').onclick = () => { st.trig.level += 0.1 * st.ch[st.trig.src].vdiv; syncControls(); };
    $('tdn').onclick = () => { st.trig.level -= 0.1 * st.ch[st.trig.src].vdiv; syncControls(); };
    $('t50').onclick = () => { setLevel50(); syncControls(); };
    $('tmode').onchange = e => { st.trig.mode = e.target.value; if (st.trig.mode === 'single') st.run = true; syncControls(); };
    $('bw').onchange = e => { st.bw = +e.target.value; computeMeans(); };
    $('gnd').onchange = e => { st.longGround = e.target.value === 'long'; };
    $('run').onclick = () => { st.run = !st.run; if (st.run && st.trig.mode === 'single') st.trig.mode = 'normal'; syncControls(); };
    $('single').onclick = () => { st.trig.mode = 'single'; st.run = true; syncControls(); };
    $('auto').onclick = () => {
      applySettings(scn.autoset()); acquire();
      if (st.statusCls === 'wait' && scn.id !== 'pulse') { setLevel50(); syncControls(); }
    };
    $('messy').onclick = () => { loadScenario(scn.id, false); };
    $('cur').onclick = () => { st.cursors = !st.cursors; syncControls(); };
    $('dec').onclick = () => { st.decode = !st.decode; syncControls(); };
    $('newvals').onclick = () => { loadScenario(scn.id, true); };
    // sandbox generator
    ['gshape', 'gf', 'gamp', 'goff', 'gnoise'].forEach(id => $(id).onchange = readGen);
  }

  function readGen() {
    if (scn.id !== 'sandbox') return;
    const g = scn.gen;
    g.shape = $('gshape').value;
    const f = parseSI($('gf').value); if (f > 0) g.f = f;
    const a = parseSI($('gamp').value); if (a > 0) g.amp = a;
    const o = parseSI($('goff').value); if (isFinite(o)) g.offset = o;
    const n = parseSI($('gnoise').value); if (n >= 0) g.noise = n / 100;
    scn.refresh();
    computeMeans();
  }

  function setLevel50() {
    if (!data) return;
    const y = data.y[st.trig.src];
    let mn = Infinity, mx = -Infinity;
    for (const v of y) { if (v < mn) mn = v; if (v > mx) mx = v; }
    if (isFinite(mn)) st.trig.level = (mn + mx) / 2;
  }

  function applySettings(o) {
    if (o.vdiv) o.vdiv.forEach((v, i) => st.ch[i].vdiv = v);
    if (o.tdiv) st.tdiv = o.tdiv;
    if (o.level !== undefined) st.trig.level = o.level;
    if (o.src !== undefined) st.trig.src = o.src;
    if (o.type) st.trig.type = o.type;
    if (o.slope) st.trig.slope = o.slope;
    if (o.hpos !== undefined) st.hpos = o.hpos;
    if (o.mode) st.trig.mode = o.mode;
    if (o.bw) st.bw = o.bw;
    if (o.longGround !== undefined) st.longGround = o.longGround;
    if (o.probe) o.probe.forEach((p, i) => st.ch[i].probe = p);
    if (o.coupling) o.coupling.forEach((c, i) => st.ch[i].coupling = c);
    if (o.offset) o.offset.forEach((v, i) => st.ch[i].offset = v);
    if (o.both !== undefined) st.ch[1].on = o.both;
    st.run = true;
    computeMeans();
    syncControls();
  }

  function env() { return { bw: st.bw, longGround: st.longGround }; }

  function computeMeans() {
    const e = env();
    for (let i = 0; i < 2; i++) {
      let s = 0; const n = 2000;
      for (let k = 0; k < n; k++) s += scn.ch[i](k * scn.period / n, e);
      means[i] = s / n;
    }
  }

  // ---------- acquisition ----------
  function disp(i, t, e) {
    let v = scn.ch[i](t, e);
    if (st.ch[i].coupling === 'AC') v -= means[i];
    return v * st.ch[i].probe / PROBE_REAL;
  }

  function acquire() {
    if (!st.run) return;
    const e = env();
    const win = GX * st.tdiv, pre = st.hpos * st.tdiv;
    const simT = Math.random() * 5;
    const searchLen = Math.max(3 * win, 2 * scn.period);
    if (scn.prepareFrame) scn.prepareFrame(simT, searchLen);
    const step = Math.min(scn.period / 50, searchLen / 4000, scn.minFeature / 3);
    let tt;
    if (st.trig.type === 'i2c') {
      tt = S.findI2CStart(t => disp(0, t, e), t => disp(1, t, e), simT, searchLen, step, st.trig.level);
    } else {
      tt = S.findEdge(t => disp(st.trig.src, t, e), st.trig.level, st.trig.slope, simT, searchLen, step);
    }
    let t0;
    if (tt === null) {
      if (st.trig.mode === 'auto') { t0 = simT; setStatus('Auto: no trigger, display not locked', 'wait'); }
      else { setStatus(st.trig.mode === 'single' ? 'Single: armed, waiting for trigger' : 'Normal: waiting for trigger', 'wait'); return; }
    } else {
      t0 = tt - pre;
      setStatus("Trig'd", 'ok');
      if (st.trig.mode === 'single') { st.run = false; setStatus('Single: captured, stopped', 'stop'); syncControls(); }
    }
    const fs = Math.min(MAXFS, (MEM - 1) / win);
    const n = Math.floor(win * fs) + 1;
    const y = [[], []];
    for (let k = 0; k < n; k++) {
      const t = t0 + k / fs;
      y[0].push(disp(0, t, e));
      y[1].push(disp(1, t, e));
    }
    data = { y, dt: 1 / fs, fs, triggered: tt !== null };
  }

  function setStatus(s, cls) { st.status = s; st.statusCls = cls; }

  // ---------- drawing ----------
  const COL = ['#ffd84a', '#6fe3f5'];
  function yPix(i, v) { const c = st.ch[i]; return H / 2 - (v / c.vdiv + c.offset) * DH; }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#1a0833'; ctx.fillRect(0, 0, W, H);
    // grid
    ctx.strokeStyle = '#3a1f60'; ctx.lineWidth = 1;
    for (let i = 1; i < GX; i++) { ctx.beginPath(); ctx.moveTo(i * DW + .5, 0); ctx.lineTo(i * DW + .5, H); ctx.stroke(); }
    for (let j = 1; j < GY; j++) { ctx.beginPath(); ctx.moveTo(0, j * DH + .5); ctx.lineTo(W, j * DH + .5); ctx.stroke(); }
    ctx.strokeStyle = '#7650ad';
    for (let i = 0; i <= GX * 5; i++) { const x = i * DW / 5; ctx.beginPath(); ctx.moveTo(x, H / 2 - 4); ctx.lineTo(x, H / 2 + 4); ctx.stroke(); }
    for (let j = 0; j <= GY * 5; j++) { const yy = j * DH / 5; ctx.beginPath(); ctx.moveTo(W / 2 - 4, yy); ctx.lineTo(W / 2 + 4, yy); ctx.stroke(); }
    if (data) {
      for (let i = 0; i < 2; i++) {
        if (!st.ch[i].on) continue;
        const y = data.y[i], n = y.length;
        ctx.strokeStyle = COL[i]; ctx.lineWidth = 1.6; ctx.beginPath();
        for (let k = 0; k < n; k++) {
          const x = k / (n - 1) * W;
          const yy = Math.max(-5, Math.min(H + 5, yPix(i, y[k])));
          if (k === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
        if (n < 400) { // show sample dots when samples are sparse
          ctx.fillStyle = COL[i];
          for (let k = 0; k < n; k++) ctx.fillRect(k / (n - 1) * W - 1.5, yPix(i, y[k]) - 1.5, 3, 3);
        }
      }
      if (st.decode && scn.id === 'i2c') drawDecode();
    }
    // markers: channel ground levels
    for (let i = 0; i < 2; i++) {
      if (!st.ch[i].on) continue;
      const yy = H / 2 - st.ch[i].offset * DH;
      ctx.fillStyle = COL[i];
      ctx.beginPath(); ctx.moveTo(0, yy - 8); ctx.lineTo(14, yy); ctx.lineTo(0, yy + 8); ctx.fill();
      ctx.fillStyle = '#1a0833'; ctx.font = 'bold 12px Sono, Sono Greek, sans-serif'; ctx.fillText(String(i + 1), 1, yy + 4);
    }
    // trigger level and position
    const ty = yPix(st.trig.src, st.trig.level);
    ctx.fillStyle = '#ff9a5c';
    ctx.beginPath(); ctx.moveTo(W, ty - 8); ctx.lineTo(W - 14, ty); ctx.lineTo(W, ty + 8); ctx.fill();
    const tx = st.hpos * DW;
    ctx.beginPath(); ctx.moveTo(tx - 8, 0); ctx.lineTo(tx + 8, 0); ctx.lineTo(tx, 12); ctx.fill();
    // cursors
    if (st.cursors) {
      ctx.setLineDash([6, 5]); ctx.strokeStyle = '#ff8fd0'; ctx.lineWidth = 1.3;
      for (const c of [st.c1, st.c2]) { ctx.beginPath(); ctx.moveTo(c * DW, 0); ctx.lineTo(c * DW, H); ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff8fd0'; ctx.font = '13px Sono, Sono Greek, sans-serif';
      ctx.fillText('A', st.c1 * DW + 4, H - 8); ctx.fillText('B', st.c2 * DW + 4, H - 8);
    }
    updateReadouts();
  }

  function drawDecode() {
    const th = 1.65 * st.ch[0].probe / PROBE_REAL;
    const dec = S.decodeI2C(data.y[0], data.y[1], th);
    const n = data.y[0].length;
    ctx.font = 'bold 13px Sono, Sono Greek, sans-serif';
    let bits = [];
    const sdaTop = yPix(1, 3.3 * st.ch[1].probe / PROBE_REAL) - 10;
    for (const d of dec) {
      const x = d.i / (n - 1) * W;
      if (d.type === 'S' || d.type === 'P') {
        ctx.fillStyle = d.type === 'S' ? '#8ff0b4' : '#ff9f8f';
        ctx.fillText(d.type === 'S' ? 'START' : 'STOP', Math.max(4, Math.min(W - 50, x - 18)), sdaTop - (W < 700 ? 36 : 18));
        bits = [];
      } else {
        bits.push(d.v);
        const pos = (bits.length - 1) % 9;
        ctx.fillStyle = pos === 8 ? '#ff9a5c' : '#ffffff';
        ctx.fillText(pos === 8 ? (d.v ? 'N' : 'A') : String(d.v), x - 4, sdaTop);
        if (pos === 8) {
          const byte = bits.slice(bits.length - 9, bits.length - 1).reduce((a, b) => a * 2 + b, 0);
          const first = bits.length === 9;
          const label = first ? 'Addr 0x' + (byte >> 1).toString(16).toUpperCase().padStart(2, '0') + (byte & 1 ? ' R' : ' W') : 'Data 0x' + byte.toString(16).toUpperCase().padStart(2, '0');
          ctx.fillStyle = '#a8dcff';
          ctx.textAlign = 'right'; ctx.fillText(label, x + 4, sdaTop - 18); ctx.textAlign = 'left';
        }
      }
    }
  }

  function updateReadouts() {
    const r = [];
    for (let i = 0; i < 2; i++) if (st.ch[i].on) r.push(`CH${i + 1} ${fmt(st.ch[i].vdiv, 'V')}/div ${st.ch[i].coupling} ${st.ch[i].probe}X`);
    r.push(`H ${fmt(st.tdiv, 's')}/div`);
    r.push(`Trig ${st.trig.type === 'i2c' ? 'I2C START' : 'CH' + (st.trig.src + 1) + (st.trig.slope === 'rise' ? ' ↑ ' : ' ↓ ') + fmt(st.trig.level, 'V')} ${st.trig.mode.toUpperCase()}`);
    if (data) r.push(`${fmt(data.fs, 'Sa/s')}`);
    r.push(`BW ${fmt(st.bw, 'Hz')}`);
    $('readout').textContent = r.join('   ');
    const s = $('status'); s.textContent = st.status || (st.run ? '' : 'Stopped'); s.className = 'status ' + (st.run ? st.statusCls : 'stop');
    if (!st.run && st.status.indexOf('Single') < 0) s.textContent = 'Stopped';
    // measurements
    const rows = [['Frequency', 'freq', 'Hz'], ['Period', 'period', 's'], ['Peak-to-peak', 'vpp', 'V'], ['Maximum', 'max', 'V'], ['Minimum', 'min', 'V'], ['Mean (DC level)', 'mean', 'V'], ['Top (high level)', 'top', 'V'], ['Base (low level)', 'base', 'V'], ['Rise time 10–90%', 'rise', 's'], ['Fall time 90–10%', 'fall', 's'], ['+Width (at 50%)', 'pwidth', 's'], ['Duty cycle', 'duty', '%']];
    let m = [{}, {}];
    if (data) for (let i = 0; i < 2; i++) if (st.ch[i].on) m[i] = S.measure(data.y[i], data.dt);
    let html = '<tr><th>Measurement</th>' + [0, 1].filter(i => st.ch[i].on).map(i => `<th><span class="dot ch${i + 1}"></span> CH${i + 1}</th>`).join('') + '</tr>';
    for (const [lab, key, u] of rows) {
      html += `<tr><td>${lab}</td>` + [0, 1].filter(i => st.ch[i].on).map(i => {
        const v = m[i][key];
        return `<td>${v === undefined || (u === '%' && v > 100) ? '—' : (u === '%' ? v.toFixed(1) + ' %' : fmt(v, u))}</td>`;
      }).join('') + '</tr>';
    }
    if (st.ch[0].on && st.ch[1].on && data) {
      const d = S.delay(m[0], m[1], data.dt);
      html += `<tr><td>Delay CH1→CH2 (50%)</td><td colspan="2">${d === null ? '—' : fmt(d, 's')}</td></tr>`;
    }
    $('meas').innerHTML = html;
    // cursors
    if (st.cursors && data) {
      const tA = (st.c1 - st.hpos) * st.tdiv, tB = (st.c2 - st.hpos) * st.tdiv, dt = tB - tA;
      const at = (i, c) => { const y = data.y[i]; const k = Math.round(c / GX * (y.length - 1)); return y[Math.max(0, Math.min(y.length - 1, k))]; };
      let txt = `Cursor A ${fmt(tA, 's')}   Cursor B ${fmt(tB, 's')}   Δt ${fmt(dt, 's')}   1/Δt ${fmt(1 / Math.abs(dt), 'Hz')}`;
      for (let i = 0; i < 2; i++) if (st.ch[i].on) txt += `\nCH${i + 1}: A ${fmt(at(i, st.c1), 'V')}   B ${fmt(at(i, st.c2), 'V')}   ΔV ${fmt(at(i, st.c2) - at(i, st.c1), 'V')}`;
      $('curout').textContent = txt;
    } else $('curout').textContent = 'Cursors off. Press "Cursors", then drag the pink lines on the screen.';
  }

  // cursor dragging
  let drag = null;
  function evX(ev) { const r = cv.getBoundingClientRect(); return (ev.clientX - r.left) / r.width * W; }
  cv.addEventListener('pointerdown', ev => {
    if (!st.cursors) return;
    const x = evX(ev) / DW;
    drag = Math.abs(x - st.c1) < Math.abs(x - st.c2) ? 'c1' : 'c2';
    st[drag] = Math.max(0, Math.min(GX, x));
    cv.setPointerCapture(ev.pointerId);
  });
  cv.addEventListener('pointermove', ev => { if (drag) st[drag] = Math.max(0, Math.min(GX, evX(ev) / DW)); });
  cv.addEventListener('pointerup', () => { drag = null; });

  // ---------- lessons and exercises ----------
  const LESSONS = {
    sandbox: {
      howto: `<p>Play freely. Change the generator below the screen and watch what the scope does.</p>
      <h3>Try this: aliasing</h3>
      <ol><li>Set the generator to a sine at <b>1 MHz</b>, and the time base to <b>1 µs/div</b>. You see a clean sine.</li>
      <li>Now slow the time base to <b>1 ms/div</b>. The scope has only 2,500 samples of memory, so it must sample slower to fill a longer screen.</li>
      <li>Look at the sample rate in the readout. When it drops below twice the signal frequency, the scope draws a false, slower wave: <b>aliasing</b>. It is the same effect as a spinning wheel in a film that seems to turn slowly or even backwards.</li></ol>`,
      qs: [
        { p: 'With a 1 MHz sine at 1 ms/div, what sample rate does the readout show?', type: 'num', unit: 'Sa/s', tol: 0.02, truth: () => (MEM - 1) / (GX * 1e-3), how: () => `The scope always fills its 2,500-point memory across the 10 divisions of the screen.<br>Time on screen = 10 div × 1 ms/div = 10 ms.<br>Sample rate = (2,500 − 1) intervals ÷ 10 ms = <b>${fmt((MEM - 1) / 10e-3, 'Sa/s', 3)}</b>.` },
        { p: 'Is that sample rate above twice the signal frequency (2 MHz)?', type: 'choice', options: ['yes', 'no'], truth: () => 'no', how: () => `To draw a sine correctly the scope needs more than 2 samples per cycle (the Nyquist rule): more than 2 × 1 MHz = 2 MSa/s.<br>It only has about 250 kSa/s, 8 times too few, so it draws a false slow wave (aliasing). <b>No.</b> Fix: a faster time/div, so the samples are packed closer together.` },
      ],
    },
    sine: {
      howto: `<h3>How to trigger a sine wave</h3>
      <p>The screen starts with bad settings on purpose. Fix them in this order:</p>
      <ol>
      <li><b>Probe:</b> the probe on CH1 is a 10X probe. Set CH1 <b>Probe</b> to <b>10X</b>. If the scope thinks it is 1X, every voltage reads 10 times too small.</li>
      <li><b>Coupling:</b> set CH1 to <b>DC</b>, so you see the true signal including any DC offset. AC coupling hides the DC part.</li>
      <li><b>Vertical:</b> change <b>V/div</b> until the wave fills about 4 to 6 of the 8 vertical divisions.</li>
      <li><b>Horizontal:</b> change <b>time/div</b> until you see 2 or 3 full cycles.</li>
      <li><b>Trigger:</b> type Edge, source CH1, slope Rising. Set the <b>level</b> somewhere between the top and bottom of the wave (the <b>50%</b> button does this). If the level is above the top or below the bottom, the signal never crosses it, so the picture slides around.</li>
      <li><b>Mode:</b> Auto is fine for a repeating signal.</li>
      <li><b>Read it:</b> use the measurement table, or count divisions: Vpp = divisions × V/div, period = divisions × time/div, frequency = 1 / period.</li>
      </ol>
      <div class="tip">A stable picture means the trigger is working: every new capture starts at the same point on the wave, so the captures land on top of each other.</div>`,
      qs: [
        { p: 'What is the frequency of the sine wave?', type: 'num', unit: 'Hz', tol: 0.03, truth: () => scn.answers.freq, how: () => { const f = scn.answers.freq, T = 1 / f, td = scn.autoset().tdiv, nd = T / td; return `The period T is one full cycle: from one rising crossing of the trigger level to the next.<br>At ${fmt(td, 's')}/div one cycle spans ${nd.toFixed(2)} div, so T = ${nd.toFixed(2)} × ${fmt(td, 's')} = ${fmt(T, 's', 3)}.<br>f = 1 ÷ T = 1 ÷ ${fmt(T, 's', 3)} = <b>${fmt(f, 'Hz', 3)}</b>.`; } },
        { p: 'What is its peak-to-peak voltage (with the probe set correctly)?', type: 'num', unit: 'V', tol: 0.05, truth: () => scn.answers.vpp, how: () => { const a = scn.answers, vd = scn.autoset().vdiv[0], max = a.offset + a.vpp / 2, min = a.offset - a.vpp / 2; return `Vpp = highest point − lowest point = ${fmt(max, 'V', 3)} − (${fmt(min, 'V', 3)}) = <b>${fmt(a.vpp, 'V', 3)}</b>.<br>By counting: at ${fmt(vd, 'V')}/div the wave spans ${(a.vpp / vd).toFixed(2)} div, and ${(a.vpp / vd).toFixed(2)} × ${fmt(vd, 'V')} = ${fmt(a.vpp, 'V', 3)}.<br>If the channel were left on 1X with a 10X probe, it would read 10 times too small: ${fmt(a.vpp / 10, 'V', 3)}.`; } },
        { p: 'What is its DC offset (the mean level)?', type: 'num', unit: 'V', tol: 0.08, truth: () => scn.answers.offset, how: () => { const a = scn.answers, max = a.offset + a.vpp / 2, min = a.offset - a.vpp / 2; return `The offset is the middle (average) of the wave: (max + min) ÷ 2 = (${fmt(max, 'V', 3)} + (${fmt(min, 'V', 3)})) ÷ 2 = <b>${fmt(a.offset, 'V', 3)}</b>. The "Mean" row shows the same thing. You only see it with <b>DC</b> coupling.`; } },
        { p: 'What does AC coupling do to this signal?', type: 'choice', options: ['removes the DC offset', 'doubles the amplitude', 'changes the frequency'], truth: () => 'removes the DC offset', how: () => `AC coupling puts a capacitor in series with the input. A capacitor is an open gap to DC (see the RLC page), so the steady part, the ${fmt(scn.answers.offset, 'V', 3)} offset, is blocked and the wave is re-centred on 0 V. The shape, amplitude and frequency are unchanged.` },
      ],
    },
    clock: {
      howto: `<h3>How to check a clock</h3>
      <ol>
      <li><b>Bandwidth first:</b> a clock's edges contain much higher frequencies than the clock itself. Use a scope bandwidth of at least 3 to 5 times the clock frequency, or 0.35 ÷ the rise time you expect. Set <b>Bandwidth</b> to 1 GHz.</li>
      <li><b>Probe:</b> 10X probe, short ground spring, DC coupling.</li>
      <li><b>Vertical:</b> 1 V/div shows a 0 to 3.3 V logic signal nicely.</li>
      <li><b>Trigger:</b> Edge, CH1, Rising, level at about half the logic swing (about 1.65 V for 3.3 V logic).</li>
      <li><b>Horizontal:</b> show 2 or 3 cycles to check <b>frequency</b> and <b>duty cycle</b> (the % of each period spent high).</li>
      <li><b>Levels:</b> check the <b>Top</b> (high level) is close to the supply voltage and the <b>Base</b> (low level) is close to 0 V.</li>
      <li><b>Edges:</b> zoom the time base to 1 or 2 ns/div on one edge to measure <b>rise time</b> (10% to 90%) and look for overshoot or ringing.</li>
      </ol>
      <div class="note">Try the rise time again with the bandwidth at 100 MHz. The scope's own rise time (0.35 ÷ 100 MHz = 3.5 ns) adds to the clock's, so the edge looks slower than it really is.</div>`,
      qs: [
        { p: 'Clock frequency?', type: 'num', unit: 'Hz', tol: 0.02, truth: () => scn.answers.freq, how: () => { const f = scn.answers.freq, T = 1 / f; return `Period T = time from one rising edge to the next (measure at the 50% level) = ${fmt(T, 's', 3)}.<br>f = 1 ÷ T = 1 ÷ ${fmt(T, 's', 3)} = <b>${fmt(f, 'Hz', 3)}</b>.`; } },
        { p: 'Duty cycle, in %?', type: 'num', unit: '', tol: 0.04, truth: () => scn.answers.duty, how: () => { const a = scn.answers, T = 1 / a.freq, th = T * a.duty / 100; return `Duty cycle = time high ÷ period × 100, both measured at the 50% level.<br>Time high = ${fmt(th, 's', 3)}, period = ${fmt(T, 's', 3)}.<br>${fmt(th, 's', 3)} ÷ ${fmt(T, 's', 3)} × 100 = <b>${a.duty.toFixed(0)} %</b>.`; } },
        { p: 'Rise time (10–90%), measured with 1 GHz bandwidth?', type: 'num', unit: 's', tol: 0.15, truth: () => Math.sqrt(scn.answers.tr ** 2 + (0.35 / 1e9) ** 2), how: () => { const tr = scn.answers.tr, ts = 0.35 / 1e9, m = Math.sqrt(tr ** 2 + ts ** 2); return `What you see is the clock's real edge blurred by the scope's own rise time. They add as a root-sum-of-squares:<br>scope rise time = 0.35 ÷ bandwidth = 0.35 ÷ 1 GHz = ${fmt(ts, 's', 3)}<br>measured = √(real² + scope²) = √(${fmt(tr, 's', 3)}² + ${fmt(ts, 's', 3)}²) = <b>${fmt(m, 's', 3)}</b><br>The real edge is ${fmt(tr, 's', 3)}, so the scope adds only ${((m / tr - 1) * 100).toFixed(0)} %: good enough.`; } },
        { p: 'High level (Top)?', type: 'num', unit: 'V', tol: 0.04, truth: () => scn.answers.vhi, how: () => `Top is the level the signal sits at most of the time while high (the scope finds it from a histogram), so short overshoot spikes do not count. Read it from the "Top" row, or put a cursor on the flat high part: <b>${fmt(scn.answers.vhi, 'V', 3)}</b>. For 3.3 V logic it should be close to 3.3 V.` },
        { p: 'At 100 MHz bandwidth, why does the rise time look slower?', type: 'choice', options: ['the scope is too slow for the edge', 'the clock changed', 'the probe is set to 1X'], truth: () => 'the scope is too slow for the edge', how: () => { const tr = scn.answers.tr, ts = 0.35 / 100e6, m = Math.sqrt(tr ** 2 + ts ** 2); return `Scope rise time = 0.35 ÷ 100 MHz = ${fmt(ts, 's', 3)}.<br>Measured = √(${fmt(tr, 's', 3)}² + ${fmt(ts, 's', 3)}²) = ${fmt(m, 's', 3)}, almost all of it from the scope. Rule: the scope's rise time should be at least 3 to 5 times faster than the edge you measure.`; } },
      ],
    },
    pulse: {
      howto: `<h3>How to catch a pulse or glitch</h3>
      <p>Somewhere on this line, a short pulse appears only now and then. In <b>Auto</b> mode, the scope keeps drawing even with no trigger, so you only see a flash.</p>
      <ol>
      <li>Set the vertical scale to see a few volts (1 V/div) and the time base to about 100 ns/div.</li>
      <li>Trigger: Edge, CH1, Rising, level at about half the expected pulse height (1 V is safe).</li>
      <li>Switch the trigger mode to <b>Normal</b>. Now the screen only updates when a trigger happens, so the last pulse stays on screen.</li>
      <li>Or press <b>Single</b>: the scope waits for one trigger, captures it and stops. Press Single again to wait for the next one.</li>
      <li>Measure the pulse with <b>+Width</b> (measured at 50% of its height) and <b>Top</b>.</li>
      </ol>`,
      qs: [
        { p: 'Pulse width (at 50%)?', type: 'num', unit: 's', tol: 0.1, truth: () => scn.answers.width, how: () => { const a = scn.answers; return `Width is measured between the two 50% crossings: 50% of ${fmt(a.amp, 'V', 3)} = ${fmt(a.amp / 2, 'V', 3)}.<br>Width = time of falling crossing − time of rising crossing = <b>${fmt(a.width, 's', 3)}</b>. With cursors: A on the rising edge at ${fmt(a.amp / 2, 'V', 3)}, B on the falling edge, read Δt.`; } },
        { p: 'Pulse height (Top)?', type: 'num', unit: 'V', tol: 0.06, truth: () => scn.answers.amp, how: () => `Read the flat top of the pulse (the "Top" row, or a cursor): <b>${fmt(scn.answers.amp, 'V', 3)}</b>. Check the V/div: at 1 V/div that is ${(scn.answers.amp).toFixed(1)} divisions tall.` },
        { p: 'Which trigger mode keeps a rare pulse on screen?', type: 'choice', options: ['auto', 'normal or single'], truth: () => 'normal or single', how: () => `<b>Auto</b> redraws the screen even when nothing triggers, so a rare pulse is wiped out by the next empty capture. <b>Normal</b> only redraws when a trigger happens, so the last pulse stays on screen. <b>Single</b> captures one trigger and stops.` },
      ],
    },
    buffer: {
      howto: `<h3>How to check a buffer</h3>
      <p>A buffer copies its input to its output, a short time later and with stronger drive. An inverter does the same but flips it. CH1 is on the input, CH2 on the output.</p>
      <ol>
      <li>Turn on <b>CH2</b>. Use the same V/div on both (1 V/div), and DC coupling.</li>
      <li>Trigger on the <b>input</b>: CH1, Rising, 1.65 V.</li>
      <li>First look at 50 ns/div: does the output follow the input (buffer), or do the opposite (inverter)?</li>
      <li>Look at the output edges. The ringing is not real: the probe's <b>long ground clip</b> adds inductance, which forms an RLC circuit with the probe's capacitance. Change <b>Probe ground</b> to the <b>short spring</b>. The ringing goes away.</li>
      <li>Zoom to 2 to 5 ns/div. Measure the <b>propagation delay</b>: the time from the input crossing 50% to the output crossing 50%. Use the Delay row, or put cursor A on the input edge and cursor B on the output edge.</li>
      <li>Measure the output rise or fall time.</li>
      </ol>`,
      qs: [
        { p: 'Is it a buffer or an inverter?', type: 'choice', options: ['buffer', 'inverter'], truth: () => scn.answers.kind, how: () => scn.answers.kind === 'buffer' ? `When the input (CH1) rises, the output (CH2) also rises a moment later: it copies the input, so it is a <b>buffer</b>.` : `When the input (CH1) rises, the output (CH2) falls a moment later: it does the opposite, so it is an <b>inverter</b>.` },
        { p: 'Propagation delay (input 50% to output 50%)?', type: 'num', unit: 's', tol: 0.1, truth: () => scn.answers.tpd, how: () => { const t = scn.answers.tpd; return `Both signals swing 0 to 3.3 V, so 50% = 1.65 V.<br>Delay = (time the output crosses 1.65 V) − (time the input crosses 1.65 V).<br>With the input crossing at t = 0 (the trigger), the output crosses at ${fmt(t, 's', 3)}, so the delay = <b>${fmt(t, 's', 3)}</b>.`; } },
        { p: 'Output edge time (10–90%), with the short ground and 1 GHz bandwidth?', type: 'num', unit: 's', tol: 0.2, truth: () => Math.sqrt(scn.answers.trOut ** 2 + (0.35 / 1e9) ** 2), how: () => { const tr = scn.answers.trOut, ts = 0.35 / 1e9, m = Math.sqrt(tr ** 2 + ts ** 2); return `10% and 90% of 3.3 V are 0.33 V and 2.97 V. The time between them is the edge time.<br>The scope adds its own rise time (0.35 ÷ 1 GHz = ${fmt(ts, 's', 3)}): √(${fmt(tr, 's', 3)}² + ${fmt(ts, 's', 3)}²) = <b>${fmt(m, 's', 3)}</b>.`; } },
        { p: 'What caused the ringing at the start?', type: 'choice', options: ['the long probe ground lead', 'a faulty buffer', 'the trigger level'], truth: () => 'the long probe ground lead', how: () => `A long ground clip is about 15 to 20 nH of inductance. With the probe tip's capacitance of about 10 pF it forms an RLC circuit with little damping, which rings at f = 1 ÷ (2π√(LC)) ≈ 1 ÷ (2π√(18 nH × 10 pF)) ≈ 375 MHz. The short spring has far less inductance, so the ringing disappears. That proves it was the probe, not the buffer.` },
      ],
    },
    i2c: {
      howto: `<h3>How to check an I2C bus</h3>
      <p>I2C uses two wires: <b>SCL</b> (clock, on CH1) and <b>SDA</b> (data, on CH2). Both idle high through pull-up resistors, and devices pull them low. That is why the rising edges are slow and curved (an RC charge curve) and the falling edges are fast.</p>
      <ol>
      <li>Both channels at 2 V/div. Move CH1 up and CH2 down with the offsets so they don't overlap (+2 and −2 div).</li>
      <li>Time base 20 µs/div (a 100 kHz bus has 10 µs per bit). Trigger position near the left (1 div).</li>
      <li>Trigger: an edge trigger on SDA falling catches any falling data bit, not just the start. Set the trigger type to <b>I2C START</b> instead: it fires only when SDA falls <i>while SCL is high</i>.</li>
      <li>Check the levels: high near 3.3 V, low below about 0.4 V. Rising edges should reach the high level well before the clock edge.</li>
      <li><b>Decode by hand:</b> after START, read SDA each time SCL rises (data must be stable while the clock is high).
        <ul><li>Bits 1–7: the <b>address</b>, most significant bit first.</li>
        <li>Bit 8: <b>R/W</b>: 0 = write, 1 = read.</li>
        <li>Bit 9: <b>ACK</b>: the device pulls SDA low (0) to say "I'm here". If SDA stays high (1), that is a <b>NACK</b>: nobody answered, and the master stops.</li>
        <li>Then 8 <b>data</b> bits and another ACK, then STOP (SDA rises while SCL is high).</li></ul></li>
      <li>Convert the binary to hex. For example 1010000 = 0x50. Check your work with the <b>Decode</b> button.</li>
      </ol>`,
      qs: [
        { p: 'Device address (7-bit, in hex, for example 0x50)?', type: 'hex', truth: () => scn.answers.addr, how: () => { const v = parseInt(scn.answers.addr, 16), b = v.toString(2).padStart(7, '0'), b8 = '0' + b; return `Read SDA on each rising SCL edge after START. Bits 1 to 7 are: <span class="mono">${b}</span> (most significant first).<br>Add a 0 in front to make 8 bits and split into groups of 4: <span class="mono">${b8.slice(0, 4)} ${b8.slice(4)}</span>.<br>Each group is one hex digit: ${b8.slice(0, 4)} = ${parseInt(b8.slice(0, 4), 2).toString(16).toUpperCase()}, ${b8.slice(4)} = ${parseInt(b8.slice(4), 2).toString(16).toUpperCase()}, so the address = <b>${scn.answers.addr}</b>.`; } },
        { p: 'Read or write?', type: 'choice', options: ['write', 'read'], truth: () => scn.answers.rw, how: () => `Bit 8, right after the 7 address bits, is R/W. Here SDA is ${scn.answers.rw === 'read' ? '1 (high) = <b>read</b>' : '0 (low) = <b>write</b>'}.` },
        { p: 'Did the device acknowledge its address?', type: 'choice', options: ['ack', 'nack'], truth: () => scn.answers.ack, how: () => `Bit 9 is the acknowledge. The master lets go of SDA; if a device with that address exists, it pulls SDA low. Here SDA is ${scn.answers.ack === 'ack' ? '0 (low) = <b>ACK</b>: the device answered' : '1 (high) = <b>NACK</b>: nobody answered, so the master sends STOP'}.` },
        { p: 'Data byte in hex (type "none" if no data was sent)?', type: 'hex', truth: () => scn.answers.data, how: () => { if (scn.answers.data === 'none') return `The address was NACKed, so the master stopped: no data byte was sent. Answer <b>none</b>.`; const v = parseInt(scn.answers.data, 16), b = v.toString(2).padStart(8, '0'); return `After the ACK, the next 8 bits are data: <span class="mono">${b}</span>.<br>Split into groups of 4: <span class="mono">${b.slice(0, 4)} ${b.slice(4)}</span> = ${parseInt(b.slice(0, 4), 2).toString(16).toUpperCase()} and ${parseInt(b.slice(4), 2).toString(16).toUpperCase()}, so the data = <b>${scn.answers.data}</b> (${v} in decimal).`; } },
      ],
    },
  };

  function renderLesson() {
    const L = LESSONS[scn.id];
    $('howto').innerHTML = L.howto;
    const qd = $('questions');
    qd.innerHTML = '';
    L.qs.forEach((q, i) => {
      const d = document.createElement('div');
      d.className = 'q';
      const input = q.type === 'choice'
        ? `<select><option value="">choose…</option>${q.options.map(o => `<option>${o}</option>`).join('')}</select>`
        : `<input type="text" placeholder="${q.type === 'hex' ? '0x..' : 'value' + (q.unit ? ' in ' + q.unit : '')}">`;
      d.innerHTML = `<p>${i + 1}. ${q.p}</p><div class="row">${input}<button class="check">Check</button><button class="reveal">Show answer</button></div><div class="fb"></div>`;
      const inp = d.querySelector('input, select'), fb = d.querySelector('.fb');
      d.querySelector('.check').onclick = () => {
        const truth = q.truth();
        let ok, msg;
        if (q.type === 'num') { const r = Lab.checkNumber(inp.value, truth, q.tol, q.unit); ok = r.ok; msg = r.msg; }
        else if (q.type === 'hex') {
          const norm = s => { s = String(s).trim().toLowerCase(); if (s === 'none') return 'none'; s = s.replace(/^0x/, ''); const n = parseInt(s, 16); return isFinite(n) ? n : s; };
          ok = norm(inp.value) === norm(truth);
          msg = ok ? 'Correct.' : 'Not quite. Recount the bits after START, reading SDA on each rising SCL edge.';
        } else { ok = inp.value === truth; msg = ok ? 'Correct.' : 'Not quite. Look again.'; }
        fb.textContent = msg; fb.className = 'fb ' + (ok ? 'good' : 'bad');
      };
      d.querySelector('.reveal').onclick = () => {
        const t = q.truth();
        Lab.showAnswer(fb, q.type === 'num' ? (q.unit ? fmt(t, q.unit, 3) : Number(t.toPrecision(3))) : t, q.how ? q.how() : '');
      };
      qd.appendChild(d);
    });
  }

  function loadScenario(id, fresh) {
    if (!scn || scn.id !== id || fresh) scn = S.makeScenario(id);
    data = null;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.id === id));
    $('genpanel').style.display = id === 'sandbox' ? '' : 'none';
    $('newvals').style.display = id === 'sandbox' ? 'none' : '';
    // reset to defaults, then apply the scenario's deliberately messy starting point
    st.ch[0] = { on: true, vdiv: 1, offset: 0, coupling: 'DC', probe: 10 };
    st.ch[1] = { on: id === 'i2c' || id === 'buffer', vdiv: 1, offset: 0, coupling: 'DC', probe: 10 };
    Object.assign(st, { hpos: 5, bw: 1e9, longGround: false, cursors: false, decode: false });
    Object.assign(st.trig, { type: 'edge', src: 0, slope: 'rise', level: 0, mode: 'auto' });
    st.tdiv = 1e-3;
    const start = scn.messy || scn.autoset();
    applySettings(start);
    if (id === 'buffer' && st.ch[1]) st.ch[1].on = true;
    computeMeans();
    renderLesson();
    syncControls();
  }

  buildControls();
  bind();
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => loadScenario(b.dataset.id, false));
  loadScenario('sine', true);
  setInterval(() => { if (seen && !document.hidden) { acquire(); draw(); } }, 70);
})();
