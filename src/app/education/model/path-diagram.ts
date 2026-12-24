import type { EducationContext } from '../education-context';
import { Core } from '../../physics';
import { derivations, type Order } from './equations';
const degrees = 180 / Math.PI;
/* drawing plane: x along the axis, y upward; angles are enlarged */
const geometry = (() => {
  const source = [120, 178],
    detector = [800, 232],
    arrivalAngle = 24 / degrees,
    r = Math.hypot(detector[0] - source[0], detector[1] - source[1]),
    u = [Math.cos(arrivalAngle), -Math.sin(arrivalAngle)],
    c = ((detector[0] - source[0]) * u[0] + (detector[1] - source[1]) * u[1]) / r;
  return {
    source,
    detector,
    arrivalAngle,
    r,
    u,
    minimumDeflection: Math.acos(c),
    emissionAngle: 27 / degrees,
    fieldOfView: 31 / degrees,
  };
})();
// The sine rule determines both legs of the ray for a selected deflection angle.
const scatteringPoint = (v: number) => {
  const s = (geometry.r * Math.sin(v - geometry.minimumDeflection)) / Math.sin(v),
    p = [geometry.detector[0] - s * geometry.u[0], geometry.detector[1] - s * geometry.u[1]],
    d = (geometry.r * Math.sin(geometry.minimumDeflection)) / Math.sin(v);
  return { s, d, p, ang: Math.atan2(p[1] - geometry.source[1], p[0] - geometry.source[0]) };
};
// Stage numbers are one-based in the equations and zero-based in the UI.
export function drawPath(order: Order, stepIndex: number, deflectionDegrees: number) {
  const toSvg = (p: number[]) => p[0].toFixed(1) + ' ' + (400 - p[1]).toFixed(1),
    source = geometry.source,
    detector = geometry.detector,
    scattered = order === 'ss',
    step = stepIndex + 1,
    a = scatteringPoint(deflectionDegrees / degrees),
    inside = Math.abs(a.ang) < geometry.emissionAngle,
    highlight = (q: number[]) => (q.includes(step) ? 1 : 0.32),
    beamColor = 'var(--beam)',
    ink = '#eef2f4';
  const wedge = (p: number[], ang: number, half: number, R: number) => {
    const q = (t: number) => [p[0] + R * Math.cos(t), p[1] + R * Math.sin(t)];
    return `M${toSvg(p)}L${toSvg(q(ang - half))}A${R} ${R} 0 0 0 ${toSvg(q(ang + half))}Z`;
  };
  const arc = (p: number[], a1: number, a2: number, R: number) => {
    const q = (t: number) => [p[0] + R * Math.cos(t), p[1] + R * Math.sin(t)];
    return `M${toSvg(q(a1))}A${R} ${R} 0 0 ${a2 > a1 ? 0 : 1} ${toSvg(q(a2))}`;
  };
  const label = (x: number, y: number, t: string, e = '') =>
      `<text x="${x}" y="${400 - y}" ${e}>${t}</text>`,
    lab = `fill="${ink}"`;
  let svg = `<rect x="120" y="20" width="680" height="350" fill="#1a2226"/>`;
  svg += `<path d="${wedge(source, 0, geometry.emissionAngle, 330)}" fill="${beamColor}" opacity="${[1, 5].includes(step) ? 0.22 : 0.06}"/><path d="${wedge(detector, Math.PI, geometry.fieldOfView, 300)}" fill="#338ced" opacity="${(scattered ? [2] : [3]).includes(step) ? 0.26 : 0.06}"/>`;
  svg +=
    `<path d="M60 200H870" stroke="#54636c" stroke-dasharray="3 6"/>` +
    label(840, 180, 'axis', 'fill="#a5b1b8"');
  svg +=
    `<rect x="106" y="150" width="14" height="100" rx="3" fill="${step === 1 || step === derivations[order].steps.length ? beamColor : '#6a7982'}"/><rect x="800" y="110" width="14" height="180" rx="3" fill="${step === derivations[order].steps.length || (!scattered && step === 2) ? beamColor : '#6a7982'}"/>` +
    label(58, 128, 'Source') +
    label(822, 84, 'Detector', 'text-anchor="middle"');
  if (step === derivations[order].steps.length)
    for (const [a0, xm, ym, b0] of [
      [232, 330, 262, 262],
      [214, 520, 300, 232],
      [205, 640, 180, 208],
      [196, 420, 130, 176],
      [180, 560, 118, 140],
      [172, 300, 214, 284],
      [224, 700, 250, 196],
    ])
      svg +=
        `<path d="M${toSvg([120, a0])}L${scattered ? toSvg([xm, ym]) + 'L' : ''}${toSvg([800, b0])}" fill="none" stroke="${scattered ? 'var(--sca)' : 'var(--bl)'}" stroke-width="2" opacity=".75"/>` +
        (scattered ? `<circle cx="${xm}" cy="${400 - ym}" r="4" fill="var(--sca)"/>` : '');
  const lineOn = scattered ? highlight([3]) : highlight([3, 4, 5, 6]);
  svg +=
    `<path d="M${toSvg(source)}L${toSvg(detector)}" stroke="${scattered ? '#a5b1b8' : 'var(--bl)'}" stroke-width="${scattered ? 2 : 3.5}" ${scattered ? 'stroke-dasharray="7 5"' : ''} opacity="${Math.max(0.5, lineOn)}"/>` +
    label(
      (source[0] + detector[0]) / 2 - (scattered ? 20 : 60),
      (source[1] + detector[1]) / 2 - 26,
      scattered
        ? '<tspan font-weight="700" font-style="normal">r</tspan>'
        : step === 6
          ? 'r<tspan dy="4" font-size="14">z</tspan><tspan dy="-4"> / cos θ</tspan>'
          : '',
      lab + ' font-size="21" font-style="italic"',
    );
  if (!scattered && [3, 5].includes(step)) {
    const t = Math.atan2(detector[1] - source[1], detector[0] - source[0]),
      d = step === 3;
    svg += d
      ? `<path d="M${toSvg(detector)}h-260" stroke="${ink}" stroke-dasharray="3 5"/><path d="${arc(detector, Math.PI, Math.PI + t, 230)}" fill="none" stroke="${ink}" stroke-width="2"/>` +
        label(detector[0] - 252, detector[1] - 14, 'θ', lab + ' font-size="19"')
      : `<path d="M${toSvg(source)}h260" stroke="${ink}" stroke-dasharray="3 5"/><path d="${arc(source, 0, t, 230)}" fill="none" stroke="${ink}" stroke-width="2"/>` +
        label(source[0] + 240, source[1] + 6, 'θ', lab + ' font-size="19"');
  }
  if (scattered && step > 1) {
    const far = [detector[0] - 720 * geometry.u[0], detector[1] - 720 * geometry.u[1]],
      rA = Math.atan2(source[1] - detector[1], source[0] - detector[0]) + 2 * Math.PI,
      vA = Math.PI - geometry.arrivalAngle,
      clip = 'clip-path="url(#mclip)"';
    svg += `<defs><clipPath id="mclip"><rect x="60" y="-46" width="800" height="430"/></clipPath></defs><path d="M${toSvg(far)}L${toSvg(detector)}" stroke="#a5b1b8" stroke-dasharray="4 6" opacity="${highlight([2, 4])}" ${clip}/>`;
    svg +=
      step === 2
        ? label(detector[0] - 118, detector[1] + 72, 'u', lab + ' font-size="19" font-weight="700"')
        : '';
    if (step === 2)
      svg +=
        `<path d="M${toSvg(detector)}h-190" stroke="${ink}" stroke-dasharray="3 5"/><path d="${arc(detector, vA, Math.PI, 160)}" fill="none" stroke="${ink}" stroke-width="2"/>` +
        label(detector[0] - 184, detector[1] + 24, 'θ', lab + ' font-size="19"');
    if (step === 3 || step === 7)
      svg +=
        `<path d="${arc(detector, vA, rA, 120)}" fill="none" stroke="${ink}" stroke-width="2"/>` +
        label(
          detector[0] - 176,
          detector[1] + 10,
          'ϑ<tspan dy="5" font-size="13">min</tspan>',
          lab + ' font-size="19"',
        );
    if (step > 3 && step < 8) {
      const col = inside ? 'var(--sca)' : '#8b979e',
        w = [(a.p[0] - source[0]) / a.d, (a.p[1] - source[1]) / a.d],
        ext = [a.p[0] + 105 * w[0], a.p[1] + 105 * w[1]],
        a1 = Math.atan2(geometry.u[1], geometry.u[0]),
        a2 = Math.atan2(w[1], w[0]);
      svg +=
        `<g ${clip}><path d="M${toSvg(source)}L${toSvg(a.p)}L${toSvg(detector)}" fill="none" stroke="${col}" stroke-width="3.5" stroke-linejoin="round"/><path d="M${toSvg(a.p)}L${toSvg(ext)}" stroke="${col}" stroke-dasharray="5 5"/><path d="${arc(a.p, a1, a2, 62)}" fill="none" stroke="${ink}" stroke-width="2"/>` +
        label(
          a.p[0] + 74 * Math.cos((a1 + a2) / 2) - 2,
          a.p[1] + 74 * Math.sin((a1 + a2) / 2) - 5,
          'ϑ',
          lab + ' font-size="19"',
        ) +
        `<circle cx="${a.p[0]}" cy="${400 - a.p[1]}" r="8" fill="${col}" stroke="#12171a" stroke-width="2"/>` +
        label(a.p[0] - 6, a.p[1] + 18, 'M', lab + ' font-weight="600"') +
        '</g>';
      if (step === 4 || step === 7)
        svg +=
          label(
            (source[0] + a.p[0]) / 2 - 14,
            (source[1] + a.p[1]) / 2 + 14,
            'd',
            lab + ' font-size="19" font-style="italic"',
          ) +
          label(
            (detector[0] + a.p[0]) / 2 + 8,
            (detector[1] + a.p[1]) / 2 + 12,
            's',
            lab + ' font-size="19" font-style="italic"',
          );
    }
  }
  svg +=
    `<circle cx="${source[0]}" cy="${400 - source[1]}" r="6" fill="${ink}"/><circle cx="${detector[0]}" cy="${400 - detector[1]}" r="6" fill="${ink}"/>` +
    label(source[0] - 40, source[1] - 2, scattered ? 'L' : 'P', lab + ' font-weight="600"') +
    label(detector[0] + 22, detector[1] - 4, 'S', lab + ' font-weight="600"');

  return svg;
}

export function pathDetails(context: EducationContext, angle: number) {
  const { sig, m } = context;
  const radians = angle / degrees;
  const relativeLength =
    Math.cos(geometry.minimumDeflection) +
    Math.sin(geometry.minimumDeflection) * Math.tan(radians / 2);
  const phase = Core.phaseFn(m.phase)(Math.cos(radians)) / (4 * Math.PI);
  const inside = Math.abs(scatteringPoint(radians).ang) < geometry.emissionAngle;
  return [
    ['Deflection ϑ', angle + '°'],
    ['Path ℓ', sig(relativeLength, 3) + ' r'],
    ['Light left after ℓ', sig(100 * Math.exp(-m.tau * relativeLength), 3) + '%'],
    ['ϕ(cos ϑ)', sig(phase, 3) + ' sr⁻¹'],
    ['Emission cone', inside ? 'M is inside, H = 1' : 'M is outside, H = 0'],
  ];
}
