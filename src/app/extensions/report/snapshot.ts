import type { EducationContext } from '../../education/education-context';
import { sig, watts } from '../../format';
import { interpret, physicalWarnings } from '../../results/prediction';
import { fields, type Field } from '../../setup/fields';
import type { Parameters } from '../../setup/parameters';

export const STORAGE_KEY = 'cosmos.report.v1';
export const MAX_PINS = 5;

interface Section {
  name: string;
  entries: { label: string; value: string }[];
}

/** Retain physical values in watts. Format units only after comparing experiments. */
export interface Snapshot {
  name: string;
  timestamp: string;
  direct: number;
  scattered: number;
  directError: number;
  scatteredError: number;
  clear: number;
  tau: number;
  beta: number;
  albedo: number;
  g: number;
  sections: Section[];
  notes: string[];
}

function describeField(field: Field, values: Parameters) {
  const label = typeof field.label === 'string' ? field.label : field.label(values);
  const input = values[field.key];
  const selection = field.options?.find(([key]) => key === input);
  const value = field.checkbox
    ? input
      ? 'Yes'
      : 'No'
    : (selection?.[1] ??
      [input, field.unit].filter((part) => part !== undefined && part !== '').join(' '));
  return { label, value };
}

export function snapshot(context: EducationContext, name: string): Snapshot {
  const { m, S, P } = context;
  const labels = { src: 'Source', med: 'Medium', gr: 'Particles', det: 'Detector' };
  const sections = (Object.keys(labels) as Array<keyof typeof labels>).map((group) => ({
    name: labels[group],
    entries: fields[group]
      .filter((field) => !field.visible || field.visible(S))
      .map((field) => describeField(field, S)),
  }));
  return {
    name,
    timestamp: new Date().toISOString(),
    direct: m.r.bl[0][0] * P,
    scattered: m.r.ss[0][0] * P,
    directError: 1.96 * m.r.bl[0][1] * P,
    scatteredError: 1.96 * m.r.ss[0][1] * P,
    clear: m.r.vac[0] * P,
    tau: m.tau,
    beta: m.md.beta,
    albedo: m.md.omega,
    g: m.md.g,
    sections,
    notes: [interpret(context).message, ...physicalWarnings(context)],
  };
}

export function total(run: Snapshot) {
  return run.direct + run.scattered;
}

export function comparison(runs: Snapshot[]) {
  const peak = Math.max(...runs.map(total), 0);
  return runs.map((run) => {
    const power = total(run);
    return {
      run,
      direct: watts(run.direct),
      scattered: watts(run.scattered),
      sum: watts(power),
      directError: watts(run.directError),
      scatteredError: watts(run.scatteredError),
      share: power > 0 ? sig((100 * run.scattered) / power, 4) + '%' : '—',
      transmission: run.clear > 0 ? sig(power / run.clear, 4) : '—',
      directWidth: peak > 0 ? (100 * run.direct) / peak : 0,
      scatteredWidth: peak > 0 ? (100 * run.scattered) / peak : 0,
    };
  });
}

// Read only records produced by this version. Ignore incomplete or malformed browser data.
function isSnapshot(item: Snapshot) {
  return (
    item &&
    typeof item.name === 'string' &&
    typeof item.timestamp === 'string' &&
    Number.isFinite(Date.parse(item.timestamp)) &&
    [
      item.direct,
      item.scattered,
      item.directError,
      item.scatteredError,
      item.clear,
      item.tau,
      item.beta,
      item.albedo,
      item.g,
    ].every(Number.isFinite) &&
    Array.isArray(item.notes) &&
    item.notes.every((note) => typeof note === 'string') &&
    Array.isArray(item.sections) &&
    item.sections.every(
      (section) =>
        section &&
        typeof section.name === 'string' &&
        Array.isArray(section.entries) &&
        section.entries.every(
          (entry) => entry && typeof entry.label === 'string' && typeof entry.value === 'string',
        ),
    )
  );
}

export function parsePins(raw: string | null): Snapshot[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(data) ? data.filter(isSnapshot).slice(0, MAX_PINS) : [];
  } catch {
    return [];
  }
}
