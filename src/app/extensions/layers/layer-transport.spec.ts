import { describe, it, expect } from 'vitest';
import { MAX_COLLISIONS, sampleHgCosine, simulateLayers, type Layer } from './layer-transport';

const clear: Layer = { tau: 0, omega: 0, g: 0 };
const run = (layers: Layer[], histories = 20000) => simulateLayers({ layers, histories, seed: 42 });

describe('Layered slab transport', () => {
  it('passes every ray directly through transparent layers', () => {
    const r = run([clear, { ...clear, g: -0.999, omega: 1 }]);
    expect(r.transmitted.value).toBe(1);
    expect(r.direct).toBe(r.histories);
    expect(r.absorbedByLayer).toEqual([0, 0]);
    expect(r.reflected.value).toBe(0);
    expect(r.transmitted.high).toBe(1);
    expect(r.reflected.low).toBe(0);
  });
  it('matches Beer–Lambert for a stack of purely absorbing slabs', () => {
    const r = run([{ ...clear, tau: 0.4 }, clear, { ...clear, tau: 0.9 }]);
    expect(r.directExpected).toBeCloseTo(Math.exp(-1.3), 12);
    expect(Math.abs(r.transmitted.value - r.directExpected)).toBeLessThan(0.012);
    const [first, second, third] = r.absorbedByLayer.map((n) => n / r.histories);
    expect(Math.abs(first - (1 - Math.exp(-0.4)))).toBeLessThan(0.012);
    expect(second).toBe(0);
    expect(Math.abs(third - (Math.exp(-0.4) - Math.exp(-1.3)))).toBeLessThan(0.012);
    expect(r.multiple + r.reflected.count + r.unresolved).toBe(0);
  });
  it('recovers the integrated one-collision term inside the multiple-scattering result', () => {
    const tau = 1.1,
      omega = 0.9;
    const r = run([{ tau, omega, g: 0 }], 50000);
    // Integrate over collision depth analytically, then over outgoing cosine μ numerically.
    let integral = 0;
    for (let i = 0; i < 8192; i++) {
      const mu = (i + 0.5) / 8192;
      const extraPath = 1 / mu - 1;
      integral += -Math.expm1(-tau * extraPath) / extraPath;
    }
    const expected = ((integral / 8192) * omega * Math.exp(-tau)) / 2;
    const observed = (r.transmitted.count - r.direct - r.multiple) / r.histories;
    const standardError = Math.sqrt((expected * (1 - expected)) / r.histories);
    expect(Math.abs(observed - expected)).toBeLessThan(4 * standardError);
  });
  it('never absorbs energy in a conservative scattering slab', () => {
    const r = run([
      { tau: 2, omega: 1, g: 0.1 },
      { tau: 1, omega: 1, g: -0.4 },
    ]);
    expect(r.absorbed.value).toBe(0);
    expect(r.reflected.count + r.transmitted.count).toBe(r.histories);
    expect(r.reflected.count).toBeGreaterThan(0);
    expect(r.multiple).toBeGreaterThan(0);
  });
  it('preserves histories when splitting the same material into adjacent layers', () => {
    const slab = { tau: 1, omega: 0.85, g: 0.4 };
    const together = run([{ ...slab, tau: 2 }]);
    const split = run([slab, slab]);
    expect(together.transmitted).toEqual(split.transmitted);
    expect(together.absorbed).toEqual(split.absorbed);
    expect(together.reflected).toEqual(split.reflected);
    expect(together.multiple).toEqual(split.multiple);
    expect(together).toEqual(run([{ ...slab, tau: 2 }]));
  });
  it('counts unresolved histories explicitly for a thick conservative slab', () => {
    const r = run([{ tau: 1000, omega: 1, g: 0.95 }], 100);
    expect(MAX_COLLISIONS).toBeGreaterThan(0);
    expect(r.unresolved).toBeGreaterThan(0);
    expect(r.unresolved + r.reflected.count + r.transmitted.count).toBe(100);
    expect(r.transmitted.high).toBeGreaterThanOrEqual((r.unresolved + r.transmitted.count) / 100);
    expect(r.absorbed.count).toBe(0);
  });
  it.each([-0.999, -0.5, 0, 1e-10, 0.6, 0.999])(
    'samples an HG phase function with mean cosine %s',
    (g) => {
      let average = 0;
      for (let i = 0; i < 10000; i++) average += sampleHgCosine(g, (i + 0.5) / 10000);
      expect(average / 10000).toBeCloseTo(g, 5);
    },
  );
  it('rejects invalid layer or sampling parameters', () => {
    expect(() => run([])).toThrow(/layers/);
    expect(() => run([clear], 0)).toThrow(/photons/);
    expect(() => run([{ ...clear, omega: 1.2 }])).toThrow(/albedo/);
    expect(() => run([{ ...clear, g: -1 }])).toThrow(/asymmetry/);
    expect(() => run([{ ...clear, tau: NaN }])).toThrow(/depth/);
  });
});
