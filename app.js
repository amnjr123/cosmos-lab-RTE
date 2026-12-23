{
const $ = id => document.getElementById(id), D2R = Math.PI / 180, esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const s = String(v).trim().replace(',', '.').replace(/\s*[×x]\s*10\^?/, 'e'); return s === '' ? NaN : Number(s); };
const sig = (v, n = 3) => { if (!isFinite(v)) return '–'; if (v === 0) return '0'; const a = Math.abs(v); if (a >= 1e5 || a < 1e-3) { const [m, e] = v.toExponential(n - 1).split('e'); return m + ' × 10' + String(+e).replace(/./g, c => ({ '-': '⁻' }[c] || '⁰¹²³⁴⁵⁶⁷⁸⁹'[c])); } return String(+v.toPrecision(n)); };
const watts = v => { if (!isFinite(v)) return '–'; if (v === 0) return '0 W'; for (const [u, k] of [['W', 1], ['mW', 1e-3], ['µW', 1e-6], ['nW', 1e-9], ['pW', 1e-12]]) if (v >= k * 0.9995) return +(v / k).toPrecision(3) + ' ' + u; return sig(v) + ' W'; };
const pct = v => !isFinite(v) ? '–' : v < 0.0005 ? '< 0.1%' : (100 * v).toPrecision(v < 0.1 ? 2 : 3).replace(/\.0$/, '') + '%';

/* ---------- fields: values are kept in the units shown ---------- */
const base = {
  ver: 3,
  lambda: 520, power: 1, emission: 'cone', sShape: 'disk', sR: 1.47, sRin: 0.8, sW: 10, sH: 4, theta: 0.3,
  L: 1, full: true, z1: 0.2, thick: 0.5, mode: 'tau', tau: 1, omega: 0.93, kappa: 0.07, sigma: 0.93, mass: 500, mec: 2,
  phase: 'hg', g: 0.853, g1: 0.88, g2: -0.749, a: 0.983, nHost: 1, n: 1.5, k: 0.002, rho: 2.5, from: 'own', dist: 'gauss2', xis: 'd', per: 'class', A1: 15.2, m1: 4.1, s1: 1.2, A2: 18, m2: 7.5, s2: 7.8, lo: 0.583, hi: 40.7, d: 2, gsd: 1.8, ga: 2, gb: 1, gc: 1, pw: 4, expr: 'a*exp(-(x-m)^2/(2*s^2))', coef: 'a = 10, m = 5, s = 2', table: '0.5, 0.2\n1, 0.7\n2, 1\n4, 0.6\n8, 0.2\n16, 0.03',
  conc: 'mass', cMass: 500, cNum: 100, cVol: 0.0001, dShape: 'disk', dR: 12.32, dRin: 5, dW: 20, dH: 20, fov: 5, dx: 0, dy: 0, resp: 0.3,
  T: 0.45, uT: 1, uL: 5, V0: 5, Vd: 0
};
const is = (k, ...v) => s => v.includes(s[k]), P = s => s.mode === 'particles', sized = s => P(s) || s.from === 'size', own = s => !sized(s), all = (...f) => s => f.every(q => q(s));
const F = {
  src: [
    { k: 'emission', l: 'Emission', o: [['collimated', 'Collimated beam'], ['cone', 'Diverging cone'], ['lambert', 'Lambertian (LED, diffuser)']] },
    { k: 'sShape', l: 'Shape', o: [['disk', 'Disk'], ['gauss', 'Gaussian spot'], ['ring', 'Ring'], ['rect', 'Rectangle'], ['point', 'Point']] },
    { k: 'lambda', l: 'Wavelength', u: 'nm', a: 150, b: 20000 }, { k: 'power', l: 'Emitted power', u: 'mW', a: 1e-9, b: 1e9 },
    { k: 'sR', l: s => s.sShape === 'gauss' ? 'Radius at 1/e²' : s.sShape === 'ring' ? 'Outer radius' : 'Radius', u: 'mm', a: 1e-3, b: 1e4, s: is('sShape', 'disk', 'gauss', 'ring') },
    { k: 'sRin', l: 'Inner radius', u: 'mm', a: 0, b: 1e4, s: is('sShape', 'ring'), v: s => num(s.sRin) < num(s.sR) || 'Must be smaller than the outer radius' },
    { k: 'sW', l: 'Width', u: 'mm', a: 1e-3, b: 1e4, s: is('sShape', 'rect') }, { k: 'sH', l: 'Height', u: 'mm', a: 1e-3, b: 1e4, s: is('sShape', 'rect') },
    { k: 'theta', l: 'Divergence, half-angle', u: '°', a: 0.001, b: 90, s: is('emission', 'cone'), r: [0.01, 90, 1] }],
  med: [
    { k: 'L', l: 'Source to detector', u: 'm', a: 1e-3, b: 1e5 }, { k: 'full', l: 'The medium fills the whole path', c: 1 },
    { k: 'z1', l: 'Medium starts at', u: 'm', a: 0, b: 1e5, s: s => !s.full }, { k: 'thick', l: 'Medium thickness', u: 'm', a: 1e-6, b: 1e5, s: s => !s.full, v: s => num(s.z1) + num(s.thick) <= num(s.L) * (1 + 1e-9) || 'The medium must end before the detector' },
    { k: 'mode', l: 'Describe it by', o: [['tau', 'Optical depth'], ['coef', 'Coefficients κ and σs'], ['mass', 'Mass concentration'], ['particles', 'Particles (Mie theory)']] },
    { k: 'tau', l: 'Optical depth τ', u: '', a: 0, b: 30, s: is('mode', 'tau'), r: [0, 8, 0] },
    { k: 'kappa', l: 'Absorption κ', u: 'm⁻¹', a: 0, b: 1e6, s: is('mode', 'coef') }, { k: 'sigma', l: 'Scattering σs', u: 'm⁻¹', a: 0, b: 1e6, s: is('mode', 'coef') },
    { k: 'mass', l: 'Mass concentration', u: 'mg/m³', a: 0, b: 1e9, s: is('mode', 'mass') }, { k: 'mec', l: 'Mass extinction', u: 'm²/g', a: 0, b: 1e4, s: is('mode', 'mass') },
    { k: 'omega', l: 'Single-scattering albedo ω', u: '', a: 0, b: 1, s: is('mode', 'tau', 'mass'), r: [0, 1, 0] },
    { k: 'rho', l: 'Particle density', u: 'g/cm³', a: 0.01, b: 25, s: P }, { k: 'conc', l: 'Concentration as', o: [['mass', 'Mass'], ['number', 'Number'], ['volume', 'Volume fraction']], s: P },
    { k: 'cMass', l: 'Mass concentration', u: 'mg/m³', a: 0, b: 1e9, s: all(P, is('conc', 'mass')) }, { k: 'cNum', l: 'Number concentration', u: 'cm⁻³', a: 0, b: 1e14, s: all(P, is('conc', 'number')) }, { k: 'cVol', l: 'Volume fraction', u: '%', a: 0, b: 74, s: all(P, is('conc', 'volume')) }],
  gr: [
    { k: 'from', l: 'Phase function from', o: [['own', 'Values I enter'], ['size', 'Particle sizes f(x)']], s: s => !P(s) },
    { k: 'phase', l: 'Phase function', o: [['mie', 'Mie'], ['hg', 'Henyey–Greenstein'], ['dhg', 'Double Henyey–Greenstein'], ['rayleigh', 'Rayleigh'], ['iso', 'Isotropic']], no: s => sized(s) ? ['rayleigh', 'iso'] : ['mie'] },
    { k: 'g', l: 'Asymmetry g', u: '', a: -0.99, b: 0.99, s: all(own, is('phase', 'hg')), r: [-0.95, 0.98, 0] },
    { k: 'g1', l: 'Forward lobe g₁', u: '', a: -0.99, b: 0.99, s: all(own, is('phase', 'dhg')) }, { k: 'g2', l: 'Backward lobe g₂', u: '', a: -0.99, b: 0.99, s: all(own, is('phase', 'dhg')) }, { k: 'a', l: 'Weight α of g₁', u: '', a: 0, b: 1, s: all(own, is('phase', 'dhg')) },
    { k: 'dist', l: 'Shape of f(x)', o: [['gauss2', 'Sum of two Gaussians'], ['lognormal', 'Log-normal'], ['gamma', 'Modified gamma'], ['power', 'Power law'], ['formula', 'My own formula'], ['table', 'Table of values'], ['mono', 'One size']], s: sized },
    { k: 'xis', l: 'x is the', o: [['d', 'Diameter'], ['r', 'Radius']], s: sized },
    { k: 'per', l: 'f(x) counts particles', o: [['class', 'Per size class'], ['um', 'Per µm']], s: all(sized, is('dist', 'gauss2', 'formula', 'table')) },
    ...[['A1', 'First peak: height'], ['m1', 'First peak: position', 'µm'], ['s1', 'First peak: width', 'µm'], ['A2', 'Second peak: height'], ['m2', 'Second peak: position', 'µm'], ['s2', 'Second peak: width', 'µm']].map(([k, l, u]) => ({ k, l, u: u || '', a: k[0] === 's' ? 1e-3 : k[0] === 'A' ? 0 : -300, b: k[0] === 'A' ? 1e12 : 300, s: all(sized, is('dist', 'gauss2')) })),
    { k: 'd', l: s => (s.dist === 'mono' ? '' : 'Median ') + (s.xis === 'r' ? 'radius' : 'diameter'), u: 'µm', a: 1e-3, b: 300, s: all(sized, is('dist', 'mono', 'lognormal')) }, { k: 'gsd', l: 'Geometric std. deviation', u: '', a: 1.02, b: 4, s: all(sized, is('dist', 'lognormal')) },
    { k: 'ga', l: 'Exponent a', u: '', a: -5, b: 50, s: all(sized, is('dist', 'gamma')) }, { k: 'gb', l: 'Coefficient b', u: '', a: 1e-6, b: 1e6, s: all(sized, is('dist', 'gamma')) }, { k: 'gc', l: 'Exponent c', u: '', a: 0.05, b: 10, s: all(sized, is('dist', 'gamma')) },
    { k: 'pw', l: 'Exponent p', u: '', a: -5, b: 12, s: all(sized, is('dist', 'power')) },
    { k: 'expr', l: 'f(x) =', ta: 2, s: all(sized, is('dist', 'formula')) }, { k: 'coef', l: 'Coefficients, as name = value', ta: 2, s: all(sized, is('dist', 'formula')) },
    { k: 'table', l: 'Two columns: x in µm, f(x)', ta: 5, s: all(sized, is('dist', 'table')), v: s => rowsOK(s.table) || 'Give at least two lines, with x increasing' },
    { k: 'lo', l: 'Smallest x', u: 'µm', a: 1e-3, b: 300, s: all(sized, is('dist', 'gauss2', 'gamma', 'power', 'formula')) }, { k: 'hi', l: 'Largest x', u: 'µm', a: 1e-3, b: 300, s: all(sized, is('dist', 'gauss2', 'gamma', 'power', 'formula')), v: s => num(s.hi) > num(s.lo) || 'Must exceed the smallest x' },
    { k: 'n', l: 'Index of particles, n', u: '', a: 0.1, b: 8, s: sized }, { k: 'k', l: 'Absorption index, k', u: '', a: 0, b: 10, s: sized }, { k: 'nHost', l: 'Index of host medium', u: '', a: 1, b: 3, s: sized, v: s => Math.abs(num(s.n) - num(s.nHost)) + num(s.k) > 1e-6 || 'Particles and host have the same index' }],
  det: [
    { k: 'dShape', l: 'Shape', o: [['disk', 'Disk'], ['rect', 'Rectangle'], ['ring', 'Ring']] },
    { k: 'dR', l: s => s.dShape === 'ring' ? 'Outer radius' : 'Radius', u: 'mm', a: 1e-3, b: 1e4, s: is('dShape', 'disk', 'ring') }, { k: 'dRin', l: 'Inner radius', u: 'mm', a: 0, b: 1e4, s: is('dShape', 'ring'), v: s => num(s.dRin) < num(s.dR) || 'Must be smaller than the outer radius' },
    { k: 'dW', l: 'Width', u: 'mm', a: 1e-3, b: 1e4, s: is('dShape', 'rect') }, { k: 'dH', l: 'Height', u: 'mm', a: 1e-3, b: 1e4, s: is('dShape', 'rect') },
    { k: 'fov', l: 'Field of view, half-angle', u: '°', a: 0.01, b: 90, r: [0.1, 90, 1] }, { k: 'dx', l: 'Shift, horizontal', u: 'mm', a: -1e5, b: 1e5 }, { k: 'dy', l: 'Shift, vertical', u: 'mm', a: -1e5, b: 1e5 }, { k: 'resp', l: 'Responsivity', u: 'A/W', a: 0, b: 1e6 }],
  ret: [{ k: 'T', l: 'Measured transmittance', u: '', a: 1e-6, b: 1 }, { k: 'uT', l: 'Uncertainty of T', u: '%', a: 0, b: 50 }, { k: 'uL', l: 'Uncertainty of thickness', u: 'mm', a: 0, b: 1e5 }, { k: 'V0', l: 'Clear signal (series)', u: '', a: 1e-12, b: 1e12, v: s => num(s.V0) > num(s.Vd) || 'Must exceed the dark signal' }, { k: 'Vd', l: 'Dark signal (series)', u: '', a: -1e12, b: 1e12 }]
};
const rowsOf = t => String(t).split(/\r?\n/).map(r => { const p = r.trim().split(/[;\t]|,\s+|\s+|,(?=[^,]*$)/).filter(q => q !== ''); return p.slice(0, 2).map(num); }).filter(p => p.length === 2 && p.every(isFinite));
const rowsOK = t => { const r = rowsOf(t); return r.length > 1 && r.every((q, i) => q[0] > 0 && (!i || q[0] > r[i - 1][0])); };
/* the grain sizes in use: diameters in µm and grains per unit of ln(size), or an error to show */
let gKey = '', gVal = null;
function grains() {
  const s = S, key = JSON.stringify([s.dist, s.xis, s.per, s.A1, s.m1, s.s1, s.A2, s.m2, s.s2, s.lo, s.hi, s.d, s.gsd, s.ga, s.gb, s.gc, s.pw, s.expr, s.coef, s.table]); if (key === gKey) return gVal; gKey = key;
  if (s.dist === 'mono') return gVal = null; const v = { dist: s.dist, x: s.xis, per: s.per, expr: s.expr, coef: s.coef, rows: s.dist === 'table' ? rowsOf(s.table) : null, md: num(s.d) }; for (const k of ['A1', 'm1', 's1', 'A2', 'm2', 's2', 'lo', 'hi', 'gsd', 'ga', 'gb', 'gc', 'pw']) v[k] = num(s[k]);
  try { gVal = Grains.table(v); const top = gVal.d[gVal.d.length - 1]; if (top > 1500) gVal = { error: 'Particles above 1.5 mm in diameter are too large for this Mie calculation' }; } catch (e) { gVal = { error: e.message }; } return gVal;
}

const PRE = [
  ['Laser through particles (HG)', {}],
  ['Laser through spherical particles (Mie)', { from: 'size', phase: 'mie' }],
  ['Wide source through particles (DHG)', { theta: 17, fov: 30, phase: 'dhg' }],
  ['Spherical particles, by concentration (Mie)', { emission: 'cone', sShape: 'gauss', sR: 1, theta: 0.05, L: 1.2, mode: 'particles', phase: 'mie', dist: 'lognormal', d: 2, gsd: 1.8, n: 1.5, k: 0.002, rho: 2.5, conc: 'mass', cMass: 2500, dR: 5.6, fov: 10 }],
  ['LED through fog droplets (Mie)', { emission: 'lambert', sShape: 'disk', sR: 5, lambda: 590, power: 500, L: 10, mode: 'particles', phase: 'mie', dist: 'lognormal', d: 8, gsd: 1.35, n: 1.333, k: 0, rho: 1, conc: 'number', cNum: 700, dR: 25, fov: 30 }],
  ['Near-infrared beam over 20 m (DHG)', { emission: 'cone', sShape: 'gauss', sR: 5, theta: 0.05, lambda: 905, power: 10, L: 20, mode: 'mass', mass: 60, mec: 0.6, omega: 0.95, phase: 'dhg', dR: 25, fov: 1, resp: 0.6 }],
  ['Latex spheres in water (Mie)', { emission: 'collimated', sShape: 'gauss', sR: 1, lambda: 633, power: 2, L: 0.05, full: false, z1: 0.02, thick: 0.01, mode: 'particles', phase: 'mie', dist: 'mono', d: 0.5, n: 1.587, k: 0, nHost: 1.332, rho: 1.05, conc: 'volume', cVol: 0.01, dR: 4, fov: 8, resp: 0.4 }],
  ['Clear air, no particles', { tau: 0 }]
];

/* ---------- state ---------- */
const I4 = [0, 1, 2, 3];
let S = { ...base }, hist = [], ui = { mode: 'home', preset: 0, plots: [{ v: 'sweep', x: 'tau', y: 'power', log: true, tab: false }, { v: 'phase', x: 'fov', y: 'short', log: true, tab: false }, { v: 'sweep', x: 'fov', y: 'short', log: false, tab: false }, { v: 'depth', x: 'L', y: 'power', log: false, tab: false }], series: '' }, last = null, held = [null, null, null, null], res = [null, null, null, null], ret = null, bench = null;
try { const q = JSON.parse(localStorage.getItem('cosmos-wb3')); if (q && q.S) { S = { ...base, ...q.S }; ui = { ...ui, ...q.ui, plots: ui.plots.map((p, i) => ({ ...p, ...(q.ui && q.ui.plots || [])[i] })) }; } } catch (e) {}
const save = () => { try { localStorage.setItem('cosmos-wb3', JSON.stringify({ S, ui })); } catch (e) {} };

/* ---------- form ---------- */
const val = (f, s) => typeof f.l === 'function' ? f.l(s) : f.l, fid = f => 'f-' + f.k;
function fieldHTML(f) {
  const id = fid(f);
  if (f.o) return `<div class="f sel" data-k="${f.k}"><label for="${id}"></label><select id="${id}">${f.o.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select></div>`;
  if (f.c) return `<div class="f chk" data-k="${f.k}"><input type="checkbox" id="${id}"><label for="${id}"></label></div>`;
  if (f.ta) return `<div class="f wide" data-k="${f.k}"><label for="${id}"></label><textarea id="${id}" rows="${f.ta}" spellcheck="false"></textarea><div class="err" hidden></div></div>`;
  return `<div class="f" data-k="${f.k}"><label for="${id}"></label><input type="text" inputmode="decimal" id="${id}"><span class="u">${f.u}</span>${f.r ? `<input type="range" id="${id}-r" min="0" max="1000" aria-label="slider">` : ''}<div class="err" hidden></div></div>`;
}
const box = { src: $('fs-src'), med: $('fs-med'), gr: $('fs-gr'), det: $('fs-det'), ret: $('ret-form') };
for (const b in F) box[b].insertAdjacentHTML('beforeend', F[b].map(fieldHTML).join('') + (b === 'ret' || b === 'eng' ? '' : `<p class="derived" id="dv-${b}"></p>`));
$('fs-gr').insertBefore($('fx'), $('f-n').closest('.f'));
const toR = (f, v) => { const [a, b, l] = f.r; return 1000 * (l ? Math.log(Math.max(a, v) / a) / Math.log(b / a) : (v - a) / (b - a)); }, fromR = (f, t) => { const [a, b, l] = f.r, v = l ? a * (b / a) ** (t / 1000) : a + (b - a) * t / 1000; return +v.toPrecision(3); };
const LIST = Object.values(F).flat(), shown = f => !f.s || f.s(S);
function check(f) { if (f.o || f.c) return ''; if (!f.ta) { const v = num(S[f.k]); if (!isFinite(v)) return 'Enter a number'; if (v < f.a) return 'Minimum ' + f.a; if (v > f.b) return 'Maximum ' + f.b; } const r = f.v ? f.v(S) : true; return r === true ? '' : r; }
function paint(skip) {
  let bad = 0;
  for (const [b, list] of Object.entries(F)) for (const f of list) {
    const el = $(fid(f)), row = el.closest('.f'), on = shown(f); row.hidden = !on; if (!on) continue;
    row.querySelector('label').textContent = val(f, S); if (f.c) { el.checked = !!S[f.k]; continue; } if (el !== skip) el.value = S[f.k];
    if (f.r && $(fid(f) + '-r') !== skip) { const r = $(fid(f) + '-r'); r.value = toR(f, num(S[f.k]) || 0); r.setAttribute('aria-label', val(f, S)); }
    if (f.o) { if (f.no) for (const o of el.options) o.hidden = o.disabled = f.no(S).includes(o.value); continue; } const e = check(f), box = row.querySelector('.err'); el.setAttribute('aria-invalid', !!e); box.hidden = !e; box.textContent = e; if (e && b !== 'ret') bad++;
  }
  const on = sized(S), box2 = $('fx'), gt = on && !bad ? grains() : null; box2.hidden = !on || S.dist === 'mono'; $('fx-err').textContent = gt && gt.error ? gt.error : ''; if (gt && gt.error) bad++; if (gt && !gt.error) preview(gt);

  const pt = $('f-sShape').querySelector('[value=point]'); pt.disabled = S.emission === 'collimated';
  return bad;
}
const fit = () => { if (sized(S) ? !['mie', 'hg', 'dhg'].includes(S.phase) : S.phase === 'mie') S.phase = sized(S) ? 'mie' : 'hg'; };
function preview(t) {
  const W = 330, H = 104, X = v => 6 + (W - 12) * Math.log(v / t.x[0]) / Math.log(t.x[t.x.length - 1] / t.x[0]), m = Math.max(...t.y), tk = []; for (let e = -3; e < 4; e++) for (const q of [1, 3]) { const v = q * 10 ** e; if (v >= t.x[0] && v <= t.x[t.x.length - 1]) tk.push(v); }
  $('fx-svg').innerHTML = tk.map(v => `<path d="M${X(v).toFixed(1)} 84v4" stroke="#5d6c75"/><text x="${X(v).toFixed(1)}" y="101" text-anchor="middle">${+v.toPrecision(1)}</text>`).join('') + `<path d="M6 84H${W - 6}" stroke="#5d6c75"/><path d="M${t.x.map((v, i) => X(v).toFixed(1) + ' ' + (84 - 78 * t.y[i] / m).toFixed(1)).join('L')}" fill="none" stroke="var(--beam)" stroke-width="2"/>`; $('fx-cap').textContent = `f(x) against x, the ${S.xis === 'r' ? 'radius' : 'diameter'} in µm.` + (S.per === 'class' && ['gauss2', 'formula'].includes(S.dist) ? ' Classes are taken as evenly spaced on a log scale, as in most particle counters.' : ['gamma', 'power'].includes(S.dist) ? ' It counts particles per µm.' : '');
}
let hTimer = 0;
function set(k, v, el) {
  if (!hTimer) { hist.push(JSON.stringify(S)); if (hist.length > 60) hist.shift(); } clearTimeout(hTimer); hTimer = setTimeout(() => { hTimer = 0; }, 700);
  S[k] = v; if (k === 'from' && v === 'size') S.phase = 'mie'; if (k === 'mode' && v === 'particles' && S.from !== 'size') S.phase = 'mie'; fit(); if (S.emission === 'collimated' && S.sShape === 'point') S.sShape = 'gauss'; $('undo').disabled = false; go(el);
}
for (const f of LIST) {
  const el = $(fid(f)); el.addEventListener(f.o || f.c ? 'change' : 'input', () => set(f.k, f.c ? el.checked : el.value, el));
  if (f.r) $(fid(f) + '-r').addEventListener('input', e => set(f.k, fromR(f, +e.target.value), e.target));
  if (!f.o && !f.c && !f.ta) el.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key], v = num(el.value); if (!d || !isFinite(v)) return; e.preventDefault(); const st = 10 ** Math.floor(Math.log10(Math.abs(v) || 1) - 1); el.value = +Math.min(f.b, Math.max(f.a, v + d * st)).toPrecision(6); set(f.k, el.value, el); });
}
$('form').addEventListener('submit', e => e.preventDefault());

/* the same setup in SI units, for the core */
function SI() {
  const n = k => num(S[k]), mm = k => n(k) * 1e-3, L = n('L'), z1 = S.full ? 0 : n('z1'), z2 = S.full ? L : Math.min(L, z1 + n('thick'));
  const m = { mode: S.mode, tau: n('tau'), kappa: n('kappa'), sigma: n('sigma'), omega: n('omega'), mass: n('mass') * 1e-6, mec: n('mec') * 1e3 };
  m.phase = S.phase === 'hg' ? { type: 'hg', g: n('g') } : S.phase === 'dhg' ? { type: 'dhg', g1: n('g1'), g2: n('g2'), a: n('a') } : { type: S.phase };
  if (sized(S)) { const t = grains(), k = S.xis === 'r' ? 2e-6 : 1e-6; Object.assign(m, { sized: true, want: S.phase, nHost: n('nHost'), n: n('n'), k: n('k'), sizes: S.dist === 'mono' ? { type: 'mono', d: n('d') * k } : S.dist === 'lognormal' ? { type: 'lognormal', d: n('d') * k, gsd: n('gsd') } : { type: 'table', d: t.d.map(v => v * 1e-6), w: t.w } }); }
  if (P(S)) Object.assign(m, { rho: n('rho') * 1000, conc: S.conc === 'mass' ? { type: 'mass', v: n('cMass') * 1e-6 } : S.conc === 'number' ? { type: 'number', v: n('cNum') * 1e6 } : { type: 'volume', v: n('cVol') / 100 } });
  return { lambda: n('lambda') * 1e-9, L, z1, z2, medium: m,
    source: { shape: S.sShape, r: mm('sR'), rin: mm('sRin'), w: mm('sW'), h: mm('sH'), emission: S.emission, theta0: n('theta') * D2R },
    det: { shape: S.dShape, r: mm('dR'), rin: mm('dRin'), w: mm('dW'), h: mm('dH'), x: mm('dx'), y: mm('dy'), fov: n('fov') * D2R } };
}

/* ---------- workers: one for the live point, one for plots ---------- */
const mk = on => { let w = null, busy = false; const start = () => { w = new Worker('worker.js'); busy = 0; w.onmessage = e => { busy--; on(e.data); }; w.onerror = e => { e.preventDefault(); fail('The calculation stopped: ' + (e.message || 'worker error')); }; }; start(); return { send(list) { if (busy > 0) { w.terminate(); start(); } for (const m of list) { busy++; w.postMessage(m); } } }; };
let id = 0; const fail = t => { $('verdict').textContent = t; if (ui.mode === 'retrieve') { $('ret-out').innerHTML = ''; $('ret-note').textContent = t; } document.body.classList.remove('busy'); };
const main = mk(m => { if (m.id !== id) return; if (m.error) return fail(m.error); if (m.job === 'point') { last = m; show(); }
  else { ret = m; retrieve(); } });
const side = mk(m => { if (Math.floor(m.id) !== id) return; const i = Math.round((m.id % 1) * 4); if (m.error) return;
  res[i] = m; plot(i); });

let tm = 0, cur = null;
function go(el) {
  save(); const bad = paint(el); clearTimeout(tm); id++;
  if (bad) { document.body.classList.add('busy'); fail('Correct the ' + (bad > 1 ? bad + ' fields' : 'field') + ' marked in red to see the result.'); document.body.classList.add('busy'); return; }
  document.body.classList.add('busy'); tm = setTimeout(() => { cur = SI(); main.send(ui.mode === 'retrieve' ? [{ id, job: 'point', c: cur }, { id, job: 'retrieve', c: cur }] : [{ id, job: 'point', c: cur }]); sweeps(); }, el ? 90 : 0);
}

/* ---------- live results ---------- */
const colour = nm => {                    // approximate sRGB colour of a wavelength; outside the visible range a marker colour
  if (nm < 380) return [0.5, 0.3, 1]; if (nm > 760) return [1, 0.12, 0.16]; const k = (a, b) => (nm - a) / (b - a); let c = nm < 440 ? [k(440, 380), 0, 1] : nm < 490 ? [0, k(440, 490), 1] : nm < 510 ? [0, 1, k(510, 490)] : nm < 580 ? [k(510, 580), 1, 0] : nm < 645 ? [1, k(645, 580), 0] : [1, 0, 0];
  const f = nm < 420 ? 0.45 + 0.55 * k(380, 420) : nm > 700 ? 0.5 + 0.5 * k(760, 700) : 1; return c.map(v => Math.max(0.04, v * f)); };
const ICON = { good: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="var(--good)"/><path d="M7 12.5l3.3 3.3L17 9" fill="none" stroke="#05120a" stroke-width="2.4"/></svg>', warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5L23 22H1z" fill="var(--warn)"/><path d="M12 9v6M12 17.2v2" stroke="#1b1300" stroke-width="2.4"/></svg>', bad: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 1h9L23 7.5v9L16.5 23h-9L1 16.5v-9z" fill="var(--bad)"/><path d="M8 8l8 8M16 8l-8 8" stroke="#2a0504" stroke-width="2.4"/></svg>' };
const wide = () => S.emission === 'lambert' || (S.emission === 'cone' && num(S.theta) > 45);
function show() {
  document.body.classList.remove('busy'); const m = last, W = num(S.power) * 1e-3, F0 = m.r.bl[0][0] * W, F1 = m.r.ss[0][0] * W, sum = F0 + F1, vac = m.r.vac[0] * W, short = sum > 0 ? F1 / sum : 0, miss = Core.missing(F0, F1, m.tau * m.md.omega, wide()), resp = num(S.resp);
  $('r-bl').textContent = watts(F0); $('r-blT').textContent = vac > 0 ? 'Transmittance ' + sig(F0 / vac, 4) : 'No direct light arrives';
  $('r-ss').textContent = watts(F1); $('r-ssE').textContent = F1 > 0 ? '± ' + pct(1.96 * m.r.ss[0][1] / m.r.ss[0][0]) + ' numerical, 95%' : '';
  $('r-tot').textContent = watts(sum); $('r-totT').textContent = resp > 0 ? 'Current ' + watts(sum * resp).replace('W', 'A') : vac > 0 ? 'Transmittance ' + sig(sum / vac, 4) : '';
  $('r-tau').textContent = sig(m.tau, 4); $('r-beta').textContent = 'β = ' + sig(m.md.beta, 4) + ' m⁻¹';
  let ic, t;
  const low = short < 0.01 ? 'Beer–Lambert is sufficient' : 'Beer–Lambert reads at least ' + pct(short) + ' too low';
  if (!(sum > 0)) { ic = 'warn'; t = 'No light reaches the detector in this geometry.'; }
  else if (!(F0 > 0)) { ic = miss < 0.05 ? 'good' : miss < 0.2 ? 'warn' : 'bad'; t = 'Only scattered light reaches the detector, so Beer–Lambert predicts nothing. ' + (miss < 0.05 ? 'Single scattering is sufficient.' : 'Higher orders may add ' + (miss < 0.2 ? 'up to about ' + pct(miss) : 'a large part') + ' of the signal.'); }
  else if (miss < 0.05) { ic = 'good'; t = short < 0.01 ? low + (F1 > 0 ? ' here. Scattered light adds ' + pct(short) + '.' : ' here. No light is scattered.') : low + '. Single scattering corrects it: higher orders are estimated below 5%.'; }
  else if (miss < 0.2) { ic = 'warn'; t = low + '. Single scattering is only approximate: higher orders may reach ' + pct(miss) + ' of the signal.'; }
  else { ic = 'bad'; t = low + '. Single scattering is not reliable here either. Use a multiple-scattering model.'; }
  /* the setups compared with the original program: disk source with a conical emission, disk detector, medium over the whole path */
  const q0 = cur.source, src = q0.shape === 'disk' && q0.emission === 'cone' && cur.det.shape === 'disk' && cur.z1 === 0 && cur.z2 === cur.L ? 'Validated against the models of Nejjari et al., 2026.' : 'This shape is outside the comparison with Nejjari et al., 2026. It was checked in other ways: see “Method and checks”.';
  $('verdict').innerHTML = ICON[ic] + '<span>' + esc(t) + '<small>' + esc(src) + '</small></span>';
  /* derived quantities */
  const c = cur, A = Core.area(c.det) * 1e6; $('dv-det').textContent = `Area ${sig(A)} mm². Solid angle of the field of view ${sig(2 * Math.PI * (1 - Math.cos(c.det.fov)))} sr.`;
  $('dv-src').textContent = S.emission === 'cone' ? `Full divergence ${sig(2 * num(S.theta) * D2R * 1000)} mrad. ${spotText(c)}` : S.emission === 'collimated' ? 'The beam keeps its size along the path.' : 'Radiance is the same in every direction.';
  const b = m.md.bulk; $('dv-med').textContent = `κ = ${sig(m.md.beta * (1 - m.md.omega))} m⁻¹, σs = ${sig(m.md.beta * m.md.omega)} m⁻¹, ω = ${sig(m.md.omega)}.` + (P(S) ? ` Mass extinction ${sig(m.md.mec / 1000)} m²/g, ${sig(m.md.N * 1e-6)} particles per cm³.` : '');
  const mo = m.md.mom; $('dv-gr').textContent = (b ? (S.phase === 'mie' ? 'Mie theory assumes homogeneous spheres. ' : '') + `From f(x): g = ${sig(b.g)}, effective radius ${sig(b.reff * 1e6)} µm` + (P(S) ? '. ' : `, ω = ${sig(b.omega)} for this index (your albedo ω is used). `) + (mo && mo.dhg ? `Double Henyey–Greenstein: g₁ = ${sig(mo.dhg.g1)}, g₂ = ${sig(mo.dhg.g2)}, α = ${sig(mo.dhg.a)}. ` : '') : `g = ${sig(m.md.g)}. `) + `${pct(m.c5)} of scattered light leaves within 5° of the beam.`;
  /* physical warnings */
  const N = [], lam = c.lambda;
  if (S.emission === 'collimated') { const w = c.source.shape === 'rect' ? Math.min(c.source.w, c.source.h) / 2 : c.source.shape === 'ring' ? c.source.r - c.source.rin : c.source.r, th = lam / (Math.PI * w * (P(S) ? num(S.nHost) : 1)); if (th * c.L > 0.2 * w) N.push(`Diffraction would widen this beam: about ${sig(th / D2R)}° half-angle, or ${sig(th * c.L * 1000)} mm at the detector. Choose “Diverging cone” with that angle for a realistic beam.`); }
  if (lam > 3e-6) N.push('Above about 3 µm, thermal emission from the medium and the walls can matter. It is not included.');
  if (b && m.md.fv > 0.01) N.push(`The volume fraction is ${pct(m.md.fv)}. Above about 1%, particles no longer scatter independently and these results are unreliable.`);
  if (P(S) && num(S.nHost) > 1) N.push('Angles are those inside the host medium. Refraction and reflection at windows are not included.');
  if (P(S) && num(S.k) > 0 && b.omega < 0.5) N.push(`Absorption dominates: ω = ${sig(b.omega)}. Check the absorption index k.`);
  if (m.tau * m.md.omega < 1e-3) N.push('With almost no scattering, a real beam is invisible from the side. It is drawn on the bench only as a guide.');
  if (lam < 380e-9 || lam > 760e-9) N.push('This wavelength is invisible. The beam colour on the bench is only a marker.');
  $('notes').hidden = !N.length; $('notes').innerHTML = N.map(n => '<li>' + esc(n) + '</li>').join('');
  const rgb = colour(num(S.lambda)); document.documentElement.style.setProperty('--beam', `rgb(${rgb.map(v => Math.round(255 * (0.35 + 0.65 * v))).join(',')})`);
  /* bench */
  if (bench && !['calc', 'model'].includes(ui.mode) && show.bench !== m) { show.bench = m;
    const q = cur.source, dd = cur.det, inr = dd.shape === 'rect' ? Math.min(dd.w, dd.h) / 2 : dd.r, out = q.shape === 'rect' ? Math.hypot(q.w, q.h) / 2 : q.shape === 'point' ? 0 : q.r, ang = q.emission === 'cone' ? q.theta0 : q.emission === 'collimated' ? 0 : Math.PI / 2;
    $('leg-par').hidden = !(m.tau > 0); $('leg-in').hidden = $('leg-out').hidden = !(m.tau > 0 && m.md.omega > 0); $('leg-abs').hidden = !(m.tau > 0 && m.md.omega < 1);
    // all direct light is received when the spot fits in the detector and the angles fit in the field of view
    $('leg-miss').hidden = dd.shape !== 'ring' && q.shape !== 'gauss' && ang <= dd.fov && ang < 1.57 && Math.hypot(dd.x, dd.y) + out + cur.L * Math.tan(ang) <= inr; const ky = bench.update({ c: { ...c, omega: m.md.omega }, tau: m.tau, rgb, phase: m.phase, pick: m.pick, vac: m.r.vac[0], rel: vac > 0 ? sum / vac : 0.05 }); $('scale').textContent = 'Path to scale. Widths magnified ' + (ky >= 10 ? Math.round(ky).toLocaleString('en') : sig(ky, 2)) + '×. Photons that reach the detector are drawn more often than they occur.'; $('leg-lost').hidden = $('leg-out').hidden && $('leg-abs').hidden && $('leg-miss').hidden; labels(); }
  if (ui.mode === 'predict') for (const i of I4) if (ui.plots[i].v !== 'sweep') plot(i);
  if (ui.mode === 'model') Model.show({ grains: sized(S) ? grains() : null, $, sig, watts, S, c, m, P: num(S.power) * 1e-3 });
  if (ui.mode === 'calc') codeText(), Calc.show({ $, esc, sig, watts, S, c, m, P: num(S.power) * 1e-3 });
}
const spotText = c => { const r = (Core.area({ ...c.source, shape: c.source.shape === 'gauss' ? 'disk' : c.source.shape }) ? (c.source.shape === 'rect' ? Math.max(c.source.w, c.source.h) / 2 : c.source.r) : 0) + c.L * Math.tan(c.source.theta0); return `Beam radius at the detector ${sig(r * 1000)} mm.`; };
function labels() {
  const nm = { disk: 'disk', ring: 'ring', rect: 'rectangle', gauss: 'Gaussian spot', point: 'point' }, sz = (s, r, w, h) => s === 'rect' ? `${w} × ${h} mm` : s === 'point' ? '' : `${sig(2 * r)} mm`;
  $('t-source').innerHTML = `<b>Source</b><span>${esc(sz(S.sShape, num(S.sR), S.sW, S.sH))} ${nm[S.sShape]}, ${esc(S.lambda)} nm</span>`; $('t-medium').innerHTML = `<b>τ = ${sig(last.tau)}</b><span>ω = ${sig(last.md.omega)}, g = ${sig(last.md.g)}</span>`; $('t-detector').innerHTML = `<b>Detector</b><span>${esc(sz(S.dShape, num(S.dR), S.dW, S.dH))} ${nm[S.dShape]}, ±${esc(S.fov)}°</span>`;
  for (const k of ['source', 'medium', 'detector']) $('t-' + k).hidden = false;
}

/* ---------- plots ---------- */
const XS = { tau: ['Optical depth τ', 1], L: ['Source to detector (m)', 1], fov: ['Field of view, half-angle (°)', 1 / D2R], theta0: ['Divergence, half-angle (°)', 1 / D2R], detSize: ['Detector radius or width (mm)', 1e3], srcSize: ['Source radius or width (mm)', 1e3], offset: ['Detector shift, horizontal (mm)', 1e3], g: ['Asymmetry g', 1], lambda: ['Wavelength (nm)', 1e9], diameter: ['Particle diameter (µm)', 1e6] };
const xOK = k => k === 'theta0' ? S.emission === 'cone' : k === 'srcSize' ? S.sShape !== 'point' : k === 'g' ? own(S) && S.phase === 'hg' : k === 'lambda' ? P(S) : k === 'diameter' ? P(S) && ['mono', 'lognormal'].includes(S.dist) : true;
const YS = { power: 'Detected power', trans: 'Transmittance', short: 'Beer–Lambert shortfall', beta: 'Extinction coefficient', omega: 'Albedo ω', g: 'Asymmetry g' }, yOK = (k, x) => !['beta', 'omega', 'g'].includes(k) || ['lambda', 'diameter'].includes(x);
const VS = { sweep: 'Vary one parameter', phase: 'Phase function', polar: 'Phase function, polar', angle: 'Arrival angle at the detector', depth: 'Where scattered light comes from', sizes: 'Particle sizes' }, vOK = k => k !== 'sizes' || (sized(S) && S.dist !== 'mono');
function xsOf(k, c) {
  const geo = (a, b, n = 25) => Array.from({ length: n }, (_, i) => a * (b / a) ** (i / (n - 1))), lin = (a, b, n = 25) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1)), s = c.source, d = c.det, w = q => q.shape === 'rect' ? q.w : q.r;
  if (k === 'tau') { const t = last && last.id === id ? last.tau : c.medium.mode === 'tau' ? c.medium.tau : 1; return lin(0, Math.min(30, Math.max(3, Math.ceil(2 * t))), 49); }
  if (k === 'L') return geo(Math.max(c.L / 5, S.full ? 0 : c.z2), c.L * 5); if (k === 'fov') return geo(0.1 * D2R, 90 * D2R, 31); if (k === 'theta0') return geo(0.02 * D2R, 80 * D2R, 31);
  if (k === 'detSize') return geo(w(d) / 10, w(d) * 10); if (k === 'srcSize') return geo(w(s) / 10, w(s) * 10); if (k === 'offset') { const m = Math.max(4 * w(d), 4 * w(s), 3 * Math.abs(d.x)); return lin(0, m, 31); }
  if (k === 'g') return lin(-0.9, 0.96, 32); if (k === 'lambda') return lin(350e-9, 1650e-9, 27); return geo(Math.max(5e-8, c.medium.sizes.d / 12), Math.min(4e-5, Math.max(c.medium.sizes.d * 10, 1e-7)), 27);
}
function sweeps() { const jobs = []; for (const i of I4) { const p = ui.plots[i]; res[i] = null; if (ui.mode !== 'predict' || p.v !== 'sweep') continue; if (!xOK(p.x)) p.x = 'tau'; if (!yOK(p.y, p.x)) p.y = 'power'; jobs.push({ id: id + i / 4, job: 'sweep', key: p.x, xs: xsOf(p.x, cur), c: cur }); } bars(); if (jobs.length) side.send(jobs); }

$('plots').innerHTML = I4.map(i => `<section class="plot" aria-label="Plot ${i + 1}"><div class="bar"><select id="p${i}-v" aria-label="What to plot"></select><button type="button" id="p${i}-log">Log</button><button type="button" id="p${i}-hold" title="Keep these curves to compare with the next setup">Hold</button><button type="button" id="p${i}-tab">Table</button></div><div class="bar xy" id="p${i}-xy"><select id="p${i}-y" aria-label="Quantity"></select><span>against</span><select id="p${i}-x" aria-label="Parameter to vary"></select></div><div id="p${i}-c"></div><div class="key" id="p${i}-k"></div><p class="cap" id="p${i}-n"></p></section>`).join('');
const opts = (el, o, ok, v) => { el.innerHTML = Object.entries(o).filter(([k]) => ok(k)).map(([k, l]) => `<option value="${k}">${Array.isArray(l) ? l[0] : l}</option>`).join(''); el.value = v; };
function bars() { for (const i of I4) { const p = ui.plots[i]; if (!vOK(p.v)) p.v = 'phase'; opts($(`p${i}-v`), VS, vOK, p.v); opts($(`p${i}-y`), YS, k => yOK(k, p.x), p.y); opts($(`p${i}-x`), XS, xOK, p.x); const sw = p.v === 'sweep'; $(`p${i}-xy`).classList.toggle('off', !sw); $(`p${i}-log`).hidden = p.v === 'polar' || p.v === 'sizes' || (sw && ['omega', 'g', 'short'].includes(p.y)); for (const b of ['log', 'tab']) $(`p${i}-${b}`).setAttribute('aria-pressed', !!p[b]); $(`p${i}-hold`).setAttribute('aria-pressed', !!held[i]); $(`p${i}-hold`).textContent = held[i] ? 'Release' : 'Hold'; } }
for (const i of I4) {
  for (const k of ['v', 'x', 'y']) $(`p${i}-${k}`).addEventListener('change', e => { ui.plots[i][k] = e.target.value; held[i] = null; save(); const again = k !== 'y' && ui.plots[i].v === 'sweep' && cur; bars(); if (again) { if (!xOK(ui.plots[i].x)) ui.plots[i].x = 'tau'; res[i] = null; side.send(I4.filter(j => ui.plots[j].v === 'sweep' && !res[j]).map(j => ({ id: id + j / 4, job: 'sweep', key: ui.plots[j].x, xs: xsOf(ui.plots[j].x, cur), c: cur }))); } else plot(i); });
  $(`p${i}-log`).addEventListener('click', () => { ui.plots[i].log = !ui.plots[i].log; save(); bars(); plot(i); }); $(`p${i}-tab`).addEventListener('click', () => { ui.plots[i].tab = !ui.plots[i].tab; save(); bars(); plot(i); });
  $(`p${i}-hold`).addEventListener('click', () => { held[i] = held[i] ? null : (view(i) || {}).lines || null; bars(); plot(i); });
}
const BL = ['Beer–Lambert', 'var(--bl)'], SC = ['Scattered once', 'var(--sca)'], TO = ['Sum of both', 'var(--tot)'];
/* one plot description: {lines:[{n,c,p:[[x,y,ci]]}], x, y, logx, logy, mark, cap} */
function view(i) {
  const p = ui.plots[i], m = last; if (!m) return null; const W = num(S.power) * 1e-3;
  if (p.v === 'sweep') {
    const r = res[i]; if (!r) return null; const q = XS[p.x][1], R = r.rows, X = a => a.x * q, line = (n, f, e) => ({ n: n[0], c: n[1], p: R.map(a => [X(a), f(a), e ? e(a) : 0]) });
    const now = { tau: m.tau, L: num(S.L), fov: num(S.fov), theta0: num(S.theta), detSize: num(S.dShape === 'rect' ? S.dW : S.dR), srcSize: num(S.sShape === 'rect' ? S.sW : S.sR), offset: num(S.dx), g: num(S.g), lambda: num(S.lambda), diameter: num(S.d) * (S.xis === 'r' ? 2 : 1) }[p.x];
    const o = { x: XS[p.x][0], mark: now, logx: ['L', 'fov', 'theta0', 'detSize', 'srcSize', 'diameter'].includes(p.x) }, fixed = p.x === 'tau' ? 'Geometry, albedo and phase function stay fixed.' : p.x === 'lambda' ? 'Concentration and refractive index stay fixed. Real materials change index with wavelength.' : p.x === 'diameter' ? 'Concentration and refractive index stay fixed.' : 'The extinction coefficient stays fixed.';
    if (p.y === 'power') return { ...o, y: 'Detected power (W)', logy: p.log, lines: [line(BL, a => a.bl[0] * W, a => 1.96 * a.bl[1] * W), line(SC, a => a.ss[0] * W, a => 1.96 * a.ss[1] * W), line(TO, a => (a.bl[0] + a.ss[0]) * W)], cap: fixed };
    if (p.y === 'trans') return { ...o, y: 'Transmittance', logy: p.log, lines: [line(BL, a => a.vac > 0 ? a.bl[0] / a.vac : NaN), line(SC, a => a.vac > 0 ? a.ss[0] / a.vac : NaN), line(TO, a => a.vac > 0 ? (a.bl[0] + a.ss[0]) / a.vac : NaN)], cap: fixed + ' Relative to the same setup without a medium.' };
    if (p.y === 'short') return { ...o, y: 'Share of signal missed by Beer–Lambert (%)', zero: 1, lines: [{ n: 'At least', c: 'var(--tot)', p: R.map(a => [X(a), 100 * a.ss[0] / (a.bl[0] + a.ss[0]) || 0, 196 * a.ss[1] * a.bl[0] / (a.bl[0] + a.ss[0]) ** 2 || 0]) }], cap: fixed + ' This is a lower bound, because orders 2 and above are not included.' };
    const k = p.y; return { ...o, y: k === 'beta' ? 'Extinction coefficient (m⁻¹)' : k === 'omega' ? 'Single-scattering albedo ω' : 'Asymmetry g', logy: k === 'beta' && p.log, zero: k === 'omega', lines: [{ n: YS[k], c: 'var(--bl)', p: R.map(a => [X(a), a[k]]) }], cap: fixed };
  }
  if (p.v === 'phase' || p.v === 'polar') return { polar: p.v === 'polar', x: 'Scattering angle (°)', y: 'Phase function Φ', logy: p.log, lines: [{ n: m.phase.type === 'table' ? 'Mie, averaged over sizes' : 'Phase function', c: 'var(--gen)', p: m.ph }], cap: `Mean over the sphere is 1. ${pct(m.c5)} of the scattered energy lies within 5°.` + (p.v === 'polar' ? ' Radius is logarithmic; light comes from the left.' : '') };
  if (p.v === 'angle') { const n = m.r.ang.length, f = num(S.fov), k = W / (f / n), line = (n_, a) => ({ n: n_[0], c: n_[1], p: a.map((v, j) => [(j + 0.5) * f / n, v * k]) }); return { x: 'Angle from the axis (°)', y: 'Detected power per degree (W/°)', logy: p.log, lines: [line(BL, m.r.angDirect), line(SC, m.r.ang)], cap: 'How the detected light is spread over arrival angles. A narrower field of view removes everything to the right of its limit.' }; }
  if (p.v === 'depth') { const n = m.r.depth.length, c = cur, k = W / ((c.z2 - c.z1) / n); return { x: 'Distance from the source (m)', y: 'Contribution per metre (W/m)', logy: p.log, lines: [{ n: SC[0], c: SC[1], p: m.r.depth.map((v, j) => [c.z1 + (j + 0.5) * (c.z2 - c.z1) / n, v * k]) }], cap: 'Position of the scattering event for light that reaches the detector after one event.' }; }
  if (p.v === 'sizes') { const t = grains(); if (!t || t.error) return null; const X = t.d, N = t.w, nm = q => { const a = X.map((x, j) => N[j] * x ** q), b = Math.max(...a); return X.map((x, j) => [x, a[j] / b]); }; return { x: 'Diameter (µm)', y: 'Relative to the peak', logx: 1, zero: 1, lines: [{ n: 'Number', c: 'var(--gen)', p: nm(0) }, { n: 'Surface', c: '#c58af9', p: nm(2) }, { n: 'Volume', c: 'var(--tot)', p: nm(3) }], cap: 'Per unit of ln D. Extinction follows surface, mass follows volume.' }; }
}
function plot(i) { const v = view(i), C = $(`p${i}-c`), p = ui.plots[i]; if (!v) { C.innerHTML = '<svg role="img" aria-label="Calculating"></svg>'; return; } if (held[i]) v.held = held[i]; if (p.tab) { C.innerHTML = tableHTML(v); } else chart(C, v); keyOf($(`p${i}-k`), v); $(`p${i}-n`).textContent = v.cap; }
const keyOf = (el, v) => { el.innerHTML = (v.lines.length > 1 ? v.lines.map(l => `<span><i style="background:${l.c}"></i>${esc(l.n)}</span>`).join('') : '') + (v.held ? '<span><i class="dash"></i>Held curves</span>' : ''); };
const tableHTML = v => `<div class="scroll"><table><tr><th>${esc(v.x)}</th>${v.lines.map(l => `<th>${esc(l.n)}</th>`).join('')}</tr>${v.lines[0].p.map((q, j) => `<tr><td>${sig(q[0], 4)}</td>${v.lines.map(l => `<td>${sig(l.p[j][1], 4)}</td>`).join('')}</tr>`).join('')}</table></div>`;

function ticks(a, b, log, n) { if (log) { const lo = Math.ceil(Math.log10(a) - 1e-9), hi = Math.floor(Math.log10(b) + 1e-9), t = []; if (hi - lo < 1) { for (let e = lo - 1; e <= hi + 1; e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= a * 0.999 && v <= b * 1.001) t.push(v); } return t; } const st = Math.ceil((hi - lo + 1) / n); for (let e = lo; e <= hi; e += st) t.push(10 ** e); return t; } const r = (b - a) / n, p = 10 ** Math.floor(Math.log10(r)), s = p * ([1, 2, 5, 10].find(m => m * p >= r)), t = []; for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-6; v += s) t.push(Math.abs(v) < s * 1e-6 ? 0 : v); return t; }
const tickText = v => { const a = Math.abs(v); return v === 0 ? '0' : a >= 1e4 || a < 1e-3 ? sig(v, 2).replace(/^1\.0 × /, '') : String(+v.toPrecision(4)); };
function chart(box, v) {
  box.innerHTML = '<svg></svg>'; const sv = box.firstChild, w = sv.clientWidth || 520, h = sv.clientHeight || 330; sv.setAttribute('viewBox', `0 0 ${w} ${h}`); sv.setAttribute('role', 'img'); sv.setAttribute('aria-label', `${v.y} against ${v.x}`);
  if (v.polar) return polar(sv, v, w, h);
  const l = 74, r = 16, t = 34, b = 46, all = [...v.lines, ...(v.held || [])], pos = q => q.flatMap(s => s.p.map(a => a[1])).filter(y => isFinite(y) && (!v.logy || y > 0)); let ys = pos(all), xs = all.flatMap(s => s.p.map(a => a[0])).filter(x => isFinite(x) && (!v.logx || x > 0));
  if (!ys.length) { sv.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#a5b1b8" font-size="15">Nothing to plot for this setup</text>`; return; }
  let y0 = Math.min(...ys), y1 = Math.max(...ys), x0 = Math.min(...xs), x1 = Math.max(...xs); if (v.logy) { y0 = Math.max(y0, y1 * 1e-10) * 0.8; y1 *= 1.4; if (y1 / y0 < 12) y0 = y1 / 12; } else { if (y0 >= 0 || v.zero) y0 = Math.min(0, y0); y1 += (y1 - y0) * 0.06 || 1; } if (x1 === x0) x1 = x0 + 1;
  const sx = v.logx ? x => l + (w - l - r) * Math.log(x / x0) / Math.log(x1 / x0) : x => l + (w - l - r) * (x - x0) / (x1 - x0), sy = v.logy ? y => h - b - (h - t - b) * Math.log(Math.max(y, 1e-300) / y0) / Math.log(y1 / y0) : y => h - b - (h - t - b) * (y - y0) / (y1 - y0), cy = y => Math.min(h - b + 1, Math.max(t - 4, sy(y)));
  const path = p => { let s = '', on = 0; for (const q of p) { const ok = isFinite(q[1]) && (!v.logy || q[1] > 0) && (!v.logx || q[0] > 0) && sy(q[1]) <= h - b + 1; if (ok) { s += (on ? 'L' : 'M') + sx(q[0]).toFixed(1) + ' ' + cy(q[1]).toFixed(1); } on = ok; } return s; };
  let o = `<g font-family="Barlow,Arial,sans-serif" font-size="13.5" fill="#a5b1b8">`;
  for (const y of ticks(y0, y1, v.logy, 6)) o += `<line x1="${l}" x2="${w - r}" y1="${sy(y)}" y2="${sy(y)}" stroke="#273137"/><text x="${l - 8}" y="${sy(y) + 4.5}" text-anchor="end">${tickText(y)}</text>`;
  for (const x of ticks(x0, x1, v.logx, w < 420 ? 4 : 7)) o += `<line x1="${sx(x)}" x2="${sx(x)}" y1="${h - b}" y2="${h - b + 5}" stroke="#5d6c75"/><text x="${sx(x)}" y="${h - b + 19}" text-anchor="middle">${tickText(x)}</text>`;
  o += `<line x1="${l}" x2="${w - r}" y1="${h - b}" y2="${h - b}" stroke="#5d6c75"/><text x="${(l + w - r) / 2}" y="${h - 8}" text-anchor="middle">${esc(v.x)}</text><text x="12" y="20">${esc(v.y)}</text></g>`;
  if (isFinite(v.mark) && v.mark >= x0 && v.mark <= x1 && (!v.logx || v.mark > 0)) { const m = sx(v.mark); o += `<line x1="${m}" x2="${m}" y1="${t}" y2="${h - b}" stroke="#d9e2e7" stroke-dasharray="3 4" opacity=".6"/><text x="${m > w - 110 ? m - 6 : m + 6}" y="${t + 11}" text-anchor="${m > w - 110 ? 'end' : 'start'}" font-family="Barlow,Arial,sans-serif" font-size="13" fill="#d9e2e7">current setup</text>`; }
  for (const s of v.held || []) o += `<path d="${path(s.p)}" fill="none" stroke="#8b979e" stroke-width="1.6" stroke-dasharray="5 4"/>`;
  for (const s of v.lines) { const e = s.p.filter(q => q[2] > 0 && (!v.logy || q[1] > q[2])); if (e.length > 2) o += `<path d="M${e.map(q => sx(q[0]).toFixed(1) + ' ' + cy(q[1] + q[2]).toFixed(1)).join('L')}L${e.slice().reverse().map(q => sx(q[0]).toFixed(1) + ' ' + cy(q[1] - q[2]).toFixed(1)).join('L')}Z" fill="${s.c}" opacity=".22"/>`; o += `<path d="${path(s.p)}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round"/>`; }
  sv.innerHTML = o + `<g class="h"></g>`; const hv = sv.lastChild, tip = $('tip'), pts = v.lines[0].p;
  const move = e => { const q = sv.getBoundingClientRect(), mx = (e.clientX - q.left) * w / q.width; let j = 0, d = 1e9; pts.forEach((a, k) => { const u = Math.abs(sx(a[0]) - mx); if (u < d) { d = u; j = k; } }); const X = sx(pts[j][0]); hv.innerHTML = `<line x1="${X}" x2="${X}" y1="${t}" y2="${h - b}" stroke="#fff" opacity=".5"/>` + v.lines.filter(s => s.p[j] && isFinite(s.p[j][1]) && (!v.logy || s.p[j][1] > 0)).map(s => `<circle cx="${X}" cy="${cy(s.p[j][1])}" r="4.5" fill="${s.c}" stroke="#151b1f" stroke-width="2"/>`).join('');
    tip.innerHTML = `<b>${esc(v.x.replace(/ \(.*/, ''))} ${sig(pts[j][0], 4)}</b>` + v.lines.map(s => `<br>${esc(s.n)}: ${s.p[j] ? sig(s.p[j][1], 4) : '–'}`).join(''); tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.min(innerWidth - tw - 8, Math.max(8, e.clientX + (e.clientX > innerWidth / 2 ? -tw - 16 : 16))) + 'px'; tip.style.top = Math.max(8, e.clientY - 20 - tip.offsetHeight / 2) + 'px'; };
  sv.addEventListener('pointermove', move); sv.addEventListener('pointerdown', move); sv.addEventListener('pointerleave', () => { hv.innerHTML = ''; tip.hidden = true; });
}
function polar(sv, v, w, h) {
  const p = v.lines[0].p, cx = w * 0.42, cy = h / 2, R = Math.min(h / 2 - 22, w * 0.4), mx = Math.max(...p.map(q => q[1])), mn = Math.max(Math.min(...p.map(q => q[1])), mx * 1e-7), a = Math.floor(Math.log10(mn) - 0.2), b = Math.ceil(Math.log10(mx)), rr = y => R * Math.max(0, (Math.log10(Math.max(y, 1e-300)) - a) / (b - a)); let o = '<g font-family="Barlow,Arial,sans-serif" font-size="13" fill="#a5b1b8">';
  for (let e = a + 1; e <= b; e++) o += `<circle cx="${cx}" cy="${cy}" r="${rr(10 ** e)}" fill="none" stroke="#2d383f"/>` + ((e - b) % Math.ceil((b - a) / 5) === 0 ? `<text x="${cx + 4}" y="${cy - rr(10 ** e) - 3}">${tickText(10 ** e)}</text>` : '');
  for (let d = 0; d < 360; d += 30) { const t = d * D2R; o += `<line x1="${cx}" y1="${cy}" x2="${cx + R * Math.cos(t)}" y2="${cy - R * Math.sin(t)}" stroke="#222b30"/>`; if (d <= 180 && d % 60 === 0) o += `<text x="${cx + (R + 16) * Math.cos(t)}" y="${cy - (R + 12) * Math.sin(t) + 4}" text-anchor="middle">${d}°</text>`; }
  const c = s => p.map(q => { const t = q[0] * D2R, k = rr(q[1]); return (cx + k * Math.cos(t)).toFixed(1) + ' ' + (cy - s * k * Math.sin(t)).toFixed(1); }); o += `</g><path d="M${c(1).join('L')}L${c(-1).reverse().join('L')}Z" fill="var(--gen)" fill-opacity=".16" stroke="var(--gen)" stroke-width="2" stroke-linejoin="round"/><path d="M8 ${cy}H${Math.max(24, cx - R - 34)}" stroke="var(--beam)" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="4" fill="#fff"/>`; sv.innerHTML = o;
}

/* ---------- retrieval ---------- */
let sOut = null;
function retrieve() {
  const m = ret; if (!m || ui.mode !== 'retrieve') return; const T = num(S.T), H = m.H, uT = num(S.uT) / 100, uL = num(S.uL) * 1e-3 / H, bad = F.ret.some(f => check(f)), out = $('ret-out'), note = $('ret-note'); sOut = null; $('ret-plot').innerHTML = '';
  if (bad) { out.innerHTML = ''; note.textContent = 'Correct the fields marked in red.'; return; }
  if (!(m.vac > 0)) { out.innerHTML = ''; note.textContent = 'No direct light reaches the detector in this geometry, so a transmittance cannot be defined. Align the detector with the source.'; return; }
  const okS = Core.decreasing(m.tot), f = (y, t) => Core.invert(m.taus, y, t), one = y => { const t = f(y, T); if (t === null) return null; const a = f(y, Math.min(1, T * (1 + uT))), b = f(y, T * (1 - uT)), dt = a === null || b === null ? NaN : Math.abs(b - a) / 2; return { t, b: t / H, u: Math.hypot(dt / H, t / H * uL) }; }, B = one(m.bl), Q = okS ? one(m.tot) : null;
  const cell = (n, q) => `<div><span>${n}</span><b>${q ? sig(q.b, 4) + ' m⁻¹' : 'Not available'}</b><span>${q ? '± ' + sig(q.u, 2) + ' (1 standard uncertainty)' + (m.mec ? `. ${sig(q.b / m.mec * 1e6)} mg/m³` : '') : ''}</span></div>`;
  out.innerHTML = cell('Beer–Lambert', B) + cell('Corrected for light scattered once', Q) + (B && Q && B.b > 0 ? `<div><span>Beer–Lambert bias</span><b>−${pct(1 - B.b / Q.b)}</b><span>at least</span></div>` : '');
  const t = Q ? Q.t : B ? B.t : 0, i = m.taus.findIndex(v => v >= t), miss = i > 0 ? Core.missing(m.bl[i], m.ss[i], t * m.omega, wide()) : 0;
  note.textContent = !B ? 'The transmittance is outside the calculated range, optical depth 0 to 14.' : !okS ? 'In this geometry the scattered light can raise the signal, so one transmittance matches several extinctions. The correction is not applied.' : miss < 0.05 ? 'Higher orders are estimated below 5% of the signal, so the corrected value is reliable for these inputs. It also depends on the albedo and phase function you entered.' : (miss < 0.2 ? 'Higher orders may reach ' + pct(miss) + ' of the signal. ' : 'Higher orders are not negligible here. ') + 'The true extinction is larger than both values, and multiple scattering is needed to find it.';
  const rows = rowsOf(ui.series); if (!rows.length) { $('series-note').textContent = ui.series.trim() ? 'No line with two numbers was found.' : ''; return; }
  const V0 = num(S.V0), Vd = num(S.Vd); let skip = 0; const pb = [], pq = []; for (const [x, v] of rows) { const tr = (v - Vd) / (V0 - Vd), a = tr > 0 && tr <= 1 ? f(m.bl, tr) : null, b = okS && a !== null ? f(m.tot, tr) : null; if (a === null) { skip++; continue; } pb.push([x, a / H, 0, tr]); if (b !== null) pq.push([x, b / H]); }
  $('series-note').textContent = `${rows.length} points read.` + (skip ? ` ${skip} skipped, because the signal is above the clear signal or at the dark level.` : '') + (ui.demo ? ' Simulated data, not a measurement.' : '');
  if (!pb.length) return; const v = { x: 'Time', y: 'Extinction coefficient (m⁻¹)', zero: 1, lines: [{ n: BL[0], c: BL[1], p: pb }, ...(pq.length === pb.length ? [{ n: 'Corrected for light scattered once', c: 'var(--tot)', p: pq }] : [])] }; sOut = v; $('ret-plot').innerHTML = '<div id="rp"></div><div class="key" id="rk"></div>'; chart($('rp'), v); keyOf($('rk'), v);
}
const setSeries = (t, demo) => { ui.series = t.slice(0, 2e6); ui.demo = !!demo; $('series').value = ui.series; save(); retrieve(); };
$('series').addEventListener('input', e => { ui.series = e.target.value; ui.demo = false; save(); retrieve(); }); $('clear').addEventListener('click', () => setSeries(''));
const read = f => { if (f) f.text().then(t => setSeries(t)); }; $('file').addEventListener('change', e => { read(e.target.files[0]); e.target.value = ''; });
for (const n of ['dragover', 'dragleave', 'drop']) $('drop').addEventListener(n, e => { e.preventDefault(); $('drop').classList.toggle('over', n === 'dragover'); if (n === 'drop') read(e.dataTransfer.files[0]); });
$('demo').addEventListener('click', () => { if (!ret) return; const V0 = num(S.V0), Vd = num(S.Vd), m = ret; let s = 11; const g = () => { let a = 0; for (let i = 0; i < 12; i++) { s = (s * 16807) % 2147483647; a += s / 2147483647; } return a - 6; }; setSeries(Array.from({ length: 90 }, (_, i) => { const x = i * 10, tau = i < 3 ? 0 : 0.25 + 1.6 * Math.exp(-(i - 3) / 22), j = Math.max(1, m.taus.findIndex(v => v >= tau)), q = (tau - m.taus[j - 1]) / (m.taus[j] - m.taus[j - 1]), T = m.tot[j - 1] + q * (m.tot[j] - m.tot[j - 1]); return x + ', ' + (Vd + (V0 - Vd) * Math.min(1, T * (1 + 0.004 * g()))).toFixed(4); }).join('\n'), true); });

/* ---------- page actions ---------- */
function mode(m) { show.bench = null; ui.mode = m; save(); for (const k of ['home', 'predict', 'retrieve', 'model', 'calc', 'method']) $('m-' + k).setAttribute('aria-selected', k === m); const full = m === 'method' || m === 'calc' || m === 'model' || m === 'home'; $('v-home').hidden = m !== 'home'; document.querySelector('.acts').hidden = m === 'home' || m === 'method'; $('v-model').hidden = m !== 'model'; $('v-work').hidden = full; $('read').hidden = m !== 'predict'; document.querySelector('.bench').hidden = document.querySelector('.under').hidden = full; $('v-calc').hidden = m !== 'calc'; $('v-method').hidden = m !== 'method'; $('plots').hidden = m !== 'predict'; $('v-retrieve').hidden = m !== 'retrieve'; $('csv').hidden = full; if (m === 'method' || m === 'home') return; const have = last && cur && last.id === id && !document.body.classList.contains('busy');
  if (have && (m === 'model' || m === 'calc')) show(); else if (have && m === 'predict' && I4.every(i => ui.plots[i].v !== 'sweep' || res[i])) { bars(); show(); for (const i of I4) plot(i); } else go(); }
for (const k of ['home', 'predict', 'retrieve', 'model', 'calc', 'method']) $('m-' + k).addEventListener('click', () => mode(k));
$('pick').addEventListener('click', e => { const b = [...$('pick').children], i = b.indexOf(e.target.closest('button')); if (i < 0) return; b.forEach((q, j) => q.setAttribute('aria-pressed', i === j)); ['src', 'med', 'gr', 'det'].forEach((k, j) => $('fs-' + k).classList.toggle('on', i === j)); });
$('preset').innerHTML = PRE.map((p, i) => `<option value="${i}">${p[0]}</option>`).join(''); $('preset').value = ui.preset;
$('preset').addEventListener('change', e => { hist.push(JSON.stringify(S)); $('undo').disabled = false; ui.preset = +e.target.value; S = { ...base, ...PRE[ui.preset][1] }; fit(); held = [null, null, null, null]; go(); });
$('undo').disabled = true; $('undo').addEventListener('click', () => { const h = hist.pop(); if (h) { S = JSON.parse(h); go(); } $('undo').disabled = !hist.length; });
document.addEventListener('click', e => { const c = e.target.closest('a.cite'); if (!c) return; e.preventDefault(); if (ui.mode !== 'model') mode('model'); setTimeout(() => { const r = $('ref-' + c.dataset.ref); document.querySelectorAll('.refs li').forEach(q => q.classList.toggle('on', q === r)); r.scrollIntoView({ block: 'center' }); }, 60); });
const flash = (b, t) => { const o = b.dataset.t || (b.dataset.t = b.textContent); b.textContent = t; setTimeout(() => { b.textContent = o; }, 1600); };
const record = () => ({ schema: 'cosmos.experiment/1', engine: 'COSMOS LAB', models: ['beer_lambert', 'single_scattering'], origin: 'simulated', units: 'SI', source_power_W: num(S.power) * 1e-3, setup: cur, results: last && { optical_depth: last.tau, extinction_per_m: last.md.beta, albedo: last.md.omega, asymmetry: last.md.g, power_beer_lambert_W: last.r.bl[0][0] * num(S.power) * 1e-3, power_scattered_once_W: last.r.ss[0][0] * num(S.power) * 1e-3, numerical_standard_error_W: last.r.ss[0][1] * num(S.power) * 1e-3 } });
$('copy').addEventListener('click', async e => { try { await navigator.clipboard.writeText(JSON.stringify(record(), null, 2)); flash(e.target, 'Copied'); } catch (x) { flash(e.target, 'Copy blocked'); } });
const q = s => '"' + String(s).replace(/"/g, '""') + '"', csvOf = v => [[v.x, ...v.lines.map(l => l.n + ', ' + v.y)].map(q).join(','), ...v.lines[0].p.map((p, j) => [p[0], ...v.lines.map(l => l.p[j][1])].join(','))].join('\n');
/* ordinary download, for the site outside Claude */
function saveFile(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
$('csv').addEventListener('click', async e => {
  const b = e.target, vs = ui.mode === 'retrieve' ? [sOut] : I4.map(view), ok = vs.filter(Boolean); if (!ok.length) return flash(b, 'No data yet');
  const text = ['# COSMOS LAB expert workbench. Simulated or derived values.', '# Setup (SI): ' + JSON.stringify(cur), ...ok.map(csvOf)].join('\n\n') + '\n'; let d = null; try { d = window.claude && claude.use ? await Promise.race([claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 4000))]) : null; } catch (x) {}
  try { if (d) { await d.save({ filename: 'cosmos-workbench.csv', data: text }); flash(b, 'Saved'); } else if (!window.claude) { saveFile('cosmos-workbench.csv', text); flash(b, 'Saved'); } else { await navigator.clipboard.writeText(text); flash(b, 'Copied instead'); } } catch (x) { flash(b, 'Not saved'); }
});
$('c-copy').addEventListener('click', async e => { try { await navigator.clipboard.writeText($('c-py').textContent); flash(e.target, 'Copied'); } catch (x) { flash(e.target, 'Copy blocked'); } });
$('c-save').addEventListener('click', async e => { const b = e.target; let d = null; try { d = window.claude && claude.use ? await Promise.race([claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 4000))]) : null; } catch (x) {} try { if (d) { await d.save({ filename: 'detector_flux.py', data: $('c-py').textContent }); flash(b, 'Saved'); } else if (!window.claude) { saveFile('detector_flux.py', $('c-py').textContent); flash(b, 'Saved'); } else { await navigator.clipboard.writeText($('c-py').textContent); flash(b, 'Copied instead'); } } catch (x) { flash(b, 'Not saved'); } });
const srcText = {}; for (const [f, p, q] of [['core.js', '/* c: {source, det', '/* Size of the orders']]) fetch(f).then(r => r.text()).then(t => { const i = t.indexOf(p), j = t.indexOf(q); srcText[f] = i > 0 && j > i ? t.slice(i, j).trim() : t; codeText(); }).catch(() => {});
function codeText() { $('c-js').textContent = srcText['core.js'] || 'The code could not be loaded here.'; }
$('series').value = ui.series;
const hint = $('nogl'); try { if (!window.THREE) throw 0; bench = Bench.create($('gl'), p => { const w = $('gl').clientWidth, h = $('gl').clientHeight; for (const k in p) { const el = $('t-' + k), hw = el.offsetWidth / 2; el.style.left = Math.min(w - hw - 6, Math.max(hw + 6, p[k][0] * w)) + 'px'; el.style.top = Math.max(el.offsetHeight + 6, p[k][1] * h) + 'px'; } }); hint.hidden = true; } catch (e) { bench = null; hint.textContent = 'This browser cannot show the 3D bench. All calculations and plots still work.'; }
$('showP').addEventListener('change', e => bench && bench.photons(e.target.checked)); $('showD').addEventListener('change', e => bench && bench.detected(e.target.checked));
let rz = 0; const ro = new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { if (ui.mode === 'predict') for (const i of I4) plot(i); else if (ui.mode === 'retrieve') retrieve(); if (bench) bench.redraw(); }, 150); }); ro.observe($('v-work'));
const boot = d => { if (d && d.S && d.S.ver === 3) { S = { ...base, ...d.S }; ui = { ...ui, ...d.ui, plots: ui.plots.map((p, i) => ({ ...p, ...(d.ui && d.ui.plots || [])[i] })) }; $('series').value = ui.series; $('preset').value = ui.preset; } mode(d && d.ui ? ui.mode : 'home'); };
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { mode(b.dataset.go); window.scrollTo(0, 0); }));
const hot = window.claude && claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ S, ui })); if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
