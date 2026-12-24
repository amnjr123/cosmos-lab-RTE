import type { GrainInput, GrainTable, TabulatedPhase, PhaseMoments } from './types';
import { compile, coefficients } from './formula';
export { compile, coefficients };

/** Return diameters in µm and weights dN/d(ln D). A distribution per µm must
 * first be multiplied by the size x because dx = x d(ln x).
 */
export function table(g: GrainInput): GrainTable {
  const toDiameter = g.x === 'r' ? 2 : 1;
  let f: (x: number) => number,
    X: number[],
    per = g.per;
  if (g.dist === 'table') {
    const r = g.rows;
    if (r.length < 2 || !r.every(([x], index) => x > 0 && (!index || x > r[index - 1][0]))) {
      throw new Error('Provide at least two rows with positive, increasing sizes.');
    }
    X = r.map((q) => q[0]);
    const N = X.length,
      L = X.map(Math.log),
      w = r.map((q, i) =>
        per === 'um'
          ? q[1] * q[0]
          : q[1] /
            (i === 0 ? L[1] - L[0] : i === N - 1 ? L[i] - L[i - 1] : (L[i + 1] - L[i - 1]) / 2),
      );
    return done(
      X,
      w,
      r.map((q) => q[1]),
    );
  }
  if (g.dist === 'gauss2')
    f = (x) =>
      g.A1 * Math.exp(-((x - g.m1) ** 2) / (2 * g.s1 ** 2)) +
      g.A2 * Math.exp(-((x - g.m2) ** 2) / (2 * g.s2 ** 2));
  else if (g.dist === 'gamma') {
    f = (x) => Math.exp(g.ga * Math.log(x) - g.gb * x ** g.gc);
    per = 'um';
  } else if (g.dist === 'power') {
    f = (x) => (x / g.lo) ** -g.pw;
    per = 'um';
  } else if (g.dist === 'lognormal') {
    f = (x) => Math.exp(-(Math.log(x / g.md) ** 2) / (2 * Math.log(g.gsd) ** 2));
    per = 'class';
  } else f = compile(g.expr, coefficients(g.coef));
  const s = g.dist === 'lognormal' ? Math.log(g.gsd) : 0,
    lo = g.dist === 'lognormal' ? g.md * Math.exp(-4.5 * s) : g.lo,
    hi = g.dist === 'lognormal' ? g.md * Math.exp(3 * s * s + 4.5 * s) : g.hi,
    K = 401;
  if (!(hi > lo)) throw new Error('The largest size must exceed the smallest');
  X = Array.from({ length: K }, (_, i) => lo * (hi / lo) ** (i / (K - 1)));
  const y = X.map(f);
  return done(
    X,
    y.map((v, i) => (per === 'um' ? v * X[i] : v)),
    y,
  );
  function done(X: number[], w: number[], y: number[]): GrainTable {
    const mx = Math.max(...y.filter(isFinite));
    y.forEach((v, i) => {
      if (!isFinite(v)) throw new Error('f(x) has no value at x = ' + +X[i].toPrecision(3));
      if (v < -1e-9 * Math.abs(mx))
        throw new Error('f(x) is negative at x = ' + +X[i].toPrecision(3));
    });
    if (!(mx > 0)) throw new Error('f(x) is zero everywhere in this range');
    return {
      x: X,
      y: y.map((v) => Math.max(0, v)),
      d: X.map((v) => v * toDiameter),
      w: w.map((v) => Math.max(0, v)),
    };
  }
}
/* moments g, h, l of a tabulated phase function (ln Phi at angles pi (k/K)^2, mean 1) and the double Henyey-Greenstein function with the same moments */
export function moments(phase: TabulatedPhase): PhaseMoments {
  const L = phase.log,
    K = L.length - 1,
    N = 8 * K;
  let a = 0,
    g = 0,
    h = 0,
    l = 0;
  for (let i = 0; i < N; i++) {
    const q = (i + 0.5) / N,
      t = Math.PI * q * q,
      m = Math.cos(t),
      u = q * K,
      j = Math.min(K - 1, u | 0),
      w = Math.exp(L[j] + (u - j) * (L[j + 1] - L[j])) * Math.sin(t) * q;
    a += w;
    g += w * m;
    h += (w * (3 * m * m - 1)) / 2;
    l += (w * (5 * m ** 3 - 3 * m)) / 2;
  }
  g /= a;
  h /= a;
  l /= a;
  const D = h - g * g,
    q = (g * h - l) ** 2 - 4 * D * (g * l - h * h),
    g2 = (l - g * h - Math.sqrt(q)) / (2 * D),
    g1 = (g * g2 - h) / (g2 - g),
    al = (g - g2) / (g1 - g2);
  const ok =
    Math.abs(D) > 1e-9 && q >= 0 && Math.abs(g1) < 1 && Math.abs(g2) < 1 && al >= 0 && al <= 1;
  return { g, h, l, dhg: ok ? { type: 'dhg', g1, g2, a: al } : null };
}
