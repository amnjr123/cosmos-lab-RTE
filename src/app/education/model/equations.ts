import type { EducationContext } from '../education-context';

// Small MathML constructors keep the derivations close to their notation.
// Numeric entries may come from the form. Escape them before including them in MathML.
const i = (s: string) => `<mi>${s}</mi>`,
  n = (s: string | number) =>
    `<mn>${String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</mn>`,
  o = (s: string) => `<mo>${s}</mo>`,
  row = (s: string) => `<mrow>${s}</mrow>`,
  sub = (a: string, b: string) => `<msub>${row(a)}${row(b)}</msub>`,
  sup = (a: string, b: string) => `<msup>${row(a)}${row(b)}</msup>`,
  fr = (a: string, b: string) => `<mfrac>${row(a)}${row(b)}</mfrac>`,
  fn = (s: string) => `<mi>${s}</mi><mo>&#8289;</mo>`,
  par = (s: string) => `<mo stretchy="false">(</mo>${s}<mo stretchy="false">)</mo>`,
  M = (s: string) => `<math display="block">${s}</math>`,
  sp = '<mspace width=".25em"/>';
const intg = (a: string, b: string) =>
    b ? `<msubsup><mo>∫</mo>${row(a)}${row(b)}</msubsup>` : `<msub><mo>∫</mo>${row(a)}</msub>`,
  mu0 = sub(i('μ'), n(0)),
  sig = sub(i('σ'), i('s')),
  bo = (s: 'r' | 'u') => `<mi>${{ r: '𝐫', u: '𝐮' }[s]}</mi>`,
  pr = (a: string, b: string) => `<msubsup>${i(a)}${i(b)}<mo>′</mo></msubsup>`;
const vt = i('ϑ'),
  vmin = sub(vt, i('min')),
  rh = `<mover accent="true">${bo('r')}<mo>^</mo></mover>`,
  ru = rh + o('·') + bo('u'),
  root_ = `<msqrt>${n(1)}${o('−')}${sup(par(ru), n(2))}</msqrt>`,
  rL = sub(i('r'), i('L')),
  rS = sub(i('r'), i('S')),
  rz = sub(i('r'), i('z')),
  Px = sub(i('P'), i('x')),
  Py = sub(i('P'), i('y')),
  sq = (x: string) => `<msubsup>${x}</msubsup>`,
  rL2 = sq(i('r') + i('L') + n(2)),
  Px2 = sq(i('P') + i('x') + n(2)),
  Py2 = sq(i('P') + i('y') + n(2)),
  dd = (x: string) => i('d') + x,
  FOV = i('FOV'),
  pi2 = n(2) + i('π'),
  ex = (s: string) => sup(i('e'), row(o('−') + i('β') + s));
const Adisk = fr(n(1), i('π') + rL2),
  CONE = fr(n(1), n(2) + i('π') + par(n(1) + o('−') + mu0)),
  I1 = `<msubsup>${i('I')}${n(1)}${i('cone')}</msubsup>`,
  FBL = sub(i('F'), i('BL')),
  FSS = sub(i('F'), i('SS'));
/* references: only those that the article gives at the same equation */
const REF = {
  nej: 'Nejjari et al., 2026',
  mod: 'Modest and Mazumder, 2021',
  hg: 'Henyey and Greenstein, 1941',
  bd: 'Ben-Daoued et al., 2023',
  ram: 'Ramirez-Cabrera et al., 2021',
  gei: 'Geiger et al., 2022',
};
const cite = (...q: [keyof typeof REF, string?][]) =>
  '<p class="src">' +
  q
    .map(
      ([k, e]) =>
        `<a class="cite" href="#ref-${k}" data-ref="${k}">${REF[k]}</a>${e ? ', ' + e : ''}`,
    )
    .join('; ') +
  '</p>';
/* parts: [step or steps, formula] */
export type Order = 'ss' | 'bl';
interface Derivation {
  name: string;
  intro: string;
  eq: [
    left: string,
    factors: [steps: number | number[], expression: string][],
    reference: string,
  ][];
  steps: [heading: string, explanation: string, relation: string, reference?: string][];
}
export const derivations: Record<Order, Derivation> = {
  bl: {
    name: 'Beer–Lambert',
    intro:
      'Light that crosses the medium without touching a particle. The equation gives the flux for a source of 1 W. The page multiplies it by your emitted power.',
    eq: [
      [
        FBL,
        [
          [1, Adisk + CONE],
          [3, intg(i('θ') + o('=') + n(0), FOV) + intg(i('φ') + o('=') + n(0), pi2)],
          [2, intg(n(0), rS) + intg(n(0), pi2)],
          [6, ex(rz + o('/') + fn('cos') + i('θ'))],
          [4, i('H') + par(rL2 + o('−') + Px2 + o('−') + Py2)],
          [5, i('H') + par(fn('cos') + i('θ') + o('−') + mu0)],
          [2, pr('r', 'S')],
          [3, sp + fn('sin') + i('θ')],
          [2, sp + dd(pr('r', 'S')) + sp + dd(pr('θ', 'S'))],
          [3, sp + dd(i('θ')) + sp + dd(i('φ'))],
        ],
        cite(['nej', 'Eq. 27'], ['bd', 'Beer–Lambert law']),
      ],
    ],
    steps: [
      [
        'The source',
        'One watt is spread evenly over the source disk, of area πr<sub>L</sub>², and over the directions of its cone, 2π(1 − μ₀) steradians.',
        mu0 + o('=') + fn('cos') + sub(i('θ'), n(0)),
      ],
      [
        'A point of the detector',
        'S is a point of the detector disk. Its distance from the centre is r′<sub>S</sub> and its angle on the disk is θ′<sub>S</sub>. The two integrals cover the whole disk.',
        n(0) + o('≤') + pr('r', 'S') + o('≤') + rS,
      ],
      [
        'A direction',
        'Light reaches S with an angle θ from the axis and an angle φ around it. The integrals cover the whole field of view. The tilt of the source and the tilt of the detector cancel, so no cos θ remains.',
        dd(i('Ω')) + o('=') + fn('sin') + i('θ') + sp + dd(i('θ')) + sp + dd(i('φ')),
      ],
      [
        'Back to the source',
        'Follow the ray back to the source plane. It arrives at the point P. The first H equals 1 if P is on the source disk, and 0 otherwise.',
        `<mtable columnalign="left"><mtr><mtd>${Px + o('=') + i('ρ') + fn('cos') + sub(i('Φ'), i('l')) + o('+') + pr('r', 'S') + fn('cos') + pr('θ', 'S') + o('−') + rz + fn('tan') + i('θ') + fn('cos') + i('φ')}</mtd></mtr><mtr><mtd>${Py + o('=') + i('ρ') + fn('sin') + sub(i('Φ'), i('l')) + o('+') + pr('r', 'S') + fn('sin') + pr('θ', 'S') + o('−') + rz + fn('tan') + i('θ') + fn('sin') + i('φ')}</mtd></mtr></mtable>`,
        cite(['nej', 'Eq. 28']),
      ],
      [
        'The emission cone',
        'The source sends light only inside its cone. The second H equals 1 if θ is smaller than θ₀, and 0 otherwise.',
        fn('cos') + i('θ') + o('≥') + mu0,
      ],
      [
        'Extinction',
        'The ray crosses the medium over the length r<sub>z</sub> / cos θ. Particles absorb or deflect part of the light on the way. What remains follows Beer–Lambert.',
        i('β') + o('=') + i('κ') + o('+') + sig,
        cite(['nej', 'section 2.1']),
      ],
      [
        'Add everything',
        'The four integrals add the light of every direction, at every point of the detector. The result is the flux, in watts.',
        '',
      ],
    ],
  },
  ss: {
    name: 'Single scattering',
    intro:
      'Light that is deflected exactly once, at a point M, and still reaches the detector. The equation gives the flux for a source of 1 W. The page multiplies it by your emitted power.',
    eq: [
      [
        FSS,
        [
          [1, Adisk],
          [2, intg(i('θ') + o('=') + n(0), FOV) + intg(i('φ') + o('=') + n(0), pi2)],
          [3, intg(n(0), rL) + intg(n(0), pi2) + intg(n(0), rS) + intg(n(0), pi2)],
          [[4, 5, 6, 7], I1 + par(bo('r') + o(',') + bo('u'))],
          [3, sp + pr('r', 'L') + pr('r', 'S')],
          [2, sp + fn('sin') + i('θ') + fn('cos') + i('θ')],
          [3, sp + dd(pr('r', 'S')) + dd(pr('r', 'L')) + dd(pr('θ', 'L')) + dd(pr('θ', 'S'))],
          [2, sp + dd(i('θ')) + dd(i('φ'))],
        ],
        cite(['nej', 'Eq. 29']),
      ],
      [
        I1 + par(bo('r') + o(',') + bo('u')),
        [
          [1, CONE],
          [6, sig],
          [4, fr(n(1), i('r') + root_)],
          [7, ex(bo('r') + o('·') + bo('u'))],
          [4, intg(vmin, i('π'))],
          [6, i('ϕ') + par(fn('cos') + vt)],
          [7, sp + ex(i('r') + root_ + fn('tan') + fr(vt, n(2)))],
          [5, sp + i('H') + par(sub(i('μ'), i('c')) + o('−') + mu0)],
          [4, sp + dd(vt)],
        ],
        cite(['gei'], ['nej', 'Eq. 25']),
      ],
    ],
    steps: [
      [
        'The source',
        'One watt is spread evenly over the source disk, of area πr<sub>L</sub>², and over the directions of its cone, 2π(1 − μ₀) steradians.',
        mu0 + o('=') + fn('cos') + sub(i('θ'), n(0)),
      ],
      [
        'Where the detector looks',
        'Take a direction <b>u</b> inside the field of view. Its angle from the axis is θ, and φ is its angle around the axis. Light arriving this way was deflected somewhere along this line.',
        n(0) + o('≤') + i('θ') + o('≤') + FOV,
      ],
      [
        'Two points',
        'Take a point L of the source disk and a point S of the detector disk. The vector <b>r</b> goes from L to S. Its angle with <b>u</b> is the smallest deflection possible, ϑ<sub>min</sub>.',
        i('r') +
          o('=') +
          o('‖') +
          bo('r') +
          o('‖') +
          o(',') +
          sp +
          sp +
          rh +
          o('=') +
          fr(bo('r'), i('r')) +
          o(',') +
          sp +
          sp +
          fn('cos') +
          vmin +
          o('=') +
          ru,
      ],
      [
        'The deflection angle',
        'The angle ϑ fixes the point M. Using ϑ instead of the distance s from M to S removes the factor 1 / d², where d is the distance from L to M. Move the slider to see M travel.',
        fr(i('d') + i('s'), sup(i('d'), n(2))) + o('=') + fr(dd(vt), i('r') + root_),
      ],
      [
        'The emission cone',
        'M receives light only if it lies inside the emission cone. μ<sub>c</sub> is the cosine of the angle between the axis and the line from L to M. H equals 1 if M is inside, and 0 otherwise.',
        sub(i('μ'), i('c')) +
          o('=') +
          fr(
            par(fr(rz, i('r')) + o('−') + par(ru) + fn('cos') + i('θ')) +
              fn('sin') +
              vt +
              o('+') +
              fn('cos') +
              i('θ') +
              root_ +
              fn('cos') +
              vt,
            root_,
          ),
        cite(['nej', 'Eq. 26']),
      ],
      [
        'Scattering',
        'σ<sub>s</sub> gives how much light is scattered per metre. The phase function ϕ gives the share that leaves at the angle ϑ, per steradian.',
        sig + o('=') + i('ω') + i('β'),
        cite(['nej', 'section 2.3.1']),
      ],
      [
        'Extinction on both segments',
        'The light travels from L to M, then from M to S. The total length is ℓ, split here into two exponentials.',
        i('ℓ') +
          o('=') +
          bo('r') +
          o('·') +
          bo('u') +
          o('+') +
          i('r') +
          root_ +
          fn('tan') +
          fr(vt, n(2)),
      ],
      [
        'Add everything',
        'The integrals add every direction, every pair of points and every deflection angle. The result is the flux, in watts.',
        '',
      ],
    ],
  },
};
export const formula = (q: Derivation, k: number) =>
  q.eq
    .map(
      ([lhs, parts, src]) =>
        `<div>${M(
          row(lhs) +
            o('=') +
            parts
              .map((p) => {
                const a = Array.isArray(p[0]) ? p[0] : [p[0]];
                return `<mrow class="${a.includes(k) ? 'hi' : Math.min(...a) < k ? 'seen' : 'wait'}">${p[1]}</mrow>`;
              })
              .join(''),
        )}${src}</div>`,
    )
    .join('');
/* every symbol of both equations, with its value in the current setup */
export function symbols(x: EducationContext) {
  const { sig: f, c, m } = x,
    degrees = 180 / Math.PI,
    mm = (v: number) => f(v * 1000, 4) + ' mm',
    R = [
      [
        'F<sub>BL</sub>, F<sub>SS</sub>',
        'Flux on the detector: direct light, and light scattered once',
        '',
      ],
      ['r<sub>L</sub>', 'Radius of the source disk', mm(c.source.r)],
      ['r<sub>S</sub>', 'Radius of the detector disk', mm(c.det.r)],
      ['r<sub>z</sub>', 'Distance between the two disks', f(c.L, 4) + ' m'],
      [
        'ρ, Φ<sub>l</sub>',
        'Sideways shift of the detector: distance and angle',
        mm(Math.hypot(c.det.x, c.det.y)),
      ],
      [
        'θ₀, μ₀',
        'Half-angle of the emission cone, and its cosine',
        f(c.source.theta0 * degrees, 4) + '°, ' + Math.cos(c.source.theta0).toFixed(6),
      ],
      ['FOV', 'Half-angle of the field of view', f(c.det.fov * degrees, 4) + '°'],
      ['β', 'Extinction coefficient: absorption plus scattering', f(m.md.beta, 4) + ' m⁻¹'],
      ['κ', 'Absorption coefficient', f(m.md.beta * (1 - m.md.omega), 4) + ' m⁻¹'],
      ['σ<sub>s</sub>', 'Scattering coefficient', f(m.md.beta * m.md.omega, 4) + ' m⁻¹'],
      [
        'ϕ',
        'Phase function, per steradian. Its integral over the sphere is 1',
        'g = ' + f(m.md.g, 3),
      ],
      ['r′<sub>L</sub>, θ′<sub>L</sub>', 'Position of a point on the source disk', 'integrated'],
      ['r′<sub>S</sub>, θ′<sub>S</sub>', 'Position of a point on the detector disk', 'integrated'],
      ['θ, φ', 'Direction of the light at the detector, from the axis and around it', 'integrated'],
      ['ϑ', 'Deflection angle at the point M', 'integrated'],
      ['P<sub>x</sub>, P<sub>y</sub>', 'Point where the ray leaves the source plane', ''],
      [
        '<b>r</b>, r, <b>r̂</b>',
        'Vector from the source point to the detector point, its length and its direction',
        '',
      ],
      ['<b>u</b>', 'Direction of the light at the detector', ''],
      ['μ<sub>c</sub>', 'Cosine of the angle at which light leaves the source toward M', ''],
      ['H(x)', 'Test: 1 if x is positive, 0 otherwise', ''],
    ];
  return (
    '<div class="scroll"><table class="sym"><tr><th>Symbol</th><th>Meaning</th><th>Your setup</th></tr>' +
    R.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('') +
    '</table></div>'
  );
}
export const phases: Record<string, string[]> = {
  hg: [
    i('ϕ') +
      par(fn('cos') + vt) +
      o('=') +
      fr(
        n(1) + o('−') + sup(i('g'), n(2)),
        n(4) +
          i('π') +
          sup(
            par(n(1) + o('+') + sup(i('g'), n(2)) + o('−') + n(2) + i('g') + fn('cos') + vt),
            n('3/2'),
          ),
      ),
    'Henyey–Greenstein: one parameter g.',
    cite(['hg'], ['nej', 'Eq. 10']),
  ],
  dhg: [
    i('ϕ') +
      o('=') +
      i('α') +
      sub(i('ϕ'), i('HG')) +
      par(sub(i('g'), n(1))) +
      o('+') +
      par(n(1) + o('−') + i('α')) +
      sub(i('ϕ'), i('HG')) +
      par(sub(i('g'), n(2))),
    'Double Henyey–Greenstein: a forward lobe and a backward lobe.',
    cite(['nej', 'Eq. 11']),
  ],
  iso: [
    i('ϕ') + o('=') + fr(n(1), n(4) + i('π')),
    'Isotropic scattering gives every direction equal weight.',
    '',
  ],
  rayleigh: [
    i('ϕ') +
      o('=') +
      fr(n(3), n(16) + i('π')) +
      par(n(1) + o('+') + sup(par(fn('cos') + vt), n(2))),
    'Rayleigh scattering favours both forward and backward directions.',
    '',
  ],
  table: [
    i('ϕ') +
      par(fn('cos') + vt) +
      o('=') +
      fr(
        '<mo>∑</mo>' + i('Q') + sup(i('r'), n(2)) + i('f') + sp + sub(i('ϕ'), i('Mie')),
        '<mo>∑</mo>' + i('Q') + sup(i('r'), n(2)) + i('f'),
      ),
    'Mie theory, averaged over the particle sizes.',
    cite(['nej', 'Eq. 8, written for size classes']),
  ],
};

export const dustDistribution = (x: number) =>
  15.2 * Math.exp(-((x - 4.1) ** 2) / (2 * 1.2 ** 2)) +
  18 * Math.exp(-((x - 7.5) ** 2) / (2 * 7.8 ** 2));
const gau = (A: string, m: string, s: string) =>
  A +
  sup(i('e'), row(o('−') + fr(sup(par(i('x') + o('−') + m), n(2)), n(2) + o('·') + sup(s, n(2)))));
/* the shape of f(x) in use, as an equation */
const SHAPE: Record<string, (S: EducationContext['S']) => string> = {
  gauss2: (S) =>
    gau(n(S.A1), n(S.m1), n(S.s1)) +
    (+String(S.A2).replace(',', '.') ? o('+') + gau(n(S.A2), n(S.m2), n(S.s2)) : ''),
  lognormal: (S) =>
    sup(
      i('e'),
      row(
        o('−') +
          fr(
            sup(fn('ln') + par(i('x') + o('/') + n(S.d)), n(2)),
            n(2) + sup(fn('ln') + n(S.gsd), n(2)),
          ),
      ),
    ),
  gamma: (S) => sup(i('x'), n(S.ga)) + sup(i('e'), row(o('−') + n(S.gb) + sup(i('x'), n(S.gc)))),
  power: (S) => sup(i('x'), o('−') + n(S.pw)),
};

export function stepRelation(order: Order, index: number) {
  const [, , relation, reference] = derivations[order].steps[index];
  return (relation ? M(relation) : '') + (reference || '');
}
export function phaseEquation(type: string) {
  const [math, description, citation] = phases[type];
  return { equation: M(math) + citation, description };
}
export function sizeEquation({ S, m }: EducationContext) {
  const dust = !m.md.bulk;
  const distribution = dust
    ? gau(n(15.2), n(4.1), n(1.2)) + o('+') + gau(n(18), n(7.5), n(7.8))
    : SHAPE[S.dist]?.(S);
  if (!distribution) return '';
  const reference =
    dust ||
    (S.dist === 'gauss2' &&
      [S.A1, S.m1, S.s1, S.A2, S.m2, S.s2].map(Number).join() === '15.2,4.1,1.2,18,7.5,7.8');
  return (
    M(i('f') + par(i('x')) + o('=') + distribution) + (reference ? cite(['nej', 'Eq. 5']) : '')
  );
}
