import { bulk, phaseG } from './core';
import { moments } from './grains';
import type {
  BulkProperties,
  Medium,
  MediumProperties,
  Phase,
  PhaseMoments,
  SizedMedium,
  TabulatedPhase,
} from './types';

type ScatteringData = BulkProperties & { phase: TabulatedPhase };
type ResolvedMedium = MediumProperties & { phase: Phase };

// Each worker owns a small cache. Geometry changes reuse the particle averages,
// while changing the wavelength, optical constants or grid forces a fresh solve.
const cache = new Map<string, ScatteringData>();
const momentCache = new WeakMap<ScatteringData, PhaseMoments>();

function fromSizes(m: SizedMedium, lambda: number, quick: boolean) {
  const { nHost, n, k, sizes } = m;
  const input = {
    lambda,
    nHost,
    n,
    k,
    sizes,
    ...(quick ? { nSize: 160, nAngle: 500 } : {}),
  };
  const key = JSON.stringify(input);
  let averaged = cache.get(key);
  if (!averaged) {
    if (cache.size > 60) cache.clear();
    averaged = bulk(input);
    cache.set(key, averaged);
  }
  let mom = momentCache.get(averaged);
  if (!mom) {
    mom = moments(averaged.phase);
    momentCache.set(averaged, mom);
  }

  let phase: Phase = averaged.phase;
  if (m.want === 'hg') phase = { type: 'hg', g: averaged.g };
  if (m.want === 'dhg') {
    if (!mom.dhg)
      throw new Error(
        'No double Henyey–Greenstein function has the same moments as these particles. Choose Mie or Henyey–Greenstein.',
      );
    phase = mom.dhg;
  }

  return { bulk: averaged, mom, phase, g: averaged.g };
}

/**
 * Resolve the active form mode into extinction per metre β, scattering albedo ω,
 * and a phase function. User-specified β and ω override particle-derived values
 * when the user requests only the phase function from the size distribution.
 */
export function resolveMedium(
  m: Medium,
  lambda: number,
  thickness: number,
  quick = false,
): ResolvedMedium {
  if (m.mode === 'particles') {
    const optics = fromSizes(m, lambda, quick);
    const { volume, cext, omega } = optics.bulk;
    const { type, v } = m.conc;
    const particleMass = m.rho * volume;
    const N = type === 'number' ? v : type === 'mass' ? v / particleMass : v / volume;
    return {
      beta: N * cext,
      omega,
      ...optics,
      N,
      fv: N * volume,
      mec: cext / particleMass,
    };
  }
  const optics = m.sized
    ? fromSizes(m, lambda, quick)
    : { bulk: null, mom: null, phase: m.phase, g: phaseG(m.phase) };
  if (m.mode === 'coef') {
    const beta = m.kappa + m.sigma;
    return { beta, omega: beta > 0 ? m.sigma / beta : 0, ...optics };
  }
  return {
    beta: m.mode === 'tau' ? m.tau / thickness : m.mass * m.mec,
    omega: m.omega,
    ...optics,
  };
}
