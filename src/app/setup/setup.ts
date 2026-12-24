import { num, rowsOf } from '../format';
import { Grains, type GrainInput, type GrainTable, type Medium, type Setup } from '../physics';
import { fields, sized, type Field } from './fields';
import type { Parameters, Key } from './parameters';

export function normalize(values: Parameters, changed?: Key): Parameters {
  const s = { ...values };
  if (sized(s)) {
    if (
      changed === 'from' ||
      (changed === 'mode' && s.from !== 'size') ||
      !['mie', 'hg', 'dhg'].includes(s.phase)
    )
      s.phase = 'mie';
  } else if (s.phase === 'mie') s.phase = 'hg';
  if (s.emission === 'collimated' && s.sShape === 'point') s.sShape = 'gauss';
  return s;
}

export function fieldError(field: Field, values: Parameters): string {
  if (field.visible && !field.visible(values)) return '';
  const raw = values[field.key];
  if (
    field.options &&
    (!field.options.some(([option]) => option === raw) ||
      field.exclude?.(values).includes(String(raw)))
  )
    return 'Select an available option';
  if (!field.options && !field.rows && !field.checkbox) {
    const value = num(raw);
    if (!Number.isFinite(value)) return 'Enter a number';
    if (field.min !== undefined && value < field.min) return 'Minimum ' + field.min;
    if (field.max !== undefined && value > field.max) return 'Maximum ' + field.max;
  }
  const validation = field.validate?.(values) ?? true;
  return validation === true ? '' : validation;
}

export function distribution(s: Parameters): GrainTable | null {
  if (!sized(s) || s.dist === 'mono') return null;
  const input = {
    dist: s.dist,
    x: s.xis,
    per: s.per,
    expr: s.expr,
    coef: s.coef,
    rows: s.dist === 'table' ? rowsOf(s.table) : [],
    md: num(s.d),
    lo: num(s.lo),
    hi: num(s.hi),
    gsd: num(s.gsd),
    A1: num(s.A1),
    m1: num(s.m1),
    s1: num(s.s1),
    A2: num(s.A2),
    m2: num(s.m2),
    s2: num(s.s2),
    ga: num(s.ga),
    gb: num(s.gb),
    gc: num(s.gc),
    pw: num(s.pw),
  };
  const table = Grains.table(input as GrainInput);
  if (table.d.at(-1)! > 1500)
    throw new Error('Particle diameters must stay below 1.5 mm for the Mie calculation.');
  return table;
}

/** All conversions happen once here, before a setup crosses the worker boundary. */
export function toSI(s: Parameters, table = distribution(s)): Setup {
  const n = (key: Key) => num(s[key]);
  const mm = (key: Key) => n(key) * 1e-3;
  const radians = Math.PI / 180;
  const L = n('L'),
    z1 = s.full ? 0 : n('z1'),
    z2 = s.full ? L : Math.min(L, z1 + n('thick'));
  const phase =
    s.phase === 'hg'
      ? { type: 'hg', g: n('g') }
      : s.phase === 'dhg'
        ? { type: 'dhg', g1: n('g1'), g2: n('g2'), a: n('a') }
        : { type: s.phase };
  const medium = {
    mode: s.mode,
    tau: n('tau'),
    kappa: n('kappa'),
    sigma: n('sigma'),
    omega: n('omega'),
    mass: n('mass') * 1e-6,
    mec: n('mec') * 1e3,
    phase,
  };
  if (sized(s)) {
    const diameter = n('d') * (s.xis === 'r' ? 2e-6 : 1e-6);
    const sizes =
      s.dist === 'mono'
        ? { type: 'mono', d: diameter }
        : s.dist === 'lognormal'
          ? { type: 'lognormal', d: diameter, gsd: n('gsd') }
          : { type: 'table', d: table!.d.map((v) => v * 1e-6), w: table!.w };
    Object.assign(medium, {
      sized: true,
      want: s.phase,
      nHost: n('nHost'),
      n: n('n'),
      k: n('k'),
      sizes,
    });
  }
  if (s.mode === 'particles') {
    const concentration =
      s.conc === 'mass'
        ? n('cMass') * 1e-6
        : s.conc === 'number'
          ? n('cNum') * 1e6
          : n('cVol') / 100;
    Object.assign(medium, { rho: n('rho') * 1000, conc: { type: s.conc, v: concentration } });
  }
  return {
    lambda: n('lambda') * 1e-9,
    L,
    z1,
    z2,
    medium: medium as Medium,
    source: {
      shape: s.sShape as Setup['source']['shape'],
      r: mm('sR'),
      rin: mm('sRin'),
      w: mm('sW'),
      h: mm('sH'),
      emission: s.emission as Setup['source']['emission'],
      theta0: n('theta') * radians,
    },
    det: {
      shape: s.dShape as Setup['det']['shape'],
      r: mm('dR'),
      rin: mm('dRin'),
      w: mm('dW'),
      h: mm('dH'),
      x: mm('dx'),
      y: mm('dy'),
      fov: n('fov') * radians,
    },
  };
}

export function prepare(values: Parameters) {
  const errors: Partial<Record<Key, string>> = {};
  for (const field of Object.values(fields).flat()) {
    const error = fieldError(field, values);
    if (error) errors[field.key] = error;
  }
  const invalid = Object.keys(errors).filter(
    (key) => !fields.ret.some((field) => field.key === key),
  );
  if (invalid.length)
    return {
      errors,
      message: 'Check the highlighted settings before calculating.',
      grains: null,
      setup: null,
    };
  try {
    const grains = distribution(values);
    return { errors, message: '', grains, setup: toSI(values, grains) };
  } catch (error) {
    return {
      errors,
      message: error instanceof Error ? error.message : 'Check the particle distribution.',
      grains: null,
      setup: null,
    };
  }
}
