import type { EducationContext } from '../education-context';
import { Core } from '../../physics';
import { pythonProgram } from './python-program';
const D = 180 / Math.PI;
const GEN_EQ = `<math display="block"><msub><mi>F</mi><mn>1</mn></msub><mo>=</mo><mi>P</mi><mspace width=".2em"/><mo stretchy="true">⟨</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>β</mi><msub><mi>ℓ</mi><mn>1</mn></msub></mrow></msup><mo>·</mo><mfrac><mrow><mi>ω</mi><mi>β</mi></mrow><mrow><mi>p</mi><mo stretchy="false">(</mo><mi>z</mi><mo stretchy="false">)</mo><mspace width=".15em"/><mi>cos</mi><msub><mi>θ</mi><mi>s</mi></msub></mrow></mfrac><mo>·</mo><mfrac><mrow><mi>Φ</mi><mo stretchy="false">(</mo><mi>Θ</mi><mo stretchy="false">)</mo></mrow><mrow><mn>4</mn><mi>π</mi></mrow></mfrac><mo>·</mo><mfrac><mrow><mi>A</mi><mspace width=".15em"/><mi>cos</mi><msub><mi>θ</mi><mi>d</mi></msub></mrow><msubsup><mi>d</mi><mn>2</mn><mn>2</mn></msubsup></mfrac><mo>·</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>β</mi><msub><mi>ℓ</mi><mn>2</mn></msub></mrow></msup><mo stretchy="true">⟩</mo></math>`;
const M = (s: string) => `<math display="block">${s}</math>`,
  avg = (b: string) =>
    `<msub><mi>F</mi><mn>0</mn></msub><mo>=</mo><mi>P</mi><mo>·</mo><mi>A</mi><mo>·</mo><mo stretchy="true">⟨</mo>${b}<mo stretchy="true">⟩</mo>`;
export function calculationSteps(o: EducationContext) {
  const { sig, watts, S, c, m, P } = o,
    p = pythonProgram(o),
    W = P,
    A = Core.area(c.det),
    H = c.z2 - c.z1,
    F0 = m.r.bl[0][0] * W,
    F1 = m.r.ss[0][0] * W,
    vac = m.r.vac[0] * W;
  const v = (value: string) => `<b class="v">${value}</b>`;
  const rows = (steps: string[][], snippets: string[]) =>
    steps.map(([heading, text], index) => ({
      heading,
      text,
      code: snippets[index].replace(/^# \d+\. /, '# '),
    }));
  const em = { collimated: 'collimated', cone: `cone of ±${S.theta}°`, lambert: 'Lambertian' }[
    c.source.emission
  ];
  const description = `${em} source, path ${sig(c.L)} m, τ = ${sig(m.tau)}, field of view ±${S.fov}°`;
  const scatteredIntro =
    'Follow one ray at a time. Each step multiplies its weight by a probability or by a share of energy. The average of many weights is the flux. When a scattered ray reaches the detector, the highlighted values trace one simulated path.';
  const scatteredEquation = GEN_EQ;
  const directIntro = p.coll
    ? 'The rays are parallel, so each point of the detector receives light from the point facing it. Average over the detector.'
    : 'Join every point of the source to every point of the detector by a straight line. Each line carries a known power and loses a known part of it.';
  const directEquation = M(
    avg(
      p.coll
        ? '<mi>ρ</mi><mo>·</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>β</mi><mo stretchy="false">(</mo><msub><mi>z</mi><mn>2</mn></msub><mo>−</mo><msub><mi>z</mi><mn>1</mn></msub><mo stretchy="false">)</mo></mrow></msup>'
        : '<mi>f</mi><mo stretchy="false">(</mo><mi>θ</mi><mo stretchy="false">)</mo><mo>·</mo><mfrac><mrow><mi>cos</mi><mi>θ</mi></mrow><msup><mi>d</mi><mn>2</mn></msup></mfrac><mo>·</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>β</mi><mi>ℓ</mi></mrow></msup>',
    ),
  );
  const area = `Its area is ${v(sig(A * 1e6) + ' mm²')}.`,
    ext = `β = ${v(sig(m.md.beta) + ' m⁻¹')} over ${v(sig(H) + ' m')}, so a ray along the axis keeps ${v(sig(100 * Math.exp(-m.tau)) + '%')} of its power.`;
  const directSteps = p.coll
    ? [
        ['Choose a point on the detector', `All points are equally likely. ${area}`],
        [
          'Find the light arriving there',
          'The beam keeps its shape, so this is the power density ρ of the source at the same position. Outside the beam it is zero.',
        ],
        ['Apply Beer–Lambert', ext],
        [
          'Average and multiply by the area',
          'The average power per m², times the area, is the flux. Parallel rays are always inside the field of view.',
        ],
      ]
    : [
        [
          'Choose a point on the source and one on the detector',
          `Source points follow its shape${S.sShape === 'gauss' ? ' and its Gaussian profile' : ''}. Detector points are equally likely. ${area}`,
        ],
        [
          'Draw the straight line',
          `Its length is d. Its angle from the axis is θ, with cos θ = L / d. Both planes are parallel, so θ is the same at each end.`,
        ],
        [
          'Find the light arriving there',
          `f(θ) is the emitted power per steradian${S.emission === 'lambert' ? ': cos θ / π for a Lambertian source' : `: constant inside the cone, zero outside`}. Seen from the source, 1 m² of detector covers cos θ / d² steradians.`,
        ],
        ['Apply Beer–Lambert', `The path inside the medium is ℓ = (z₂ − z₁) / cos θ. ${ext}`],
        ['Check the field of view', `A ray counts only if θ is at most ${v(S.fov + '°')}.`],
        [
          'Average and multiply by the area',
          'The average power per m², times the area, is the flux.',
        ],
      ];
  /* one real path of the setup, with its numbers */
  const q = m.pick && m.pick[Math.floor(m.pick.length / 2)];
  const E = (() => {
    if (q && F1 > 0) {
      const [sx, sy, x, y, z, dx, dy] = q,
        coll = p.coll,
        ds = coll ? z : Math.hypot(x - sx, y - sy, z),
        cs = z / ds,
        dd = Math.hypot(dx - x, dy - y, c.L - z),
        cd = (c.L - z) / dd,
        mu = coll
          ? cd
          : Math.min(1, ((x - sx) * (dx - x) + (y - sy) * (dy - y) + z * (c.L - z)) / (ds * dd)),
        l1 = (z - c.z1) / cs,
        l2 = (c.z2 - z) / cd,
        b = m.md.beta;
      return {
        th: Math.acos(Math.min(1, cs)) * D,
        z,
        l1,
        t1: Math.exp(-b * l1),
        dd,
        om: (A * cd) / dd ** 2,
        ang: Math.acos(Math.max(-1, mu)) * D,
        phi: Core.phaseFn(m.phase)(mu),
        l2,
        t2: Math.exp(-b * l2),
        td: Math.acos(Math.min(1, cd)) * D,
      };
    }
    return null;
  })();
  const e = (describe: (path: NonNullable<typeof E>) => string) => (E ? ' ' + describe(E) : '');
  const scatteredSteps = [
    [
      'Send one ray from the source',
      `Draw its starting point and its direction from the emission of the source.${e((E) => `This ray leaves at ${v(sig(E.th) + '°')} from the axis.`)}`,
    ],
    [
      'Choose the depth of the scattering event',
      `Any depth in the medium is possible. Depths near the detector are drawn more often because they matter more. Dividing by the density p(z) in the next step removes this preference.${e((E) => `Here z = ${v(sig(E.z) + ' m')}.`)}`,
    ],
    [
      'Reach that point, then scatter',
      `The ray survives with probability e<sup>−βℓ₁</sup>. In a slice of thickness dz it is scattered with probability ωβ dz / cos θ<sub>s</sub>.${e((E) => `Here ${v(sig(100 * E.t1) + '%')} of the light reaches M. The scattering coefficient is ωβ = ${v(sig(m.md.beta * m.md.omega) + ' m⁻¹')}.`)}`,
    ],
    [
      'Aim at a point on the detector',
      `All detector points are equally likely.${e((E) => `The remaining distance is d₂ = ${v(sig(E.dd) + ' m')}.`)}`,
    ],
    [
      'Find the share scattered toward it',
      `Φ(Θ) / 4π is the share per steradian. The detector covers A cos θ<sub>d</sub> / d₂² steradians.${e((E) => `Here Θ = ${v(sig(E.ang) + '°')}, Φ = ${v(sig(E.phi))} and the detector covers ${v(sig(E.om) + ' sr')}.`)}`,
    ],
    [
      'Reach the detector',
      `The light is attenuated again by e<sup>−βℓ₂</sup>. It counts only inside the field of view.${e((E) => `Here ${v(sig(100 * E.t2) + '%')} survives and it arrives at ${v(sig(E.td) + '°')}.`)}`,
    ],
    [
      'Average over many rays',
      'The average weight, times the source power, is the flux scattered once into the detector.',
    ],
  ];

  return {
    description,
    source: p.full,
    direct: {
      intro: directIntro,
      equation: directEquation,
      rows: rows(directSteps, p.bl),
      results: [
        [watts(vac), 'without the medium'],
        [watts(F0), 'Beer–Lambert flux F₀'],
        [vac > 0 ? sig(F0 / vac, 4) : '–', 'transmittance'],
      ],
    },
    scattered: {
      intro: scatteredIntro,
      equation: scatteredEquation,
      rows: rows(scatteredSteps, p.ss),
      results: [
        [watts(F1), 'scattered once, F₁'],
        [watts(F0 + F1), 'sum F₀ + F₁'],
        [F0 + F1 > 0 ? sig((100 * F1) / (F0 + F1)) + '%' : '–', 'missed by Beer–Lambert, at least'],
      ],
    },
  };
}
