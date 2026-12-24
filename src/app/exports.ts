import type { EducationContext } from './education/education-context';
import type { ChartView, PlotSettings } from './visuals/visual-models';
import { defaults, presets, type Key, type Parameters } from './setup/parameters';
import { prepare, normalize } from './setup/setup';
import { fields } from './setup/fields';

export function record({ P, c, m, S }: EducationContext) {
  return {
    schema: 'cosmos.experiment/1',
    engine: 'COSMOS LAB',
    models: ['beer_lambert', 'single_scattering'],
    origin: 'simulated',
    units: 'SI',
    source_power_W: P,
    setup: c,
    results: {
      optical_depth: m.tau,
      extinction_per_m: m.md.beta,
      albedo: m.md.omega,
      asymmetry: m.md.g,
      power_beer_lambert_W: m.r.bl[0][0] * P,
      power_scattered_once_W: m.r.ss[0][0] * P,
      numerical_standard_error_W: m.r.ss[0][1] * P,
    },
    // Preserve original units and editable distribution formulas as well as their SI representation.
    parameters: S,
  };
}

export interface Session {
  parameters: Parameters;
  preset: number;
  plots: PlotSettings[];
  series: string;
  demo: boolean;
}

/** Never trust imported results. Validate the settings and run the calculation again. */
export function parseSession(text: string): Session {
  const input = JSON.parse(text);
  if (input?.schema !== 'cosmos.experiment/1' || input.parameters?.ver !== 3)
    throw new Error('Choose a COSMOS LAB experiment JSON file.');
  const values = { ...defaults } as Parameters;
  for (const key of Object.keys(defaults) as Key[]) {
    const raw = input.parameters[key];
    const type = typeof defaults[key];
    if (typeof raw !== type && !(type === 'number' && typeof raw === 'string'))
      throw new Error('Invalid setting ' + key);
    Object.assign(values, { [key]: raw });
  }
  for (const field of Object.values(fields).flat()) {
    if (field.options && !field.options.some(([option]) => option === values[field.key]))
      throw new Error('Unknown option for ' + field.key);
  }
  const parameters = normalize(values);
  const checked = prepare(parameters);
  if (!checked.setup) throw new Error(checked.message);
  const { preset, plots, series, demo } = input;
  if (
    !Number.isInteger(preset) ||
    !presets[preset] ||
    typeof series !== 'string' ||
    typeof demo !== 'boolean' ||
    !Array.isArray(plots) ||
    plots.length !== 4
  )
    throw new Error('Choose a complete saved experiment.');
  for (const plot of plots) {
    if (
      !['sweep', 'phase', 'polar', 'angle', 'depth', 'sizes'].includes(plot.v) ||
      ![
        'tau',
        'L',
        'fov',
        'theta0',
        'detSize',
        'srcSize',
        'offset',
        'g',
        'lambda',
        'diameter',
      ].includes(plot.x) ||
      !['power', 'trans', 'short', 'beta', 'omega', 'g'].includes(plot.y) ||
      typeof plot.log !== 'boolean' ||
      typeof plot.tab !== 'boolean'
    )
      throw new Error('Invalid chart preferences.');
  }
  return { parameters, preset, plots, series, demo };
}

const quote = (text: string) => '"' + text.replaceAll('"', '""') + '"';
export function csv(context: EducationContext, views: ChartView[]) {
  const sections = views.map((view) => {
    const header = [view.x, ...view.lines.map((line) => line.n + ', ' + view.y)]
      .map(quote)
      .join(',');
    const rows = view.lines[0].p.map(([x], i) =>
      [x, ...view.lines.map((line) => line.p[i][1])].join(','),
    );
    return [header, ...rows].join('\n');
  });
  return (
    [
      '# COSMOS LAB expert workbench. Simulated or derived values.',
      '# Setup (SI): ' + JSON.stringify(context.c),
      ...sections,
    ].join('\n\n') + '\n'
  );
}

export function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
