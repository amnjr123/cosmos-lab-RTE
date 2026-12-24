import { num, rowsOK } from '../format';
import type { Key, Parameters } from './parameters';
type Condition = (values: Parameters) => boolean;
export type Group = 'src' | 'med' | 'gr' | 'det' | 'ret';
export interface Field {
  key: Key;
  label: string | ((values: Parameters) => string);
  unit?: string;
  options?: [string, string][];
  exclude?: (values: Parameters) => string[];
  visible?: Condition;
  min?: number;
  max?: number;
  checkbox?: number;
  rows?: number;
  range?: [number, number, number];
  validate?: (values: Parameters) => true | string;
}
const is =
  (key: Key, ...choices: string[]): Condition =>
  (values) =>
    choices.includes(String(values[key]));
const particles: Condition = (s) => s.mode === 'particles';
export const sized: Condition = (s) => particles(s) || s.from === 'size';
const own: Condition = (s) => !sized(s);
const all =
  (...conditions: Condition[]): Condition =>
  (s) =>
    conditions.every((condition) => condition(s));
export const fields: Record<Group, Field[]> = {
  src: [
    {
      key: 'emission',
      label: 'Emission',
      options: [
        ['collimated', 'Collimated beam'],
        ['cone', 'Diverging cone'],
        ['lambert', 'Lambertian (LED, diffuser)'],
      ],
    },
    {
      key: 'sShape',
      label: 'Shape',
      options: [
        ['disk', 'Disk'],
        ['gauss', 'Gaussian spot'],
        ['ring', 'Ring'],
        ['rect', 'Rectangle'],
        ['point', 'Point'],
      ],
    },
    { key: 'lambda', label: 'Wavelength', unit: 'nm', min: 150, max: 20000 },
    { key: 'power', label: 'Emitted power', unit: 'mW', min: 1e-9, max: 1e9 },
    {
      key: 'sR',
      label: (s) =>
        s.sShape === 'gauss' ? 'Radius at 1/e²' : s.sShape === 'ring' ? 'Outer radius' : 'Radius',
      unit: 'mm',
      min: 1e-3,
      max: 1e4,
      visible: is('sShape', 'disk', 'gauss', 'ring'),
    },
    {
      key: 'sRin',
      label: 'Inner radius',
      unit: 'mm',
      min: 0,
      max: 1e4,
      visible: is('sShape', 'ring'),
      validate: (s) => num(s.sRin) < num(s.sR) || 'Must be smaller than the outer radius',
    },
    { key: 'sW', label: 'Width', unit: 'mm', min: 1e-3, max: 1e4, visible: is('sShape', 'rect') },
    { key: 'sH', label: 'Height', unit: 'mm', min: 1e-3, max: 1e4, visible: is('sShape', 'rect') },
    {
      key: 'theta',
      label: 'Divergence, half-angle',
      unit: '°',
      min: 0.001,
      max: 90,
      visible: is('emission', 'cone'),
      range: [0.01, 90, 1],
    },
  ],
  med: [
    { key: 'L', label: 'Source to detector', unit: 'm', min: 1e-3, max: 1e5 },
    { key: 'full', label: 'The medium fills the whole path', checkbox: 1 },
    { key: 'z1', label: 'Medium starts at', unit: 'm', min: 0, max: 1e5, visible: (s) => !s.full },
    {
      key: 'thick',
      label: 'Medium thickness',
      unit: 'm',
      min: 1e-6,
      max: 1e5,
      visible: (s) => !s.full,
      validate: (s) =>
        num(s.z1) + num(s.thick) <= num(s.L) * (1 + 1e-9) ||
        'The medium must end before the detector',
    },
    {
      key: 'mode',
      label: 'Describe it by',
      options: [
        ['tau', 'Optical depth'],
        ['coef', 'Coefficients κ and σs'],
        ['mass', 'Mass concentration'],
        ['particles', 'Particles (Mie theory)'],
      ],
    },
    {
      key: 'tau',
      label: 'Optical depth τ',
      unit: '',
      min: 0,
      max: 30,
      visible: is('mode', 'tau'),
      range: [0, 8, 0],
    },
    {
      key: 'kappa',
      label: 'Absorption κ',
      unit: 'm⁻¹',
      min: 0,
      max: 1e6,
      visible: is('mode', 'coef'),
    },
    {
      key: 'sigma',
      label: 'Scattering σs',
      unit: 'm⁻¹',
      min: 0,
      max: 1e6,
      visible: is('mode', 'coef'),
    },
    {
      key: 'mass',
      label: 'Mass concentration',
      unit: 'mg/m³',
      min: 0,
      max: 1e9,
      visible: is('mode', 'mass'),
    },
    {
      key: 'mec',
      label: 'Mass extinction',
      unit: 'm²/g',
      min: 0,
      max: 1e4,
      visible: is('mode', 'mass'),
    },
    {
      key: 'omega',
      label: 'Single-scattering albedo ω',
      unit: '',
      min: 0,
      max: 1,
      visible: is('mode', 'tau', 'mass'),
      range: [0, 1, 0],
    },
    {
      key: 'rho',
      label: 'Particle density',
      unit: 'g/cm³',
      min: 0.01,
      max: 25,
      visible: particles,
    },
    {
      key: 'conc',
      label: 'Concentration as',
      options: [
        ['mass', 'Mass'],
        ['number', 'Number'],
        ['volume', 'Volume fraction'],
      ],
      visible: particles,
    },
    {
      key: 'cMass',
      label: 'Mass concentration',
      unit: 'mg/m³',
      min: 0,
      max: 1e9,
      visible: all(particles, is('conc', 'mass')),
    },
    {
      key: 'cNum',
      label: 'Number concentration',
      unit: 'cm⁻³',
      min: 0,
      max: 1e14,
      visible: all(particles, is('conc', 'number')),
    },
    {
      key: 'cVol',
      label: 'Volume fraction',
      unit: '%',
      min: 0,
      max: 74,
      visible: all(particles, is('conc', 'volume')),
    },
  ],
  gr: [
    {
      key: 'from',
      label: 'Phase function from',
      options: [
        ['own', 'Values I enter'],
        ['size', 'Particle sizes f(x)'],
      ],
      visible: (s) => !particles(s),
    },
    {
      key: 'phase',
      label: 'Phase function',
      options: [
        ['mie', 'Mie'],
        ['hg', 'Henyey–Greenstein'],
        ['dhg', 'Double Henyey–Greenstein'],
        ['rayleigh', 'Rayleigh'],
        ['iso', 'Isotropic'],
      ],
      exclude: (s) => (sized(s) ? ['rayleigh', 'iso'] : ['mie']),
    },
    {
      key: 'g',
      label: 'Asymmetry g',
      unit: '',
      min: -0.99,
      max: 0.99,
      visible: all(own, is('phase', 'hg')),
      range: [-0.95, 0.98, 0],
    },
    {
      key: 'g1',
      label: 'Forward lobe g₁',
      unit: '',
      min: -0.99,
      max: 0.99,
      visible: all(own, is('phase', 'dhg')),
    },
    {
      key: 'g2',
      label: 'Backward lobe g₂',
      unit: '',
      min: -0.99,
      max: 0.99,
      visible: all(own, is('phase', 'dhg')),
    },
    {
      key: 'a',
      label: 'Weight α of g₁',
      unit: '',
      min: 0,
      max: 1,
      visible: all(own, is('phase', 'dhg')),
    },
    {
      key: 'dist',
      label: 'Shape of f(x)',
      options: [
        ['gauss2', 'Sum of two Gaussians'],
        ['lognormal', 'Log-normal'],
        ['gamma', 'Modified gamma'],
        ['power', 'Power law'],
        ['formula', 'My own formula'],
        ['table', 'Table of values'],
        ['mono', 'One size'],
      ],
      visible: sized,
    },
    {
      key: 'xis',
      label: 'x is the',
      options: [
        ['d', 'Diameter'],
        ['r', 'Radius'],
      ],
      visible: sized,
    },
    {
      key: 'per',
      label: 'f(x) counts particles',
      options: [
        ['class', 'Per size class'],
        ['um', 'Per µm'],
      ],
      visible: all(sized, is('dist', 'gauss2', 'formula', 'table')),
    },
    ...[
      ['A1', 'First peak: height'],
      ['m1', 'First peak: position', 'µm'],
      ['s1', 'First peak: width', 'µm'],
      ['A2', 'Second peak: height'],
      ['m2', 'Second peak: position', 'µm'],
      ['s2', 'Second peak: width', 'µm'],
    ].map(([k, l, u]) => ({
      key: k as Key,
      label: l,
      unit: u || '',
      min: k[0] === 's' ? 1e-3 : k[0] === 'A' ? 0 : -300,
      max: k[0] === 'A' ? 1e12 : 300,
      visible: all(sized, is('dist', 'gauss2')),
    })),
    {
      key: 'd',
      label: (s) => (s.dist === 'mono' ? '' : 'Median ') + (s.xis === 'r' ? 'radius' : 'diameter'),
      unit: 'µm',
      min: 1e-3,
      max: 300,
      visible: all(sized, is('dist', 'mono', 'lognormal')),
    },
    {
      key: 'gsd',
      label: 'Geometric std. deviation',
      unit: '',
      min: 1.02,
      max: 4,
      visible: all(sized, is('dist', 'lognormal')),
    },
    {
      key: 'ga',
      label: 'Exponent a',
      unit: '',
      min: -5,
      max: 50,
      visible: all(sized, is('dist', 'gamma')),
    },
    {
      key: 'gb',
      label: 'Coefficient b',
      unit: '',
      min: 1e-6,
      max: 1e6,
      visible: all(sized, is('dist', 'gamma')),
    },
    {
      key: 'gc',
      label: 'Exponent c',
      unit: '',
      min: 0.05,
      max: 10,
      visible: all(sized, is('dist', 'gamma')),
    },
    {
      key: 'pw',
      label: 'Exponent p',
      unit: '',
      min: -5,
      max: 12,
      visible: all(sized, is('dist', 'power')),
    },
    { key: 'expr', label: 'f(x) =', rows: 2, visible: all(sized, is('dist', 'formula')) },
    {
      key: 'coef',
      label: 'Coefficients, as name = value',
      rows: 2,
      visible: all(sized, is('dist', 'formula')),
    },
    {
      key: 'table',
      label: 'Two columns: x in µm, f(x)',
      rows: 5,
      visible: all(sized, is('dist', 'table')),
      validate: (s) => rowsOK(s.table) || 'Give at least two lines, with x increasing',
    },
    {
      key: 'lo',
      label: 'Smallest x',
      unit: 'µm',
      min: 1e-3,
      max: 300,
      visible: all(sized, is('dist', 'gauss2', 'gamma', 'power', 'formula')),
    },
    {
      key: 'hi',
      label: 'Largest x',
      unit: 'µm',
      min: 1e-3,
      max: 300,
      visible: all(sized, is('dist', 'gauss2', 'gamma', 'power', 'formula')),
      validate: (s) => num(s.hi) > num(s.lo) || 'Must exceed the smallest x',
    },
    { key: 'n', label: 'Index of particles, n', unit: '', min: 0.1, max: 8, visible: sized },
    { key: 'k', label: 'Absorption index, k', unit: '', min: 0, max: 10, visible: sized },
    {
      key: 'nHost',
      label: 'Index of host medium',
      unit: '',
      min: 1,
      max: 3,
      visible: sized,
      validate: (s) =>
        Math.abs(num(s.n) - num(s.nHost)) + num(s.k) > 1e-6 ||
        'Particles and host have the same index',
    },
  ],
  det: [
    {
      key: 'dShape',
      label: 'Shape',
      options: [
        ['disk', 'Disk'],
        ['rect', 'Rectangle'],
        ['ring', 'Ring'],
      ],
    },
    {
      key: 'dR',
      label: (s) => (s.dShape === 'ring' ? 'Outer radius' : 'Radius'),
      unit: 'mm',
      min: 1e-3,
      max: 1e4,
      visible: is('dShape', 'disk', 'ring'),
    },
    {
      key: 'dRin',
      label: 'Inner radius',
      unit: 'mm',
      min: 0,
      max: 1e4,
      visible: is('dShape', 'ring'),
      validate: (s) => num(s.dRin) < num(s.dR) || 'Must be smaller than the outer radius',
    },
    { key: 'dW', label: 'Width', unit: 'mm', min: 1e-3, max: 1e4, visible: is('dShape', 'rect') },
    { key: 'dH', label: 'Height', unit: 'mm', min: 1e-3, max: 1e4, visible: is('dShape', 'rect') },
    {
      key: 'fov',
      label: 'Field of view, half-angle',
      unit: '°',
      min: 0.01,
      max: 90,
      range: [0.1, 90, 1],
    },
    { key: 'dx', label: 'Shift, horizontal', unit: 'mm', min: -1e5, max: 1e5 },
    { key: 'dy', label: 'Shift, vertical', unit: 'mm', min: -1e5, max: 1e5 },
    { key: 'resp', label: 'Responsivity', unit: 'A/W', min: 0, max: 1e6 },
  ],
  ret: [
    { key: 'T', label: 'Measured transmittance', unit: '', min: 1e-6, max: 1 },
    { key: 'uT', label: 'Uncertainty of T', unit: '%', min: 0, max: 50 },
    { key: 'uL', label: 'Uncertainty of thickness', unit: 'mm', min: 0, max: 1e5 },
    {
      key: 'V0',
      label: 'Clear signal (series)',
      unit: '',
      min: 1e-12,
      max: 1e12,
      validate: (s) => num(s.V0) > num(s.Vd) || 'Must exceed the dark signal',
    },
    { key: 'Vd', label: 'Dark signal (series)', unit: '', min: -1e12, max: 1e12 },
  ],
};
