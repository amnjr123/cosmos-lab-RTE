import type { Aperture, Phase } from '../../physics';
import type { EducationContext } from '../education-context';

// Use SI values from the actual simulation. No free text is interpolated into executable code.
const degrees = 180 / Math.PI;
const n = (value: number) => String(+value.toPrecision(10));

function samplePoints(q: Aperture, name: string, who: string) {
  if (q.shape === 'rect')
    return `def ${name}(n):                 # uniform on the ${who} rectangle
    return ${n(q.w)} * (rng.random(n) - 0.5), ${n(q.h)} * (rng.random(n) - 0.5)`;
  if (q.shape === 'point')
    return `def ${name}(n):                 # point source
    return np.zeros(n), np.zeros(n)`;

  const description =
    q.shape === 'gauss' ? 'Gaussian spot, radius at 1/e2' : 'uniform on the ' + who + ' ' + q.shape;
  let radius = n(q.r) + ' * np.sqrt(rng.random(n))';
  if (q.shape === 'gauss') radius = n(q.r) + ' * np.sqrt(-np.log(1 - rng.random(n)) / 2)';
  if (q.shape === 'ring')
    radius = `np.sqrt(${n(q.rin)}**2 + (${n(q.r)}**2 - ${n(q.rin)}**2) * rng.random(n))`;
  return `def ${name}(n):                 # ${description}
    r = ${radius}
    a = 2 * np.pi * rng.random(n)
    return r * np.cos(a), r * np.sin(a)`;
}

// Python evaluates exponentiation before negation. Parenthesize negative g values.
function henyeyGreenstein(g: number) {
  const asymmetry = g < 0 ? '(' + n(g) + ')' : n(g);
  return `(1 - ${asymmetry}**2) / (1 + ${asymmetry}**2 - 2 * ${asymmetry} * mu)**1.5`;
}

function phaseFunction(ph: Phase) {
  if (ph.type === 'table') {
    const L = ph.log,
      k = (L.length - 1) / 500,
      T = Array.from({ length: 501 }, (_, i) => {
        const a = i * k,
          b = Math.min(L.length - 2, a | 0);
        return (L[b] + (a - b) * (L[b + 1] - L[b])).toFixed(3);
      });
    return `# ln(Phi) from Mie theory, averaged over sizes, at angles pi * (i / 500)**2
LOG_PHI = np.array([${T.join(',').replace(/((?:[^,]*,){18})/g, '$1\n    ')}])
def phase(mu):
    t = np.sqrt(np.arccos(np.clip(mu, -1, 1)) / np.pi) * 500
    return np.exp(np.interp(t, np.arange(501), LOG_PHI))`;
  }
  const header = `def phase(mu):                      # mean over the sphere = 1
    return `;
  switch (ph.type) {
    case 'iso':
      return header + 'np.ones_like(mu)';
    case 'rayleigh':
      return header + '0.75 * (1 + mu**2)';
    case 'hg':
      return header + henyeyGreenstein(ph.g);
    case 'dhg':
      return (
        header +
        `(${n(ph.a)} * ${henyeyGreenstein(ph.g1)}
            + ${n(1 - ph.a)} * ${henyeyGreenstein(ph.g2)})`
      );
  }
}
export function pythonProgram(context: EducationContext) {
  const { c, m, P } = context,
    s = c.source,
    d = c.det,
    coll = s.emission === 'collimated',
    lamb = s.emission === 'lambert',
    ph = m.phase;
  const areaTxt = (q: Aperture) =>
    q.shape === 'rect'
      ? `${n(q.w)} * ${n(q.h)}`
      : q.shape === 'ring'
        ? `np.pi * (${n(q.r)}**2 - ${n(q.rin)}**2)`
        : `np.pi * ${n(q.r)}**2`;
  const rho =
    s.shape === 'gauss'
      ? `2 / (np.pi * ${n(s.r)}**2) * np.exp(-2 * (x**2 + y**2) / ${n(s.r)}**2)`
      : s.shape === 'rect'
        ? `((abs(x) <= ${n(s.w / 2)}) & (abs(y) <= ${n(s.h / 2)})) / (${areaTxt(s)})`
        : s.shape === 'ring'
          ? `((x**2 + y**2 <= ${n(s.r)}**2) & (x**2 + y**2 >= ${n(s.rin)}**2)) / (${areaTxt(s)})`
          : `(x**2 + y**2 <= ${n(s.r)}**2) / (${areaTxt(s)})`;
  const size = (q: Aperture) => (q.shape === 'rect' ? Math.sqrt(q.w * q.h) : q.r);
  const setup = `P = ${n(P)}                  # source power, W
L, z1, z2 = ${n(c.L)}, ${n(c.z1)}, ${n(c.z2)}       # detector plane, start and end of the medium, m
beta = ${n(m.md.beta)}               # extinction coefficient, 1/m
omega = ${n(m.md.omega)}              # single-scattering albedo
area_d = ${areaTxt(d)}   # detector area, m2
cos_fov = ${d.fov >= Math.PI / 2 ? '0.0' : `np.cos(np.radians(${n(d.fov * degrees)}))`}`;
  const det = samplePoints(d, 'detector_points', 'detector')
    .replace(
      /return (.*), (.*)$/,
      (_, a, b) => `return ${a}${d.x ? ` + ${n(d.x)}` : ''}, ${b}${d.y ? ` + ${n(d.y)}` : ''}`,
    )
    .replace(/\+ -/g, '- ');
  const dirs = coll
    ? `def source_directions(n):           # parallel rays: cosine and slopes
    return np.ones(n), np.zeros(n), np.zeros(n)

def rho(x, y):                      # emitted power per m2, for P = 1
    return ${rho}`
    : `def source_directions(n):           # cosine and slopes of emitted rays
    c = ${lamb ? 'np.sqrt(1 - rng.random(n))' : `1 - rng.random(n) * ONE_MINUS`}
    t, a = np.sqrt(1 - c**2) / c, 2 * np.pi * rng.random(n)
    return c, t * np.cos(a), t * np.sin(a)

def emission(cos):                  # emitted power per steradian, for P = 1
    return ${lamb ? 'cos / np.pi' : '(cos >= 1 - ONE_MINUS) / (2 * np.pi * ONE_MINUS)'}`;
  const one =
    !coll && !lamb
      ? `ONE_MINUS = 2 * np.sin(np.radians(${n(s.theta0 * degrees)}) / 2)**2   # 1 - cos(divergence)

`
      : '';
  const depth = `def depths(n):                      # depth of the event and its probability density
    a = ${n(0.1 * size(d))}
    lo, hi = L - z2 + a, L - z1 + a
    near = L + a - lo * (hi / lo)**rng.random(n)
    z = np.where(rng.random(n) < 0.3, z1 + (z2 - z1) * rng.random(n), near)
    return z, 0.3 / (z2 - z1) + 0.7 / ((L - z + a) * np.log(hi / lo))`;
  const bl = coll
    ? [
        `# 1. A point on the detector
xd, yd = detector_points(n)`,
        `# 2. Parallel rays: power per m2 arriving there without a medium
g = rho(xd, yd)`,
        `# 3. Extinction over the thickness of the medium
g = g * np.exp(-beta * (z2 - z1))`,
        `# 4. Average over the detector
return P * area_d * g.mean()`,
      ]
    : [
        `# 1. A point on the source and a point on the detector
xs, ys = source_points(n)
xd, yd = detector_points(n)`,
        `# 2. The straight line between them
d = np.sqrt((xd - xs)**2 + (yd - ys)**2 + L**2)
cos = L / d`,
        `# 3. Power per m2 arriving there without a medium
g = emission(cos) * cos / d**2`,
        `# 4. Extinction along the path inside the medium
g = g * np.exp(-beta * (z2 - z1) / cos)`,
        `# 5. Only rays inside the field of view count
g = g * (cos >= cos_fov)`,
        `# 6. Average over the detector
return P * area_d * g.mean()`,
      ];
  const ss = [
    `# 1. A ray leaves the source
xs, ys = source_points(n)
c, tx, ty = source_directions(n)`,
    `# 2. Choose the depth where it is scattered
z, p = depths(n)
x, y = xs + tx * z, ys + ty * z`,
    `# 3. It survives to that point, then is scattered there
w = np.exp(-beta * (z - z1) / c)
w = w * omega * beta / c / p`,
    `# 4. Aim at a point on the detector
xd, yd = detector_points(n)
dx, dy, dz = xd - x, yd - y, L - z
d = np.sqrt(dx**2 + dy**2 + dz**2)
cd = dz / d`,
    `# 5. Share of the scattered light that goes there
mu = (dx * tx + dy * ty + dz) * c / d
w = w * phase(mu) / (4 * np.pi)
w = w * area_d * cd / d**2`,
    `# 6. It survives to the detector, inside the field of view
w = w * np.exp(-beta * (z2 - z) / cd)
w = w * (cd >= cos_fov)`,
    `# 7. Average over all rays
return P * w.mean()`,
  ];
  const fn = (name: string, a: string[]) =>
    `def ${name}(n, beta):\n    ` + a.join('\n').replace(/\n/g, '\n    ');
  const full = `"""Flux on a detector: Beer-Lambert and single scattering.
Setup from the COSMOS LAB expert workbench. SI units throughout."""
import numpy as np

rng = np.random.default_rng(1)

${setup}

${one}${samplePoints(s, 'source_points', 'source')}

${dirs}

${det}

${phaseFunction(ph)}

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
