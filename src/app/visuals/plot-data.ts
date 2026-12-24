import type { SweepKey, SweepRow, Setup } from '../physics';
import {
  type ChartLine,
  type ChartView,
  type VisualContext,
  type PlotSettings,
  radians,
  significant,
} from './visual-models';

// Sweeps are computed in SI units. Each multiplier converts the horizontal axis to the UI unit.
export const horizontalAxes: Record<SweepKey, [string, number]> = {
  tau: ['Optical depth τ', 1],
  L: ['Source to detector (m)', 1],
  fov: ['Field of view, half-angle (°)', 1 / radians],
  theta0: ['Divergence, half-angle (°)', 1 / radians],
  detSize: ['Detector radius or width (mm)', 1e3],
  srcSize: ['Source radius or width (mm)', 1e3],
  offset: ['Horizontal detector shift (mm)', 1e3],
  g: ['Asymmetry g', 1],
  lambda: ['Wavelength (nm)', 1e9],
  diameter: ['Particle diameter (µm)', 1e6],
};
export const quantities: Record<string, string> = {
  power: 'Detected power',
  trans: 'Transmittance',
  short: 'Beer–Lambert shortfall',
  beta: 'Extinction coefficient',
  omega: 'Albedo ω',
  g: 'Asymmetry g',
};
export const kinds: Record<string, string> = {
  sweep: 'Vary one parameter',
  phase: 'Phase function',
  polar: 'Phase function, polar',
  angle: 'Arrival angle at the detector',
  depth: 'Where scattered light comes from',
  sizes: 'Particle sizes',
};

export function availableAxes({ source, medium }: Setup) {
  return (Object.keys(horizontalAxes) as SweepKey[]).filter((key) => {
    switch (key) {
      case 'theta0':
        return source.emission === 'cone';
      case 'srcSize':
        return source.shape !== 'point';
      case 'g':
        return !medium.sized && medium.phase.type === 'hg';
      case 'lambda':
        return medium.mode === 'particles';
      case 'diameter':
        return medium.mode === 'particles' && medium.sizes.type !== 'table';
      default:
        return true;
    }
  });
}
export function availableQuantities(x: string) {
  return Object.keys(quantities).filter(
    (key) => ['lambda', 'diameter'].includes(x) || !['beta', 'omega', 'g'].includes(key),
  );
}

export function availableKinds(context: VisualContext) {
  return Object.keys(kinds).filter((key) => key !== 'sizes' || !!context.grains);
}

export function normalizePlot(plot: PlotSettings, context: VisualContext): PlotSettings {
  const x = availableAxes(context.c).find((key) => key === plot.x) ?? 'tau';
  const y = availableQuantities(x).includes(plot.y) ? plot.y : 'power';
  const v = availableKinds(context).includes(plot.v) ? plot.v : 'phase';
  return { ...plot, x, y, v };
}

function linear(min: number, max: number, count = 25) {
  return Array.from({ length: count }, (_, i) => min + ((max - min) * i) / (count - 1));
}
function geometric(min: number, max: number, count = 25) {
  return Array.from({ length: count }, (_, i) => min * (max / min) ** (i / (count - 1)));
}
function width(shape: Setup['source'] | Setup['det']) {
  return shape.shape === 'rect' ? shape.w : shape.r;
}

export function sweepValues(key: SweepKey, { c, m }: VisualContext): number[] {
  const source = width(c.source),
    detector = width(c.det);
  switch (key) {
    case 'tau':
      return linear(0, Math.min(30, Math.max(3, Math.ceil(2 * m.tau))), 49);
    case 'L':
      return geometric(Math.max(c.L / 5, c.z1 === 0 && c.z2 === c.L ? 0 : c.z2), c.L * 5);
    case 'fov':
      return geometric(0.1 * radians, 90 * radians, 31);
    case 'theta0':
      return geometric(0.02 * radians, 80 * radians, 31);
    case 'detSize':
      return geometric(detector / 10, detector * 10);
    case 'srcSize':
      return geometric(source / 10, source * 10);
    case 'offset':
      return linear(0, Math.max(4 * detector, 4 * source, 3 * Math.abs(c.det.x)), 31);
    case 'g':
      return linear(-0.9, 0.96, 32);
    case 'lambda':
      return linear(350e-9, 1650e-9, 27);
    case 'diameter': {
      if (!c.medium.sized || c.medium.sizes.type === 'table') return [];
      const diameter = c.medium.sizes.d;
      return geometric(
        Math.max(5e-8, diameter / 12),
        Math.min(4e-5, Math.max(diameter * 10, 1e-7)),
        27,
      );
    }
  }
}

function marker(key: SweepKey, { c, m }: VisualContext) {
  const size = c.medium.sized ? c.medium.sizes : null;
  const values = {
    tau: m.tau,
    L: c.L,
    fov: c.det.fov,
    theta0: c.source.theta0,
    detSize: width(c.det),
    srcSize: width(c.source),
    offset: c.det.x,
    g: m.md.g,
    lambda: c.lambda,
    diameter: size && size.type !== 'table' ? size.d : NaN,
  };
  return values[key] * horizontalAxes[key][1];
}

const direct = { n: 'Beer–Lambert', c: 'var(--bl)' };
const scattered = { n: 'Scattered once', c: 'var(--sca)' };
const total = { n: 'Sum of both', c: 'var(--tot)' };

function sweepChart(settings: PlotSettings, context: VisualContext, rows: SweepRow[]): ChartView {
  const key = settings.x as SweepKey,
    [axis, scale] = horizontalAxes[key];
  const W = context.P;
  const line = (
    style: Pick<ChartLine, 'n' | 'c'>,
    value: (row: SweepRow) => number,
    error?: (row: SweepRow) => number,
  ): ChartLine => ({
    ...style,
    p: rows.map((row) => [row.x * scale, value(row), error?.(row) ?? 0]),
  });
  const fixed =
    key === 'tau'
      ? 'Geometry, albedo and phase function stay fixed.'
      : key === 'lambda' || key === 'diameter'
        ? 'Concentration and refractive index stay fixed.' +
          (key === 'lambda' ? ' Real materials can change index with wavelength.' : '')
        : 'The extinction coefficient stays fixed.';
  const base = {
    x: axis,
    mark: marker(key, context),
    logx: ['L', 'fov', 'theta0', 'detSize', 'srcSize', 'diameter'].includes(key),
    cap: fixed,
  };
  switch (settings.y) {
    case 'power':
      return {
        ...base,
        y: 'Detected power (W)',
        logy: settings.log,
        lines: [
          line(
            direct,
            (row) => row.bl[0] * W,
            (row) => 1.96 * row.bl[1] * W,
          ),
          line(
            scattered,
            (row) => row.ss[0] * W,
            (row) => 1.96 * row.ss[1] * W,
          ),
          line(total, (row) => (row.bl[0] + row.ss[0]) * W),
        ],
        cap: fixed + ' Shading shows approximate 95% numerical confidence intervals.',
      };
    case 'trans':
      return {
        ...base,
        y: 'Transmittance',
        logy: settings.log,
        lines: [
          line(direct, (row) => (row.vac > 0 ? row.bl[0] / row.vac : NaN)),
          line(scattered, (row) => (row.vac > 0 ? row.ss[0] / row.vac : NaN)),
          line(total, (row) => (row.vac > 0 ? (row.bl[0] + row.ss[0]) / row.vac : NaN)),
        ],
        cap: fixed + ' A value of 1 means the same signal as in clear air.',
      };
    case 'short':
      return {
        ...base,
        y: 'Share of signal missed by Beer–Lambert (%)',
        zero: true,
        lines: [
          line(
            { ...total, n: 'At least' },
            (row) => (100 * row.ss[0]) / (row.bl[0] + row.ss[0]) || 0,
            (row) => (196 * row.ss[1] * row.bl[0]) / (row.bl[0] + row.ss[0]) ** 2 || 0,
          ),
        ],
        cap:
          fixed +
          ' This is a lower bound because the calculation omits light scattered two or more times.',
      };
    default: {
      const quantity = settings.y as 'beta' | 'omega' | 'g';
      return {
        ...base,
        y:
          quantity === 'beta'
            ? 'Extinction coefficient (m⁻¹)'
            : quantity === 'omega'
              ? 'Single-scattering albedo ω'
              : 'Asymmetry g',
        logy: quantity === 'beta' && settings.log,
        zero: quantity === 'omega',
        lines: [line({ ...direct, n: quantities[quantity] }, (row) => row[quantity])],
      };
    }
  }
}

export function buildView(
  settings: PlotSettings,
  context: VisualContext,
  rows?: SweepRow[],
): ChartView | null {
  const { m, c, P, grains } = context;
  const logy = settings.log;
  switch (settings.v) {
    case 'sweep':
      return rows ? sweepChart(settings, context, rows) : null;
    case 'phase':
    case 'polar': {
      const polar = settings.v === 'polar';
      const fraction = m.c5 < 0.0005 ? '< 0.1%' : significant(100 * m.c5) + '%';
      return {
        polar,
        x: 'Scattering angle (°)',
        y: 'Phase function Φ',
        logy,
        lines: [
          {
            n: m.phase.type === 'table' ? 'Mie, averaged over sizes' : 'Phase function',
            c: 'var(--gen)',
            p: m.ph,
          },
        ],
        cap:
          '0° means forward and 180° means backward. The mean over the sphere is 1. ' +
          fraction +
          ' of the scattered energy lies within 5°.' +
          (polar
            ? ' Light enters from the left. Each ring increases the value by a factor of ten.'
            : ''),
      };
    }
    case 'angle': {
      const step = c.det.fov / radians / m.r.ang.length;
      const bins = (values: number[]) => values.map((v, i) => [(i + 0.5) * step, (v * P) / step]);
      return {
        x: 'Angle from the axis (°)',
        y: 'Detected power per degree (W/°)',
        logy,
        lines: [
          { ...direct, p: bins(m.r.angDirect) },
          { ...scattered, p: bins(m.r.ang) },
        ],
        cap: 'A smaller field of view excludes rays to the right of the new angular limit.',
      };
    }
    case 'depth': {
      const step = (c.z2 - c.z1) / m.r.depth.length;
      return {
        x: 'Distance from the source (m)',
        y: 'Contribution per metre (W/m)',
        logy,
        lines: [
          { ...scattered, p: m.r.depth.map((v, i) => [c.z1 + (i + 0.5) * step, (v * P) / step]) },
        ],
        cap: 'Peaks show where scattering contributes most strongly to the signal. The area under the curve on linear axes gives the scattered power.',
      };
    }
    case 'sizes': {
      if (!grains) return null;
      const normalized = (exponent: number) => {
        const weights = grains.d.map((diameter, i) => grains.w[i] * diameter ** exponent);
        const peak = Math.max(...weights);
        return grains.d.map((diameter, i) => [diameter, weights[i] / peak]);
      };
      return {
        x: 'Diameter (µm)',
        y: 'Relative to each peak',
        logx: true,
        zero: true,
        lines: [
          { n: 'Number', c: 'var(--gen)', p: normalized(0) },
          { n: 'Surface', c: '#c58af9', p: normalized(2) },
          { n: 'Volume', c: 'var(--tot)', p: normalized(3) },
        ],
        cap: 'Each curve is scaled to its own peak per unit of ln D. Large particles can carry most of the mass even when small particles are more numerous.',
      };
    }
    default:
      return null;
  }
}
