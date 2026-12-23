# COSMOS LAB: Expert workbench

How much light reaches a detector through a cloud of particles?

The site calculates the direct light (Beer–Lambert) and the light scattered once (single scattering), for a homogeneous medium. Everything runs in the browser. Light scattered twice or more is not calculated.

## Run it

- **Online:** in the repository, open *Settings → Pages*, choose *Deploy from a branch*, then `main` and `/ (root)`.
- **On your computer:** run `python3 -m http.server` in this folder and open http://localhost:8000. Opening `index.html` directly does not work, because browsers block the calculation files.

An internet connection is needed for the 3D view (three.js) and the fonts.

## Files

| File | Role |
|---|---|
| `index.html` | Page and styles |
| `app.js` | Form, results and plots |
| `core.js` | Beer–Lambert, single scattering and Mie calculation |
| `grains.js` | Particle size distributions |
| `worker.js` | Runs the calculations in the background |
| `scene.js` | 3D view |
| `model.js`, `calc.js` | Explanation pages |

## Validation and reference

The results were compared with the original program of:

Nejjari et al., J. Quant. Spectrosc. Radiat. Transfer 350, 109760 (2026). https://doi.org/10.1016/j.jqsrt.2025.109760
