/* Understanding terms: one water simulation per term. */
(function () {
  const $ = id => document.getElementById(id), si = Water.si;
  const sims = {};
  const cv = { loop: $('cvLoop'), line: $('cvLine'), strobe: $('cvStrobe'), ratio: $('cvRatio') };
  function sim(kind) {
    if (!sims[kind]) sims[kind] = new ({ loop: Water.Loop, line: Water.Line, strobe: Water.Strobe, ratio: Water.Ratio })[kind](cv[kind]);
    return sims[kind];
  }
  const LOOP0 = { mode: 'dc', V: 1, f: 0.16, R: 1, L: 1, C: 1, parts: { R: true, L: false, C: false }, on: true, open: false, short: false, speed: 1, real: false, units: false, showGround: false, plot: true };
  const LINE0 = { Z0: 50, load: 'match', RL: 100, sig: 'pulse', period: 120, loss: 0, section: false, Zs: 100, secA: 0.45, secB: 0.65, speed: 3, showEnv: false, showPorts: false };
  const FX = {
    ohm: ['V = I R'],
    power: ['P = V I = I^2 R'],
    period: ['f = {1}/{T}'],
    vc: ['V_C = {q}/{C}'],
    tau: ['τ = R C'],
    vl: ['V_L = L {dI}/{dt}'],
    xlxc: ['X_L = 2πfL', 'X_C = {1}/{2πfC}'],
    zfull: ['Z = R + j(X_L − X_C)', '|Z| = √{R^2 + (X_L − X_C)^2}'],
    f0: ['f_0 = {1}/{2π√{LC}}'],
    q: ['Q = {1}/{R} √{{L}/{C}}'],
    bw: ['BW = {f_0}/{Q}'],
    rise: ['t_r ≈ 2.2 R C ≈ {0.35}/{BW}'],
    z0pipe: ['Z_0 = √{{L}/{C}}', 'Z_{pipe} = {ρ c}/{A}'],
    lambda: ['λ = {v}/{f}', 'v = {c}/{√{ε_r}}'],
    gamma: ['Γ = {Z_L − Z_0}/{Z_L + Z_0}'],
    rl: ['RL = −20 log_{10} |Γ|'],
    vswr: ['VSWR = {1 + |Γ|}/{1 − |Γ|}'],
    il: ['IL = −20 log_{10} |S_{21}|'],
    sparam: ['S_{11} = {b_1}/{a_1}', 'S_{21} = {b_2}/{a_1}'],
    tdrd: ['d = {v t}/{2}'],
    db: ['dB = 10 log_{10} {P_{out}}/{P_{in}} = 20 log_{10} {V_{out}}/{V_{in}}'],
    nyquist: ['f_s > 2 f_{max}'],
  };
  const f = k => FX[k].map(formula).join('');
  const fmt3 = v => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(3);

  // ---------- controls ----------
  const C = {
    V: { t: 'range', l: 'Pump pressure (V)', min: 0.2, max: 2, step: 0.05, show: v => v.toFixed(2) },
    R: { t: 'range', l: 'Valve (R)', min: -1.3, max: 0.8, step: 0.01, log: 1, show: v => v.toFixed(2) },
    L: { t: 'range', l: 'Wheel weight (L)', min: -1, max: 0.8, step: 0.01, log: 1, show: v => v.toFixed(2) },
    Cc: { k: 'C', t: 'range', l: 'Membrane softness (C)', min: -1, max: 0.8, step: 0.01, log: 1, show: v => v.toFixed(2) },
    f: { t: 'range', l: 'Piston speed (f)', min: -1.7, max: 0.2, step: 0.01, log: 1, show: v => v.toFixed(2) + ' per s' },
    mode: { t: 'select', l: 'Pump', opts: [['dc', 'Steady pump (DC)'], ['ac', 'Piston (AC)']] },
    on: { t: 'toggle', l: ['Switch pump off', 'Switch pump on'] },
    open: { t: 'check', l: 'Valve shut (open circuit)' },
    short: { t: 'check', l: 'Bypass pipe (short circuit)' },
    partC: { t: 'part', k: 'C', l: 'Membrane (C) in the loop' },
    partL: { t: 'part', k: 'L', l: 'Wheel (L) in the loop' },
    load: { t: 'select', l: 'End of the pipe', opts: [['match', 'Matched valve (50 Ω)'], ['open', 'Closed valve (open)'], ['short', 'Big tank (short)'], ['r', 'Valve set by slider']] },
    RL: { t: 'range', l: 'End valve (Ω)', min: 5, max: 500, step: 1, show: v => Math.round(v) + ' Ω' },
    sig: { t: 'select', l: 'Piston', opts: [['pulse', 'One push (pulse)'], ['step', 'Push and hold (step)'], ['sine', 'Back and forth (sine)']] },
    period: { t: 'range', l: 'Piston period', min: 40, max: 300, step: 1, show: v => Math.round(v) + ' ticks' },
    loss: { t: 'range', l: 'Pipe friction (loss)', min: 0, max: 0.006, step: 0.0001, show: v => (v * 1000).toFixed(1) },
    section: { t: 'check', l: 'Different pipe section in the middle' },
    Zs: { t: 'range', l: 'Section impedance', min: 15, max: 150, step: 1, show: v => Math.round(v) + ' Ω' },
    showEnv: { t: 'check', l: 'Show the standing-wave envelope' },
    showPorts: { t: 'check', l: 'Show port 1 and port 2' },
    resend: { t: 'button', l: 'Send again', fn: s => s.reset() },
    empty: { t: 'button', l: 'Empty the loop', fn: s => s.reset() },
    sf: { k: 'f', t: 'range', l: 'Wheel speed', min: 0, max: 6, step: 0.05, show: v => v.toFixed(2) + ' turns/s' },
    fs: { t: 'range', l: 'Flashes per second', min: 1, max: 12, step: 0.1, show: v => v.toFixed(1) },
    ratio: { t: 'range', l: 'Pressure out ÷ in', min: -2, max: 0, step: 0.01, log: 1, show: v => v.toFixed(3) }
  };

  // ---------- helpers for readouts ----------
  function peakI(s, span) { const h = s.hist, t = s.ta; let m = 0; for (let i = h.length - 1; i >= 0 && h[i][0] > t - span; i--) m = Math.max(m, Math.abs(h[i][2])); return m; }
  function settled(s) { return s.ta > 3 / s.p.f; }
  let p2max = 0, p1max = 0;

  // ---------- the terms ----------
  const T = [
    { g: 'Basics', n: 'Voltage (V)', sim: 'loop', p: { parts: { R: true, L: false, C: false } }, ctl: ['V', 'R', 'on'],
      d: 'Voltage is the <span class="water">pressure difference</span> that pushes the water. A battery or power supply is a pump. Voltage is always measured <i>between two points</i>, like a pressure gauge with two pipes.',
      tryit: 'Raise the pump pressure and watch the flow grow. Switch the pump off: no pressure, no flow.',
      out: s => `Pump pressure (voltage) ${s.p.on ? s.p.V.toFixed(2) : '0.00'}    Flow (current) ${fmt3(s.I)}`,
      body: '<p>Units: volts (V). A phone charger gives 5 V; a circuit board chip usually runs on 1 to 3.3 V. Like water pressure, voltage on its own does not move anything: it needs a path (a closed loop) for the water to flow.</p>' },
    { g: 'Basics', n: 'Current (I)', sim: 'loop', p: { parts: { R: true, L: false, C: false } }, ctl: ['V', 'R'],
      d: 'Current is the <span class="water">flow rate</span>: how much water passes a point each second. In a single loop the same flow passes through every part: water is not created or lost on the way.',
      tryit: 'Watch the white dots: their speed is the current. Open the valve (smaller R) or raise the pressure for more flow.',
      out: s => `Flow (current) ${fmt3(s.I)}  =  pressure ${s.p.V.toFixed(2)} ÷ valve ${s.p.R.toFixed(2)}`,
      body: '<p>Units: amps (A). To measure current you put the meter <i>in</i> the pipe so all the water flows through it. Voltage is measured <i>across</i> a part, current <i>through</i> it.</p>' },
    { g: 'Basics', n: 'Resistance (R) and ohm', sim: 'loop', p: { parts: { R: true, L: false, C: false } }, ctl: ['R', 'V'], form: ['ohm', 'power'],
      d: 'Resistance is a <span class="water">valve</span> or a narrow pipe: it makes it harder for water to flow. The unit is the ohm (Ω). The pressure lost across the valve is turned into heat.',
      tryit: 'Close the valve (raise R): the flow drops. Double the pressure: the flow doubles. That is Ohm\'s law.',
      out: s => `Pressure ${s.p.V.toFixed(2)} = flow ${fmt3(s.I)} × valve ${s.p.R.toFixed(2)}     Heat (power) = ${(s.I * s.I * s.p.R).toFixed(3)}`,
      body: '<p>1 ohm means 1 volt pushes 1 amp through it. A DMM measures resistance by pushing a small known current and reading the pressure drop.</p>' },
    { g: 'Basics', n: 'Ground', sim: 'loop', p: { parts: { R: true, L: false, C: false }, showGround: true }, ctl: ['V', 'R'],
      d: 'Ground is the <span class="water">reference level</span> that every pressure is measured from, like sea level for heights. We call it 0 V. It is also the return path: the water has to get back to the pump.',
      tryit: 'The tank under the pipe sets "zero pressure". Every gauge reading is a pressure compared with it.',
      out: s => `Pressure after the pump, measured from ground: ${s.p.V.toFixed(2)}    after the valve: 0.00`,
      body: '<p>On a circuit board, ground is usually a whole copper layer. A poor ground (a long thin return path) acts like an extra valve and wheel in the return pipe, which is why probe ground leads matter.</p>' },
    { g: 'Basics', n: 'DC (direct current)', sim: 'loop', p: { mode: 'dc', parts: { R: true, L: false, C: false } }, ctl: ['V', 'R', 'on'],
      d: 'DC is a <span class="water">steady pump</span>: the pressure stays the same, so the water always flows the same way at the same rate.',
      tryit: 'Look at the plot: the pump pressure and the flow are flat lines. Switch the pump off and on.',
      out: s => `Pump: steady ${s.p.on ? s.p.V.toFixed(2) : '0.00'}    Flow: steady ${fmt3(s.I)}, always one way`,
      body: '<p>Batteries and power supplies give DC. Most chips need DC to run.</p>' },
    { g: 'Basics', n: 'AC (alternating current)', sim: 'loop', p: { mode: 'ac', f: 0.3, parts: { R: true, L: false, C: false } }, ctl: ['V', 'f', 'R'],
      d: 'AC is a <span class="water">piston</span> pumping back and forth. The pressure swings positive and negative, and the water sloshes one way, then the other. No water travels round the loop overall, but energy still gets delivered.',
      tryit: 'Watch the dots move forward then back. The plot shows the pressure and flow swinging as sine waves.',
      out: s => `Piston pressure now ${s.src(s.t).toFixed(2)}    Flow now ${fmt3(s.I)}`,
      body: '<p>Mains power is AC at 50 or 60 cycles per second. Every radio signal is AC at millions or billions of cycles per second.</p>' },
    { g: 'Basics', n: 'Frequency (f) and period (T)', sim: 'loop', p: { mode: 'ac', f: 0.3, parts: { R: true, L: false, C: false } }, ctl: ['f', 'V'], form: ['period'],
      d: 'Frequency is <span class="water">how many times per second the piston goes back and forth</span>. The period is the time for one full cycle. Units: hertz (Hz), cycles per second.',
      tryit: 'Move the piston speed slider and count the swings on the plot.',
      out: s => `Frequency ${s.p.f.toFixed(3)} cycles per second    Period ${(1 / s.p.f).toFixed(2)} s`,
      body: '<p>1 kHz = 1000 per second, 1 MHz = a million, 1 GHz = a billion. At 1 GHz one cycle lasts 1 nanosecond.</p>' },
    { g: 'Basics', n: 'Open circuit', sim: 'loop', p: { parts: { R: true, L: false, C: false }, open: true }, ctl: ['open', 'V'],
      d: 'An open circuit is a <span class="water">blocked pipe or a shut valve</span>. Water cannot flow at all, however hard the pump pushes. All the pump pressure appears across the break.',
      tryit: 'Untick "Valve shut" to repair the break and watch the flow start.',
      out: s => `Flow ${fmt3(s.I)}    Pressure across the break ${s.p.open ? s.p.V.toFixed(2) : (s.I * s.p.R).toFixed(2)}`,
      body: '<p>A cracked trace, a lifted pin or a missing solder joint is an open. A tester finds it as a very high resistance between two points that should be connected.</p>' },
    { g: 'Basics', n: 'Short circuit', sim: 'loop', p: { parts: { R: true, L: false, C: false }, short: true }, ctl: ['short', 'V'],
      d: 'A short circuit is a <span class="water">bypass pipe with nothing in it</span>. The water takes the easy path round the valve, so the flow becomes enormous and nothing useful happens.',
      tryit: 'Untick "Bypass pipe" and the flow drops back to normal.',
      out: s => `Flow ${fmt3(s.I)} (normal flow would be ${(s.p.V / s.p.R).toFixed(2)})`,
      body: '<p>A solder bridge between two pins is a short. A tester finds it as a near-zero resistance between two points that should be separate. Shorts can overheat parts.</p>' },

    { g: 'Parts', n: 'Capacitor (C)', sim: 'loop', p: { mode: 'dc', parts: { R: true, L: false, C: true }, R: 0.5 }, ctl: ['Cc', 'R', 'on', 'mode', 'f'], form: ['vc', 'tau'],
      d: 'A capacitor is a <span class="water">rubber membrane across the pipe</span>. No water passes through, but water pushed in stretches it, and the stretched membrane pushes back. It stores energy as stretch.',
      tryit: 'With a steady pump, the membrane fills and then the flow stops: it blocks DC. Switch the pump off and the membrane pushes the water back. Change the pump to Piston (AC): it passes AC.',
      out: s => `Water stored (charge) ${fmt3(s.q)}    Membrane push-back (voltage) ${fmt3(s.q / s.p.C)}    Flow ${fmt3(s.I)}`,
      body: '<p>Units: farads (F); real ones are usually µF, nF or pF. A bigger capacitance is a softer membrane: it holds more water for the same push. The fill time is τ = R × C.</p>' },
    { g: 'Parts', n: 'Inductor (L)', sim: 'loop', p: { mode: 'dc', parts: { R: true, L: true, C: false }, R: 0.5, L: 2 }, ctl: ['L', 'R', 'on', 'mode', 'f'], form: ['vl'],
      d: 'An inductor is a <span class="water">heavy water wheel in the pipe</span>. All the water must turn it. It is hard to get spinning and hard to stop: it fights any change in flow. It stores energy as spin.',
      tryit: 'Switch the pump on: the flow grows slowly while the wheel spins up. Switch it off: the wheel keeps the water going for a while.',
      out: s => `Wheel push-back (voltage) ${fmt3(s.vL)}    Flow ${fmt3(s.I)}`,
      body: '<p>Units: henries (H); real ones are usually µH or nH. Even a straight wire has a little inductance, which matters at high frequency.</p>' },
    { g: 'Parts', n: 'Reactance (X)', sim: 'loop', p: { mode: 'ac', f: 0.2, parts: { R: true, L: false, C: true }, R: 0.1 }, ctl: ['f', 'partC', 'partL', 'Cc', 'L'], form: ['xlxc'],
      d: 'Reactance is how much a membrane or a wheel <span class="water">resists sloshing</span> at a given piston speed. Unlike a valve it turns nothing into heat: it just stores energy and gives it back.',
      tryit: 'With the membrane: speed up the piston and the flow grows (XC falls). Swap to the wheel: speeding up makes the flow shrink (XL rises).',
      out: s => { const w = 2 * Math.PI * s.p.f; const xc = s.p.parts.C ? 1 / (w * s.p.C) : 0, xl = s.p.parts.L ? w * s.p.L : 0;
        return `XC = ${s.p.parts.C ? xc.toFixed(2) : '—'}    XL = ${s.p.parts.L ? xl.toFixed(2) : '—'}    Peak flow ${peakI(s, 1 / s.p.f).toFixed(3)}`; },
      body: '<p>The membrane is easy to slosh quickly (only a little stretch each way) but blocks a steady push. The wheel is the opposite: easy to keep spinning steadily, hard to reverse quickly.</p>' },
    { g: 'Parts', n: 'Impedance (Z)', sim: 'loop', p: { mode: 'ac', f: 0.25, parts: { R: true, L: true, C: true }, R: 1 }, ctl: ['f', 'R', 'L', 'Cc'], form: ['zfull'],
      d: 'Impedance is the <span class="water">total opposition to sloshing</span>: the valve (R) plus the wheel and membrane (X). It is the piston pressure divided by the flow it produces.',
      tryit: 'Change any part or the piston speed and see how the peak flow, and so |Z|, changes.',
      out: s => { const w = 2 * Math.PI * s.p.f, X = w * s.p.L - 1 / (w * s.p.C), Z = Math.hypot(s.p.R, X), Ip = peakI(s, 1 / s.p.f);
        return `Calculated |Z| = √(R² + X²) = ${Z.toFixed(2)}    Measured: pressure ÷ peak flow = ${Ip > 1e-6 && settled(s) ? (s.p.V / Ip).toFixed(2) : 'settling…'}`; },
      body: '<p>Units: ohms. Impedance has two parts: the resistive part R (lost as heat) and the reactive part X (stored and returned). That is why it is written as R + jX.</p>' },
    { g: 'Parts', n: 'Resonance', sim: 'loop', p: { mode: 'ac', f: 0.1, parts: { R: true, L: true, C: true }, R: 0.2 }, ctl: ['f', 'R', 'L', 'Cc'], form: ['f0'],
      d: 'Resonance happens when the piston moves at the loop\'s <span class="water">natural sloshing frequency</span>. The wheel\'s and membrane\'s effects cancel, only the valve limits the flow, and the flow becomes large.',
      tryit: 'Slowly move the piston speed towards 0.16 (for L = C = 1) and watch the flow build up. Then move past it.',
      out: s => { const f0 = 1 / (2 * Math.PI * Math.sqrt(s.p.L * s.p.C)); return `Natural frequency f0 = ${f0.toFixed(3)} per s    Piston ${s.p.f.toFixed(3)} per s    Peak flow ${peakI(s, 1 / s.p.f).toFixed(2)}`; },
      body: '<p>Filters and antennas work by resonance. It is also why a pushed swing goes high when you push in time.</p>' },
    { g: 'Parts', n: 'Q factor', sim: 'loop', p: { mode: 'dc', parts: { R: true, L: true, C: true }, R: 0.12 }, ctl: ['R', 'L', 'Cc', 'on'], form: ['q'],
      d: 'Q says <span class="water">how long the water keeps sloshing</span> once disturbed. A wide-open valve (small R) loses little energy per swing: high Q, long ringing, a sharp resonance peak.',
      tryit: 'Switch the pump off and on and count the swings. Close the valve a bit (raise R): Q drops and the swings die quickly.',
      out: s => `Q = (1/R)√(L/C) = ${(Math.sqrt(s.p.L / s.p.C) / s.p.R).toFixed(1)}    ${Math.sqrt(s.p.L / s.p.C) / s.p.R > 0.5 ? 'rings roughly Q times' : 'no ringing (overdamped)'}`,
      body: '<p>A high-Q filter picks out a narrow band of frequencies. A long scope ground lead makes a high-Q loop, which rings on every fast edge.</p>' },
    { g: 'Parts', n: 'Bandwidth', sim: 'loop', p: { mode: 'ac', f: 0.16, parts: { R: true, L: true, C: true }, R: 0.4 }, ctl: ['f', 'R'], form: ['bw'],
      d: 'Bandwidth is the <span class="water">range of piston speeds that get a good flow</span> (at least 70% of the peak). Outside it, the loop does not respond much.',
      tryit: 'Move the piston speed either side of 0.16 and see where the flow drops to 70% of the peak. Raise R: the band gets wider.',
      out: s => { const f0 = 1 / (2 * Math.PI * Math.sqrt(s.p.L * s.p.C)), Q = Math.sqrt(s.p.L / s.p.C) / s.p.R, Ip = peakI(s, 1 / s.p.f);
        return `f0 ${f0.toFixed(3)}    Q ${Q.toFixed(2)}    Bandwidth f0/Q = ${(f0 / Q).toFixed(3)} per s    Flow now ${(Ip / (s.p.V / s.p.R) * 100).toFixed(0)}% of the peak`; },
      body: '<p>An oscilloscope\'s bandwidth is the same idea: the highest frequency it shows at 70% (−3 dB) of true size. Signals faster than that are shown smaller and with slower edges.</p>' },
    { g: 'Parts', n: 'Rise time', sim: 'loop', p: { mode: 'dc', parts: { R: true, L: false, C: true }, R: 0.5 }, ctl: ['R', 'Cc', 'on'], form: ['rise'],
      d: 'Rise time is <span class="water">how long the membrane pressure takes to climb</span> from 10% to 90% of its final value after the pump switches on. A bigger valve or a softer membrane makes it slower.',
      tryit: 'Switch the pump off and on and watch the pink curve rise. Change R or C and compare.',
      out: s => `τ = R × C = ${(s.p.R * s.p.C).toFixed(2)} s    Rise time ≈ 2.2 τ = ${(2.2 * s.p.R * s.p.C).toFixed(2)} s`,
      body: '<p>Fast edges contain high frequencies. A scope with bandwidth BW can show edges no faster than about 0.35 / BW. A TDR\'s rise time sets the smallest detail it can see.</p>' },
    { g: 'Parts', n: 'Parasitics', sim: 'loop', p: { mode: 'ac', f: 0.05, parts: { R: true, L: true, C: false }, R: 1, L: 0.3 }, ctl: ['f', 'L'],
      d: 'Parasitics are the <span class="water">unwanted little wheels and membranes</span> that every real part has. A resistor\'s leads add a small wheel (inductance); two nearby traces form a small membrane (capacitance).',
      tryit: 'This is a "resistor" with a small parasitic wheel. At slow piston speeds it behaves like a plain valve. Speed the piston up: the hidden wheel starts to block the flow.',
      out: s => { const w = 2 * Math.PI * s.p.f; return `At this speed the part looks like ${Math.hypot(s.p.R, w * s.p.L).toFixed(2)} instead of ${s.p.R.toFixed(2)}`; },
      body: '<p>Parasitics are why parts behave differently at RF, and why test fixtures and probes must be calibrated out (de-embedded).</p>' },

    { g: 'Waves', n: 'Transmission line', sim: 'line', p: { sig: 'pulse', load: 'match' }, ctl: ['resend', 'sig'],
      d: 'When a pipe is long compared with how fast things change, pressure travels along it as a <span class="water">wave</span>. A transmission line is such a pipe: a cable or a trace where the signal takes real time to get to the far end.',
      tryit: 'Watch the pulse travel down the pipe. On a circuit board a signal moves about 15 cm per nanosecond.',
      body: '<p>Rule of thumb: once a trace is longer than about 1/10 of a wavelength (or the edge is fast compared with the travel time), treat it as a transmission line.</p>' },
    { g: 'Waves', n: 'Characteristic impedance (Z0)', sim: 'line', p: { sig: 'step', load: 'match', section: true, Zs: 100 }, ctl: ['Zs', 'resend'], form: ['z0pipe'],
      d: 'Characteristic impedance is <span class="water">how hard it is to push a wave into the pipe</span>. A wide pipe is easy (low Z0); a narrow pipe is hard (high Z0). Most RF cables and traces are 50 Ω.',
      tryit: 'The middle section is a different pipe. Make it narrower (higher Ω) or wider (lower Ω) and see the step change height at the inlet gauge.',
      body: '<p>Z0 depends only on the shape and material of the line, not on its length. A trace that is too thin is a narrow pipe: a high-impedance spot.</p>' },
    { g: 'Waves', n: 'Wavelength (λ)', sim: 'line', p: { sig: 'sine', load: 'match', period: 120 }, ctl: ['period'], form: ['lambda'],
      d: 'Wavelength is <span class="water">the distance between two pressure peaks</span> along the pipe. A faster piston makes the waves closer together.',
      tryit: 'Change the piston period and watch the orange ruler: it always spans exactly one cycle.',
      body: '<p>At 1 GHz on a circuit board (15 cm/ns), λ = 15 cm. At 10 GHz it is only 1.5 cm, so even short traces act as transmission lines.</p>' },
    { g: 'Waves', n: 'Matched', sim: 'line', p: { sig: 'pulse', load: 'match' }, ctl: ['load', 'RL', 'resend'],
      d: 'Matched means the end of the pipe <span class="water">absorbs the wave completely</span>: the end valve has exactly the same impedance as the pipe, so nothing bounces back.',
      tryit: 'With the matched valve, the pulse disappears at the end. Choose another ending and watch an echo come back.',
      body: '<p>Matching gets all the power to the load and keeps signals clean. A 50 Ω load on a 50 Ω cable is matched.</p>' },
    { g: 'Waves', n: 'Reflection coefficient (Γ)', sim: 'line', p: { sig: 'step', load: 'r', RL: 150 }, ctl: ['load', 'RL', 'resend'], form: ['gamma'],
      d: 'Γ (gamma) is <span class="water">how much of the wave bounces back</span> from the end, and which way up. +1: all of it, same way up (closed valve). −1: all of it, upside down (big tank). 0: none (matched).',
      tryit: 'Move the end valve. Above 50 Ω the step goes up; below 50 Ω it goes down. Read Γ below.',
      out: s => `Γ = (ZL − Z0) / (ZL + Z0) = ${s.gamma().toFixed(3)}    The inlet settles at 1 + Γ = ${(1 + s.gamma()).toFixed(3)}`,
      body: '<p>A VNA shows Γ as S11. A TDR shows it as the step height.</p>' },
    { g: 'Waves', n: 'Return loss', sim: 'line', p: { sig: 'pulse', load: 'r', RL: 75, showPorts: true }, ctl: ['RL', 'resend'], form: ['rl'],
      d: 'Return loss is <span class="water">how much weaker the echo is</span> than the wave you sent, in dB. A big number is good: a weak echo, a good match.',
      tryit: 'Move the end valve close to 50 Ω: the echo shrinks and the return loss grows.',
      out: s => { const g = Math.abs(s.gamma()); return `|Γ| = ${g.toFixed(3)}    Return loss = ${g < 1e-6 ? '∞' : (-20 * Math.log10(g)).toFixed(1)} dB`; },
      body: '<p>A typical spec: return loss better than 10 dB (less than about 10% of the power comes back).</p>' },
    { g: 'Waves', n: 'VSWR', sim: 'line', p: { sig: 'sine', load: 'r', RL: 150, showEnv: true, period: 110 }, ctl: ['RL', 'load', 'showEnv'], form: ['vswr'],
      d: 'VSWR compares the <span class="water">highest and lowest wave height along the pipe</span>. The echo adds to the forward wave in some places and cancels it in others, making a standing wave.',
      tryit: 'The shaded band shows the biggest swing at each point. A matched end gives an even band (VSWR 1). A closed valve gives deep nulls.',
      out: s => { const g = Math.abs(s.gamma()); return `VSWR = (1 + |Γ|) / (1 − |Γ|) = ${g >= 0.9999 ? '∞' : ((1 + g) / (1 - g)).toFixed(2)}`; },
      body: '<p>VSWR 1.0 is perfect. 2.0 means |Γ| = 0.33. It is the same information as return loss, in a different form.</p>' },
    { g: 'Waves', n: 'Insertion loss', sim: 'line', p: { sig: 'pulse', load: 'match', loss: 0.002, showPorts: true }, ctl: ['loss', 'resend'], form: ['il'],
      d: 'Insertion loss is <span class="water">how much weaker the wave arrives at the far end</span>, in dB. Friction in the pipe (resistance and leakage in a cable) eats some of it.',
      tryit: 'Raise the pipe friction and watch the green pulse at port 2 get smaller.',
      out: s => `Pulse arriving at port 2: ${p2max.toFixed(3)} of the sent height    Insertion loss ≈ ${p2max > 1e-3 ? (-20 * Math.log10(p2max)).toFixed(1) : '…'} dB`,
      body: '<p>Long cables and high frequencies mean more loss. The VNA measures it as S21.</p>' },
    { g: 'Waves', n: 'S-parameters (S11, S21) and ports', sim: 'line', p: { sig: 'pulse', load: 'match', section: true, Zs: 90, showPorts: true }, ctl: ['section', 'Zs', 'resend'], form: ['sparam'],
      d: 'A <span class="water">port</span> is a place where you connect a pipe to the device. S11 is the echo that comes back out of port 1. S21 is what comes through to port 2. Both are ratios to the wave you sent in.',
      tryit: 'Pink is the echo at port 1 (S11). Green is what reaches port 2 (S21). Make the middle section worse and the echo grows while the through wave shrinks.',
      out: s => `Echo at port 1 ≈ ${p1max.toFixed(3)} (S11)    Through to port 2 ≈ ${p2max.toFixed(3)} (S21)`,
      body: '<p>A VNA measures S-parameters over a sweep of frequencies and saves them as a Touchstone file (.s2p for two ports).</p>' },
    { g: 'Waves', n: 'TDR', sim: 'line', p: { sig: 'step', load: 'open', section: true, Zs: 30 }, ctl: ['load', 'section', 'Zs', 'resend'], form: ['tdrd'],
      d: 'A TDR <span class="water">pushes a sudden pressure step into the pipe and listens for echoes</span> at the inlet. Each echo\'s height gives the impedance there; its delay gives the distance.',
      tryit: 'The inlet gauge trace is exactly what a TDR screen shows: a dip for the wide section, a jump to double for the closed valve at the end.',
      body: '<p>The step travels out and back, so distance = speed × time ÷ 2. See the full <a href="tdr.html">TDR simulator</a>.</p>' },

    { g: 'Measuring', n: 'dB (decibel)', sim: 'ratio', p: { ratio: 0.5 }, ctl: ['ratio'], form: ['db'],
      d: 'dB is a way of writing a <span class="water">ratio of pressures or powers</span> on a log scale. −6 dB is half the pressure; −20 dB is a tenth. Losses in a chain just add up in dB.',
      tryit: 'Move the slider and see the pressure ratio, the power ratio and the dB number.',
      body: '<p>Handy values: −3 dB = half the power, −6 dB = half the voltage, −10 dB = a tenth of the power, −20 dB = a tenth of the voltage.</p>' },
    { g: 'Measuring', n: 'Aliasing', sim: 'strobe', p: { f: 4.2, fs: 5 }, ctl: ['sf', 'fs'], form: ['nyquist'],
      d: 'Aliasing is when you <span class="water">sample too slowly</span> and see a false, slower signal. Like a water wheel under a flashing light: it can seem to turn slowly or even backwards.',
      tryit: 'Set the flashes to more than twice the wheel speed and the picture is true. Fewer flashes and it lies.',
      body: '<p>An oscilloscope samples the signal. Its sample rate must be more than twice the highest frequency in the signal (in practice 4 to 5 times), or it shows aliases.</p>' }
  ];

  // ---------- page ----------
  let cur = 0, active = null, held = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const list = $('tlist'); let lastG = '';
  T.forEach((t, i) => {
    if (t.g !== lastG) { const h = document.createElement('h4'); h.textContent = t.g; list.appendChild(h); lastG = t.g; }
    const b = document.createElement('button'); b.textContent = t.n; b.onclick = () => show(i); t.btn = b; list.appendChild(b);
  });
  const drop = $('tpick'); let grp = null; T.forEach((t, i) => { if (!grp || grp.label !== t.g) { grp = document.createElement('optgroup'); grp.label = t.g; drop.append(grp); } grp.append(new Option(t.n, i)); }); drop.onchange = () => show(+drop.value);
  function ctlEl(key, s) {
    const c = C[key], k = c.k || key, wrap = document.createElement('label');
    if (c.t === 'range') {
      const v = s.p[k], inp = document.createElement('input'), out = document.createElement('span');
      inp.type = 'range'; inp.min = c.min; inp.max = c.max; inp.step = c.step; inp.value = c.log ? Math.log10(v) : v;
      out.className = 'mono';
      const upd = () => { const x = c.log ? Math.pow(10, +inp.value) : +inp.value; s.set({ [k]: x }); out.textContent = c.show(x); };
      inp.oninput = upd; upd(); wrap.append(c.l, inp, out);
    } else if (c.t === 'select') {
      const sel = document.createElement('select'); c.opts.forEach(([v, l]) => sel.add(new Option(l, v))); sel.value = s.p[k];
      sel.onchange = () => { s.set({ [k]: sel.value }); if (s.reset && k !== 'mode' && k !== 'load') s.reset(); };
      wrap.append(c.l, sel);
    } else if (c.t === 'check') {
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!s.p[k];
      cb.onchange = () => s.set({ [k]: cb.checked }); wrap.append(cb, c.l);
    } else if (c.t === 'part') {
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!s.p.parts[c.k];
      cb.onchange = () => { s.p.parts = Object.assign({}, s.p.parts, { [c.k]: cb.checked }); s.reset(); }; wrap.append(cb, c.l);
    } else if (c.t === 'toggle') {
      const b = document.createElement('button'); b.textContent = s.p.on ? c.l[0] : c.l[1];
      b.onclick = () => { s.p.on = !s.p.on; b.textContent = s.p.on ? c.l[0] : c.l[1]; }; return b;
    } else if (c.t === 'button') {
      const b = document.createElement('button'); b.textContent = c.l; b.onclick = () => c.fn(s); return b;
    }
    return wrap;
  }
  function show(i) {
    cur = (i + T.length) % T.length; const t = T[cur];
    T.forEach(x => { x.btn.classList.toggle('on', x === t); if (x === t) x.btn.setAttribute('aria-current', 'true'); else x.btn.removeAttribute('aria-current'); });
    Object.keys(cv).forEach(k => cv[k].hidden = k !== t.sim);
    const s = sim(t.sim); active = s; s.onframe = loopUI;
    const base = t.sim === 'loop' ? LOOP0 : t.sim === 'line' ? LINE0 : {};
    const p = JSON.parse(JSON.stringify(Object.assign({}, base, t.p)));
    if (t.sim === 'line') { s.p = Object.assign({}, s.p, p); s.buildZ(); } else Object.assign(s.p, p);
    if (s.reset) s.reset(); s.running = !held; p2max = p1max = 0;
    $('tname').textContent = t.n; drop.value = cur; $('tdef').innerHTML = t.d; $('ttry').innerHTML = '<b>Try it:</b> ' + t.tryit;
    $('tbody').innerHTML = t.body || ''; $('tform').innerHTML = (t.form || []).map(f).join('');
    const ctl = $('tctl'); ctl.innerHTML = ''; (t.ctl || []).forEach(k => ctl.appendChild(ctlEl(k, s)));
    $('tout').hidden = !t.out;
    history.replaceState(null, '', '#' + encodeURIComponent(t.n.split(' ')[0].toLowerCase()));
  }
  $('prev').onclick = () => show(cur - 1); $('next').onclick = () => show(cur + 1);
  const hold = () => { $('hold').textContent = held ? 'Play' : 'Pause'; if (active) active.running = !held; };
  $('hold').onclick = () => { held = !held; hold(); }; hold();
  let n = 0;
  function loopUI() {
    const t = T[cur], s = active;
    if (s && t.sim === 'line') {
      const N = s.N;
      if (s.p.sig !== 'sine' && s.n > 3 * N) { s.reset(); }
      if (s.n < 3) { p2max = 0; p1max = 0; }
      p2max = Math.max(p2max, Math.abs(s.V[N - 1]));
      p1max = Math.max(p1max, Math.abs(s.V[0] - s.vs(s.n) / 2));
    }
    if (t.out && s && ++n % 6 === 0) $('tout').textContent = t.out(s);
  }
  const h = decodeURIComponent(location.hash.slice(1));
  show(Math.max(0, T.findIndex(t => t.n.split(' ')[0].toLowerCase() === h)));
})();
