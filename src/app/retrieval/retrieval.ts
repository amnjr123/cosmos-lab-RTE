import { Core, type RetrievalResult } from '../physics';
import { num, pct, rowsOf, sig } from '../format';
import type { Parameters } from '../setup/parameters';
import type { ChartView } from '../visuals/visual-models';
import { wide } from '../results/prediction';

export function estimate(curve: RetrievalResult, s: Parameters) {
  const { taus, bl, tot, H, mec } = curve;
  const T = num(s.T),
    relativeT = num(s.uT) / 100,
    relativeLength = (num(s.uL) * 1e-3) / H;
  const decreasing = Core.decreasing(tot);
  function invert(values: number[]) {
    const t = Core.invert(taus, values, T);
    if (t === null) return null;
    const a = Core.invert(taus, values, Math.min(1, T * (1 + relativeT)));
    const b = Core.invert(taus, values, T * (1 - relativeT));
    const u =
      a === null || b === null ? null : Math.hypot((b - a) / (2 * H), (t / H) * relativeLength);
    const beta = t / H;
    return {
      t,
      beta,
      value: sig(beta, 4) + ' m⁻¹',
      detail:
        (u === null
          ? 'Uncertainty outside range'
          : '± ' + sig(u, 2) + ' (1 standard uncertainty)') +
        (mec ? ' · ' + sig((beta / mec) * 1e6) + ' mg/m³' : ''),
    };
  }
  const direct = invert(bl),
    corrected = decreasing ? invert(tot) : null;
  let note = '';
  if (!direct)
    note = 'The measurement falls outside the calculated range of optical depth 0 to 14.';
  else if (!decreasing)
    note = 'More than one extinction can produce this signal. The correction would be ambiguous.';
  else if (!corrected)
    note = 'The corrected value falls outside the calculated range of optical depth 0 to 14.';
  else {
    const i = taus.findIndex((t) => t >= corrected.t);
    const missing =
      i > 0 ? Core.missing(bl[i], curve.ss[i], corrected.t * curve.omega, wide(s)) : 0;
    note =
      missing < 0.05
        ? 'Higher orders are estimated below 5% of the signal. The correction depends on your albedo and phase function.'
        : (missing < 0.2
            ? 'Higher orders could account for ' + pct(missing) + ' of the signal. '
            : 'Higher orders may be substantial. ') +
          'Both estimates are lower bounds. Use a multiple-scattering model for a more accurate result.';
  }
  return {
    direct,
    corrected,
    note,
    bias:
      direct && corrected && corrected.beta > direct.beta
        ? '−' + pct(1 - direct.beta / corrected.beta)
        : null,
  };
}

export function seriesResults(curve: RetrievalResult, s: Parameters, text: string) {
  const rows = rowsOf(text);
  const clear = num(s.V0),
    dark = num(s.Vd);
  const direct: number[][] = [],
    corrected: number[][] = [];
  const unique = Core.decreasing(curve.tot);
  for (const [x, signal] of rows) {
    const T = (signal - dark) / (clear - dark);
    if (!(T > 0 && T <= 1)) continue;
    const a = Core.invert(curve.taus, curve.bl, T);
    if (a === null) continue;
    direct.push([x, a / curve.H]);
    const b = unique ? Core.invert(curve.taus, curve.tot, T) : null;
    if (b !== null) corrected.push([x, b / curve.H]);
  }
  const view: ChartView = {
    x: 'Time',
    y: 'Extinction coefficient (m⁻¹)',
    zero: true,
    lines: [{ n: 'Beer–Lambert', c: 'var(--bl)', p: direct }],
  };
  const complete = corrected.length === direct.length;
  if (complete)
    view.lines.push({ n: 'Corrected for light scattered once', c: 'var(--tot)', p: corrected });
  const skipped = rows.length - direct.length;
  let note = rows.length
    ? rows.length + ' points read.'
    : text.trim()
      ? 'No rows with two numbers were found.'
      : '';
  if (skipped) note += ' ' + skipped + ' skipped outside the signal or model range.';
  if (!complete)
    note += ' Some corrected values are unavailable. Only the direct estimate is plotted.';
  return { note, view: direct.length ? view : null };
}

// Deterministic noise makes the example reproducible when experimenting with the model.
export function example(curve: RetrievalResult, s: Parameters) {
  let seed = 11;
  const noise = () => {
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      seed = (seed * 16807) % 2147483647;
      sum += seed / 2147483647;
    }
    return sum - 6;
  };
  const { taus, tot } = curve;
  const dark = num(s.Vd),
    clear = num(s.V0);
  return Array.from({ length: 90 }, (_, i) => {
    const tau = i < 3 ? 0 : 0.25 + 1.6 * Math.exp(-(i - 3) / 22);
    const j = Math.max(
      1,
      taus.findIndex((t) => t >= tau),
    );
    const weight = (tau - taus[j - 1]) / (taus[j] - taus[j - 1]);
    const T = tot[j - 1] + weight * (tot[j] - tot[j - 1]);
    return (
      i * 10 + ', ' + (dark + (clear - dark) * Math.min(1, T * (1 + 0.004 * noise()))).toFixed(4)
    );
  }).join('\n');
}
