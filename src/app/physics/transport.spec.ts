import { describe, expect, it } from 'vitest';
import { Core, runSimulation } from './index';
import type { Geometry, Medium, TransportSetup } from './types';

const disk = { shape: 'disk', r: 0.1, rin: 0, w: 0, h: 0 } as const;
const geometry: Geometry = {
  source: { ...disk, emission: 'collimated', theta0: Math.PI / 10 },
  det: { ...disk, x: 0, y: 0, fov: Math.PI / 6 },
  L: 1,
  z1: 0,
  z2: 1,
};
const beam: TransportSetup = { ...geometry, omega: 0.7, phase: { type: 'iso' } };
const medium: Medium = {
  mode: 'tau',
  tau: 1,
  omega: 0.7,
  kappa: 0,
  sigma: 0,
  mass: 0,
  mec: 0,
  phase: { type: 'iso' },
};
const setup = { ...geometry, lambda: 520e-9, medium };

describe('Transport checks independent of the original implementation', () => {
  it('recovers exp(−τ) for a matched collimated beam with absorption only', () => {
    const result = Core.transfer({ ...beam, omega: 0 }, [0, 0.25, 1, 3], { n: 256 });
    expect(result.vac[0]).toBe(1);
    result.taus.forEach((tau, i) => {
      expect(result.bl[i][0]).toBeCloseTo(Math.exp(-tau), 12);
      expect(result.ss[i]).toEqual([0, 0]);
    });
  });
  it('matches the exact vacuum view factor of identical coaxial Lambertian disks', () => {
    const c = {
      ...beam,
      source: { ...beam.source, emission: 'lambert' as const },
      det: { ...beam.det, fov: Math.PI / 2 },
    };
    const s = 2 + (c.L / c.source.r) ** 2;
    const exact = 2 / (s + Math.sqrt(s * s - 4));
    const r = Core.transfer(c, [0], { n: 4096 });
    expect(Math.abs(r.vac[0] / exact - 1)).toBeLessThan(0.001);
    expect(r.vac).toEqual(r.bl[0]);
    expect(r.ss[0]).toEqual([0, 0]);
  });
  it('matches plane-parallel single scattering within 0.3% over optical depth 0.5 to 4', () => {
    // Every point visible to the detector lies within this collimated disk.
    // Integrate analytically over scattering depth and use midpoint quadrature
    // over μ = cos(arrival angle). This bypasses the path sampler entirely.
    const c = { ...beam, source: { ...beam.source, r: 1 } };
    const r = Core.transfer(c, [0.5, 1, 2, 4], { n: 4096 });
    const minCos = Math.cos(c.det.fov);
    const step = (1 - minCos) / 4096;
    r.taus.forEach((tau, i) => {
      let integral = 0;
      for (let j = 0; j < 4096; j++) {
        const mu = minCos + step * (j + 0.5);
        const extraPath = 1 / mu - 1;
        integral += -Math.expm1(-tau * extraPath) / extraPath;
      }
      const reference =
        (integral * step * (c.det.r / c.source.r) ** 2 * c.omega * Math.exp(-tau)) / 2;
      expect(Math.abs(r.ss[i][0] / reference - 1)).toBeLessThan(0.003);
    });
  });
  it('conserves the integrated signal across angular and depth bins', () => {
    const r = Core.transfer(beam, [0.1, 0.5, 1], { n: 1024, bins: 10, k0: 1, paths: 24 });
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    expect(sum(r.ang)).toBeCloseTo(r.ss[1][0], 12);
    expect(sum(r.depth)).toBeCloseTo(r.ss[1][0], 12);
    expect(sum(r.angDirect)).toBeCloseTo(r.bl[1][0], 12);
    expect(r.paths).toHaveLength(24);
    for (const [, , , , z, dx, dy, w] of r.paths) {
      expect(z).toBeGreaterThanOrEqual(beam.z1);
      expect(z).toBeLessThanOrEqual(beam.z2);
      expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(beam.det.r);
      expect(w).toBeGreaterThan(0);
    }
  });
  it('recovers the original offset-detector regression for a ring source and a partial slab', () => {
    // Generated with core.js at db4abb8. Cover geometry and seed absent from the eight presets.
    const c: TransportSetup = {
      ...beam,
      source: { ...beam.source, emission: 'cone', shape: 'ring', rin: 0.03 },
      det: { ...beam.det, shape: 'rect', w: 0.3, h: 0.25, x: 0.04 },
      z1: 0.2,
      z2: 0.5,
      phase: { type: 'rayleigh' },
    };
    const r = Core.transfer(c, [0, 0.25, 1.8], { n: 1024, reps: 5, bins: 3, k0: 1, seed: 42 });
    expect(r.vac[0]).toBeCloseTo(0.23649146982590014, 12);
    expect(r.bl[1][0]).toBeCloseTo(0.18374143481649372, 12);
    expect(r.ss[2][0]).toBeCloseTo(0.003781736892068392, 12);
    expect(r.ss[2][1]).toBeCloseTo(0.000021900746654301562, 12);
    expect(r.depth[2]).toBeCloseTo(0.0011007661608560622, 12);
    expect(r.ang[0]).toBeCloseTo(0.0009914921308275617, 12);
  });
});

describe('Worker protocol', () => {
  it('keeps β fixed in a distance sweep and leaves the submitted setup unchanged', () => {
    const original = structuredClone(setup);
    const out = runSimulation({ id: 42.25, job: 'sweep', key: 'L', xs: [0.5, 1, 2], c: setup });
    expect(out).toMatchObject({
      id: 42.25,
      key: 'L',
      rows: [
        { beta: 1, tau: 0.5 },
        { beta: 1, tau: 1 },
        { beta: 1, tau: 2 },
      ],
    });
    expect(setup).toEqual(original);
  });
  it('tags a failed job so a stale response cannot overwrite a newer calculation', () => {
    const c = { ...setup, source: { ...setup.source, shape: 'point' as const } };
    const result = runSimulation({ id: 73, job: 'point', c });
    expect(result).toEqual({
      id: 73,
      job: 'point',
      error: expect.stringMatching(/cannot be collimated/),
    });
  });
  it('returns an isotropic forward fraction consistent with the accepted solid angle', () => {
    const out = runSimulation({ id: 7, job: 'point', c: setup });
    if ('error' in out || out.job !== 'point') throw new Error('Expected a point result');
    expect(out.c5).toBeCloseTo((1 - Math.cos(Math.PI / 36)) / 2, 12);
    expect(out.pick).toHaveLength(24);
    expect(out.ph[0]).toEqual([0, 1]);
    expect(out.ph.at(-1)).toEqual([180, 1]);
  });
});

describe('Retrieval and higher-order indicator', () => {
  it('inverts exponential transmission by interpolating log intensity', () => {
    const tau = [0, 0.6, 1, 3];
    const y = tau.map((t) => Math.exp(-t));
    expect(Core.decreasing(y)).toBe(true);
    for (const t of [0, 0.45, 1, 2.1, 3])
      expect(Core.invert(tau, y, Math.exp(-t))).toBeCloseTo(t, 12);
    for (const signal of [-1, 0, 0.001, 1.1]) expect(Core.invert(tau, y, signal)).toBeNull();
    expect(Core.decreasing([1, 0.6, 0.7])).toBe(false);
    expect(Core.decreasing([1, 1])).toBe(false);
  });
  it('increases the indicator for a wider beam at fixed flux, albedo and depth', () => {
    expect(Core.missing(1, 0, 10, true)).toBe(0);
    const narrow = Core.missing(0.4, 0.1, 0.8, false);
    const wide = Core.missing(0.4, 0.1, 0.8, true);
    expect(narrow).toBeGreaterThan(0);
    expect(wide).toBeGreaterThan(narrow);
    expect(wide).toBeLessThan(1);
  });
});
