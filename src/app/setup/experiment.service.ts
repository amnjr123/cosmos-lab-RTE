import { computed, inject, Injectable, signal, DestroyRef, effect } from '@angular/core';
import { FormControl } from '@angular/forms';
import type { PlotSettings } from '../visuals/visual-models';
import { defaults, presets, type Key, type Parameters } from './parameters';
import { normalize, prepare } from './setup';

interface Snapshot {
  S: Parameters;
  preset: number;
}
interface Preferences {
  plots: PlotSettings[];
  series: string;
  demo: boolean;
}
const defaultPlots: PlotSettings[] = [
  { v: 'sweep', x: 'tau', y: 'power', log: true, tab: false },
  { v: 'phase', x: 'fov', y: 'short', log: true, tab: false },
  { v: 'sweep', x: 'fov', y: 'short', log: false, tab: false },
  { v: 'depth', x: 'L', y: 'power', log: false, tab: false },
];
const storageKey = 'cosmos-wb3';
function restore(): Snapshot & Preferences {
  const initial = { S: defaults, preset: 0, plots: defaultPlots, series: '', demo: false };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (saved?.S?.ver !== 3) return initial;
    const ui = saved.ui ?? {};
    return {
      S: normalize({ ...defaults, ...saved.S }),
      preset: presets[ui.preset] ? Number(ui.preset) : 0,
      plots: defaultPlots.map((plot, i) => ({ ...plot, ...ui.plots?.[i] })),
      series: typeof ui.series === 'string' ? ui.series : '',
      demo: !!ui.demo,
    };
  } catch {
    return initial;
  }
}

@Injectable({ providedIn: 'root' })
export class ExperimentService {
  private readonly initial = restore();
  readonly values = signal(this.initial.S);
  readonly prepared = computed(() => prepare(this.values()));
  readonly preset = signal(this.initial.preset);
  readonly plots = signal(this.initial.plots);
  readonly series = signal(this.initial.series);
  readonly demo = signal(this.initial.demo);
  readonly storageWarning = signal(false);
  readonly canUndo = signal(false);
  readonly controls = {} as Record<Key, FormControl<string | boolean>>;
  private history: (Snapshot & { preferences?: Preferences })[] = [];
  private lastEdit?: { key: Key; time: number };
  private destroyRef = inject(DestroyRef);
  constructor() {
    for (const key of Object.keys(defaults) as Key[]) {
      const original = this.values()[key];
      const control = new FormControl<string | boolean>(
        typeof original === 'boolean' ? original : String(original),
        { nonNullable: true },
      );
      this.controls[key] = control;
      const subscription = control.valueChanges.subscribe((value) => this.edit(key, value));
      this.destroyRef.onDestroy(() => subscription.unsubscribe());
    }
    effect(() => {
      const ui = {
        plots: this.plots(),
        series: this.series(),
        demo: this.demo(),
        preset: this.preset(),
      };
      try {
        localStorage.setItem(storageKey, JSON.stringify({ S: this.values(), ui }));
        this.storageWarning.set(false);
      } catch {
        this.storageWarning.set(true);
      }
    });
  }
  private remember(preferences?: Preferences) {
    this.history.push({ S: this.values(), preset: this.preset(), preferences });
    if (this.history.length > 60) this.history.shift();
    this.canUndo.set(true);
  }
  private apply({ S, preset }: Snapshot) {
    this.values.set(S);
    this.preset.set(preset);
    for (const key of Object.keys(defaults) as Key[]) {
      const next = typeof S[key] === 'boolean' ? S[key] : String(S[key]);
      if (this.controls[key].value !== next)
        this.controls[key].setValue(next, { emitEvent: false });
    }
  }
  private edit(key: Key, value: string | boolean) {
    const time = Date.now();
    if (this.lastEdit?.key !== key || time - this.lastEdit.time > 700) this.remember();
    this.lastEdit = { key, time };
    this.apply({ S: normalize({ ...this.values(), [key]: value }, key), preset: this.preset() });
  }
  selectPreset(preset: number) {
    this.remember();
    this.lastEdit = undefined;
    this.apply({ S: normalize({ ...defaults, ...presets[preset][1] }), preset });
  }
  load(session: import('../exports').Session) {
    this.remember({ plots: this.plots(), series: this.series(), demo: this.demo() });
    this.lastEdit = undefined;
    this.apply({ S: session.parameters, preset: session.preset });
    this.plots.set(session.plots);
    this.series.set(session.series);
    this.demo.set(session.demo);
  }

  undo() {
    const snapshot = this.history.pop();
    if (snapshot) this.apply(snapshot);
    if (snapshot?.preferences) {
      const { plots, series, demo } = snapshot.preferences;
      this.plots.set(plots);
      this.series.set(series);
      this.demo.set(demo);
    }
    this.lastEdit = undefined;
    this.canUndo.set(!!this.history.length);
  }
}
