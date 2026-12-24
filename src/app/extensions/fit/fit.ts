import type { ChartView } from '../../visuals/visual-models';

export interface Measurement {
  length: number;
  transmittance: number;
}

// The example is deliberately imperfect so that the residuals remain visible.
export const demoData = [
  'length_m,transmittance',
  '0.25,0.834',
  '0.50,0.685',
  '0.75,0.575',
  '1.00,0.466',
  '1.25,0.391',
  '1.50,0.321',
  '1.75,0.275',
  '2.00,0.220',
  '2.25,0.188',
  '2.50,0.152',
].join('\n');

function numberFromCell(cell: string) {
  const text = cell
    .trim()
    .replace(/^"(.*)"$/, '$1')
    .trim();
  return /^[-+]?(?:\d+[.,]?\d*|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(text)
    ? Number(text.replace(',', '.'))
    : NaN;
}

/** Read one distance and one normalized signal per line. Blank lines and comments are ignored. */
export function parseMeasurements(text: string): Measurement[] {
  const rows: Measurement[] = [];
  const lines = text.split(/\r?\n/);
  let first = true;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    const cells = line.split(/[;\t]/.test(line) ? /[;\t]/ : line.includes(',') ? ',' : /\s+/);
    const [length, transmittance] = cells.map(numberFromCell);
    const header =
      first &&
      cells.length === 2 &&
      cells.every((cell) => /^[a-zA-Z]/.test(cell.trim().replace(/^"/, '')));
    first = false;
    if (header) continue;
    if (cells.length !== 2 || !Number.isFinite(length) || !Number.isFinite(transmittance)) {
      throw new Error(
        'Line ' +
          (i + 1) +
          ' needs two numbers. Give the path length in metres and the transmitted fraction.',
      );
    }
    if (length < 0) throw new Error('Line ' + (i + 1) + ' has a negative path length.');
    if (!(transmittance > 0 && transmittance <= 1))
      throw new Error(
        'Line ' + (i + 1) + ' needs a fraction greater than 0 and at most 1. Use 0.60 for 60%.',
      );
    rows.push({ length, transmittance });
  }
  if (rows.length < 2 || rows.every((row) => row.length === rows[0].length)) {
    throw new Error('Enter at least two measurements at different path lengths.');
  }
  return rows.sort((a, b) => a.length - b.length);
}

/** Least squares through the origin on optical depth. Each row has equal weight in log space. */
export function fitExtinction(text: string) {
  const input = parseMeasurements(text);
  let lengthSquared = 0,
    product = 0;
  for (const { length, transmittance } of input) {
    lengthSquared += length * length;
    product -= length * Math.log(transmittance);
  }
  const beta = Math.max(0, product / lengthSquared);
  if (!Number.isFinite(beta) || !Number.isFinite(lengthSquared))
    throw new Error('These distances are outside the calculation range. Check the units.');
  let sumSquared = 0,
    logSumSquared = 0;
  const predict = (length: number) => Math.exp(-beta * length);
  const rows = input.map(({ length, transmittance }) => {
    const predicted = predict(length),
      residual = transmittance - predicted;
    sumSquared += residual ** 2;
    logSumSquared += (Math.log(transmittance) + beta * length) ** 2;
    return { length, transmittance, predicted, residual };
  });
  const standardError =
    beta === 0 ? null : Math.sqrt(logSumSquared / (rows.length - 1) / lengthSquared);
  if (standardError !== null && !Number.isFinite(standardError))
    throw new Error('These distances are too small to estimate uncertainty.');
  const rmse = Math.sqrt(sumSquared / rows.length);
  const min = rows[0].length,
    max = rows[rows.length - 1].length;
  const pathSamples = Array.from({ length: 301 }, (_, i) => {
    const length = min + ((max - min) * i) / 300;
    return [length, predict(length)];
  });
  const transmission: ChartView = {
    x: 'Path length (m)',
    y: 'Transmitted fraction',
    lines: [
      {
        n: 'Beer–Lambert fit',
        c: 'var(--bl)',
        p: rows.map((r) => [r.length, r.predicted]),
        pathSamples,
      },
      {
        n: 'Measurements',
        c: 'var(--tot)',
        p: rows.map((r) => [r.length, r.transmittance]),
        pointsOnly: true,
      },
    ],
  };
  const residuals: ChartView = {
    x: 'Path length (m)',
    y: 'Residual (percentage points)',
    zero: true,
    lines: [
      { n: 'Exact agreement', c: 'var(--soft)', p: rows.map((r) => [r.length, 0]) },
      {
        n: 'Measured minus fitted',
        c: 'var(--warn)',
        p: rows.map((r) => [r.length, r.residual * 100]),
        pointsOnly: true,
      },
    ],
  };
  return { rows, beta, standardError, rmse, transmission, residuals };
}

export function fitCSV(fit: ReturnType<typeof fitExtinction>, demo: boolean) {
  return (
    [
      '# COSMOS LAB direct Beer-Lambert fit, ' +
        (demo ? 'simulated example' : 'supplied measurements'),
      '# extinction_per_m,' + fit.beta,
      '# standard_error_per_m,' + (fit.standardError ?? 'unavailable at boundary'),
      '# rmse_fraction,' + fit.rmse,
      'length_m,transmittance,fitted_transmittance,residual_fraction',
      ...fit.rows.map((r) => [r.length, r.transmittance, r.predicted, r.residual].join(',')),
    ].join('\n') + '\n'
  );
}
