import { describe, expect, it } from 'vitest';
import { Core, Grains } from './index';
import type { Medium, Phase } from './types';
import { resolveMedium } from './medium';

const phases: Phase[] = [
  { type: 'iso' },
  { type: 'rayleigh' },
  { type: 'hg', g: 0.6 },
  { type: 'dhg', g1: 0.8, g2: -0.5, a: 0.7 },
];

describe('Angular scattering laws', () => {
  it.each(phases)('normalizes $type over the sphere and recovers its mean cosine', (phase) => {
    const f = Core.phaseFn(phase);
    const count = 16384;
    let total = 0,
      cosine = 0;
    for (let i = 0; i < count; i++) {
      const mu = ((i + 0.5) * 2) / count - 1;
      total += f(mu);
      cosine += mu * f(mu);
    }
    expect(total / count).toBeCloseTo(1, 5);
    expect(cosine / count).toBeCloseTo(Core.phaseG(phase), 5);
  });
  it('samples a constant probability per steradian for isotropic scattering', () => {
    const sampler = Core.sampler(() => 1);
    for (const fraction of [0, 0.001, 0.3, 0.5, 0.9, 1]) {
      expect(sampler.omega(fraction)).toBeCloseTo(2 * fraction, 12);
      expect(sampler.pdf(1 - 2 * fraction)).toBeCloseTo(1 / (4 * Math.PI), 10);
    }
  });
  it('reconstructs both lobes from the first three angular moments', () => {
    const f = Core.phaseFn(phases[3]);
    const log = Float64Array.from({ length: 2001 }, (_, i) =>
      Math.log(f(Math.cos(Math.PI * (i / 2000) ** 2))),
    );
    const result = Grains.moments({ type: 'table', g: 0.41, log });
    expect(result.g).toBeCloseTo(0.41, 5);
    expect(result.dhg?.a).toBeCloseTo(0.7, 5);
    expect(result.dhg?.g1).toBeCloseTo(0.8, 5);
    expect(result.dhg?.g2).toBeCloseTo(-0.5, 5);
  });
});

describe('Mie efficiencies and particle averages', () => {
  it('matches the nonabsorbing small-sphere Rayleigh limit', () => {
    const x = 0.01,
      n = 1.5;
    const { qsca, qext, g } = Core.mie(x, n, 0);
    const rayleigh = (8 / 3) * x ** 4 * ((n ** 2 - 1) / (n ** 2 + 2)) ** 2;
    expect(qsca / rayleigh).toBeCloseTo(1, 4);
    expect(qsca / qext).toBeCloseTo(1, 12);
    expect(Math.abs(g)).toBeLessThan(1e-4);
  });
  it('reproduces the absorbing sphere at size parameter 12 from db4abb8', () => {
    const r = Core.mie(12, 1.5, 0.1, [-1, 0, 1]);
    expect(r.qext).toBeCloseTo(2.3952470186012156, 11);
    expect(r.qsca).toBeCloseTo(1.2068843600133599, 11);
    expect(r.g).toBeCloseTo(0.9334954579028, 11);
    expect(r.S[2]).toBeCloseTo(7507.151596894728, 7);
    expect(r.qext).toBeGreaterThan(r.qsca);
  });
  it('converts an efficiency to a cross section for a single diameter', () => {
    const r = 4e-7;
    const particle = {
      lambda: 520e-9,
      nHost: 1.33,
      n: 1.59,
      k: 0,
      sizes: { type: 'mono' as const, d: 2 * r },
    };
    const bulk = Core.bulk(particle);
    const sphere = Core.mie(
      (2 * Math.PI * r) / (particle.lambda / particle.nHost),
      particle.n / particle.nHost,
      0,
    );
    expect(bulk.cext / (Math.PI * r * r)).toBeCloseTo(sphere.qext, 12);
    expect(bulk.reff / r).toBeCloseTo(1, 12);
    expect(bulk.omega).toBe(1);
    expect(Grains.moments(bulk.phase).g).toBeCloseTo(bulk.g, 4);
  });
  it('reports the same extinction for equivalent number, volume and mass concentrations', () => {
    const count = 1e10,
      rho = 2500,
      r = 1e-6;
    const volumeFraction = ((count * 4) / 3) * Math.PI * r ** 3;
    const concentrations = [
      { type: 'number', v: count },
      { type: 'mass', v: volumeFraction * rho },
      { type: 'volume', v: volumeFraction },
    ] as const;
    const results = concentrations.map((conc) => {
      const medium: Medium = {
        mode: 'particles',
        tau: 1,
        kappa: 0,
        sigma: 0,
        omega: 0,
        mass: 0,
        mec: 0,
        phase: { type: 'mie' },
        sized: true,
        rho,
        conc,
        want: 'mie',
        nHost: 1,
        n: 1.5,
        k: 0.01,
        sizes: { type: 'mono', d: 2 * r },
      };
      return resolveMedium(medium, 520e-9, 1);
    });
    for (const result of results) {
      expect(result.beta).toBeGreaterThan(0);
      expect(result.beta / results[0].beta).toBeCloseTo(1, 12);
      expect(result.fv).toBeCloseTo(volumeFraction, 15);
    }
  });
  it('handles vanishing coefficients and an absorption-only slab', () => {
    const m: Medium = {
      mode: 'coef',
      tau: 1,
      kappa: 0,
      sigma: 0,
      omega: 0.9,
      mass: 0,
      mec: 0,
      phase: { type: 'iso' },
    };
    expect(resolveMedium(m, 500e-9, 1)).toMatchObject({ beta: 0, omega: 0 });
    expect(resolveMedium({ ...m, kappa: 4 }, 500e-9, 1)).toMatchObject({ beta: 4, omega: 0 });
    expect(resolveMedium({ ...m, kappa: 1, sigma: 3 }, 500e-9, 1)).toMatchObject({
      beta: 4,
      omega: 0.75,
    });
  });
});

describe('Grain distributions and formula editor', () => {
  it('supports decimal commas, implicit multiplication and standard mathematical precedence', () => {
    const params = Grains.coefficients('a=1,5, b = 2e-2');
    const f = Grains.compile('f(x) = a x + b*np.exp(-x**2)', params);
    expect(f(2)).toBeCloseTo(3 + 0.02 * Math.exp(-4), 12);
    expect(Grains.compile('2^3^2')(0.1)).toBe(512);
    expect(Grains.compile('sin(pi/2)+2(x+1)')(2)).toBeCloseTo(7, 12);
  });
  it('rejects invalid formulas and unknown coefficients', () => {
    expect(() => Grains.compile('sin(x')).toThrow(/bracket/);
    expect(() => Grains.compile('x +')).toThrow(/complete/);
    expect(() => Grains.compile('a*x')).toThrow(/Give a value/);
    expect(() => Grains.coefficients('x=2')).toThrow(/reserved/);
  });
  it('converts counts per micrometre of radius to counts per log diameter', () => {
    const table = Grains.table({
      dist: 'table',
      x: 'r',
      per: 'um',
      rows: [
        [0.5, 6],
        [1, 4],
        [2, 1],
      ],
    });
    expect(table.d).toEqual([1, 2, 4]);
    expect(table.w).toEqual([3, 4, 2]);
  });
  it('rejects missing, unordered, negative and nonfinite distributions', () => {
    const inputs = { dist: 'formula', coef: '', x: 'd', per: 'um', lo: 1, hi: 2 } as const;
    expect(() => Grains.table({ ...inputs, expr: '0' })).toThrow(/zero/);
    expect(() => Grains.table({ ...inputs, expr: '-x' })).toThrow(/negative/);
    expect(() => Grains.table({ ...inputs, expr: '1/(x-1)' })).toThrow(/no value/);
    expect(() =>
      Grains.table({
        dist: 'table',
        x: 'r',
        per: 'um',
        rows: [
          [2, 1],
          [2, 5],
        ],
      }),
    ).toThrow(/increasing/);
  });
});
