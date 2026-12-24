import { describe, expect, it } from 'vitest';
import baseline from './reference.json';
import { runSimulation } from '../src/app/physics';
import { defaults, presets } from '../src/app/setup/parameters';
import { prepare, normalize } from '../src/app/setup/setup';

// Captured from db4abb8 using the original form, SI conversion and unaltered worker.
// Fixed seed and sample counts let us detect changes well below sampling uncertainty.
describe('Pre-migration results', () => {
  it.each(baseline.map((ref, index) => ({ ref, index, name: ref.name })))(
    '$name',
    ({ ref, index }) => {
      const [name, changes] = presets[index];
      expect(name).toBe(ref.name);
      const { setup: c, message } = prepare(normalize({ ...defaults, ...changes }));
      if (!c) throw new Error(message);
      const result = runSimulation({ id: index, c, job: 'point' });
      if ('error' in result || result.job !== 'point') throw new Error(JSON.stringify(result));
      const { tau, md, r } = result;
      const actual = [tau, md.beta, md.g, md.omega, ...r.bl[0], ...r.ss[0], ...r.vac];
      const expected = [ref.tau, ref.beta, ref.g, ref.omega, ...ref.bl, ...ref.ss, ...ref.vac];
      actual.forEach((v, i) =>
        expect(Math.abs(v - expected[i])).toBeLessThan(1e-14 + 1e-9 * Math.abs(expected[i])),
      );
    },
  );
  it('reproduces the retrieval curve and sweep', () => {
    const c = prepare(defaults).setup!;
    const curve = runSimulation({ id: 1, c, job: 'retrieve' });
    const sweep = runSimulation({ id: 2, c, job: 'sweep', key: 'tau', xs: [0, 1, 2] });
    if ('error' in curve || curve.job !== 'retrieve' || 'error' in sweep || sweep.job !== 'sweep')
      throw new Error('Worker failed');
    baseline[0].retrieval!.forEach((value, i) => expect(curve.tot[i * 10]).toBeCloseTo(value, 11));
    baseline[0].sweep!.forEach((value, i) => expect(sweep.rows[i].ss[0]).toBeCloseTo(value, 11));
  });
});
