import type { EducationContext } from '../education-context';
import { dustDistribution } from './equations';

/** A log-scale plot of size vs. relative abundance. Manual phase setups use the paper's dust example. */
export function sizeChart({ grains, m, S }: EducationContext) {
  const example = Array.from({ length: 90 }, (_, j) => 0.6 * (40 / 0.6) ** (j / 89));
  const xs = grains?.x ?? example;
  const ys = grains?.y ?? example.map(dustDistribution);
  const max = grains ? Math.max(...ys) : 32;
  const sample = xs.map((size, index) => {
    const x = 8 + (204 * Math.log(size / xs[0])) / Math.log(xs[xs.length - 1] / xs[0]);
    const y = 108 - (92 * ys[index]) / max;
    return x.toFixed(1) + ' ' + y.toFixed(1);
  });
  return m.md.bulk && S.dist === 'mono' ? 'M110 108V16' : 'M' + sample.join('L');
}

export function phaseChart({ m }: EducationContext) {
  const logPhase = m.ph.map(([angle, weight]) => [(angle * Math.PI) / 180, Math.log10(weight)]);
  const weights = logPhase.map(([, weight]) => weight);
  const high = Math.max(...weights);
  const low = Math.min(...weights);
  const side = (sign: number) =>
    logPhase.map(([angle, weight]) => {
      const radius = high - low < 0.01 ? 50 : 6 + (116 * (weight - low)) / (high - low);
      const x = 84 + radius * Math.cos(angle);
      const y = 60 - sign * radius * Math.sin(angle) * 0.8;
      return x.toFixed(1) + ' ' + y.toFixed(1);
    });
  return 'M' + side(1).join('L') + 'L' + side(-1).reverse().join('L') + 'Z';
}

export function sizeCaption({ m, S }: EducationContext) {
  if (!m.md.bulk)
    return 'This example shows field dust by diameter in µm. Your setup uses a specified phase function.';
  const description =
    S.dist === 'mono'
      ? 'All particles have the same size.'
      : S.dist === 'formula'
        ? 'Your own formula.'
        : S.dist === 'table'
          ? 'Your table of values.'
          : 'The distribution you chose.';
  return (
    description + ' The variable x is the ' + (S.xis === 'r' ? 'radius' : 'diameter') + ' in µm.'
  );
}
