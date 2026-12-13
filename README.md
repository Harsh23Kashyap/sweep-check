# Sweep Check

An inner entropic-pressure solve review related to Cao and Schäfer's *Information geometric regularization of the barotropic Euler equation*.

[Pressure desk](https://harsh23kashyap.github.io/sweep-check/) · [Paper](https://arxiv.org/abs/2308.14127v5) · [Protocol](PROTOCOL.md) · [Findings](FINDINGS.md)

On192 authored periodic snapshots, residual-stopped warm Gauss–Seidel improved pressure accuracy over exactly two warm sweeps in all192 comparisons. It also used a median99 sweeps. Both adaptive arms met the registered1e−6 pressure bound, without cap failures. The direct cyclic1D solve remains the stronger inexpensive baseline. This is an accuracy diagnostic, not a speedup or an improved fluid simulator.

## Application

Compare saved pressure curves with their direct reference, inspect residual checkpoints, read individual cells and export a pressure review. Density and velocity have a separate normalized visualization. The user-started checkpoint playback is finite, stops when hidden or closed, and respects reduced-motion preferences through manual stepping. No fluid animation or interpolated experiment is implied. Private notes stay in local browser storage unless exported.

All192 current and previous reference systems were independently reconstructed with NumPy. The checker verified960 arms,768 stationary-iteration endpoints,4811 history checkpoints,192 zero-velocity controls and32 analytic Fourier controls. A fresh execution reproduced all first outputs byte for byte. No runner is imported by the checker.

## Reproduce

Python3.12+, NumPy, Node24. The scientific runner itself uses only Python's standard library. First outputs are protected against overwriting.

```sh
python pressure.py results/fresh
python check_pressure.py results/fresh
python verify_release.py
node check_site.mjs
python -m http.server 8000 --directory website
```

`results/fresh` must not already exist for the runner. The saved first run is in `results/first`. `EVIDENCE_SEAL.json` protects nine scientific files; `WEBSITE_RELEASE.json` covers the public runtime. The release workflow checks saved evidence and arithmetic before publishing only `website/`.

## Interpretation and review limits

The residual bound follows a discrete maximum-principle argument in exact arithmetic. Evaluating it in floating point does not make it an interval certificate, a discretization-error bound or a stability theorem. Warm starts are prescribed shifted analytic snapshots, not prior evolved Euler states.

The paper's1D experiments use direct elimination; its2D examples generally use one warm sweep on different evolved fields. Our two-sweep1D control does not reproduce or refute them. The Julia author code was inspected only in the documented sections and was not executed; Julia was absent from PATH. Full paper text reading and scoped artifact coverage are recorded in `PAPER_READ_COVERAGE.json`.

Native checks exercised all960 saved method views, note persistence, actual source-equal export, finite playback, checkpoint stepping, cell readout, phone width390 and real HTTP404/retry. Private axe checks found0 violations/42 passes with11 contrast nodes needing manual review. These are scoped automated checks, not accessibility certification. Spoken-screen-reader, OS reduced-motion emulation, tablet/zoom and comprehensive SVG contrast remain manual gaps. A mistaken attempt to click Next at the final checkpoint timed out because it was correctly disabled; Previous/Next and playback completion were then checked successfully.
