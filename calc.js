/* The page "How the flux is calculated": explains each step for the current setup and writes a Python program that repeats it. */
(function (root) {
'use strict';
const D = 180 / Math.PI, n = v => { const s = String(+v.toPrecision(10)); return s; };

function program(o) {
  const { c, m, P } = o, s = c.source, d = c.det, coll = s.emission === 'collimated', lamb = s.emission === 'lambert', ph = m.phase;
  const shape = (q, name, who) => q.shape === 'rect' ? `def ${name}(n):                 # uniform on the ${who} rectangle\n    return ${n(q.w)} * (rng.random(n) - 0.5), ${n(q.h)} * (rng.random(n) - 0.5)`
    : q.shape === 'point' ? `def ${name}(n):                 # point source\n    return np.zeros(n), np.zeros(n)`
    : `def ${name}(n):                 # ${q.shape === 'gauss' ? 'Gaussian spot, radius at 1/e2' : 'uniform on the ' + who + ' ' + q.shape}\n    r = ${q.shape === 'gauss' ? n(q.r) + ' * np.sqrt(-np.log(1 - rng.random(n)) / 2)' : q.shape === 'ring' ? `np.sqrt(${n(q.rin)}**2 + (${n(q.r)}**2 - ${n(q.rin)}**2) * rng.random(n))` : n(q.r) + ' * np.sqrt(rng.random(n))'}\n    a = 2 * np.pi * rng.random(n)\n    return r * np.cos(a), r * np.sin(a)`;
  const areaTxt = q => q.shape === 'rect' ? `${n(q.w)} * ${n(q.h)}` : q.shape === 'ring' ? `np.pi * (${n(q.r)}**2 - ${n(q.rin)}**2)` : `np.pi * ${n(q.r)}**2`;
  const rho = s.shape === 'gauss' ? `2 / (np.pi * ${n(s.r)}**2) * np.exp(-2 * (x**2 + y**2) / ${n(s.r)}**2)` : s.shape === 'rect' ? `((abs(x) <= ${n(s.w / 2)}) & (abs(y) <= ${n(s.h / 2)})) / (${areaTxt(s)})` : s.shape === 'ring' ? `((x**2 + y**2 <= ${n(s.r)}**2) & (x**2 + y**2 >= ${n(s.rin)}**2)) / (${areaTxt(s)})` : `(x**2 + y**2 <= ${n(s.r)}**2) / (${areaTxt(s)})`;
  const size = q => q.shape === 'rect' ? Math.sqrt(q.w * q.h) : q.r;
  const hg = (g, w) => `${w}(1 - ${n(g)}**2) / (1 + ${n(g)}**2 - 2 * ${n(g)} * mu)**1.5`.replace(/--/g, '+').replace(/(\W)-([\d.]+)\*\*2/g, '$1(-$2)**2').replace(/\* -([\d.]+) \*/g, '* (-$1) *');
  let phase;
  if (ph.type === 'table') { const L = ph.log, k = (L.length - 1) / 500, T = Array.from({ length: 501 }, (_, i) => { const a = i * k, b = Math.min(L.length - 2, a | 0); return (L[b] + (a - b) * (L[b + 1] - L[b])).toFixed(3); }); phase = `# ln(Phi) from Mie theory, averaged over sizes, at angles pi * (i / 500)**2\nLOG_PHI = np.array([${T.join(',').replace(/((?:[^,]*,){18})/g, '$1\n    ')}])\ndef phase(mu):\n    t = np.sqrt(np.arccos(np.clip(mu, -1, 1)) / np.pi) * 500\n    return np.exp(np.interp(t, np.arange(501), LOG_PHI))`; }
  else phase = `def phase(mu):                      # mean over the sphere = 1\n    return ` + (ph.type === 'iso' ? 'np.ones_like(mu)' : ph.type === 'rayleigh' ? '0.75 * (1 + mu**2)' : ph.type === 'hg' ? hg(ph.g, '') : `(${n(ph.a)} * ${hg(ph.g1, '')}\n            + ${n(+(1 - ph.a).toPrecision(10))} * ${hg(ph.g2, '')})`);

  const setup = `P = ${n(P)}                  # source power, W
L, z1, z2 = ${n(c.L)}, ${n(c.z1)}, ${n(c.z2)}       # detector plane, start and end of the medium, m
beta = ${n(m.md.beta)}               # extinction coefficient, 1/m
omega = ${n(m.md.omega)}              # single-scattering albedo
area_d = ${areaTxt(d)}   # detector area, m2
cos_fov = ${d.fov >= Math.PI / 2 ? '0.0' : `np.cos(np.radians(${n(d.fov * D)}))`}`;
  const det = shape({ ...d }, 'detector_points', 'detector').replace(/return (.*), (.*)$/, (_, a, b) => `return ${a}${d.x ? ` + ${n(d.x)}` : ''}, ${b}${d.y ? ` + ${n(d.y)}` : ''}`).replace(/\+ -/g, '- ');
  const dirs = coll ? `def source_directions(n):           # parallel rays: cosine and slopes\n    return np.ones(n), np.zeros(n), np.zeros(n)\n\ndef rho(x, y):                      # emitted power per m2, for P = 1\n    return ${rho}`
    : `def source_directions(n):           # cosine and slopes of emitted rays\n    c = ${lamb ? 'np.sqrt(1 - rng.random(n))' : `1 - rng.random(n) * ONE_MINUS`}\n    t, a = np.sqrt(1 - c**2) / c, 2 * np.pi * rng.random(n)\n    return c, t * np.cos(a), t * np.sin(a)\n\ndef emission(cos):                  # emitted power per steradian, for P = 1\n    return ${lamb ? 'cos / np.pi' : '(cos >= 1 - ONE_MINUS) / (2 * np.pi * ONE_MINUS)'}`;
  const one = !coll && !lamb ? `ONE_MINUS = 2 * np.sin(np.radians(${n(s.theta0 * D)}) / 2)**2   # 1 - cos(divergence)\n\n` : '';
  const depth = `def depths(n):                      # depth of the event and its probability density
    a = ${n(0.1 * size(d))}
    lo, hi = L - z2 + a, L - z1 + a
    near = L + a - lo * (hi / lo)**rng.random(n)
    z = np.where(rng.random(n) < 0.3, z1 + (z2 - z1) * rng.random(n), near)
    return z, 0.3 / (z2 - z1) + 0.7 / ((L - z + a) * np.log(hi / lo))`;
  const bl = coll ? [
    `# 1. A point on the detector\nxd, yd = detector_points(n)`, `# 2. Parallel rays: power per m2 arriving there without a medium\ng = rho(xd, yd)`, `# 3. Extinction over the thickness of the medium\ng = g * np.exp(-beta * (z2 - z1))`, `# 4. Average over the detector\nreturn P * area_d * g.mean()`]
    : [`# 1. A point on the source and a point on the detector\nxs, ys = source_points(n)\nxd, yd = detector_points(n)`, `# 2. The straight line between them\nd = np.sqrt((xd - xs)**2 + (yd - ys)**2 + L**2)\ncos = L / d`, `# 3. Power per m2 arriving there without a medium\ng = emission(cos) * cos / d**2`, `# 4. Extinction along the path inside the medium\ng = g * np.exp(-beta * (z2 - z1) / cos)`, `# 5. Only rays inside the field of view count\ng = g * (cos >= cos_fov)`, `# 6. Average over the detector\nreturn P * area_d * g.mean()`];
  const ss = [`# 1. A ray leaves the source\nxs, ys = source_points(n)\nc, tx, ty = source_directions(n)`, `# 2. Choose the depth where it is scattered\nz, p = depths(n)\nx, y = xs + tx * z, ys + ty * z`, `# 3. It survives to that point, then is scattered there\nw = np.exp(-beta * (z - z1) / c)\nw = w * omega * beta / c / p`, `# 4. Aim at a point on the detector\nxd, yd = detector_points(n)\ndx, dy, dz = xd - x, yd - y, L - z\nd = np.sqrt(dx**2 + dy**2 + dz**2)\ncd = dz / d`, `# 5. Share of the scattered light that goes there\nmu = (dx * tx + dy * ty + dz) * c / d\nw = w * phase(mu) / (4 * np.pi)\nw = w * area_d * cd / d**2`, `# 6. It survives to the detector, inside the field of view\nw = w * np.exp(-beta * (z2 - z) / cd)\nw = w * (cd >= cos_fov)`, `# 7. Average over all rays\nreturn P * w.mean()`];
  const fn = (name, a) => `def ${name}(n, beta):\n    ` + a.join('\n').replace(/\n/g, '\n    ');
  const full = `"""Flux on a detector: Beer-Lambert and single scattering.
Setup from the COSMOS LAB expert workbench. SI units throughout."""
import numpy as np

rng = np.random.default_rng(1)

${setup}

${one}${shape(s, 'source_points', 'source')}

${dirs}

${det}

${phase}

${depth}

${fn('beer_lambert', bl)}

${fn('single_scattering', ss)}

def repeat(f, beta, batches=40, n=200_000):
    r = np.array([f(n, beta) for _ in range(batches)])
    return r.mean(), 1.96 * r.std(ddof=1) / np.sqrt(batches)

clear, _ = repeat(beer_lambert, 0.0)
F0, e0 = repeat(beer_lambert, beta)
F1, e1 = repeat(single_scattering, beta)
print(f"Without medium     {clear:.4e} W")
print(f"Beer-Lambert       {F0:.4e} W  +/- {e0:.1e} (95%)")
print(f"Scattered once     {F1:.4e} W  +/- {e1:.1e} (95%)")
print(f"Sum of both        {F0 + F1:.4e} W")
if clear > 0:
    print(f"Transmittance      {F0 / clear:.4f} direct, {(F0 + F1) / clear:.4f} in total")
`;
  return { full: full.replace(/(\S) {3,}#/g, '$1  #'), bl, ss, coll };
}

const GEN_EQ = `<math display="block"><msub><mi>F</mi><mn>1</mn></msub><mo>=</mo><mi>P</mi><mspace width=".2em"/><mo stretchy="true">⟨</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>β</mi><msub><mi>ℓ</mi><mn>1</mn></msub></mrow></msup><mo>·</mo><mfrac><mrow><mi>ω</mi><mi>β</mi></mrow><mrow><mi>p</mi><mo stretchy="false">(</mo><mi>z</mi><mo stretchy="false">)</mo><mspace width=".15em"/><mi>cos</mi><msub><mi>θ</mi><mi>s</mi></msub></mrow></mfrac><mo>·</mo><mfrac><mrow><mi>Φ</mi><mo stretchy="false">(</mo><mi>Θ</mi><mo stretchy="false">)</mo></mrow><mrow><mn>4</mn><mi>π</mi></mrow></mfrac><mo>·</mo><mfrac><mrow><mi>A</mi><mspace width=".15em"/><mi>cos</mi><msub><mi>θ</mi><mi>d</mi></msub></mrow><msubsup><mi>d</mi><mn>2</mn><mn>2</mn></msubsup></mfrac><mo>·</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>β</mi><msub><mi>ℓ</mi><mn>2</mn></msub></mrow></msup><mo stretchy="true">⟩</mo></math>`;
const M = s => `<math display="block">${s}</math>`, avg = b => `<msub><mi>F</mi><mn>0</mn></msub><mo>=</mo><mi>P</mi><mo>·</mo><mi>A</mi><mo>·</mo><mo stretchy="true">⟨</mo>${b}<mo stretchy="true">⟩</mo>`;
function show(o) {
  const { $, esc, sig, watts, S, c, m, P } = o, p = program(o), W = P, A = root.Core.area(c.det), H = c.z2 - c.z1, F0 = m.r.bl[0][0] * W, F1 = m.r.ss[0][0] * W, vac = m.r.vac[0] * W, code = t => esc(t).replace(/^(#.*)$/gm, '<i>$1</i>'), v = t => `<b class="v">${esc(t)}</b>`;
  const rows = (T, C) => T.map((t, i) => `<div><h3>${i + 1}. ${t[0]}</h3><p>${t[1]}</p></div><pre>${code(C[i].replace(/^# \d+\. /, '# '))}</pre>`).join('');
  const em = { collimated: 'collimated', cone: `cone of ±${S.theta}°`, lambert: 'Lambertian' }[S.emission];
  $('c-setup').textContent = `${em} source, path ${sig(c.L)} m, τ = ${sig(m.tau)}, field of view ±${S.fov}°`;
  $('c-ss-in').textContent = 'Follow one ray at a time. Each step multiplies its weight by a probability or by a share of energy. The average of many weights is the flux. The numbers in colour belong to one real path of your setup.'; $('c-ss-eq').innerHTML = GEN_EQ;
  $('c-bl-in').textContent = p.coll ? 'The rays are parallel, so each point of the detector receives light from the point facing it. Average over the detector.' : 'Join every point of the source to every point of the detector by a straight line. Each line carries a known power and loses a known part of it.';
  $('c-bl-eq').innerHTML = M(avg(p.coll ? '<mi>ρ</mi><mo>·</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>β</mi><mo stretchy="false">(</mo><msub><mi>z</mi><mn>2</mn></msub><mo>−</mo><msub><mi>z</mi><mn>1</mn></msub><mo stretchy="false">)</mo></mrow></msup>' : '<mi>f</mi><mo stretchy="false">(</mo><mi>θ</mi><mo stretchy="false">)</mo><mo>·</mo><mfrac><mrow><mi>cos</mi><mi>θ</mi></mrow><msup><mi>d</mi><mn>2</mn></msup></mfrac><mo>·</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>β</mi><mi>ℓ</mi></mrow></msup>'));
  const area = `Its area is ${v(sig(A * 1e6) + ' mm²')}.`, ext = `β = ${v(sig(m.md.beta) + ' m⁻¹')} over ${v(sig(H) + ' m')}, so a ray along the axis keeps ${v(sig(100 * Math.exp(-m.tau)) + '%')} of its power.`;
  const T = p.coll ? [['Choose a point on the detector', `All points are equally likely. ${area}`], ['Find the light arriving there', 'The beam keeps its shape, so this is the power density ρ of the source at the same position. Outside the beam it is zero.'], ['Apply Beer–Lambert', ext], ['Average and multiply by the area', 'The average power per m², times the area, is the flux. Parallel rays are always inside the field of view.']]
    : [['Choose a point on the source and one on the detector', `Source points follow its shape${S.sShape === 'gauss' ? ' and its Gaussian profile' : ''}. Detector points are equally likely. ${area}`], ['Draw the straight line', `Its length is d. Its angle from the axis is θ, with cos θ = L / d. Both planes are parallel, so θ is the same at each end.`], ['Find the light arriving there', `f(θ) is the emitted power per steradian${S.emission === 'lambert' ? ': cos θ / π for a Lambertian source' : `: constant inside the cone, zero outside`}. Seen from the source, 1 m² of detector covers cos θ / d² steradians.`], ['Apply Beer–Lambert', `The path inside the medium is ℓ = (z₂ − z₁) / cos θ. ${ext}`], ['Check the field of view', `A ray counts only if θ is at most ${v(S.fov + '°')}.`], ['Average and multiply by the area', 'The average power per m², times the area, is the flux.']];
  $('c-bl').innerHTML = rows(T, p.bl);
  $('c-bl-res').innerHTML = `<span><b>${watts(vac)}</b>without the medium</span><span><b>${watts(F0)}</b>Beer–Lambert flux F₀</span><span><b>${vac > 0 ? sig(F0 / vac, 4) : '–'}</b>transmittance</span>`;
  /* one real path of the setup, with its numbers */
  const q = m.pick && m.pick[Math.floor(m.pick.length / 2)]; let E = null;
  if (q && F1 > 0) { const [sx, sy, x, y, z, dx, dy] = q, coll = p.coll, ds = coll ? z : Math.hypot(x - sx, y - sy, z), cs = z / ds, dd = Math.hypot(dx - x, dy - y, c.L - z), cd = (c.L - z) / dd, mu = coll ? cd : Math.min(1, ((x - sx) * (dx - x) + (y - sy) * (dy - y) + z * (c.L - z)) / (ds * dd)), l1 = (z - c.z1) / cs, l2 = (c.z2 - z) / cd, b = m.md.beta; E = { th: Math.acos(Math.min(1, cs)) * D, z, l1, t1: Math.exp(-b * l1), dd, om: A * cd / dd ** 2, ang: Math.acos(mu) * D, phi: root.Core.phaseFn(m.phase)(mu), l2, t2: Math.exp(-b * l2), td: Math.acos(Math.min(1, cd)) * D }; }
  const e = f => E ? ' ' + f() : '';
  const X = [['Send one ray from the source', `Draw its starting point and its direction from the emission of the source.${e(() => `This ray leaves at ${v(sig(E.th) + '°')} from the axis.`)}`],
    ['Choose the depth of the scattering event', `Any depth in the medium is possible. Depths near the detector are drawn more often because they matter more. Dividing by the density p(z) in the next step removes this preference.${e(() => `Here z = ${v(sig(E.z) + ' m')}.`)}`],
    ['Reach that point, then scatter', `The ray survives with probability e<sup>−βℓ₁</sup>. In a slice of thickness dz it is scattered with probability ωβ dz / cos θ<sub>s</sub>.${e(() => `Here ${v(sig(100 * E.t1) + '%')} of the light reaches M. The scattering coefficient is ωβ = ${v(sig(m.md.beta * m.md.omega) + ' m⁻¹')}.`)}`],
    ['Aim at a point on the detector', `All detector points are equally likely.${e(() => `The remaining distance is d₂ = ${v(sig(E.dd) + ' m')}.`)}`],
    ['Find the share scattered toward it', `Φ(Θ) / 4π is the share per steradian. The detector covers A cos θ<sub>d</sub> / d₂² steradians.${e(() => `Here Θ = ${v(sig(E.ang) + '°')}, Φ = ${v(sig(E.phi))} and the detector covers ${v(sig(E.om) + ' sr')}.`)}`],
    ['Reach the detector', `The light is attenuated again by e<sup>−βℓ₂</sup>. It counts only inside the field of view.${e(() => `Here ${v(sig(100 * E.t2) + '%')} survives and it arrives at ${v(sig(E.td) + '°')}.`)}`],
    ['Average over many rays', 'The average weight, times the source power, is the flux scattered once into the detector.']];
  $('c-ss').innerHTML = rows(X, p.ss);
  $('c-ss-res').innerHTML = `<span><b>${watts(F1)}</b>scattered once, F₁</span><span><b>${watts(F0 + F1)}</b>sum F₀ + F₁</span><span><b>${F0 + F1 > 0 ? sig(100 * F1 / (F0 + F1)) + '%' : '–'}</b>missed by Beer–Lambert, at least</span>`;
  $('c-py').textContent = p.full;
}
root.Calc = { show, program };
})(self);
