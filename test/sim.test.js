// Physics/identity tests for the pure-logic simulators.
// Run from the repo root:  node --test
// No dependencies; uses only node:test + node:assert (Node 18+).
const test = require('node:test');
const assert = require('node:assert/strict');

const Lab = require('../js/common.js');
const Scope = require('../js/scope-sim.js');
const Tdr = require('../js/tdr-sim.js');
const Vna = require('../js/vna-sim.js');

const near = (a, b, tol, msg) =>
  assert.ok(Math.abs(a - b) <= tol, `${msg || 'near'}: got ${a}, want ${b} ±${tol}`);
const nearC = (a, b, tol, msg) => {
  near(a[0], b[0], tol, `${msg} (re)`);
  near(a[1], b[1], tol, `${msg} (im)`);
};

// ---------- common.js: SI parsing is how every exercise answer is graded ----------
test('parseSI reads the units learners actually type', () => {
  near(Lab.parseSI('2.5 MHz'), 2.5e6, 1, 'MHz is mega');
  near(Lab.parseSI('10n'), 10e-9, 1e-18, 'n is nano');
  near(Lab.parseSI('3.3k'), 3300, 1e-9, 'k is kilo');
  near(Lab.parseSI('-4.2 ns'), -4.2e-9, 1e-18, 'signed ns');
  assert.ok(Number.isNaN(Lab.parseSI('banana')), 'garbage is NaN, not 0');
});

test('smoothStep is a true 10-90% rise-time step', () => {
  const tr = 1e-9;
  near(Lab.smoothStep(0, tr), 0.5, 1e-6, 'midpoint at t=0');
  // 10% and 90% points sit at -tr/2 and +tr/2 by construction (sigma = tr/2.563)
  near(Lab.smoothStep(-tr / 2, tr), 0.10, 0.01, '10% at -tr/2');
  near(Lab.smoothStep(tr / 2, tr), 0.90, 0.01, '90% at +tr/2');
});

// ---------- oscilloscope ----------
test('scope bandwidth adds rise times in quadrature', () => {
  const bw = 100e6;                       // tr_scope = 0.35/bw = 3.5 ns
  near(Scope.effRise(0, { bw }), 3.5e-9, 1e-15, 'ideal edge limited by scope');
  near(Scope.effRise(3.5e-9, { bw }), 3.5e-9 * Math.SQRT2, 1e-15, 'equal edges -> sqrt(2)x');
});

test('sine is -3 dB at the scope bandwidth', () => {
  const bw = 200e6, f = bw;
  // sample at the sine peak: t = 1/(4f)
  const v = Scope.sineWave(1 / (4 * f), { f, amp: 1 }, { bw });
  near(v, 1 / Math.SQRT2, 1e-12, 'amp at f=bw');
  const vLow = Scope.sineWave(1 / (4 * 1e6), { f: 1e6, amp: 1 }, { bw });
  near(vLow, 1, 1e-4, 'well below bw passes ~unchanged');
});

test('measure() recovers frequency and Vpp of a clean clock', () => {
  const f = 10e6, dt = 1e-10, n = 4000;   // 400 ns = 4 periods
  const y = Array.from({ length: n }, (_, i) =>
    Scope.clockWave(i * dt, { f, duty: 0.5, vlo: 0, vhi: 3.3, tr: 1e-9 }, { bw: 1e9 }));
  const m = Scope.measure(y, dt);
  near(m.freq, f, f * 0.01, 'freq within 1%');
  near(m.vpp, 3.3, 0.05, 'Vpp');
});

// ---------- TDR ----------
test('rho / impedance / distance identities', () => {
  near(Tdr.rhoFromV(0.5, 0.5), 0, 1e-12, 'matched: v = vinc');
  near(Tdr.rhoFromV(1.0, 0.5), 1, 1e-12, 'open: v = 2*vinc');
  near(Tdr.rhoFromV(0, 0.5), -1, 1e-12, 'short: v = 0');
  near(Tdr.zFromRho(0), 50, 1e-12, 'rho=0 is 50 ohm');
  near(Tdr.zFromRho(1 / 3), 100, 1e-9, 'rho=1/3 is 100 ohm');
  assert.equal(Tdr.zFromRho(1), Infinity, 'rho=1 is open');
  // er=4 -> v = c/2 = 15 cm/ns; distance() takes the round-trip time,
  // so a reflection back at 2 ns came from ~15 cm away
  near(Tdr.distance(2e-9, 4), 0.1499, 1e-3, 'distance at er=4');
});

function tdrFinal(load) {
  const r = Tdr.simulate([{ z: 50, len: 1.0, er: 2.25 }], load, { tr: 100e-12 });
  return r.v[r.v.length - 1];
}

test('TDR settles at the load: open -> 1 V, short -> 0 V, matched -> 0.5 V', () => {
  near(tdrFinal(Infinity), 1.0, 0.02, 'open settles at full step');
  near(tdrFinal(0), 0.0, 0.02, 'short settles at zero');
  near(tdrFinal(50), 0.5, 0.02, 'matched stays at vinc');
  // 75 ohm load: rho = 0.2, final = vinc*(1+rho) = 0.6 V
  near(tdrFinal(75), 0.6, 0.02, '75 ohm load');
});

// ---------- VNA ----------
test('gammaOfZ: 50 ohm is 0, 75 ohm is +0.2, short is -1', () => {
  nearC(Vna.gammaOfZ(Vna.c(50)), [0, 0], 1e-12, 'matched');
  nearC(Vna.gammaOfZ(Vna.c(75)), [0.2, 0], 1e-12, '75 ohm');
  nearC(Vna.gammaOfZ(Vna.c(0)), [-1, 0], 1e-12, 'short');
});

test('SOLT calibration recovers the true device (the whole point of the lab)', () => {
  const fs = Vna.freqs(10e6, 3e9, 201);
  const cal = {
    short: Vna.measureRaw(Vna.makeDevice('short'), fs),
    open: Vna.measureRaw(Vna.makeDevice('open'), fs),
    load: Vna.measureRaw(Vna.makeDevice('load'), fs),
    thru: Vna.measureRaw(Vna.makeDevice('thru'), fs),
  };
  const terms = Vna.buildCal(cal);

  for (const [kind, p] of [
    ['r75', undefined],
    ['antenna', { R: 35, L: 12e-9, f0: 900e6 }],
    ['lpf', { fc: 1e9 }],
    ['cable', { z: 50, delay: 5e-9, lossDbPerGHzSqrt: 0.4, lossDbPerGHz: 0.1 }],
  ]) {
    const dev = Vna.makeDevice(kind, p);
    const corrected = Vna.correct(Vna.measureRaw(dev, fs), terms);
    let worst11 = 0, worst21 = 0;
    fs.forEach((f, i) => {
      const truth = dev(f);
      worst11 = Math.max(worst11, Vna.mag(Vna.sub(corrected[i].s11, truth.s11)));
      worst21 = Math.max(worst21, Vna.mag(Vna.sub(corrected[i].s21, truth.s21)));
    });
    assert.ok(worst11 < 1e-9, `${kind}: corrected S11 error ${worst11}`);
    assert.ok(worst21 < 1e-9, `${kind}: corrected S21 error ${worst21}`);
  }
});

test('uncalibrated VNA really is wrong (so calibration is not theatre)', () => {
  const fs = [1e9];
  const raw = Vna.measureRaw(Vna.makeDevice('load'), fs)[0];
  // A perfect load should read Gamma=0; directivity leakage makes it clearly nonzero.
  assert.ok(Vna.mag(raw.s11) > 0.05, `raw load |S11| = ${Vna.mag(raw.s11)}`);
});
