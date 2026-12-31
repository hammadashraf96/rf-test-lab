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

- **Front page line** (`js/line.js`): a board trace whose width sets its impedance (Hammerstad's formulas, 1.6 mm board, dielectric constant 4.3). A pulse is stepped through it cell by cell and splits wherever the impedance changes.

The simulation code is plain JavaScript and is tested in Node: `node --test` runs the files in `test/` (no install needed, Node 18 or later), and GitHub Actions runs them on every push.

## Site design

The site is a circuit board: gold is what you can press, white print is what you read, and dark glass is a screen. The drawings, animations, knobs, tabs and formula lettering are this site's own code. `js/knob.js` puts a trimmer you can turn over an ordinary list or slider, `js/tabs.js` shows one part at a time, and `js/formula.js` writes formulas as real text.

It uses two fonts, both under the SIL Open Font License (texts in `fonts/`): [Sono](https://fonts.google.com/specimen/Sono), and [M PLUS Rounded 1c](https://fonts.google.com/specimen/M+PLUS+Rounded+1c) for Greek letters and Ω.

## Licence

© 2026 Hammad Ashraf. Free for a person or freelancer (paid work included), a company of 3 people or fewer, and a nonprofit. A company of 4 or more needs a license: $25 a month for each person who uses it, no minimum. [Write to buy one](https://hammadashraf96.github.io/#contact). The full terms are in [LICENSE](LICENSE). Copies released earlier under the MIT License stay under it.
