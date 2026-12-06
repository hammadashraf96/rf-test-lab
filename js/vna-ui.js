// VNA lab: calibration workflow, plots, Smith chart and exercises.
(function () {
  const { fmt, parseSI, pick, randn } = Lab;
  const V = VnaSim;
  const $ = id => document.getElementById(id);

  // hidden, randomised devices for this session
  let P;
  function newDevices() {
    P = {
      antenna: { R: pick([35, 40, 45, 55, 62]), L: 8e-9, f0: pick([1.9e9, 2.45e9, 3.5e9, 5.2e9]) },
      cable: { z: 50, delay: pick([3e-9, 4e-9, 5e-9]), lossDbPerGHzSqrt: pick([0.25, 0.3, 0.4]), lossDbPerGHz: 0.05 },
      lpf: { fc: pick([2e9, 2.5e9, 3e9, 4e9]) },
    };
  }
  newDevices();

  const st = { f0: 0.1e9, f1: 10e9, n: 201, ifbw: 1e3, conn: 'load', trace: 's11', fmt: 'logmag', corr: true, marker: 5e9 };
  const cal = { short: null, open: null, load: null, thru: null };
  let terms = null, fs = null, raw = null;

  const DEV = {
    short: 'Short standard', open: 'Open standard', load: 'Load standard (50 Ω)', thru: 'Thru (port 1 to port 2)',
    antenna: 'DUT: antenna', r75: 'DUT: 75 Ω resistor', cable: 'DUT: coax cable (2-port)', lpf: 'DUT: low-pass filter (2-port)',
  };
  function device(k) { return V.makeDevice(k, P[k] || {}); }

  function sweep() {
    fs = V.freqs(st.f0, st.f1, st.n);
    const sigma = 2e-4 * Math.sqrt(st.ifbw / 1e3);
    raw = V.measureRaw(device(st.conn), fs).map(r => ({
      s11: V.add(r.s11, [sigma * randn(), sigma * randn()]),
      s21: V.add(r.s21, [sigma * randn(), sigma * randn()]),
    }));
    $('sweeptime').textContent = 'Sweep time ≈ ' + fmt(st.n / st.ifbw * 1.2, 's') + ' (more points or a narrower IF bandwidth = slower but less noise)';
    draw();
  }

  function shown() {
    if (terms && st.corr) return V.correct(raw, terms);
    return raw;
  }

  // ---------- plots ----------
  const rc = $('rect'), rx = rc.getContext('2d');
  const sc = $('smith'), sx = sc.getContext('2d');
  const RW = 1000, RH = 420, SW = 420;
  (function size() {
    const r = window.devicePixelRatio || 1;
    rc.width = RW * r; rc.height = RH * r; rx.setTransform(r, 0, 0, r, 0, 0);
    sc.width = SW * r; sc.height = SW * r; sx.setTransform(r, 0, 0, r, 0, 0);
  })();
  const ML = 60, MR = 16, MT = 16, MB = 40;

  function draw() {
    const d = shown();
    const key = st.trace;
    const vals = d.map(p => st.fmt === 'phase' ? Math.atan2(p[key][1], p[key][0]) * 180 / Math.PI : V.db(p[key]));
    let ya, yb;
    if (st.fmt === 'phase') { ya = -180; yb = 180; }
    else {
      const mn = Math.min(...vals.filter(isFinite)), mx = Math.max(...vals.filter(isFinite));
      yb = Math.min(10, Math.ceil((mx + 1) / 10) * 10); ya = Math.max(-100, Math.floor((mn - 1) / 10) * 10);
      if (yb - ya < 20) ya = yb - 20;
    }
    const X = f => ML + (f - st.f0) / (st.f1 - st.f0) * (RW - ML - MR);
    const Y = v => MT + (1 - (v - ya) / (yb - ya)) * (RH - MT - MB);
    rx.fillStyle = '#fff'; rx.fillRect(0, 0, RW, RH);
    rx.font = '12px system-ui, sans-serif'; rx.strokeStyle = '#e6e3da'; rx.fillStyle = '#5f5e5a';
    const ystep = st.fmt === 'phase' ? 45 : (yb - ya > 60 ? 20 : 10);
    for (let v = ya; v <= yb + 1e-9; v += ystep) {
      rx.beginPath(); rx.moveTo(ML, Y(v) + .5); rx.lineTo(RW - MR, Y(v) + .5); rx.stroke();
      rx.textAlign = 'right'; rx.fillText(v + (st.fmt === 'phase' ? '°' : ' dB'), ML - 6, Y(v) + 4);
    }
    for (let i = 0; i <= 10; i++) {
      const f = st.f0 + i / 10 * (st.f1 - st.f0);
      rx.beginPath(); rx.moveTo(X(f) + .5, MT); rx.lineTo(X(f) + .5, RH - MB); rx.stroke();
      rx.textAlign = 'center'; rx.fillText(fmt(f, 'Hz'), X(f), RH - MB + 16);
    }
    rx.fillText('Frequency', (ML + RW - MR) / 2, RH - 6);
    rx.strokeStyle = key === 's11' ? '#2b6fd6' : '#c2185b'; rx.lineWidth = 2; rx.beginPath();
    vals.forEach((v, i) => { const y = Y(Math.max(ya, Math.min(yb, v))); if (i === 0) rx.moveTo(X(fs[i]), y); else rx.lineTo(X(fs[i]), y); });
    rx.stroke();
    // marker
    const mi = nearest(st.marker);
    rx.fillStyle = '#e65100';
    const mxp = X(fs[mi]), myp = Y(Math.max(ya, Math.min(yb, vals[mi])));
    rx.beginPath(); rx.moveTo(mxp, myp - 2); rx.lineTo(mxp - 7, myp - 14); rx.lineTo(mxp + 7, myp - 14); rx.fill();
    rx.textAlign = 'left'; rx.fillStyle = '#1f1f1d';
    rx.fillText(`${st.trace.toUpperCase()} ${st.fmt === 'phase' ? 'phase' : 'log mag'}  ·  ${terms && st.corr ? 'CORRECTED (calibration on)' : 'RAW (no calibration)'}`, ML + 6, MT + 14);

    drawSmith(d, mi);
    const p = d[mi];
    const z = V.mul(V.c(50), V.div(V.add(V.c(1), p.s11), V.sub(V.c(1), p.s11)));
    $('mkout').textContent =
      `Marker ${fmt(fs[mi], 'Hz')}\n` +
      `S11: ${V.db(p.s11).toFixed(2)} dB, ${(Math.atan2(p.s11[1], p.s11[0]) * 180 / Math.PI).toFixed(1)}°   |Γ| ${V.mag(p.s11).toFixed(3)}   Z ≈ ${z[0].toFixed(1)} ${z[1] >= 0 ? '+' : '−'} j${Math.abs(z[1]).toFixed(1)} Ω\n` +
      `S21: ${V.db(p.s21).toFixed(2)} dB, ${(Math.atan2(p.s21[1], p.s21[0]) * 180 / Math.PI).toFixed(1)}°`;
  }

  function nearest(f) { let b = 0; fs.forEach((x, i) => { if (Math.abs(x - f) < Math.abs(fs[b] - f)) b = i; }); return b; }

  function drawSmith(d, mi) {
    const R = SW / 2 - 20, cx = SW / 2, cy = SW / 2;
    sx.fillStyle = '#fff'; sx.fillRect(0, 0, SW, SW);
    sx.save();
    sx.beginPath(); sx.arc(cx, cy, R, 0, 2 * Math.PI); sx.clip();
    sx.strokeStyle = '#e6e3da'; sx.lineWidth = 1;
    for (const r of [0.2, 0.5, 1, 2, 5]) { const rr = R / (1 + r); sx.beginPath(); sx.arc(cx + R * r / (1 + r), cy, rr, 0, 2 * Math.PI); sx.stroke(); }
    for (const x of [0.2, 0.5, 1, 2, 5]) {
      const rr = R / x;
      sx.beginPath(); sx.arc(cx + R, cy - rr, rr, 0, 2 * Math.PI); sx.stroke();
      sx.beginPath(); sx.arc(cx + R, cy + rr, rr, 0, 2 * Math.PI); sx.stroke();
    }
    sx.beginPath(); sx.moveTo(cx - R, cy); sx.lineTo(cx + R, cy); sx.stroke();
    sx.strokeStyle = '#2b6fd6'; sx.lineWidth = 2; sx.beginPath();
    d.forEach((p, i) => { const x = cx + p.s11[0] * R, y = cy - p.s11[1] * R; if (i === 0) sx.moveTo(x, y); else sx.lineTo(x, y); });
    sx.stroke();
    sx.restore();
    sx.strokeStyle = '#8a877d'; sx.lineWidth = 1.2; sx.beginPath(); sx.arc(cx, cy, R, 0, 2 * Math.PI); sx.stroke();
    const m = d[mi].s11;
    sx.fillStyle = '#e65100'; sx.beginPath(); sx.arc(cx + m[0] * R, cy - m[1] * R, 5, 0, 2 * Math.PI); sx.fill();
    sx.fillStyle = '#5f5e5a'; sx.font = '11px system-ui, sans-serif'; sx.textAlign = 'center';
    sx.fillText('Short', cx - R + 16, cy - 6); sx.fillText('Open', cx + R - 16, cy - 6); sx.fillText('50 Ω', cx, cy - 6);
    sx.fillText('Inductive (upper half)', cx, cy - R + 30); sx.fillText('Capacitive (lower half)', cx, cy + R - 22);
  }

  rc.addEventListener('pointerdown', ev => { mark(ev); rc.setPointerCapture(ev.pointerId); rc._drag = true; });
  rc.addEventListener('pointermove', ev => { if (rc._drag) mark(ev); });
  rc.addEventListener('pointerup', () => { rc._drag = false; });
  function mark(ev) { const r = rc.getBoundingClientRect(); const x = (ev.clientX - r.left) / r.width * RW; st.marker = st.f0 + (x - ML) / (RW - ML - MR) * (st.f1 - st.f0); draw(); }

  // ---------- calibration workflow ----------
  function calStatus() {
    ['short', 'open', 'load', 'thru'].forEach(k => $('c_' + k).classList.toggle('done', !!cal[k]));
    $('apply').disabled = !(cal.short && cal.open && cal.load);
    $('calstate').textContent = terms ? 'Calibration ON (' + (terms[0].T ? 'SOL + thru' : 'SOL, one port only') + ')' : 'Not calibrated: you are seeing raw, uncorrected data';
    $('calstate').className = 'status ' + (terms ? 'ok' : 'wait');
  }
  ['short', 'open', 'load', 'thru'].forEach(k => $('c_' + k).onclick = () => {
    sweep();
    cal[k] = raw.map(r => ({ s11: r.s11.slice(), s21: r.s21.slice() }));
    cal._fs = fs.slice();
    calStatus();
  });
  $('apply').onclick = () => { terms = V.buildCal(cal); st.corr = true; $('corr').checked = true; calStatus(); draw(); };
  $('clearcal').onclick = () => { cal.short = cal.open = cal.load = cal.thru = null; terms = null; calStatus(); draw(); };

  // ---------- controls ----------
  $('conn').innerHTML = Object.entries(DEV).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('conn').value = st.conn;
  $('conn').onchange = e => { st.conn = e.target.value; sweep(); };
  $('trace').onchange = e => { st.trace = e.target.value; draw(); };
  $('fmt').onchange = e => { st.fmt = e.target.value; draw(); };
  $('corr').onchange = e => { st.corr = e.target.checked; draw(); };
  $('ifbw').onchange = e => { st.ifbw = +e.target.value; sweep(); };
  $('npts').onchange = e => { changeSetup({ n: +e.target.value }); };
  $('fset').onclick = () => {
    const a = parseSI($('fa').value), b = parseSI($('fb').value);
    if (a > 0 && b > a) changeSetup({ f0: a, f1: b });
  };
  function changeSetup(o) {
    Object.assign(st, o);
    if (terms || cal.short) {
      cal.short = cal.open = cal.load = cal.thru = null; terms = null;
      $('setupnote').textContent = 'Frequency setup changed, so the calibration was cleared. A calibration is only valid for the exact frequencies it was measured at.';
    }
    calStatus(); sweep();
  }
  $('newvals').onclick = () => { newDevices(); sweep(); Lab.clearFeedback($('questions')); };

  // ---------- exercises ----------
  const QS = [
    { p: 'Connect the LOAD standard with no calibration. What is the raw |S11| at 5 GHz, in dB? (Use the marker.)', type: 'num', unit: 'dB', tol: 0.08, truth: () => { const e = V.errorTerms(5e9); return V.db(V.add(e.e00, V.c(0))); } },
    { p: 'Calibrate (short, open, load, thru, then Apply). Reconnect the LOAD to verify. What do you see now?', type: 'choice', options: ['a very low S11, below −40 dB', 'the same as before', 'a dip at one frequency'], truth: () => 'a very low S11, below −40 dB' },
    { p: 'Measure the antenna (calibrated). At what frequency is it best matched (lowest S11)?', type: 'num', unit: 'Hz', tol: 0.03, truth: () => P.antenna.f0 },
    { p: 'What is its return loss at that frequency? (Enter the S11 value in dB, for example −18.)', type: 'num', unit: 'dB', tol: 0.08, truth: () => { const g = V.gammaOfZ(V.c(P.antenna.R)); return V.db(g); } },
    { p: 'Measure the 75 Ω resistor (calibrated). What is S11 in dB?', type: 'num', unit: 'dB', tol: 0.04, truth: () => V.db(V.gammaOfZ(V.c(75))) },
    { p: 'Measure the coax cable. What is its insertion loss (S21) at 5 GHz, in dB?', type: 'num', unit: 'dB', tol: 0.1, truth: () => V.db(V.makeDevice('cable', P.cable)(5e9).s21) },
    { p: 'Measure the low-pass filter. At what frequency is S21 down by 3 dB?', type: 'num', unit: 'Hz', tol: 0.05, truth: () => P.lpf.fc },
    { p: 'Try a mistake: clear the calibration, then press "Measure as OPEN" while the SHORT is connected, and "Measure as SHORT" while the OPEN is connected. Apply, then connect the SHORT. Where does it appear on the Smith chart?', type: 'choice', options: ['on the right (it looks like an open)', 'on the left (correct)', 'in the centre'], truth: () => 'on the right (it looks like an open)' },
  ];
  (function renderQs() {
    const qd = $('questions');
    QS.forEach((q, i) => {
      const d = document.createElement('div'); d.className = 'q';
      const input = q.type === 'choice' ? `<select><option value="">choose…</option>${q.options.map(o => `<option>${o}</option>`).join('')}</select>` : `<input type="text" placeholder="value in ${q.unit}">`;
      d.innerHTML = `<p>${i + 1}. ${q.p}</p><div class="row">${input}<button class="check">Check</button><button class="reveal">Show answer</button></div><div class="fb"></div>`;
      const inp = d.querySelector('input, select'), fb = d.querySelector('.fb');
      d.querySelector('.check').onclick = () => {
        const truth = q.truth();
        let ok, msg;
        if (q.type === 'num') {
          const txt = q.unit === 'dB' ? inp.value.replace(/db/i, '') : inp.value;
          const r = Lab.checkNumber(txt, truth, q.tol, q.unit === 'dB' ? '' : q.unit);
          ok = r.ok; msg = ok ? 'Correct. The true value is ' + (q.unit === 'dB' ? truth.toFixed(1) + ' dB' : fmt(truth, q.unit)) + '.' : r.msg;
        } else { ok = inp.value === truth; msg = ok ? 'Correct.' : 'Not quite. Look again.'; }
        fb.textContent = msg; fb.className = 'fb ' + (ok ? 'good' : 'bad');
      };
      d.querySelector('.reveal').onclick = () => { const t = q.truth(); fb.textContent = 'Answer: ' + (typeof t === 'number' ? (q.unit === 'dB' ? t.toFixed(1) + ' dB' : fmt(t, q.unit)) : t); fb.className = 'fb shown'; };
      qd.appendChild(d);
    });
  })();

  calStatus();
  sweep();
})();
