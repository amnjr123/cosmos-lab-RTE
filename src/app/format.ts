export const num = (v: unknown) => {
  const s = String(v)
    .trim()
    .replace(',', '.')
    .replace(/\s*[×x]\s*10\^?/, 'e');
  return s === '' ? NaN : Number(s);
};
export const sig = (v: number, n = 3) => {
  if (!isFinite(v)) return '–';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) {
    const [m, e] = v.toExponential(n - 1).split('e');
    return (
      m + ' × 10' + String(+e).replace(/./g, (c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]))
    );
  }
  return String(+v.toPrecision(n));
};
export const watts = (v: number) => {
  if (!isFinite(v)) return '–';
  if (v === 0) return '0 W';
  for (const [u, k] of [
    ['W', 1],
    ['mW', 1e-3],
    ['µW', 1e-6],
    ['nW', 1e-9],
    ['pW', 1e-12],
  ] as const)
    if (v >= k * 0.9995) return +(v / k).toPrecision(3) + ' ' + u;
  return sig(v) + ' W';
};
export const pct = (v: number) =>
  !isFinite(v)
    ? '–'
    : v < 0.0005
      ? '< 0.1%'
      : (100 * v).toPrecision(v < 0.1 ? 2 : 3).replace(/\.0$/, '') + '%';
export const rowsOf = (t: string) =>
  String(t)
    .split(/\r?\n/)
    .map((r) => {
      const p = r
        .trim()
        .split(/[;\t]|,\s+|\s+|,(?=[^,]*$)/)
        .filter((q) => q !== '');
      return p.slice(0, 2).map(num);
    })
    .filter((p) => p.length === 2 && p.every(isFinite));
export const rowsOK = (t: string) => {
  const r = rowsOf(t);
  return r.length > 1 && r.every((q, i) => q[0] > 0 && (!i || q[0] > r[i - 1][0]));
};
