import type { Aperture } from './types';
const PI = Math.PI;
/* ---------- geometry ---------- */
/** Physical aperture area. A Gaussian emitter uses a density over the entire plane. */
export const area = (s: Aperture) =>
  s.shape === 'disk'
    ? PI * s.r * s.r
    : s.shape === 'ring'
      ? PI * (s.r * s.r - s.rin * s.rin)
      : s.shape === 'rect'
        ? s.w * s.h
        : 0;
/** Map a uniform pair in [0,1)² to a point on the source or detector. */
export function samplePoint(s: Aperture, u: number, v: number): [number, number] {
  if (s.shape === 'point') return [0, 0];
  if (s.shape === 'rect') return [(u - 0.5) * s.w, (v - 0.5) * s.h];
  const a = 2 * PI * v;
  const r =
    s.shape === 'gauss'
      ? s.r * Math.sqrt(-Math.log(1 - u * (1 - 1e-12)) / 2)
      : Math.sqrt((s.shape === 'ring' ? s.rin * s.rin : 0) * (1 - u) + s.r * s.r * u);
  return [r * Math.cos(a), r * Math.sin(a)];
}
export function density(s: Aperture, x: number, y: number) {
  // probability per m^2 of emission at (x, y)
  const q = x * x + y * y;
  if (s.shape === 'gauss') return (2 / (PI * s.r * s.r)) * Math.exp((-2 * q) / (s.r * s.r)); // r = 1/e^2 radius
  if (s.shape === 'rect') return Math.abs(x) <= s.w / 2 && Math.abs(y) <= s.h / 2 ? 1 / area(s) : 0;
  return q <= s.r * s.r && (s.shape !== 'ring' || q >= s.rin * s.rin) ? 1 / area(s) : 0;
}
