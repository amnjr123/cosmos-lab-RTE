import { beforeAll, describe, expect, it } from 'vitest';
import { Core, runSimulation, type SweepRow } from '../physics';
import { defaults } from '../setup/parameters';
import { toSI } from '../setup/setup';
import { cartesianGeometry, polarGeometry, ticks } from './chart-geometry';
import { along, createTracer } from './photon-paths';
import { availableAxes, buildView, normalizePlot, sweepValues } from './plot-data';
import { radians, type ChartView, type VisualContext } from './visual-models';

const config = { x: 'tau', y: 'power', v: 'sweep', log: false, tab: false };
const c = toSI(defaults);
let context: VisualContext;
beforeAll(() => {
  const m = runSimulation({ id: 1, c, job: 'point' });
  if ('error' in m || m.job !== 'point') throw new Error('Missing reference point');
  context = { m, c, P: defaults.power * 1e-3 };
});

describe('Chart data conversions', () => {
  const rows: SweepRow[] = [
    {
      x: 0.2,
      bl: [0.5, 0.01],
      ss: [0.09, 0.02],
      vac: 0.8,
      tau: 0.2,
      beta: 0.2,
      omega: 0.93,
      g: 0.85,
    },
  ];
  it('scales power, uncertainty and measured field of view to displayed units', () => {
    const chart = buildView({ ...config, x: 'fov' }, context, rows)!;
    expect(chart.mark).toBeCloseTo(defaults.fov);
    expect(chart.lines[0].p[0][0]).toBeCloseTo(0.2 / radians, 12);
    expect(chart.lines[0].p[0].slice(1)).toEqual([0.0005, 1.96 * 0.01 * 1e-3]);
    expect(chart.lines[2].p[0][1]).toBeCloseTo(0.00059, 10);
  });
  it('does not silently invent transmittance in a completely misaligned experiment', () => {
    const view = buildView({ ...config, y: 'trans' }, context, [{ ...rows[0], vac: 0 }])!;
    expect(view.lines.every((line) => Number.isNaN(line.p[0][1]))).toBe(true);
    expect(cartesianGeometry(view, 520)).toBeNull();
  });
  it('conserves the integral of each displayed histogram', () => {
    const { m, P } = context;
    const depth = buildView({ ...config, v: 'depth' }, context)!;
    const angle = buildView({ ...config, v: 'angle' }, context)!;
    const integral = (view: ChartView, i: number) => {
      const points = view.lines[i].p,
        step = points[1][0] - points[0][0];
      return step * points.reduce((sum, [, power]) => sum + power, 0);
    };
    expect(integral(depth, 0)).toBeCloseTo(P * m.r.ss[0][0], 12);
    expect(integral(angle, 0)).toBeCloseTo(P * m.r.bl[0][0], 12);
    expect(integral(angle, 1)).toBeCloseTo(P * m.r.ss[0][0], 12);
  });
  it('offers only meaningful sweep parameters and quantities for the current model', () => {
    expect(availableAxes(c)).not.toContain('lambda');
    expect(normalizePlot({ ...config, x: 'lambda', y: 'beta' }, context)).toEqual(config);
    expect(sweepValues('tau', context)).toHaveLength(49);
    const x = sweepValues('fov', context);
    expect(x[0]).toBeCloseTo(0.1 * radians);
    expect(x.at(-1)).toBeCloseTo(Math.PI / 2);
  });
});

describe('Numerically safe chart geometry', () => {
  it('steps through powers of ten and rejects invalid logarithmic bounds', () => {
    expect(ticks(0.01, 100, 6, true)).toEqual([0.01, 0.1, 1, 10, 100]);
    expect(ticks(0, 100, 6, true)).toEqual([]);
  });
  it('keeps held polar curves on the same scale', () => {
    const view = buildView({ ...config, v: 'polar' }, context)!;
    const geometry = polarGeometry({ ...view, held: view.lines }, 420)!;
    expect(geometry.d).toBe(geometry.held[0]);
    expect(geometry.d).not.toMatch(/NaN|Infinity/);
  });
  it('makes a gap at zero on log axes and chooses the nearest point', () => {
    const chart = cartesianGeometry(
      {
        x: 'x',
        y: 'y',
        logy: true,
        lines: [
          {
            n: 'test',
            c: 'green',
            p: [
              [0, 1],
              [1, 0],
              [2, 2],
            ],
          },
        ],
      },
      500,
    )!;
    expect(chart.curves[0].d.match(/M/g)).toHaveLength(2);
    expect(chart.hover(470)?.values[0].value).toBe('2');
  });
});

describe('3D ray paths', () => {
  const state = {
    c: { ...c, omega: 0.93 },
    tau: 0,
    k: 10,
    vac: 1,
    pick: [],
    sampler: Core.sampler(() => 1),
  };
  it('shows direct light for the fully aligned transparent preset', () => {
    const tracer = createTracer(state, -6, 12, 0);
    const path = tracer.fresh(55);
    expect(path.fate).toBe('direct');
    expect(path.q[0][0]).toBe(-6);
    expect(path.q[1][0]).toBeCloseTo(6, 12);
  });
  it('places a sampled deflection at the physical slab depth with magnified widths', () => {
    const tracer = createTracer(
      { ...state, tau: 1, pick: [[0, 0, 0.01, -0.01, 0.25, 0, 0]] },
      -6,
      12,
      0,
    );
    const path = tracer.fresh(0);
    expect(path.fate).toBe('detected');
    expect(along(path, path.L[1])).toEqual([-3, -0.1, -0.1]);
    expect(along(path, 30)[0]).toBeCloseTo(6);
  });
});
