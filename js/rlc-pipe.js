// The pipe loop on the RLC page: its controls and the things to try.
(function () {
  const $ = id => document.getElementById(id), si = Water.si;
  const loop = new Water.Loop($('loopCv'), { mode: 'ac' });
  const P = loop.p;
  const pow = id => Math.pow(10, +$(id).value);
  function read() {
    P.mode = $('wMode').value; P.V = +$('wV').value; P.f = pow('wF');
    P.parts = { R: $('wPR').checked, L: $('wPL').checked, C: $('wPC').checked };
    P.open = $('wOpen').checked; P.short = $('wShort').checked; P.speed = +$('wSpeed').value;
    P.real = $('wReal').checked; P.units = P.real;
    if (P.real) { const s = window.rlcState; P.R = s.R; P.L = s.L; P.C = s.C; if (P.mode === 'ac') P.f = 1 / (2 * Math.PI * Math.sqrt(s.L * s.C)) * pow('wF') / 0.16; }
    else { P.R = pow('wR'); P.L = pow('wL'); P.C = pow('wC'); }
    $('wVv').textContent = P.real ? P.V.toFixed(2) + ' V' : P.V.toFixed(2);
    $('wFv').textContent = P.real ? si(P.f, 'Hz') : P.f.toFixed(2) + ' /s';
    $('wRv').textContent = P.real ? si(P.R, 'Ω') : P.R.toFixed(2);
    $('wLv').textContent = P.real ? si(P.L, 'H') : P.L.toFixed(2);
    $('wCv').textContent = P.real ? si(P.C, 'F') : P.C.toFixed(2);
    ['wR', 'wL', 'wC'].forEach(id => $(id).disabled = P.real);
    $('wF').disabled = P.mode === 'dc'; $('wOn').disabled = P.mode !== 'dc';
  }
  document.querySelectorAll('#pipePanel input, #pipePanel select').forEach(e => e.addEventListener('input', read));
  $('wOn').onclick = () => { P.on = !P.on; $('wOn').textContent = P.on ? 'Switch pump off' : 'Switch pump on'; };
  $('wPause').onclick = () => { loop.running = !loop.running; $('wPause').textContent = loop.running ? 'Pause' : 'Play'; };
  $('wPause').textContent = loop.running ? 'Pause' : 'Play';
  $('wReset').onclick = () => loop.reset();
  const tries = {
    cap: [{ wMode: 'dc', wPR: 1, wPL: 0, wPC: 1, wR: -0.3, wC: 0 }, 'A steady pump pushes water into the membrane. At first the flow is big (the membrane is slack). As it stretches it pushes back, the membrane gauge climbs to match the pump, and the flow drops to zero. Now press "Switch pump off": the stretched membrane pushes the water back the other way. That stored push is the stored charge. Try a bigger C: it takes longer to fill.'],
    ind: [{ wMode: 'dc', wPR: 1, wPL: 1, wPC: 0, wR: -0.3, wL: 0.5 }, 'A steady pump starts pushing, but the heavy wheel resists starting: at first all the pressure is across the wheel and the flow grows slowly. Once it spins steadily, the wheel needs no pressure at all, and only the valve limits the flow. Press "Switch pump off": the wheel keeps the water moving for a while. Try a heavier L.'],
    res: [{ wMode: 'ac', wPR: 1, wPL: 1, wPC: 1, wR: -0.7, wL: 0, wC: 0, wF: -0.8 }, 'The piston moves at the loop\'s natural frequency (0.16 per second for L = C = 1). The wheel and membrane effects cancel, so only the valve limits the flow, and the flow grows large. Move "Piston speed" away from the middle and watch the flow shrink.'],
    ring: [{ wMode: 'dc', wPR: 1, wPL: 1, wPC: 1, wR: -1.2, wL: 0, wC: 0 }, 'A nearly open valve (small R). The pump starts, the wheel overshoots, the membrane overfills, and the water sloshes back and forth before settling. That is ringing, like a probe with a long ground lead. Close the valve (raise R) and the sloshing dies faster.'],
    dcblock: [{ wMode: 'dc', wPR: 1, wPL: 0, wPC: 1, wR: -0.3, wC: 0 }, 'With a steady pump, the membrane fills and then the flow is zero forever: a capacitor blocks DC. Now switch the pump type to Piston (AC): the water keeps sloshing through. Raise the piston speed and the flow gets bigger.'],
    lblock: [{ wMode: 'ac', wPR: 1, wPL: 1, wPC: 0, wR: -0.3, wL: 0.7, wF: 0 }, 'A fast piston and a heavy wheel: the wheel barely moves before the piston reverses, so very little water flows. An inductor blocks fast AC. Slow the piston down and the flow grows. With a steady pump (DC) the wheel just spins: it passes DC.']
  };
  document.querySelectorAll('[data-try]').forEach(b => b.onclick = () => {
    const [set, msg] = tries[b.dataset.try];
    $('wReal').checked = false; $('wOpen').checked = false; $('wShort').checked = false;
    for (const k in set) { const e = $(k); if (e.type === 'checkbox') e.checked = !!set[k]; else e.value = set[k]; }
    P.on = true; $('wOn').textContent = 'Switch pump off';
    read(); loop.reset(); $('wTry').hidden = false; $('wTry').textContent = msg;
  });
  let tick = 0;
  loop.onframe = l => {
    if (P.real && tick % 15 === 0) read();
    if (++tick % 6) return;
    const { R, L, C } = l.eff(), u = P.real;
    const eC = P.parts.C ? 0.5 * l.q * l.q / C : 0, eL = P.parts.L ? 0.5 * L * l.I * l.I : 0;
    const f0 = P.parts.L && P.parts.C ? 1 / (2 * Math.PI * Math.sqrt(L * C)) : NaN;
    const bar = (e, t) => { const n = Math.round(20 * e / Math.max(eC + eL, 1e-30)); return '█'.repeat(n) + '·'.repeat(20 - n); };
    $('wOut').textContent =
      `Flow (current) ${u ? si(l.I, 'A') : l.I.toFixed(3)}    Water pushed into the membrane (charge) ${u ? si(l.q, 'C') : l.q.toFixed(3)}\n` +
      (P.parts.L && P.parts.C ? `Energy in the spinning wheel   ${bar(eL)}\nEnergy in the stretched membrane ${bar(eC)}\n` : '') +
      (isNaN(f0) ? '' : `Natural sloshing frequency f0 = ${u ? si(f0, 'Hz') : f0.toFixed(3) + ' per second'}`) +
      (P.mode === 'ac' && !isNaN(f0) ? `    piston: ${u ? si(P.f, 'Hz') : P.f.toFixed(3) + ' per second'}` : '');
  };
  read();
})();
