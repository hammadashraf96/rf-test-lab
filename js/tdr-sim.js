// TDR simulation: a step travels down a chain of lossless transmission-line segments
// and reflects at every impedance change. Pure logic, no DOM.
(function (root) {
  const C0 = 299792458; // speed of light, m/s

  // segments: [{z: ohms, len: metres, er: dielectric constant}]
  // load: ohms (Infinity = open, 0 = short)
  // opts: {rs: source ohms, vs: step volts, tr: rise time s, tEnd: s}
  function simulate(segments, load, opts) {
    const rs = opts.rs ?? 50, vs = opts.vs ?? 1, tr = opts.tr ?? 35e-12;
    const delays = segments.map(s => s.len * Math.sqrt(s.er) / C0);
    const D = delays.reduce((a, b) => a + b, 0);
    const tEnd = opts.tEnd ?? Math.max(2.6 * D, 1e-9);
    const dt = Math.max(0.5e-12, D / 3000);
    const Z = [];
    segments.forEach((s, i) => {
      const n = Math.max(1, Math.round(delays[i] / dt));
      for (let k = 0; k < n; k++) Z.push(s.z);
    });
    const N = Z.length;
    let fwd = new Float64Array(N), bwd = new Float64Array(N);
    const steps = Math.ceil(tEnd / dt);
    const v = new Float64Array(steps);
    const gs = (rs - Z[0]) / (rs + Z[0]);
    const inj = vs * Z[0] / (rs + Z[0]);
    const gl = load === Infinity ? 1 : (load - Z[N - 1]) / (load + Z[N - 1]);
    const G = new Float64Array(Math.max(0, N - 1));
    for (let j = 0; j < N - 1; j++) G[j] = (Z[j + 1] - Z[j]) / (Z[j + 1] + Z[j]);
    let nf = new Float64Array(N), nb = new Float64Array(N);
    for (let k = 0; k < steps; k++) {
      nf.fill(0); nb.fill(0);
      for (let j = 0; j < N - 1; j++) {
        const a = fwd[j], b = bwd[j + 1], g = G[j];
        if (a === 0 && b === 0) continue;
        nf[j + 1] = (1 + g) * a - g * b;
        nb[j] = g * a + (1 - g) * b;
      }
      const bIn = bwd[0];
      nf[0] = inj + gs * bIn;
      v[k] = nf[0] + bIn;
      nb[N - 1] = gl * fwd[N - 1];
      let tmp = fwd; fwd = nf; nf = tmp;
      tmp = bwd; bwd = nb; nb = tmp;
    }
    // apply the finite rise time: smooth the ideal step response with a Gaussian
    const sig = tr / 2.563 / dt;
    let out = v;
    if (sig > 0.3) {
      const half = Math.ceil(4 * sig);
      const ker = [];
      let ks = 0;
      for (let i = -half; i <= half; i++) { const w = Math.exp(-0.5 * (i / sig) ** 2); ker.push(w); ks += w; }
      out = new Float64Array(steps);
      for (let k = 0; k < steps; k++) {
        let acc = 0;
        for (let i = -half; i <= half; i++) {
          let idx = k + i;
          // before t=0 the line is at 0 V; after the end, hold the last value
          const val = idx < 0 ? 0 : v[Math.min(steps - 1, idx)];
          acc += ker[i + half] * val;
        }
        out[k] = acc / ks;
      }
    }
    return { dt, v: out, vinc: vs / 2, D, tEnd: steps * dt };
  }

  // Reflection coefficient and impedance from a TDR voltage, referenced to a 50 ohm system
  function rhoFromV(v, vinc) { return v / vinc - 1; }
  function zFromRho(rho, z0 = 50) { return rho >= 0.999 ? Infinity : z0 * (1 + rho) / (1 - rho); }
  function distance(t, er) { return C0 / Math.sqrt(er) * t / 2; }

  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  // Mystery devices for the exercises
  function makeExercise(id) {
    const e = { id };
    switch (id) {
      case 'openshort': {
        const len = pick([0.6, 0.9, 1.2, 1.5, 1.8, 2.4]);
        const end = pick(['open', 'short']);
        e.name = 'Exercise 1: Open or short?';
        e.er = 2.25; // solid polyethylene coax, v = 20 cm/ns
        e.segments = [{ z: 50, len, er: 2.25 }];
        e.load = end === 'open' ? Infinity : 0;
        e.tr = 100e-12;
        e.answers = { end, len };
        break;
      }
      case 'thru': {
        const r = pick([50, 50, 25, 33, 75, 100]);
        e.name = 'Exercise 2: Thru or termination?';
        e.er = 2.25;
        e.segments = [{ z: 50, len: 1.0, er: 2.25 }];
        e.load = r;
        e.tr = 100e-12;
        e.answers = { r, matched: r === 50 ? 'yes' : 'no', rho: (r - 50) / (r + 50) };
        break;
      }
      case 'step': {
        const zx = pick([35, 40, 60, 65, 70]);
        const lx = pick([0.02, 0.03, 0.04, 0.05]);
        e.name = 'Exercise 3: Find a bad trace section';
        e.er = 4.0; // FR-4, v = 15 cm/ns
        e.segments = [{ z: 50, len: 0.10, er: 4 }, { z: zx, len: lx, er: 4 }, { z: 50, len: 0.10, er: 4 }];
        e.load = 50;
        e.tr = 35e-12;
        e.answers = { zx, lx, pos: 0.10 };
        break;
      }
      case 'lumped': {
        const kind = pick(['capacitive', 'inductive']);
        const pos = pick([0.04, 0.06, 0.08, 0.10]);
        e.name = 'Exercise 4: Via or bond wire?';
        e.er = 4.0;
        const feat = kind === 'capacitive' ? { z: 25, len: 0.0025, er: 4 } : { z: 95, len: 0.003, er: 4 };
        e.segments = [{ z: 50, len: pos, er: 4 }, feat, { z: 50, len: 0.12, er: 4 }];
        e.load = 50;
        e.tr = 35e-12;
        e.answers = { kind, pos };
        break;
      }
      case 'resolution': {
        e.name = 'Exercise 5: Rise time and resolution';
        e.er = 4.0;
        e.segments = [{ z: 50, len: 0.05, er: 4 }, { z: 30, len: 0.002, er: 4 }, { z: 50, len: 0.008, er: 4 }, { z: 30, len: 0.002, er: 4 }, { z: 50, len: 0.08, er: 4 }];
        e.load = 50;
        e.tr = 200e-12;
        e.answers = {};
        break;
      }
      default: { // sandbox
        e.name = 'Sandbox: build a line';
        e.er = 4.0;
        e.segments = [{ z: 50, len: 0.05, er: 4 }, { z: 75, len: 0.03, er: 4 }, { z: 50, len: 0.05, er: 4 }];
        e.load = Infinity;
        e.tr = 35e-12;
        e.answers = {};
      }
    }
    return e;
  }

  const api = { simulate, rhoFromV, zFromRho, distance, makeExercise, C0 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TdrSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
