/** SI units at the worker boundary. Angles are radians, including cone half-angles. */
export interface Aperture {
  shape: 'disk' | 'ring' | 'rect' | 'point' | 'gauss';
  r: number;
  rin: number;
  w: number;
  h: number;
}

export interface Source extends Aperture {
  emission: 'collimated' | 'lambert' | 'cone';
  theta0: number;
}

export interface Detector extends Aperture {
  shape: 'disk' | 'ring' | 'rect';
  x: number;
  y: number;
  fov: number;
}

export interface TabulatedPhase {
  type: 'table';
  /** Natural log of the phase function on the grid θ = π (index / lastIndex)². */
  log: Float64Array;
  g: number;
}

export interface DoubleHG {
  type: 'dhg';
  g1: number;
  g2: number;
  a: number;
}

export type Phase =
  { type: 'iso' | 'rayleigh' } | { type: 'hg'; g: number } | DoubleHG | TabulatedPhase;

export type ParticleSizes =
  | { type: 'mono'; d: number }
  | { type: 'lognormal'; d: number; gsd: number }
  | { type: 'table'; d: number[]; w: number[] };

export interface ParticleProperties {
  nHost: number;
  n: number;
  k: number;
  sizes: ParticleSizes;
}

export interface BulkInput extends ParticleProperties {
  lambda: number;
  nSize?: number;
  nAngle?: number;
  noPhase?: boolean;
}

export interface BulkProperties {
  /** Mean extinction and scattering cross sections (m²) and mean volume (m³). */
  cext: number;
  csca: number;
  volume: number;
  g: number;
  omega: number;
  reff: number;
  xmax: number;
}

export interface PhaseMoments {
  g: number;
  h: number;
  l: number;
  dhg: DoubleHG | null;
}

export interface SizedMedium extends ParticleProperties {
  sized: true;
  want: 'mie' | 'hg' | 'dhg';
}

/** The form carries inactive fields when switching modes. Only the active mode defines β. */
export type Medium = {
  tau: number;
  kappa: number;
  sigma: number;
  omega: number;
  mass: number;
  mec: number;
} & (
  | ({
      mode: 'tau' | 'coef' | 'mass';
    } & ({ sized?: false; phase: Phase } | (SizedMedium & { phase: Phase | { type: 'mie' } })))
  | (SizedMedium & {
      mode: 'particles';
      phase: Phase | { type: 'mie' };
      rho: number;
      conc: { type: 'number' | 'volume' | 'mass'; v: number };
    })
);

export interface Geometry {
  source: Source;
  det: Detector;
  /** Detector position and start/end of slab along z (m). Source is at z = 0. */
  L: number;
  z1: number;
  z2: number;
}

export interface Setup extends Geometry {
  lambda: number;
  medium: Medium;
}

/** Numerical solver needs only the transport parameters and geometry. */
export interface TransportSetup extends Geometry {
  omega: number;
  phase: Phase;
}

export interface TransferOptions {
  n?: number;
  reps?: number;
  seed?: number;
  bins?: number;
  /** Which optical depth to use when binning the angular and depth contributions. */
  k0?: number;
  paths?: number;
}

export type Estimate = [mean: number, standardError: number];
export type WeightedPath = [
  sx: number,
  sy: number,
  px: number,
  py: number,
  pz: number,
  dx: number,
  dy: number,
  weight: number,
];

/** The grain editor uses micrometres. Conversion to SI takes place before dispatch. */
export type GrainInput = { x: 'd' | 'r'; per: 'class' | 'um' } & (
  | { dist: 'table'; rows: number[][] }
  | { dist: 'lognormal'; md: number; gsd: number }
  | ({ lo: number; hi: number } & (
      | { dist: 'gauss2'; A1: number; m1: number; s1: number; A2: number; m2: number; s2: number }
      | { dist: 'gamma'; ga: number; gb: number; gc: number }
      | { dist: 'power'; pw: number }
      | { dist: 'formula'; expr: string; coef: string }
    ))
);
export interface GrainTable {
  x: number[];
  y: number[];
  d: number[];
  w: number[];
}

export type SweepKey =
  'tau' | 'L' | 'fov' | 'theta0' | 'offset' | 'detSize' | 'srcSize' | 'lambda' | 'diameter' | 'g';
export type SimulationRequest = { id: number; c: Setup } & (
  { job: 'point' } | { job: 'retrieve' } | { job: 'sweep'; key: SweepKey; xs: number[] }
);

export interface MediumProperties {
  beta: number;
  omega: number;
  g: number;
  bulk: BulkProperties | null;
  mom: PhaseMoments | null;
  N?: number;
  fv?: number;
  mec?: number;
}

export interface PointResult {
  job: 'point';
  id: number;
  r: {
    taus: number[];
    vac: Estimate;
    bl: Estimate[];
    ss: Estimate[];
    ang: number[];
    angDirect: number[];
    depth: number[];
  };
  tau: number;
  md: MediumProperties;
  phase: Phase;
  /** [scattering angle in degrees, phase function] for visualization. */
  ph: [number, number][];
  /** Fraction scattered into the forward cone of half-angle 5°. */
  c5: number;
  pick: number[][];
}

export interface SweepRow {
  x: number;
  tau: number;
  beta: number;
  omega: number;
  g: number;
  vac: number;
  bl: Estimate;
  ss: Estimate;
}
export interface SweepResult {
  id: number;
  job: 'sweep';
  key: SweepKey;
  rows: SweepRow[];
}

export interface RetrievalResult {
  id: number;
  job: 'retrieve';
  taus: number[];
  bl: number[];
  tot: number[];
  ss: number[];
  H: number;
  vac: number;
  omega: number;
  mec?: number;
}

export interface SimulationError {
  id: number;
  job: SimulationRequest['job'];
  error: string;
}

export type SimulationResponse = PointResult | RetrievalResult | SweepResult | SimulationError;
