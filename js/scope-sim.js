// Oscilloscope simulation: signal sources, triggering and measurements.
// Pure logic, no DOM, so it can be tested in Node.
(function (root) {
  const L = (typeof module !== 'undefined' && module.exports) ? require('./common.js') : root.Lab;
  const { smoothStep, randn, pick, randRange } = L;

  // ---------- signal building blocks ----------

  // Effective rise time seen on screen: the signal's own edge combined with the scope's bandwidth
  function effRise(tr, env) {
    const trScope = 0.35 / env.bw;
    return Math.sqrt(tr * tr + trScope * trScope);
  }

  // Damped ringing that a long probe ground lead adds after each edge
  // (the lead's inductance and the probe's capacitance form an underdamped RLC circuit)
  function ringing(dt) {
    if (dt <= 0) return 0;
    return 0.28 * Math.exp(-dt / 2.5e-9) * Math.sin(2 * Math.PI * 320e6 * dt);
  }

  // Square/clock wave with finite edges
  function clockWave(t, o, env) {
    const T = 1 / o.f;
    const tt = t - (o.delay || 0);
    const k = Math.floor(tt / T);
    const tr = effRise(o.tr, env);
    let sum = 0, ring = 0;
    for (let n = k - 1; n <= k + 1; n++) {
      const r = tt - n * T;
      const fl = r - o.duty * T;
      sum += smoothStep(r, tr) - smoothStep(fl, tr);
      if (env.longGround) ring += ringing(r) - ringing(fl);
    }
    const d = o.vhi - o.vlo;
    if (o.invert) return o.vhi - d * sum - d * ring;
    return o.vlo + d * sum + d * ring;
  }

  function sineWave(t, o, env) {
    const g = 1 / Math.sqrt(1 + Math.pow(o.f / env.bw, 2));
    return o.amp * g * Math.sin(2 * Math.PI * o.f * t + (o.phase || 0)) + (o.offset || 0);
  }

  function triangleWave(t, o) {
    const p = ((t * o.f) % 1 + 1) % 1;
    return o.amp * (4 * Math.abs(p - 0.5) - 1) + (o.offset || 0);
  }

  // ---------- I2C ----------
  // Build SCL and SDA transition lists for one I2C write or read of one data byte.
  function buildI2C(addr, rw, data, ack, bitTime) {
    const Tb = bitTime;
    const scl = [], sda = []; // [time, level]
    const t0 = 10e-6;
    sda.push([t0, 0]);                 // START: SDA falls while SCL is high
    const ts = t0 + Tb / 2;
    scl.push([ts, 0]);
    const bits = [];
    for (let i = 6; i >= 0; i--) bits.push((addr >> i) & 1);
    bits.push(rw);
    bits.push(ack ? 0 : 1);            // 9th bit: ACK (0) from the device, or NACK (1)
    if (ack) {
      for (let i = 7; i >= 0; i--) bits.push((data >> i) & 1);
      bits.push(0);                    // ACK for the data byte
    }
    let sdaLevel = 0;
    bits.forEach((b, i) => {
      const tb = ts + i * Tb;
      if (b !== sdaLevel) { sda.push([tb + Tb / 4, b]); sdaLevel = b; }
      scl.push([tb + Tb / 2, 1]);
      scl.push([tb + Tb, 0]);
    });
    const tEnd = ts + bits.length * Tb;
    if (sdaLevel !== 0) { sda.push([tEnd + Tb / 4, 0]); }
    scl.push([tEnd + Tb / 2, 1]);
    sda.push([tEnd + 0.75 * Tb, 1]);   // STOP: SDA rises while SCL is high
    return { scl, sda, bits, end: tEnd + Tb };
  }

  // Open-drain bus: falls fast, rises slowly through the pull-up resistor (RC curve)
  function busLevel(list, t, vdd, tauRise, tFall) {
    let lo = -1, hi = list.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (list[mid][0] <= t) lo = mid; else hi = mid - 1; }
    if (lo < 0) return vdd;
    const [tt, lev] = list[lo];
    const dt = t - tt;
    if (lev === 1) return vdd * (1 - Math.exp(-dt / tauRise));
    return vdd * Math.max(0, 1 - dt / tFall) * (dt < tFall ? 1 : 0);
  }

  // ---------- scenarios ----------
  function makeScenario(id) {
    const s = { id, hidden: {} };
    const h = s.hidden;
    switch (id) {
      case 'sandbox': {
        s.name = 'Sandbox: function generator';
        s.gen = { shape: 'sine', f: 1e3, amp: 1, offset: 0, noise: 0.01 };
        s.period = 1e-3;
        s.minFeature = 1e-5;
        s.refresh = () => { s.period = 1 / s.gen.f; s.minFeature = s.period / 50; };
        s.ch = [
          (t, env) => {
            const g = s.gen;
            let v;
            if (g.shape === 'sine') v = sineWave(t, { f: g.f, amp: g.amp, offset: g.offset }, env);
            else if (g.shape === 'square') v = clockWave(t, { f: g.f, duty: 0.5, vlo: -g.amp, vhi: g.amp, tr: Math.min(5e-9, 0.05 / g.f) }, env) + g.offset;
            else v = triangleWave(t, g);
            return v + g.noise * g.amp * randn();
          },
          () => 0,
        ];
        s.autoset = () => ({ vdiv: [pickVdiv(2 * s.gen.amp + 2 * Math.abs(s.gen.offset)), 1], tdiv: pickTdiv(3 / s.gen.f), level: s.gen.offset, src: 0 });
        break;
      }
      case 'sine': {
        s.name = 'Exercise 1: Trigger a sine wave';
        h.f = pick([1.2e3, 1.5e3, 2.2e3, 3.3e3, 4.7e3, 6.8e3]);
        h.amp = pick([0.8, 1.2, 1.5, 2.0, 2.5]);      // peak volts
        h.offset = pick([0.5, 1.0, -0.5, 1.5, -1.0]);
        s.period = 1 / h.f;
        s.minFeature = s.period / 50;
        s.ch = [(t, env) => sineWave(t, { f: h.f, amp: h.amp, offset: h.offset }, env) + 0.01 * randn(), () => 0];
        s.answers = { freq: h.f, vpp: 2 * h.amp, offset: h.offset };
        s.autoset = () => ({ vdiv: [pickVdiv(2 * h.amp + 2 * Math.abs(h.offset)), 1], tdiv: pickTdiv(3 / h.f), level: h.offset, src: 0 });
        s.messy = { vdiv: [5, 1], tdiv: 10e-6, level: 4, src: 0, probe: [1, 10], coupling: ['AC', 'DC'] };
        break;
      }
      case 'clock': {
        s.name = 'Exercise 2: Check a clock';
        h.f = pick([10e6, 12.5e6, 20e6, 25e6, 33.3e6, 40e6]);
        h.duty = pick([0.4, 0.45, 0.5, 0.55, 0.6]);
        h.tr = pick([1.2e-9, 1.5e-9, 2e-9]);
        h.vhi = pick([3.3, 3.1, 2.9]);
        s.period = 1 / h.f;
        s.minFeature = h.tr / 2;
        s.ch = [(t, env) => clockWave(t, { f: h.f, duty: h.duty, vlo: 0, vhi: h.vhi, tr: h.tr }, env) + 0.01 * randn(), () => 0];
        s.answers = { freq: h.f, duty: h.duty * 100, tr: h.tr, vhi: h.vhi };
        s.autoset = () => ({ vdiv: [1, 1], tdiv: pickTdiv(3 / h.f), level: h.vhi / 2, src: 0 });
        s.messy = { vdiv: [2, 1], tdiv: 1e-6, level: 0.5, src: 0, bw: 100e6 };
        break;
      }
      case 'pulse': {
        s.name = 'Exercise 3: Catch a rare pulse';
        h.w = pick([80e-9, 120e-9, 150e-9, 220e-9, 300e-9]);
        h.amp = pick([2.5, 3.3, 5.0]);
        h.pulseAt = null;
        s.period = 20e-6;
        s.minFeature = h.w / 3;
        s.prepareFrame = (simT, searchLen) => {
          h.pulseAt = Math.random() < 0.035 ? simT + Math.random() * searchLen : null;
        };
        s.ch = [(t, env) => {
          let v = 0.02 * randn();
          if (h.pulseAt !== null) {
            const tr = effRise(5e-9, env);
            v += h.amp * (smoothStep(t - h.pulseAt, tr) - smoothStep(t - h.pulseAt - h.w, tr));
          }
          return v;
        }, () => 0];
        s.answers = { width: h.w, amp: h.amp };
        s.autoset = () => ({ vdiv: [1, 1], tdiv: 100e-9, level: h.amp / 2, src: 0 });
        s.messy = { vdiv: [1, 1], tdiv: 100e-9, level: 1, src: 0, mode: 'auto' };
        break;
      }
      case 'buffer': {
        s.name = 'Exercise 4: Check a buffer';
        h.f = pick([10e6, 20e6, 25e6]);
        h.tpd = pick([2.5e-9, 3.2e-9, 4.1e-9, 5.5e-9, 6.8e-9]);
        h.invert = Math.random() < 0.5;
        h.trOut = pick([0.9e-9, 1.1e-9, 1.4e-9]);
        s.period = 1 / h.f;
        s.minFeature = 0.4e-9;
        s.ch = [
          (t, env) => clockWave(t, { f: h.f, duty: 0.5, vlo: 0, vhi: 3.3, tr: 2e-9 }, env) + 0.01 * randn(),
          (t, env) => clockWave(t, { f: h.f, duty: 0.5, vlo: 0, vhi: 3.3, tr: h.trOut, delay: h.tpd, invert: h.invert }, env) + 0.01 * randn(),
        ];
        s.answers = { tpd: h.tpd, kind: h.invert ? 'inverter' : 'buffer', trOut: h.trOut };
        s.autoset = () => ({ vdiv: [1, 1], tdiv: 5e-9, level: 1.65, src: 0 });
        s.messy = { vdiv: [1, 1], tdiv: 50e-9, level: 1.65, src: 0, longGround: true, bw: 1e9 };
        break;
      }
      case 'i2c': {
        s.name = 'Exercise 5: Check an I2C bus';
        h.addr = pick([0x1D, 0x27, 0x3C, 0x48, 0x50, 0x68, 0x76]);
        h.rw = Math.random() < 0.5 ? 0 : 1;
        h.data = Math.floor(Math.random() * 256);
        h.ack = Math.random() < 0.75;
        const bus = buildI2C(h.addr, h.rw, h.data, h.ack, 10e-6);
        s.bus = bus;
        s.period = 400e-6;
        s.minFeature = 1e-6;
        const wrap = t => ((t % s.period) + s.period) % s.period;
        s.ch = [
          (t) => busLevel(bus.scl, wrap(t), 3.3, 0.25e-6, 20e-9) + 0.01 * randn(),
          (t) => busLevel(bus.sda, wrap(t), 3.3, 0.25e-6, 20e-9) + 0.01 * randn(),
        ];
        s.answers = {
          addr: '0x' + h.addr.toString(16).toUpperCase().padStart(2, '0'),
          rw: h.rw ? 'read' : 'write',
          ack: h.ack ? 'ack' : 'nack',
          data: h.ack ? '0x' + h.data.toString(16).toUpperCase().padStart(2, '0') : 'none',
        };
        s.autoset = () => ({ vdiv: [2, 2], tdiv: 20e-6, level: 1.65, src: 1, type: 'i2c', hpos: 1 });
        s.messy = { vdiv: [2, 2], tdiv: 20e-6, level: 1.65, src: 1, type: 'edge', slope: 'fall', hpos: 1, offset: [2, -2] };
        break;
      }
    }
    return s;
  }

  function pickVdiv(vpp) {
    const opts = L.seq125(1e-3, 10);
    for (const v of opts) if (vpp / v <= 6.5) return v;
    return 10;
  }
  function pickTdiv(window) {
    const opts = L.seq125(1e-9, 1);
    for (const v of opts) if (v * 10 >= window) return v;
    return 1;
  }

  // ---------- triggering ----------
  // Find the first time in [t0, t0+len] where f crosses level in the given direction.
  function findEdge(f, level, slope, t0, len, step) {
    const maxSteps = 200000;
    if (len / step > maxSteps) step = len / maxSteps;
    let tPrev = t0, vPrev = f(t0);
    for (let t = t0 + step; t <= t0 + len; t += step) {
      const v = f(t);
      const hit = slope === 'rise' ? (vPrev < level && v >= level) : (vPrev > level && v <= level);
      if (hit) {
        let a = tPrev, b = t;
        for (let i = 0; i < 40; i++) {
          const m = (a + b) / 2, vm = f(m);
          const before = slope === 'rise' ? vm < level : vm > level;
          if (before) a = m; else b = m;
        }
        return (a + b) / 2;
      }
      tPrev = t; vPrev = v;
    }
    return null;
  }

  // I2C START condition: SDA falls while SCL is high
  function findI2CStart(scl, sda, t0, len, step, vth) {
    let t = t0;
    while (t < t0 + len) {
      const e = findEdge(sda, vth, 'fall', t, t0 + len - t, step);
      if (e === null) return null;
      if (scl(e) > vth * 1.5) return e;
      t = e + step;
    }
    return null;
  }

  // ---------- measurements ----------
  function crossings(y, level) {
    const up = [], down = [];
    for (let i = 1; i < y.length; i++) {
      const a = y[i - 1], b = y[i];
      if (a < level && b >= level) up.push(i - 1 + (level - a) / (b - a));
      else if (a > level && b <= level) down.push(i - 1 + (a - level) / (a - b));
    }
    return { up, down };
  }

  // Top and base levels from a histogram (ignores overshoot, like a real scope)
  function topBase(y) {
    let mn = Infinity, mx = -Infinity;
    for (const v of y) { if (v < mn) mn = v; if (v > mx) mx = v; }
    const span = mx - mn;
    if (span <= 0) return { top: mx, base: mn, mn, mx };
    const nb = 100, hist = new Array(nb).fill(0);
    for (const v of y) hist[Math.min(nb - 1, Math.floor((v - mn) / span * nb))]++;
    let lo = 0, hi = nb - 1;
    for (let i = 0; i < nb / 2; i++) if (hist[i] > hist[lo]) lo = i;
    for (let i = nb - 1; i >= nb / 2; i--) if (hist[i] > hist[hi]) hi = i;
    const total = y.length;
    // Use histogram peaks only if they hold a real share of samples (a flat top or base exists)
    const base = hist[lo] > total * 0.05 ? mn + (lo + 0.5) / nb * span : mn;
    const top = hist[hi] > total * 0.05 ? mn + (hi + 0.5) / nb * span : mx;
    return { top, base, mn, mx };
  }

  function measure(y, dt) {
    const n = y.length;
    if (n < 4) return {};
    let sum = 0, sq = 0;
    for (const v of y) { sum += v; sq += v * v; }
    const { top, base, mn, mx } = topBase(y);
    const amp = top - base;
    const mid = (top + base) / 2;
    const r = { max: mx, min: mn, vpp: mx - mn, mean: sum / n, rms: Math.sqrt(sq / n), top, base };
    if (mx - mn < 1e-6) return r;
    const c = crossings(y, mid);
    if (c.up.length >= 2) {
      const per = (c.up[c.up.length - 1] - c.up[0]) / (c.up.length - 1) * dt;
      r.period = per; r.freq = 1 / per;
    } else if (c.down.length >= 2) {
      const per = (c.down[c.down.length - 1] - c.down[0]) / (c.down.length - 1) * dt;
      r.period = per; r.freq = 1 / per;
    }
    if (c.up.length && c.down.length) {
      const u = c.up[0];
      const d = c.down.find(x => x > u);
      if (d !== undefined) {
        r.pwidth = (d - u) * dt;
        if (r.period) r.duty = r.pwidth / r.period * 100;
      }
    }
    // rise time 10-90% around the first rising crossing
    const l10 = base + 0.1 * amp, l90 = base + 0.9 * amp;
    for (const u of c.up) {
      const i0 = Math.floor(u);
      let a = null, b = null;
      for (let i = i0; i > 0; i--) if (y[i - 1] < l10 && y[i] >= l10) { a = i - 1 + (l10 - y[i - 1]) / (y[i] - y[i - 1]); break; }
      for (let i = i0; i < n - 1; i++) if (y[i] < l90 && y[i + 1] >= l90) { b = i + (l90 - y[i]) / (y[i + 1] - y[i]); break; }
      if (a !== null && b !== null && b > a) { r.rise = (b - a) * dt; break; }
    }
    for (const dn of c.down) {
      const i0 = Math.floor(dn);
      let a = null, b = null;
      for (let i = i0; i > 0; i--) if (y[i - 1] > l90 && y[i] <= l90) { a = i - 1 + (y[i - 1] - l90) / (y[i - 1] - y[i]); break; }
      for (let i = i0; i < n - 1; i++) if (y[i] > l10 && y[i + 1] <= l10) { b = i + (y[i] - l10) / (y[i] - y[i + 1]); break; }
      if (a !== null && b !== null && b > a) { r.fall = (b - a) * dt; break; }
    }
    r._up = c.up; r._down = c.down;
    return r;
  }

  // Delay from the first CH1 50% crossing to the next CH2 50% crossing (either direction)
  function delay(m1, m2, dt) {
    if (!m1._up || !m2._up || !m1._up.length) return null;
    const a = m1._up[0];
    const cand = m2._up.concat(m2._down).filter(x => x >= a).sort((p, q) => p - q);
    if (!cand.length) return null;
    return (cand[0] - a) * dt;
  }

  // Decode I2C bits from sampled SCL/SDA (for the decode overlay)
  function decodeI2C(scl, sda, vth) {
    const out = [];
    let i = 1, started = false, bits = [];
    for (; i < scl.length; i++) {
      // START / STOP: SDA changes while SCL high
      if (scl[i] > vth && scl[i - 1] > vth) {
        if (sda[i - 1] > vth && sda[i] <= vth) { started = true; bits = []; out.push({ i, type: 'S' }); continue; }
        if (sda[i - 1] <= vth && sda[i] > vth && started) {
          // the clock pulse that sets up STOP is not a data bit
          if (bits.length % 9 === 1) { bits.pop(); for (let j = out.length - 1; j >= 0; j--) if (out[j].type === 'bit') { out.splice(j, 1); break; } }
          started = false; out.push({ i, type: 'P' }); continue;
        }
      }
      if (started && scl[i - 1] <= vth && scl[i] > vth) {
        bits.push(sda[i] > vth ? 1 : 0);
        out.push({ i, type: 'bit', v: sda[i] > vth ? 1 : 0, n: bits.length });
      }
    }
    return out;
  }

  const api = { makeScenario, findEdge, findI2CStart, measure, delay, decodeI2C, buildI2C, clockWave, sineWave, pickVdiv, pickTdiv, effRise };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ScopeSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
