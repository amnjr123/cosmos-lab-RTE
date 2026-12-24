import { describe, expect, it } from 'vitest';
import { sig, watts } from '../format';
import { runSimulation } from '../physics';
import { defaults, presets } from '../setup/parameters';
import { prepare, normalize } from '../setup/setup';
import type { EducationContext } from './education-context';
import { calculationSteps } from './calculation/calculation-steps';
import { derivations, formula, phaseEquation, sizeEquation, stepRelation } from './model/equations';
import { drawPath, pathDetails } from './model/path-diagram';
import { phaseChart, sizeChart } from './model/distributions';

function example(index: number): EducationContext {
  const S = normalize({ ...defaults, ...presets[index][1] });
  const { setup: c, grains, message } = prepare(S);
  if (!c) throw new Error(message);
  const m = runSimulation({ id: index, c, job: 'point' });
  if ('error' in m || m.job !== 'point') throw new Error('Missing point result');
  return { S, c, m, grains, P: Number(S.power) * 1e-3, sig, watts };
}

describe('Worked examples', () => {
  it.each([0, 1, 2, 6, 7])(
    'keeps the Python explanation and fluxes in sync for preset %i',
    (index) => {
      const context = example(index);
      const { c, m, P } = context;
      const { direct, scattered, source } = calculationSteps(context);
      expect(source).toContain('P = ' + P);
      expect(source).toContain('beta = ' + Number(m.md.beta.toPrecision(10)));
      expect(direct.rows).toHaveLength(c.source.emission === 'collimated' ? 4 : 6);
      expect(scattered.rows).toHaveLength(7);
      expect(scattered.results[1][0]).toBe(watts((m.r.bl[0][0] + m.r.ss[0][0]) * P));
      expect(source).toContain('def single_scattering(n, beta):');
      expect(source.includes('LOG_PHI')).toBe(m.phase.type === 'table');
      expect(
        [
          source,
          phaseChart(context),
          sizeChart(context),
          phaseEquation(m.phase.type).equation,
          sizeEquation(context),
        ].join(''),
      ).not.toMatch(/NaN|undefined|Infinity/);
    },
  );
  it('keeps typed values out of the formula markup', () => {
    const context = example(1);
    context.S.A1 = '<i>123</i>';
    expect(sizeEquation(context)).toContain('&lt;i&gt;123&lt;/i&gt;');
  });
  it.each(['bl', 'ss'] as const)(
    'renders every stage of %s without invalid coordinates',
    (order) => {
      const lesson = derivations[order];
      lesson.steps.forEach((_, index) => {
        expect(formula(lesson, index + 1)).toContain('<math');
        expect(stepRelation(order, index)).not.toContain('undefined');
        for (const angle of [31, 42, 57]) {
          const svg = drawPath(order, index, angle);
          expect(svg).toContain('<path');
          expect(svg).not.toMatch(/NaN|undefined|Infinity/);
        }
      });
    },
  );
  it('moves the scattering event outside the emission cone', () => {
    const context = example(0);
    expect(pathDetails(context, 31).at(-1)?.[1]).toContain('inside');
    expect(pathDetails(context, 57).at(-1)?.[1]).toContain('outside');
  });
});
