import { transfer, phaseFn } from './core';
import { resolveMedium } from './medium';
import type {
  Aperture,
  PointResult,
  RetrievalResult,
  Setup,
  SimulationRequest,
  SimulationResponse,
  SweepResult,
  SweepKey,
  TransportSetup,
  WeightedPath,
} from './types';

type ResolvedMedium = ReturnType<typeof resolveMedium>;

function transport(
  { source, det, L, z1, z2 }: Setup,
  { omega, phase }: ResolvedMedium,
): TransportSetup {
  return { source, det, L, z1, z2, omega, phase };
}

/** Integrate Φ(θ) sin(θ) / 2 from 0 to 5 degrees with finer spacing near the forward peak. */
function forwardFraction(phi: (cosine: number) => number): number {
  const intervals = 3000;
  let fraction = 0;
  for (let i = 0; i < intervals; i++) {
    const a = ((5 * Math.PI) / 180) * (i / intervals) ** 2;
    const b = ((5 * Math.PI) / 180) * ((i + 1) / intervals) ** 2;
    fraction +=
      (phi(Math.cos((a + b) / 2)) * 2 * Math.sin((a + b) / 2) * Math.sin((b - a) / 2)) / 2;
  }
  return fraction;
}

/** Systematically resample weighted arriving paths for the drawing only. */
function representativePaths(paths: WeightedPath[]) {
  const count = 24;
  const total = paths.reduce((sum, p) => sum + p[7], 0);
  const picked: number[][] = [];
  if (total <= 0) return picked;
  let cumulative = 0;
  for (const p of paths) {
    cumulative += p[7];
    while (picked.length < count && cumulative / total > (picked.length + 0.5) / count)
      picked.push(p.slice(0, 7));
  }
  return picked;
}

function predict(id: number, c: Setup, md: ResolvedMedium, thickness: number): PointResult {
  const tau = md.beta * thickness;
  const { paths, ...r } = transfer(transport(c, md), [tau], {
    n: 16384,
    reps: 8,
    bins: 45,
    k0: 0,
    paths: 4000,
  });
  const { bulk, phase, ...properties } = md;
  const phi = phaseFn(phase);
  const count = 241;
  const ph = Array.from({ length: count }, (_, i): [number, number] => {
    const angle = 180 * (i / (count - 1)) ** 1.6;
    return [angle, phi(Math.cos((angle * Math.PI) / 180))];
  });
  // Carry phase data only once when cloning a large Mie table across threads.
  const summary = bulk && { ...bulk, phase: undefined };
  return {
    id,
    job: 'point',
    r,
    tau,
    md: { ...properties, bulk: summary },
    phase,
    ph,
    c5: forwardFraction(phi),
    pick: representativePaths(paths),
  };
}

function resize(aperture: Aperture, value: number) {
  const factor = value / (aperture.shape === 'rect' ? aperture.w : aperture.r);
  for (const key of ['r', 'rin', 'w', 'h'] as const) {
    if (aperture[key]) aperture[key] *= factor;
  }
}

/** Copy one setup per sample so plot requests never change the interactive setup. */
function vary(c: Setup, key: SweepKey, value: number): Setup {
  const d = structuredClone(c);
  switch (key) {
    case 'L':
      if (c.z1 === 0 && c.z2 === c.L) d.z2 = value;
      d.L = value;
      break;
    case 'fov':
      d.det.fov = value;
      break;
    case 'theta0':
      d.source.theta0 = value;
      break;
    case 'offset':
      d.det.x = value;
      break;
    case 'detSize':
      resize(d.det, value);
      break;
    case 'srcSize':
      resize(d.source, value);
      break;
    case 'lambda':
      d.lambda = value;
      break;
    case 'diameter':
      if (!d.medium.sized || d.medium.sizes.type === 'table')
        throw new Error('Select one size or a log-normal distribution to vary the diameter.');
      d.medium.sizes.d = value;
      break;
  }
  return d;
}

function sweep(
  { id, c, key, xs }: Extract<SimulationRequest, { job: 'sweep' }>,
  md: ResolvedMedium,
  thickness: number,
): SweepResult {
  if (key === 'tau') {
    // All optical depths share the same sampled paths, so one transfer call suffices.
    const { vac, bl, ss } = transfer(transport(c, md), xs, { n: 4096, reps: 8 });
    const rows = xs.map((x, i) => ({
      x,
      tau: x,
      beta: x / thickness,
      omega: md.omega,
      g: md.g,
      vac: vac[0],
      bl: bl[i],
      ss: ss[i],
    }));
    return { id, job: 'sweep', key, rows };
  }
  const rows = xs.map((x) => {
    const sample = vary(c, key, x);
    const h = sample.z2 - sample.z1;
    // Keep β fixed for geometry sweeps, even when the path length changes.
    let medium = md;
    if (key === 'lambda' || key === 'diameter')
      medium = resolveMedium(sample.medium, sample.lambda, h, true);
    if (key === 'g') medium = { ...md, phase: { type: 'hg', g: x }, g: x };
    const { beta, omega, g } = medium;
    const tau = beta * h;
    const { vac, bl, ss } = transfer(transport(sample, medium), [tau], { n: 2048, reps: 8 });
    return { x, tau, beta, omega, g, vac: vac[0], bl: bl[0], ss: ss[0] };
  });
  return { id, job: 'sweep', key, rows };
}

function retrieve(id: number, c: Setup, md: ResolvedMedium, H: number): RetrievalResult {
  // A quadratic grid resolves thin clouds without making the thick end equally dense.
  const taus = Array.from({ length: 121 }, (_, i) => 14 * (i / 120) ** 2);
  const result = transfer(transport(c, md), taus, { n: 8192, reps: 8 });
  const vac = result.vac[0];
  return {
    id,
    job: 'retrieve',
    taus,
    bl: result.bl.map((q) => q[0] / vac),
    tot: result.bl.map((q, i) => (q[0] + result.ss[i][0]) / vac),
    ss: result.ss.map((q) => q[0] / vac),
    H,
    vac,
    omega: md.omega,
    mec: c.medium.mode === 'mass' ? c.medium.mec : md.mec,
  };
}

/** Synchronous entry point. Production executes this only on a worker thread. */
export function runSimulation(message: SimulationRequest): SimulationResponse {
  const { id, job, c } = message;
  try {
    const thickness = c.z2 - c.z1;
    const md = resolveMedium(c.medium, c.lambda, thickness);
    switch (job) {
      case 'point':
        return predict(id, c, md, thickness);
      case 'sweep':
        return sweep(message, md, thickness);
      case 'retrieve':
        return retrieve(id, c, md, thickness);
    }
  } catch (error) {
    return { id, job, error: error instanceof Error ? error.message : String(error) };
  }
}
