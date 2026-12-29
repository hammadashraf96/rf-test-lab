/* Water-in-a-pipe simulations.
   Water.Loop  : a closed pipe loop with a pump or piston, a valve (R), a heavy water wheel (L)
                 and a rubber membrane (C). Solves L dI/dt + R I + q/C = V(t) live.
   Water.Line  : a long pipe that carries pressure waves (a transmission line), solved cell by cell.
   Water.Strobe: a spinning wheel seen under a flashing light (aliasing).
   Water.Ratio : pressure and power in and out of a pipe, in dB. */
(function () {
  const INK = '#f8f4ff', QUIET = '#d3c4ea', WALL = '#f2b632', WATER = '#2374b8', WATER_D = '#6fe3f5',
    PALE = '#17406f', ACC = '#ff9a5c', PINK = '#ff7ab8', GREEN = '#8ff0b4', RED = '#ff9f8f', GRID = '#43246d';

  const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setup(canvas, W, H) {
    const r = window.devicePixelRatio || 1;
    canvas.width = W * r; canvas.height = H * r;
    const x = canvas.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0);
    return x;
  }
  // Every picture has a wide and a slim shape. The slim one is for phones, so the whole scene stays in view.
  function shape(o, wide, slim) {
    const set = (s) => { o.slim = s === slim; [o.W, o.H] = s; o.x = setup(o.cv, o.W, o.H); o.x.slim = o.slim; o.cv.style.maxWidth = o.slim ? '460px' : ''; if (o.p) o.draw(0); };
    set(wide); new ResizeObserver(() => { const w = o.cv.parentElement.clientWidth, s = w < 620 ? slim : wide; if (w && o.W !== s[0]) set(s); }).observe(o.cv.parentElement);
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function si(v, unit, d) {
    if (!isFinite(v)) return '∞ ' + unit;
    if (v === 0) return '0 ' + unit;
    const p = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f']];
    const a = Math.abs(v);
    for (const [m, s] of p) if (a >= m * 0.9995) return (v / m).toPrecision(d || 3).replace(/\.?0+$/, '') + ' ' + s + unit;
    return v.toExponential(2) + ' ' + unit;
  }
  function label(x, t, px, py, opt) {
    opt = opt || {};
    x.font = (opt.bold ? '600 ' : '') + ((opt.size || 13) + (x.slim ? 2.5 : 0.5)) + 'px Sono, Sono Greek, sans-serif';
    x.fillStyle = opt.color || INK; x.textAlign = opt.align || 'center'; x.textBaseline = 'alphabetic';
    x.fillText(t, px, py);
  }
  function arrowHead(x, px, py, ang, col, s) {
    s = s || 9; x.save(); x.translate(px, py); x.rotate(ang); x.fillStyle = col;
    x.beginPath(); x.moveTo(s, 0); x.lineTo(-s * 0.7, -s * 0.6); x.lineTo(-s * 0.7, s * 0.6); x.closePath(); x.fill(); x.restore();
  }

  /* ================= LOOP ================= */
  class Loop {
    constructor(canvas, o) {
      this.cv = canvas; shape(this, [900, 470], [400, 712]); Lab.whileSeen(canvas, t => this.frame(t), () => { this.last = null; });
      this.p = Object.assign({
        parts: { R: true, L: true, C: true }, mode: 'ac', V: 1, f: 0.16, R: 1, L: 1, C: 1,
        on: true, open: false, short: false, speed: 1, real: false, units: false, showGround: true, plot: true
      }, o || {});
      this.reset(); this.hist = []; this.theta = 0; this.flowOff = 0; this.pumpAng = 0;
      this.running = !STILL; this.last = null;

    }
    set(k) { Object.assign(this.p, k); }
    reset() { this.q = 0; this.I = 0; this.t = 0; this.ta = 0; this.hist = []; this.vL = 0; }
    eff() {
      const p = this.p;
      let R = p.parts.R ? p.R : (p.real ? 1e-3 : 0.02);
      if (p.short) R = p.real ? 1e-3 : 0.03;
      if (p.open) R = 1e12;
      const L = p.parts.L ? p.L : (p.real ? 1e-15 : 1e-4);
      const C = p.parts.C ? p.C : 1e12;
      return { R, L, C };
    }
    src(t) {
      const p = this.p;
      if (p.mode === 'dc') return p.on ? p.V : 0;
      return p.V * Math.sin(2 * Math.PI * p.f * t);
    }
    // seconds of circuit time per second of animation
    scale() {
      const p = this.p;
      if (!p.real) return p.speed;
      const { L, C } = this.eff();
      const f0 = (p.parts.L && p.parts.C) ? 1 / (2 * Math.PI * Math.sqrt(L * C)) : 0;
      let fmax = Math.max(f0, p.mode === 'ac' ? p.f : 0);
      if (!fmax) { const R = this.eff().R; fmax = p.parts.C ? 1 / (2 * Math.PI * R * C) : R / (2 * Math.PI * L); }
      return p.speed * 0.3 / fmax;
    }
    step(dtA) {
      const p = this.p, { R, L, C } = this.eff();
      const dT = dtA * this.scale();
      const w = Math.max(1 / Math.sqrt(L * C), p.mode === 'ac' ? 2 * Math.PI * p.f : 0, 1e-30);
      const n = clamp(Math.ceil(dT * w / 0.05), 1, 400), h = dT / n;
      for (let i = 0; i < n; i++) {
        const t1 = this.t + h, V0 = this.src(this.t), V1 = this.src(t1);
        // theta method on [q, I]: q' = I, I' = (V - R I - q/C) / L.
        // Trapezoidal (th = 0.5, no artificial damping); backward Euler when the loop is stiff (tiny wheel).
        const th = h * R / L > 1 ? 1 : 0.5, e = 1 - th;
        const a11 = 1, a12 = -h * th, a21 = h * th / (L * C), a22 = 1 + h * th * R / L;
        const b1 = this.q + h * e * this.I, b2 = this.I + h / L * (e * (V0 - R * this.I - this.q / C) + th * V1);
        const det = a11 * a22 - a12 * a21;
        const q1 = (b1 * a22 - a12 * b2) / det, I1 = (a11 * b2 - a21 * b1) / det;
        this.vL = L * (I1 - this.I) / h;
        this.q = q1; this.I = I1; this.t = t1;
      }
      this.ta += dtA;
      const vs = this.src(this.t);
      this.hist.push([this.ta, vs, this.I, this.q / C]);
      while (this.hist.length && this.hist[0][0] < this.ta - 10) this.hist.shift();
    }
    frame(ts) {
      if (!this.cv.isConnected) return;
      const dt = this.last == null ? 0 : Math.min(0.05, (ts - this.last) / 1000);
      this.last = ts;
      if (this.running && dt > 0) this.step(dt);
      this.draw(this.running ? dt : 0);
      if (this.onframe) this.onframe(this);

    }
    // reference flow for drawing: the most flow the valve allows
    iRef() { const p = this.p; const R = p.parts.R ? p.R : (p.real ? 1 : 1); return Math.max(1e-30, p.V / R); }
    path() {
      const g = this.slim ? { x0: 70, x1: 318, y0: 100, y1: 470, valve: 135, wheel: 245, arrow: 215, flow: 300, ground: 120 } : { x0: 120, x1: 750, y0: 92, y1: 292, valve: 300, wheel: 520, arrow: 450, flow: 450, ground: 230 };
      g.mid = (g.y0 + g.y1) / 2; g.len = 2 * (g.x1 - g.x0) + 2 * (g.y1 - g.y0); return g;
    }
    at(s) { // point on loop at arc length s, clockwise from bottom-left going up
      const { x0, x1, y0, y1, len } = this.path(); s = ((s % len) + len) % len;
      const hgt = y1 - y0, wid = x1 - x0;
      if (s < hgt) return [x0, y1 - s, 'v'];
      s -= hgt; if (s < wid) return [x0 + s, y0, 'h'];
      s -= wid; if (s < hgt) return [x1, y0 + s, 'v'];
      s -= hgt; return [x1 - s, y1, 'h'];
    }
    draw(dt) {
      const x = this.x, p = this.p, W = this.W, { R, L, C } = this.eff();
      const G = this.path(), { x0, x1, y0, y1 } = G, pw = 26, slim = this.slim;
      x.clearRect(0, 0, W, this.H); x.fillStyle = '#1a0833'; x.fillRect(0, 0, W, this.H);
      const vs = this.src(this.t), vR = this.I * R, vC = this.q / C, vL = vs - vR - vC;
      const iN = this.I / this.iRef(); // normalised flow
      // pipe
      x.lineJoin = 'round'; x.lineCap = 'butt';
      x.strokeStyle = WALL; x.lineWidth = pw + 6;
      x.beginPath(); x.moveTo(x0, y1); x.lineTo(x0, y0); x.lineTo(x1, y0); x.lineTo(x1, y1); x.closePath(); x.stroke();
      x.strokeStyle = WATER; x.lineWidth = pw;
      x.beginPath(); x.moveTo(x0, y1); x.lineTo(x0, y0); x.lineTo(x1, y0); x.lineTo(x1, y1); x.closePath(); x.stroke();
      // short-circuit bypass
      if (p.short) {
        const bl = G.valve - (slim ? 44 : 70), br = G.valve + (slim ? 44 : 70);
        x.strokeStyle = WALL; x.lineWidth = 18; x.beginPath(); x.moveTo(bl, y0); x.lineTo(bl, 24); x.lineTo(br, 24); x.lineTo(br, y0); x.stroke();
        x.strokeStyle = WATER; x.lineWidth = 12; x.beginPath(); x.moveTo(bl, y0); x.lineTo(bl, 24); x.lineTo(br, 24); x.lineTo(br, y0); x.stroke();
        label(x, slim ? 'SHORT: an empty bypass' : 'SHORT: a bypass pipe round the valve, with nothing in it', br + (slim ? 14 : 20), 22, { color: RED, bold: true, align: 'left' });
      }
      // moving water: dots
      this.flowOff += iN * 110 * dt * (p.real ? 1 : 1);
      if (Math.abs(iN) > 0) {
        const { len } = this.path();
        x.fillStyle = '#fff';
        for (let s = 0; s < len; s += 22) {
          const [px, py] = this.at(s + this.flowOff);
          if (this.hideDot(px, py)) continue;
          x.beginPath(); x.arc(px, py, 2.6, 0, 7); x.fill();
        }
      }
      // flow arrows
      const dir = Math.sign(this.I);
      if (Math.abs(iN) > 0.02) {
        const a = clamp(Math.abs(iN), 0.25, 1.4);
        arrowHead(x, G.arrow, y1, dir > 0 ? Math.PI : 0, ACC, 9 + 5 * a);
      }
      this.drawSource(vs);
      if (p.parts.R || p.open) this.drawValve(R);
      if (p.parts.L) this.drawWheel(dt, iN);
      if (p.parts.C) this.drawMembrane(vC);
      if (p.showGround) this.drawGround();
      // gauges
      const g = [];
      g.push(slim ? ['Pump', vs, 150, 250] : ['Pump', vs, x0 - 92, 200]);
      if (p.parts.R) g.push(['across valve', vR, G.valve + (slim ? 4 : 0), y0 + 60]);
      if (p.parts.L) g.push(['across wheel', vL, G.wheel, y0 + 60]);
      if (p.parts.C) g.push(['across membrane', vC, slim ? 215 : 660, slim ? 392 : 200]);
      g.forEach(([n, v, gx, gy]) => this.gauge(gx, gy, n, v));
      // flow meter
      const fm = this.p.units ? si(this.I, 'A') : this.I.toFixed(2);
      label(x, `Flow (current): ${fm}`, G.flow, y1 + 40, { bold: true, color: ACC });
      if (p.open) label(x, 'OPEN: the pipe is blocked, so no water can flow', slim ? 200 : 450, y1 + (slim ? 86 : 60), { color: RED, bold: true });
      if (Math.abs(iN) > 3) label(x, 'Flow is off the scale!', slim ? 200 : 450, y1 + (slim ? 86 : 60), { color: RED, bold: true });
      if (p.plot) this.drawPlot();
      if (p.real) label(x, `Slowed down ${si(1 / this.scale(), '×').replace(' ×', '×')}`, W - 12, slim ? y1 + 62 : 18, { align: 'right', size: 12, color: QUIET });
    }
    hideDot(px, py) {
      const p = this.p, G = this.path();
      if (p.parts.L && Math.hypot(px - G.wheel, py - G.y0) < 34) return true;
      if (p.parts.C && Math.abs(px - G.x1) < 5 && Math.abs(py - G.mid) < 40) return true;
      if (Math.abs(px - G.x0) < 5 && Math.abs(py - G.mid) < 38) return true;
      return false;
    }
    gauge(gx, gy, name, v) {
      const x = this.x, Vr = Math.max(1e-30, this.p.V), r = 22;
      const a = clamp(v / Vr, -1.6, 1.6) / 1.6 * (Math.PI * 0.75);
      x.fillStyle = '#2b1150'; x.strokeStyle = QUIET; x.lineWidth = 1.5;
      x.beginPath(); x.arc(gx, gy, r, 0, 7); x.fill(); x.stroke();
      x.strokeStyle = GRID; x.lineWidth = 1;
      for (let k = -4; k <= 4; k++) { const b = -Math.PI / 2 + k * Math.PI * 0.75 / 4; x.beginPath(); x.moveTo(gx + Math.cos(b) * (r - 5), gy + Math.sin(b) * (r - 5)); x.lineTo(gx + Math.cos(b) * r, gy + Math.sin(b) * r); x.stroke(); }
      const b = -Math.PI / 2 + a;
      x.strokeStyle = v >= 0 ? WATER_D : PINK; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + Math.cos(b) * (r - 4), gy + Math.sin(b) * (r - 4)); x.stroke();
      label(x, name, gx, gy + r + 14, { size: 11.5, color: QUIET });
      label(x, (this.p.units ? si(v, 'V') : v.toFixed(2)), gx, gy + r + 28, { size: 12, bold: true });
    }
    drawSource(vs) {
      const x = this.x, p = this.p, G = this.path(), cx = G.x0, cy = G.mid, tx = cx + (this.slim ? 26 : 44);
      if (p.mode === 'dc') {
        x.fillStyle = '#2b1150'; x.strokeStyle = WALL; x.lineWidth = 3;
        x.beginPath(); x.arc(cx, cy, 34, 0, 7); x.fill(); x.stroke();
        this.pumpAng += (p.on && this.running ? 1 : 0) * 0.08 * Math.sign(p.V || 1);
        x.strokeStyle = WATER_D; x.lineWidth = 3;
        for (let k = 0; k < 6; k++) { const b = this.pumpAng + k * Math.PI / 3; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(b) * 26, cy + Math.sin(b) * 26); x.stroke(); }
        label(x, p.on ? 'Steady pump (DC)' : 'Pump off', tx, cy + (this.slim ? 76 : 60), { bold: true, size: 12, align: 'left' });
      } else {
        // piston in a cylinder that joins the left pipe
        const off = clamp(vs / Math.max(1e-30, p.V), -1, 1) * 18;
        x.fillStyle = PALE; x.strokeStyle = WALL; x.lineWidth = 3;
        x.fillRect(cx - 30, cy - 34, 60, 68); x.strokeRect(cx - 30, cy - 34, 60, 68);
        x.fillStyle = '#c9b9e2'; x.fillRect(cx - 28, cy - 6 + off, 56, 12);
        x.fillRect(cx - 4, cy + off - 60, 8, 54);
        x.fillStyle = WATER; x.fillRect(cx - 28, cy - 32, 56, 26 + off);
        label(x, 'Piston pump (AC)', tx, cy + (this.slim ? 76 : 60), { bold: true, size: 12, align: 'left' });
      }
    }
    drawValve(R) {
      const x = this.x, p = this.p, cx = this.path().valve, cy = this.path().y0;
      // opening fraction: wide open for small R, shut for large R
      const Rn = p.real ? R / Math.max(1e-30, Math.sqrt(this.eff().L / this.eff().C) || 1) : R;
      let open = p.open ? 0 : clamp(1 / (1 + Rn), 0.04, 0.96);
      x.fillStyle = '#c9b9e2';
      const gate = (1 - open) * 26;
      x.fillRect(cx - 7, cy - 13, 14, gate);
      x.strokeStyle = WALL; x.lineWidth = 2; x.beginPath(); x.moveTo(cx, cy - 16); x.lineTo(cx, cy - 34); x.moveTo(cx - 14, cy - 34); x.lineTo(cx + 14, cy - 34); x.stroke();
      label(x, p.open ? 'Valve shut' : 'Valve (R)', cx, cy - 42, { bold: true, size: 12 });
      if (p.open) { x.strokeStyle = RED; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 12, cy - 12); x.lineTo(cx + 12, cy + 12); x.moveTo(cx + 12, cy - 12); x.lineTo(cx - 12, cy + 12); x.stroke(); }
    }
    drawWheel(dt, iN) {
      const x = this.x, cx = this.path().wheel, cy = this.path().y0, r = 30;
      this.theta += iN * 2.2 * dt;
      x.fillStyle = PALE; x.strokeStyle = WALL; x.lineWidth = 3;
      x.beginPath(); x.arc(cx, cy, r + 4, 0, 7); x.fill(); x.stroke();
      const heavy = this.p.real ? 4 : clamp(2 + Math.log2(this.p.L + 1) * 2, 2, 9);
      x.strokeStyle = '#ffe59a'; x.lineWidth = heavy;
      x.beginPath(); x.arc(cx, cy, r - 3, 0, 7); x.stroke();
      x.lineWidth = 3;
      for (let k = 0; k < 8; k++) { const b = this.theta + k * Math.PI / 4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(b) * (r - 3), cy + Math.sin(b) * (r - 3)); x.stroke(); }
      x.fillStyle = '#ffe59a'; x.beginPath(); x.arc(cx, cy, 5, 0, 7); x.fill();
      label(x, this.slim ? 'Water wheel (L)' : 'Heavy water wheel (L)', cx, cy - 44, { bold: true, size: 12 });
    }
    drawMembrane(vC) {
      const x = this.x, cx = this.path().x1, cy = this.path().mid, side = this.slim ? 'right' : 'left', tx = cx + (this.slim ? -44 : 44), Vr = Math.max(1e-30, this.p.V);
      const b = clamp(vC / Vr, -1.7, 1.7) * 18;
      // chamber
      x.fillStyle = WATER; x.strokeStyle = WALL; x.lineWidth = 3;
      x.beginPath(); x.ellipse(cx, cy, 34, 40, 0, 0, 7); x.fill(); x.stroke();
      // membrane: water pushed in from the top (clockwise flow goes down the right side) bulges it down
      x.strokeStyle = PINK; x.lineWidth = 4;
      x.beginPath(); x.moveTo(cx - 33, cy); x.quadraticCurveTo(cx, cy + 2 * b, cx + 33, cy); x.stroke();
      label(x, 'Rubber', tx, cy - 8, { bold: true, size: 12, align: side });
      label(x, 'membrane (C)', tx, cy + 8, { bold: true, size: 12, align: side });
      label(x, 'no water', tx, cy + 30, { size: 11, color: QUIET, align: side });
      label(x, 'gets through', tx, cy + 44, { size: 11, color: QUIET, align: side });
    }
    drawGround() {
      const x = this.x, gx = this.path().ground, y1 = this.path().y1;
      x.strokeStyle = WALL; x.lineWidth = 8; x.beginPath(); x.moveTo(gx, y1 + 14); x.lineTo(gx, y1 + 26); x.stroke();
      x.fillStyle = PALE; x.strokeStyle = WALL; x.lineWidth = 2; x.fillRect(gx - 26, y1 + 26, 52, 22); x.strokeRect(gx - 26, y1 + 26, 52, 22);
      label(x, 'Ground: the 0 reference', gx, y1 + 64, { size: 11, color: QUIET });
    }
    drawPlot() {
      const x = this.x, slim = this.slim, X0 = slim ? 12 : 40, X1 = this.W - X0, Y0 = slim ? 616 : 380, Y1 = Y0 + 82, h = this.hist;
      x.fillStyle = '#24103f'; x.fillRect(X0, Y0, X1 - X0, Y1 - Y0); x.strokeStyle = GRID; x.strokeRect(X0, Y0, X1 - X0, Y1 - Y0);
      const ym = (Y0 + Y1) / 2; x.beginPath(); x.moveTo(X0, ym); x.lineTo(X1, ym); x.stroke();
      if (!h.length) return;
      const tEnd = this.ta, Vr = Math.max(1e-30, this.p.V), Ir = this.iRef();
      const line = (idx, sc, col) => {
        x.strokeStyle = col; x.lineWidth = 2; x.beginPath();
        h.forEach((r, i) => { const px = X1 - (tEnd - r[0]) / 10 * (X1 - X0), py = ym - clamp(r[idx] / sc, -1.8, 1.8) * (Y1 - Y0) / 4; i ? x.lineTo(px, py) : x.moveTo(px, py); });
        x.stroke();
      };
      line(1, Vr, '#c9b9e2'); line(3, Vr, PINK); line(2, Ir, ACC);
      label(x, 'Last 10 s:', X0 + 4, Y0 - (slim ? 26 : 6), { align: 'left', size: 11.5, color: QUIET });
      label(x, '— pump pressure', X0 + (slim ? 80 : 74), Y0 - (slim ? 26 : 6), { align: 'left', size: 11.5, color: '#c9b9e2' });
      label(x, '— flow (current)', X0 + (slim ? 4 : 190), Y0 - 6, { align: 'left', size: 11.5, color: ACC });
      if (this.p.parts.C) label(x, '— membrane pressure', X0 + (slim ? 134 : 304), Y0 - 6, { align: 'left', size: 11.5, color: PINK });
    }
  }

  /* ================= LINE (pressure waves in a long pipe) ================= */
  class Line {
    constructor(canvas, o) {
      this.cv = canvas; shape(this, [900, 470], [400, 470]); Lab.whileSeen(canvas, t => this.frame(t), () => { this.last = null; });
      this.N = 341; // nodes, 2 px apart
      this.p = Object.assign({
        Z0: 50, load: 'match', RL: 100, sig: 'pulse', period: 120, loss: 0, section: false, Zs: 100, secA: 0.45, secB: 0.65,
        speed: 3, showEnv: false, showPorts: false, er: 4, lenCm: 30
      }, o || {});
      this.reset();
      this.running = !STILL;

    }
    set(k) { const old = JSON.stringify([this.p.Z0, this.p.section, this.p.Zs, this.p.secA, this.p.secB]); Object.assign(this.p, k); if (JSON.stringify([this.p.Z0, this.p.section, this.p.Zs, this.p.secA, this.p.secB]) !== old) this.buildZ(); }
    buildZ() {
      const p = this.p, N = this.N; this.Z = new Float64Array(N - 1);
      for (let i = 0; i < N - 1; i++) { const f = i / (N - 1); this.Z[i] = p.section && f >= p.secA && f < p.secB ? p.Zs : p.Z0; }
    }
    reset() {
      const N = this.N; this.V = new Float64Array(N); this.I = new Float64Array(N - 1); this.n = 0;
      this.env = new Float64Array(N); this.envMin = new Float64Array(N);
      this.tr = []; this.p2 = []; this.buildZ();
    }
    vs(n) {
      const p = this.p;
      if (p.sig === 'step') return 2 * clamp(n / 10, 0, 1);
      if (p.sig === 'pulse') return 2 * Math.exp(-Math.pow((n - 40) / 11, 2));
      const ramp = clamp(n / (2 * p.period), 0, 1);
      return 2 * ramp * Math.sin(2 * Math.PI * n / p.period);
    }
    ZL() { const p = this.p; return p.load === 'open' ? Infinity : p.load === 'short' ? 0 : p.load === 'match' ? p.Z0 : p.RL; }
    tick() {
      const p = this.p, N = this.N, V = this.V, I = this.I, Z = this.Z, a = p.loss;
      for (let i = 0; i < N - 1; i++) I[i] = (I[i] - (V[i + 1] - V[i]) / Z[i]) * (1 - a);
      const Vs = this.vs(this.n + 1), Rs = p.Z0;
      // source node (half cell)
      { const C0 = 1 / (2 * Z[0]); V[0] = (V[0] * (C0 - 1 / (2 * Rs)) + Vs / Rs - I[0]) / (C0 + 1 / (2 * Rs)); }
      for (let i = 1; i < N - 1; i++) { const Cn = (1 / Z[i - 1] + 1 / Z[i]) / 2; V[i] += (I[i - 1] - I[i]) / Cn; }
      { const CN = 1 / (2 * Z[N - 2]), zl = this.ZL();
        if (zl === 0) V[N - 1] = 0;
        else if (!isFinite(zl)) V[N - 1] += I[N - 2] / CN;
        else V[N - 1] = (V[N - 1] * (CN - 1 / (2 * zl)) + I[N - 2]) / (CN + 1 / (2 * zl)); }
      this.n++;
      // records: inlet (port 1) and outlet (port 2)
      this.tr.push(V[0]); this.p2.push(V[N - 1]);
      const keep = 4 * N; if (this.tr.length > keep) { this.tr.shift(); this.p2.shift(); }
      for (let i = 0; i < N; i++) { this.env[i] = Math.max(this.env[i] * 0.9995, Math.abs(V[i])); }
    }
    frame() {
      if (!this.cv.isConnected) return;
      if (this.running) for (let k = 0; k < this.p.speed; k++) this.tick();
      this.draw();
      if (this.onframe) this.onframe(this);

    }
    gamma() { const z = this.ZL(), z0 = this.p.Z0; return !isFinite(z) ? 1 : (z - z0) / (z + z0); }
    draw() {
      const x = this.x, p = this.p, N = this.N, V = this.V, W = this.W;
      x.clearRect(0, 0, W, this.H); x.fillStyle = '#1a0833'; x.fillRect(0, 0, W, this.H);
      const slim = this.slim, X0 = slim ? 92 : 110, dx = slim ? 246 / (N - 1) : 2, yc = 210, back = slim ? -18 : 0;
      // pressure curve above the pipe
      const top = 40, bot = 140, ym = (top + bot) / 2;
      x.strokeStyle = GRID; x.lineWidth = 1; x.strokeRect(X0, top, (N - 1) * dx, bot - top);
      x.beginPath(); x.moveTo(X0, ym); x.lineTo(X0 + (N - 1) * dx, ym); x.stroke();
      label(x, 'Pressure along the pipe (voltage)', X0, top - 8, { align: 'left', size: 12, color: QUIET });
      if (p.showEnv) {
        x.fillStyle = 'rgba(111,227,245,0.18)'; x.beginPath();
        for (let i = 0; i < N; i++) x.lineTo(X0 + i * dx, ym - clamp(this.env[i], 0, 2.2) * 22);
        for (let i = N - 1; i >= 0; i--) x.lineTo(X0 + i * dx, ym + clamp(this.env[i], 0, 2.2) * 22);
        x.fill();
      }
      x.strokeStyle = WATER_D; x.lineWidth = 2; x.beginPath();
      for (let i = 0; i < N; i++) { const py = ym - clamp(V[i], -2.2, 2.2) * 22; i ? x.lineTo(X0 + i * dx, py) : x.moveTo(X0 + i * dx, py); }
      x.stroke();
      // the pipe, coloured by pressure; width shows impedance (narrow = high Z)
      for (let i = 0; i < N - 1; i++) {
        const z = this.Z[i], hw = clamp(16 * Math.sqrt(50 / z), 5, 30);
        const v = clamp((V[i] + V[i + 1]) / 2, -2, 2);
        x.fillStyle = v >= 0 ? `rgb(${Math.round(24 + 80 * v / 2)},${Math.round(72 + 150 * v / 2)},${Math.round(124 + 120 * v / 2)})` : `rgb(${Math.round(24 - 210 * v / 2)},${Math.round(72 - 40 * v / 2)},${Math.round(124 - 60 * v / 2)})`;
        x.fillRect(X0 + i * dx, yc - hw, dx + 0.6, 2 * hw);
        x.fillStyle = WALL; x.fillRect(X0 + i * dx, yc - hw - 3, dx + 0.6, 3); x.fillRect(X0 + i * dx, yc + hw, dx + 0.6, 3);
      }
      // source: piston + matched inlet valve
      x.fillStyle = PALE; x.strokeStyle = WALL; x.lineWidth = 3; x.save(); x.translate(back, 0); x.fillRect(30, yc - 34, 60, 68); x.strokeRect(30, yc - 34, 60, 68);
      const off = clamp(this.vs(this.n) / 2, -1, 1) * 16;
      x.fillStyle = '#c9b9e2'; x.fillRect(36 + 14 + off, yc - 32, 10, 64);
      x.fillRect(4, yc - 4, 46 + off, 8);
      x.fillStyle = WALL; x.fillRect(90, yc - 16, 20, 4); x.fillRect(90, yc + 12, 20, 4); x.restore();
      label(x, 'Piston', 60 + back, yc + 52, { size: 12, bold: true });
      label(x, '+ matched inlet', slim ? 4 : 60, yc + (slim ? 70 : 67), { size: 11, color: QUIET, align: slim ? 'left' : 'center' });
      // load end
      const xe = X0 + (N - 1) * dx, zl = this.ZL(), hwE = clamp(16 * Math.sqrt(50 / this.Z[N - 2]), 5, 30);
      const side = slim ? 'right' : 'center', tx = slim ? W - 6 : xe + (p.load === 'open' ? 4 : 28);
      if (p.load === 'open') { x.fillStyle = WALL; x.fillRect(xe, yc - hwE - 6, 10, 2 * hwE + 12); label(x, 'Closed valve', tx, yc + hwE + 26, { size: 12, bold: true, align: side }); label(x, '(open circuit)', tx, yc + hwE + 41 + (slim ? 3 : 0), { size: 11, color: QUIET, align: side }); }
      else if (p.load === 'short') { x.fillStyle = PALE; x.strokeStyle = WALL; x.lineWidth = 2; x.fillRect(xe, yc - 70, 56, 140); x.strokeRect(xe, yc - 70, 56, 140); label(x, 'Big tank', tx, yc + 90, { size: 12, bold: true, align: side }); label(x, '(short circuit)', tx, yc + 105 + (slim ? 3 : 0), { size: 11, color: QUIET, align: side }); }
      else {
        x.strokeStyle = WALL; x.lineWidth = 2; x.beginPath(); x.moveTo(xe, yc - 12); x.lineTo(xe + 20, yc + 12); x.lineTo(xe + 20, yc - 12); x.lineTo(xe, yc + 12); x.closePath(); x.stroke();
        x.fillStyle = PALE; x.fillRect(xe + 22, yc - 50, 34, 100); x.strokeRect(xe + 22, yc - 50, 34, 100);
        label(x, p.load === 'match' ? 'Matched valve' : 'Valve ' + Math.round(zl) + ' Ω', tx, yc + 70, { size: 12, bold: true, align: side });
        label(x, p.load === 'match' ? `(${p.Z0} Ω load)` : '(resistor load)', tx, yc + 85 + (slim ? 3 : 0), { size: 11, color: QUIET, align: side });
      }
      if (p.section) { const xa = X0 + p.secA * (N - 1) * dx, xb = X0 + p.secB * (N - 1) * dx; label(x, `${p.Zs > p.Z0 ? 'Narrower' : 'Wider'} section: ${Math.round(p.Zs)} Ω`, (xa + xb) / 2, yc - 44, { size: 12, bold: true }); }
      label(x, `Pipe: Z0 = ${p.Z0} Ω`, X0 + 60, yc + 52, { size: 12, color: QUIET });
      // wavelength ruler in sine mode
      if (p.sig === 'sine') {
        const L = p.period * dx, xr = X0 + 20;
        x.strokeStyle = ACC; x.lineWidth = 2; x.beginPath(); x.moveTo(xr, yc + 80); x.lineTo(xr + L, yc + 80); x.moveTo(xr, yc + 72); x.lineTo(xr, yc + 88); x.moveTo(xr + L, yc + 72); x.lineTo(xr + L, yc + 88); x.stroke();
        label(x, 'one wavelength λ', xr + L / 2, yc + 100, { size: 12, color: ACC, bold: true });
      }
      // inlet trace (what a TDR or VNA port sees)
      const T0 = 330, T1 = 462, tx0 = slim ? 12 : 110, tx1 = slim ? 388 : 790, tm = T1 - 20;
      x.fillStyle = '#24103f'; x.fillRect(tx0, T0, tx1 - tx0, T1 - T0); x.strokeStyle = GRID; x.strokeRect(tx0, T0, tx1 - tx0, T1 - T0);
      const sc = (T1 - T0 - 30) / 2.2;
      x.beginPath(); x.moveTo(tx0, tm); x.lineTo(tx1, tm); x.stroke();
      x.setLineDash([4, 4]); x.beginPath(); x.moveTo(tx0, tm - sc); x.lineTo(tx1, tm - sc); x.stroke(); x.setLineDash([]);
      const n = this.tr.length, span = 4 * N;
      const tl = (arr, col, f) => { x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); arr.forEach((v, i) => { const px = tx0 + i / span * (tx1 - tx0), py = tm - clamp(f(v, i), -0.9, 2.1) * sc; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
      if (p.showPorts) {
        tl(this.tr, PINK, (v, i) => v - this.vs(this.n - n + i + 1) / 2 + 0.0);
        tl(this.p2, GREEN, v => v);
        label(x, '— echo back at port 1 (S11)', tx0 + 6, T0 + 16, { align: 'left', size: 12, color: PINK });
        label(x, '— arriving at port 2 (S21)', tx0 + (slim ? 6 : 230), T0 + (slim ? 35 : 16), { align: 'left', size: 12, color: GREEN });
      } else {
        tl(this.tr, WATER_D, v => v);
        label(x, slim ? 'Pressure at the inlet: what a TDR shows' : 'Pressure gauge at the inlet over time (this is what a TDR shows)', tx0 + 6, T0 + 16, { align: 'left', size: 12, color: QUIET });
      }
      label(x, '1 = the incoming wave', tx1 - 6, tm - sc - 4, { align: 'right', size: 11, color: QUIET });
    }
  }

  /* ================= STROBE (aliasing) ================= */
  class Strobe {
    constructor(canvas, o) {
      this.cv = canvas; shape(this, [900, 360], [400, 600]); Lab.whileSeen(canvas, t => this.frame(t), () => { this.last = null; });
      this.p = Object.assign({ f: 1.2, fs: 5 }, o || {});
      this.t = 0; this.held = 0; this.lastS = -1; this.last = null; this.running = !STILL;

    }
    set(k) { Object.assign(this.p, k); }
    frame(ts) {
      if (!this.cv.isConnected) return;
      const dt = this.last == null ? 0 : Math.min(0.05, (ts - this.last) / 1000); this.last = ts;
      if (this.running) this.t += dt;
      const k = Math.floor(this.t * this.p.fs); if (k !== this.lastS) { this.lastS = k; this.held = k / this.p.fs; this.flash = 1; }
      this.draw(); if (this.onframe) this.onframe(this);

    }
    wheel(cx, cy, ang, title, sub) {
      const x = this.x, r = 90;
      x.fillStyle = PALE; x.strokeStyle = WALL; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, r + 6, 0, 7); x.fill(); x.stroke();
      x.strokeStyle = '#ffe59a'; x.lineWidth = 4;
      for (let k = 0; k < 4; k++) { const b = ang + k * Math.PI / 2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(b) * r, cy + Math.sin(b) * r); x.stroke(); }
      x.fillStyle = RED; x.beginPath(); x.arc(cx + Math.cos(ang) * (r - 10), cy + Math.sin(ang) * (r - 10), 10, 0, 7); x.fill();
      label(x, title, cx, cy + r + 34, { bold: true });
      label(x, sub, cx, cy + r + 52, { size: 12, color: QUIET });
    }
    draw() {
      const x = this.x; x.fillStyle = '#1a0833'; x.fillRect(0, 0, this.W, this.H);
      const p = this.p;
      const slim = this.slim;
      this.wheel(slim ? 200 : 230, slim ? 120 : 150, 2 * Math.PI * p.f * this.t - Math.PI / 2, 'The real wheel', `${p.f.toFixed(2)} turns per second`);
      this.flash = (this.flash || 0) * 0.85;
      x.fillStyle = `rgba(255,236,160,${0.22 * this.flash})`; if (slim) x.fillRect(10, 305, 380, 215); else x.fillRect(450, 10, 440, 290);
      const fa = p.f - p.fs * Math.round(p.f / p.fs);
      this.wheel(slim ? 200 : 670, slim ? 412 : 150, 2 * Math.PI * p.f * this.held - Math.PI / 2, 'What the flashing light shows', `looks like ${fa >= 0 ? '' : '−'}${Math.abs(fa).toFixed(2)} turns per second${fa < 0 ? ' (backwards!)' : ''}`);
    }
  }

  /* ================= RATIO (decibels) ================= */
  class Ratio {
    constructor(canvas, o) {
      this.cv = canvas; shape(this, [900, 320], [400, 400]); Lab.whileSeen(canvas, t => this.frame(t), () => { this.last = null; });
      this.p = Object.assign({ ratio: 0.5 }, o || {}); this.t = 0; this.last = null; this.running = !STILL;

    }
    set(k) { Object.assign(this.p, k); }
    frame(ts) {
      if (!this.cv.isConnected) return;
      const dt = this.last == null ? 0 : Math.min(0.05, (ts - this.last) / 1000); this.last = ts; if (this.running) this.t += dt;
      this.draw(); if (this.onframe) this.onframe(this);
    }
    draw() {
      const x = this.x, r = this.p.ratio; x.fillStyle = '#1a0833'; x.fillRect(0, 0, this.W, this.H);
      const slim = this.slim, yc = slim ? 84 : 120, a = slim ? 40 : 120, b = slim ? 360 : 780, m = (a + b) / 2, top = slim ? 126 : 170;
      x.strokeStyle = WALL; x.lineWidth = 36; x.beginPath(); x.moveTo(a, yc); x.lineTo(b, yc); x.stroke();
      x.strokeStyle = WATER; x.lineWidth = 30; x.beginPath(); x.moveTo(a, yc); x.lineTo(b, yc); x.stroke();
      // a lossy section in the middle
      x.fillStyle = '#c9b9e2'; const g = (1 - r) * 24; x.fillRect(m - 6, yc - 15, 12, g);
      label(x, slim ? 'Something that loses pressure' : 'Something that loses pressure (a long hose, a valve, a cable)', m, yc - 34, { size: 12, color: QUIET });
      // dots moving: speed shows flow; same flow everywhere, the pressure drops
      x.fillStyle = '#fff';
      for (let s = 0; s < b - a; s += 24) { const px = a + ((s + this.t * 70 * Math.sqrt(r)) % (b - a)); x.beginPath(); x.arc(px, yc, 2.6, 0, 7); x.fill(); }
      // gauges as bars
      const bar = (cx, v, t) => {
        x.fillStyle = '#2b1150'; x.fillRect(cx - 30, top, 60, 110); x.fillStyle = WATER_D; x.fillRect(cx - 30, top + 110 - 110 * v, 60, 110 * v);
        x.strokeStyle = QUIET; x.lineWidth = 1; x.strokeRect(cx - 30, top, 60, 110); label(x, t, cx, top + 130, { size: 12, bold: true });
      };
      bar(slim ? 80 : 180, 1, 'Pressure in'); bar(slim ? 320 : 720, r, 'Pressure out');
      const dbv = 20 * Math.log10(Math.max(r, 1e-6)), pw = r * r;
      if (slim) {
        const db = Math.abs(dbv) < 0.05 ? '0.0' : dbv.toFixed(1); label(x, `Pressure ratio ${r.toFixed(3)} is ${db} dB`, m, 300, { bold: true, size: 15 }); label(x, `Power ratio ${pw.toFixed(3)} is ${db} dB`, m, 328, { bold: true, size: 15 });
        label(x, 'Power goes as pressure squared,', m, 358, { size: 12, color: QUIET }); label(x, 'so both give the same dB number.', m, 378, { size: 12, color: QUIET }); return;
      }
      label(x, `Pressure (voltage) ratio ${r.toFixed(3)}  →  ${dbv.toFixed(1)} dB`, 450, 210, { bold: true, size: 15 });
      label(x, `Power ratio ${pw.toFixed(3)} (power goes as pressure squared)  →  ${(10 * Math.log10(Math.max(pw, 1e-12))).toFixed(1)} dB`, 450, 236, { size: 13 });
      label(x, 'Same dB number either way: 20 log of the pressure ratio = 10 log of the power ratio', 450, 262, { size: 12, color: QUIET });
    }
  }

  window.Water = { Loop, Line, Strobe, Ratio, si };
})();
