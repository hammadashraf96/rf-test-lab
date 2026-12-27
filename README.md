# RF and Test Engineering Lab

Interactive, browser-based simulators for learning the core instruments of RF and board-level test engineering. Each lab includes step-by-step guides and exercises with randomised values and instant answer checking.

**Live site:** https://hammadashraf96.github.io/rf-test-lab/

| Lab | What you practise |
| --- | --- |
| [Virtual oscilloscope](scope.html) | Triggering a sine wave; checking a clock (frequency, duty cycle, rise time, bandwidth limits); catching a rare pulse with Normal and Single trigger modes; measuring a buffer's propagation delay and fixing probe ground-lead ringing; decoding an I2C bus by hand. Also probe attenuation, AC/DC coupling, sample rate and aliasing. |
| [TDR simulator](tdr.html) | Identifying opens, shorts and thrus; calculating distance, reflection coefficient and impedance; finding a bad trace section; telling capacitive from inductive features; rise time and resolution. Includes a line builder. |
| [VNA and calibration](vna.html) | SOL + thru calibration on an instrument with realistic hidden errors; verification; measuring an antenna, resistor, cable and low-pass filter; Smith chart; calibration methods (SOLT, SOLR, TRL, LRM/LRRM, ECal); measurement procedure; connector types; probe types and GSG on-wafer probes. |
| [RLC explorer](rlc.html) | A live water-pipe loop (pump, valve, water wheel, membrane) where every value can be changed, plus resonance, damping and Q plots. |
| [Understanding terms](terms.html) | 30 glossary terms, from voltage to S-parameters, each with its own live water simulation. |

## Running it

No build step and no dependencies. Open `index.html` in a browser, or serve the folder with any static web server:

```
python3 -m http.server 8000
```

## How the simulations work

- **Oscilloscope** (`js/scope-sim.js`): analytic signal models with finite rise times (Gaussian edges), scope bandwidth (rise times add in quadrature), 2,500-point memory with a 5 GSa/s maximum sample rate (so aliasing appears at slow time bases), edge and I2C START triggering, and histogram-based top/base measurements.
- **TDR** (`js/tdr-sim.js`): a lossless transmission-line model that steps forward and backward waves through a chain of line segments, scattering at every impedance change, then applies the step's rise time with a Gaussian filter.
- **VNA** (`js/vna-sim.js`): a one-port three-term error model (directivity, source match, reflection tracking) plus transmission tracking, solved from short, open, load and thru measurements. Devices are built from ABCD matrices.

The simulation code is plain JavaScript and is tested in Node: `node --test` runs `test/sim.test.js` (no install needed, Node 18 or later), and GitHub Actions runs it on every push.

## Site design

The pages use a theme adapted from Blueprint in [Hallmark](https://github.com/Nutlope/hallmark) (MIT) and a token scale after [Astryx](https://github.com/meta/astryx) (MIT). The line drawing is this site's own, drawn on the engine of [Hairline](https://github.com/lucasmarkes/hairline) (MIT, license in `vendor/`); see Drawings below. `pick.js` turns a `data-pick` block into buttons that open one item at a time. Fonts are self-hosted (SIL Open Font License).

## Licence

MIT

## Drawings

The line drawings in `vendor/drawings-labs.js` were made for this site. They are not covered by this repository's license: (c) 2026 Hammad Ashraf, all rights reserved. They are drawn on the core of [Hairline](https://github.com/lucasmarkes/hairline) by Lucas Marques, which is MIT licensed (see `vendor/hairline.LICENSE`).
