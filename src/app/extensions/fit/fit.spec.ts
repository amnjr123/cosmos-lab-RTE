import { describe, expect, it } from 'vitest';
import { fitExtinction, demoData, fitCSV, parseMeasurements } from './fit';
import { cartesianGeometry } from '../../visuals/chart-geometry';

describe('Beer–Lambert measurement fitting', () => {
  it('recovers the exact coefficient from normalized measurements at several lengths', () => {
    const text = [0, 0.5, 1.3, 1.9, 3]
      .map((length) => length + ',' + Math.exp(-1.35 * length))
      .join('\n');
    const fit = fitExtinction(text);
    expect(fit.beta).toBeCloseTo(1.35, 12);
    expect(fit.rmse).toBeLessThan(1e-14);
    expect(fit.standardError).toBeLessThan(1e-14);
  });
  it('estimates log-space slope uncertainty and reports residuals in original units', () => {
    const fit = fitExtinction('1,' + Math.exp(-1) + '\n2,' + Math.exp(-3));
    expect(fit.beta).toBeCloseTo(1.4);
    expect(fit.standardError).toBeCloseTo(0.2);
    expect(fit.rows[0].residual).toBeCloseTo(Math.exp(-1) - Math.exp(-1.4));
    expect(fit.residuals.lines[1].p[0][1]).toBeCloseTo(100 * fit.rows[0].residual);
  });
  it('accepts a header, decimal commas with semicolon separators, and tab-separated rows', () => {
    expect(parseMeasurements('# measurement\nLength;T\n2,1;0,2\n1\t0.5')).toEqual([
      { length: 1, transmittance: 0.5 },
      { length: 2.1, transmittance: 0.2 },
    ]);
  });
  it('reports the clear-path boundary without a misleading symmetric uncertainty', () => {
    const fit = fitExtinction('0,1\n2,1');
    expect(fit.beta).toBe(0);
    expect(fit.standardError).toBeNull();
  });
  it.each([
    '',
    '2 0.1',
    '1 0.5\n1 0.3',
    '1 0.5\n-1 0.3',
    '1 0.5\n2 0',
    '1 0.5\n2 80',
    '1 0.5\n2 bad',
    '1 0.5\n2,0.3,0.4',
  ])('rejects invalid data %s', (text) => expect(() => fitExtinction(text)).toThrow());
  it('exports provenance and measured, predicted and residual values at the original lengths', () => {
    const fit = fitExtinction(demoData);
    const csv = fitCSV(fit, true);
    expect(csv).toContain('simulated example');
    expect(csv.trim().split('\n')).toHaveLength(5 + fit.rows.length);
    const geometry = cartesianGeometry(fit.transmission, 600)!;
    expect(geometry.curves[1].d.match(/M/g)).toHaveLength(fit.rows.length);
    expect(geometry.curves[0].d.match(/L/g)).toHaveLength(300);
  });
});
