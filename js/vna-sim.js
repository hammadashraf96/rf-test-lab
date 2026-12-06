// VNA simulation: a one-port error model plus transmission tracking,
// SOL(T) calibration and correction. Pure logic, no DOM.
(function (root) {
  // ---------- complex numbers as [re, im] ----------
  const c = (re, im = 0) => [re, im];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const expj = th => [Math.cos(th), Math.sin(th)];
  const scale = (a, k) => [a[0] * k, a[1] * k];
  const mag = a => Math.hypot(a[0], a[1]);
  const db = a => 20 * Math.log10(Math.max(mag(a), 1e-12));
  const cexp = a => scale(expj(a[1]), Math.exp(a[0]));
  const cosh = a => scale(add(cexp(a), cexp(scale(a, -1))), 0.5);
  const sinh = a => scale(sub(cexp(a), cexp(scale(a, -1))), 0.5);
  const Z0 = 50;

  const freqs = (f0, f1, n) => Array.from({ length: n }, (_, i) => f0 + (f1 - f0) * i / (n - 1));

  // ---------- the instrument's hidden errors (what calibration removes) ----------
  // e00: directivity (leakage straight to the receiver), e11: source match (port mismatch),
  // e10e01: reflection tracking (cable loss and delay, out and back), T: transmission tracking.
  function errorTerms(f) {
    const g = f / 1e9;
    const cableLoss = Math.pow(10, -0.35 * Math.sqrt(g) / 20);     // one-way amplitude
    const tau = 1.25e-9;                                            // cable delay, one way
    return {
      e00: scale(expj(2 * Math.PI * f * 0.21e-9 + 0.7), 0.10 + 0.012 * g),
      e11: scale(expj(-2 * Math.PI * f * 0.33e-9 + 1.9), 0.12 + 0.02 * g),
      E: scale(expj(-2 * Math.PI * f * 2 * tau), cableLoss * cableLoss),
      T: scale(expj(-2 * Math.PI * f * 2.1 * tau), cableLoss * cableLoss * 0.98),
    };
  }

  // Raw reflection a VNA reads for a true reflection coefficient g
  function rawReflect(g, e) { return add(e.e00, div(mul(e.E, g), sub(c(1), mul(e.e11, g)))); }

  // ---------- devices ----------
  const gammaOfZ = z => div(sub(z, c(Z0)), add(z, c(Z0)));

  function abcdToS(A, B, C, D) {
    const Bn = scale(B, 1 / Z0), Cn = scale(C, Z0);
    const den = add(add(A, Bn), add(Cn, D));
    return {
      s11: div(sub(add(A, Bn), add(Cn, D)), den),
      s21: div(c(2), den),
    };
  }
  const abcdMul = (m, n) => [
    add(mul(m[0], n[0]), mul(m[1], n[2])), add(mul(m[0], n[1]), mul(m[1], n[3])),
    add(mul(m[2], n[0]), mul(m[3], n[2])), add(mul(m[2], n[1]), mul(m[3], n[3])),
  ];
  const seriesZ = z => [c(1), z, c(0), c(1)];
  const shuntY = y => [c(1), c(0), y, c(1)];

  // Each device returns {s11, s21} at frequency f (s21 = 0 for one-port devices)
  function makeDevice(kind, p) {
    switch (kind) {
      case 'short': return () => ({ s11: c(-1), s21: c(0) });
      case 'open': return () => ({ s11: c(1), s21: c(0) });
      case 'load': return () => ({ s11: c(0), s21: c(0) });
      case 'thru': return () => ({ s11: c(0), s21: c(1) });
      case 'r75': return () => ({ s11: gammaOfZ(c(75)), s21: c(0) });
      case 'antenna': // series RLC to ground: a resonant one-port, like a simple antenna
        return f => {
          const w = 2 * Math.PI * f;
          const L = p.L, C = 1 / (w0(p.f0) ** 2 * p.L);
          const z = c(p.R, w * L - 1 / (w * C));
          return { s11: gammaOfZ(z), s21: c(0) };
        };
      case 'cable': // 50 ohm-ish coax, with loss growing with frequency
        return f => {
          const g = f / 1e9;
          const alpha = (p.lossDbPerGHzSqrt * Math.sqrt(g) + p.lossDbPerGHz * g) / 8.686; // nepers
          const beta = 2 * Math.PI * f * p.delay;
          const gl = c(alpha, beta);
          const Z = c(p.z);
          const m = [cosh(gl), mul(Z, sinh(gl)), div(sinh(gl), Z), cosh(gl)];
          return abcdToS(...m);
        };
      case 'lpf': // 5th-order Butterworth low-pass filter (L-C-L-C-L)
        return f => {
          const w = 2 * Math.PI * f, wc = 2 * Math.PI * p.fc;
          const g = [0.618, 1.618, 2.0, 1.618, 0.618];
          let m = [c(1), c(0), c(0), c(1)];
          g.forEach((gk, i) => {
            if (i % 2 === 0) m = abcdMul(m, seriesZ(c(0, w * gk * Z0 / wc)));
            else m = abcdMul(m, shuntY(c(0, w * gk / (Z0 * wc))));
          });
          return abcdToS(...m);
        };
    }
  }
  const w0 = f0 => 2 * Math.PI * f0;

  // Raw measurement of a device across frequency: what the VNA reads before correction
  function measureRaw(dev, fs) {
    return fs.map(f => {
      const e = errorTerms(f), s = dev(f);
      return { s11: rawReflect(s.s11, e), s21: mul(e.T, s.s21) };
    });
  }

  // ---------- calibration ----------
  // Solve the 3 error terms from raw measurements of ideal short, open and load
  function solveOnePort(mS, mO, mL) {
    const e00 = mL;
    const a = sub(mO, e00), b = sub(mS, e00);
    const e11 = div(add(a, b), sub(a, b));
    const E = mul(a, sub(c(1), e11));
    return { e00, e11, E };
  }
  function correctReflect(m, k) {
    const d = sub(m, k.e00);
    return div(d, add(k.E, mul(k.e11, d)));
  }

  // cal = {short:[raw], open:[raw], load:[raw], thru:[raw]} (arrays over frequency)
  function buildCal(cal) {
    const n = cal.short.length;
    const terms = [];
    for (let i = 0; i < n; i++) {
      const k = solveOnePort(cal.short[i].s11, cal.open[i].s11, cal.load[i].s11);
      k.T = cal.thru ? cal.thru[i].s21 : null;
      terms.push(k);
    }
    return terms;
  }
  function correct(raw, terms) {
    return raw.map((r, i) => ({
      s11: correctReflect(r.s11, terms[i]),
      s21: terms[i].T ? div(r.s21, terms[i].T) : r.s21,
    }));
  }

  const api = { c, add, sub, mul, div, mag, db, expj, freqs, errorTerms, makeDevice, measureRaw, solveOnePort, correctReflect, buildCal, correct, gammaOfZ };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VnaSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
