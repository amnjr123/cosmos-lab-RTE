/* Size of the orders that are NOT calculated: F2+F3+... estimated as F1 (exp(k omega tau) - 1), k = 0.42, or 0.7 for wide emitters.
   k is the envelope of 180 Monte Carlo runs, then tested on 120 other setups. An indicator, not a result. */
export function missing(f0: number, f1: number, wt: number, wide: boolean) {
  if (!(f1 > 0)) return 0;
  const m = f1 * Math.expm1((wide ? 0.7 : 0.42) * wt);
  return m / (f0 + f1 + m);
}

/* Largest tau with (model/vacuum) = T on a decreasing table; null outside it */
export function invert(taus: number[], y: number[], T: number): number | null {
  if (!(T > 0) || T > y[0] * (1 + 1e-9)) return null;
  for (let i = 1; i < y.length; i++)
    if (y[i] <= T) {
      const a = Math.log(y[i - 1]),
        b = Math.log(y[i]);
      return taus[i - 1] + ((a - Math.log(T)) / (a - b)) * (taus[i] - taus[i - 1]);
    }
  return null;
}
export const decreasing = (y: number[]) => y.every((v, i) => !i || v < y[i - 1]);
