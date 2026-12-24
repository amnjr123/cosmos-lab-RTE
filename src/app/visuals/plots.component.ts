import {
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  ViewEncapsulation,
} from '@angular/core';
import type { SimulationRequest, SimulationResponse, SweepKey, SweepRow } from '../physics';
import { ChartComponent } from './chart.component';
import {
  availableAxes,
  availableKinds,
  availableQuantities,
  buildView,
  horizontalAxes,
  kinds,
  normalizePlot,
  quantities,
  sweepValues,
} from './plot-data';
import type { ChartView, PlotSettings, VisualContext } from './visual-models';

@Component({
  selector: 'app-plots',
  imports: [ChartComponent],
  templateUrl: './plots.component.html',
  styleUrl: './plots.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class PlotsComponent {
  readonly context = input.required<VisualContext | null>();
  readonly plots = input.required<PlotSettings[]>();
  readonly plotsChange = output<PlotSettings[]>();
  readonly viewsChange = output<ChartView[]>();
  readonly kinds = kinds;
  readonly horizontalAxes = horizontalAxes;
  readonly quantities = quantities;
  readonly availableQuantities = availableQuantities;
  readonly axes = computed(() => {
    const active = this.context();
    return active ? availableAxes(active.c) : [];
  });
  readonly availableKinds = computed(() => {
    const active = this.context();
    return active ? availableKinds(active) : [];
  });

  private readonly held = signal<Record<number, ChartView>>({});
  private readonly results = signal<Record<string, SweepRow[]>>({});
  readonly errors = signal<Record<string, string>>({});
  private readonly retryCount = signal(0);

  readonly settings = computed(() => {
    const context = this.context();
    return context ? this.plots().map((p) => normalizePlot(p, context)) : this.plots();
  });
  readonly views = computed(() => {
    const context = this.context();
    return this.settings().map((p, i) => {
      if (!context) return null;
      const view = buildView(p, context, this.results()[p.x]);
      const baseline = this.held()[i];
      if (view && baseline && baseline.x === view.x && baseline.y === view.y)
        view.held = baseline.lines;
      return view;
    });
  });

  // Plots with the same horizontal axis share a sweep. Appearance changes do
  // not restart a calculation, and the previous worker is cancelled on edit.
  private readonly requested = computed(
    () =>
      Array.from(
        new Set(
          this.settings()
            .filter((p) => p.v === 'sweep')
            .map((p) => p.x as SweepKey),
        ),
      ).sort(),
    {
      equal: (a, b) => a.join() === b.join(),
    },
  );

  constructor() {
    effect((onCleanup) => {
      const context = this.context();
      const axes = this.requested();
      this.retryCount();
      this.results.set({});
      this.errors.set({});
      if (!context || !axes.length) return;
      let worker: Worker;
      try {
        worker = new Worker(new URL('../workers/simulation.worker', import.meta.url), {
          type: 'module',
        });
      } catch {
        this.handleFailure(axes);
        return;
      }
      onCleanup(() => worker.terminate());
      worker.onerror = () => this.handleFailure(axes);
      worker.onmessage = ({ data }: MessageEvent<SimulationResponse>) => {
        if (data.job !== 'sweep') return;
        if ('error' in data) {
          this.errors.update((errors) => ({ ...errors, [axes[data.id]]: data.error }));
        } else {
          this.results.update((results) => ({ ...results, [data.key]: data.rows }));
        }
      };
      axes.forEach((key, id) => {
        const request: SimulationRequest = {
          id,
          job: 'sweep',
          key,
          xs: sweepValues(key, context),
          c: context.c,
        };
        worker.postMessage(request);
      });
    });
    effect(() => {
      const views = this.views();
      untracked(() => this.viewsChange.emit(views.every((v) => v !== null) ? views : []));
    });
  }

  private handleFailure(axes: string[]) {
    this.errors.set(
      Object.fromEntries(
        axes.map((axis) => [axis, 'The graph calculation stopped. Please retry.']),
      ),
    );
  }
  retry() {
    this.retryCount.update((n) => n + 1);
  }

  change(index: number, patch: Partial<PlotSettings>) {
    const context = this.context();
    if (!context) return;
    if (patch.v || patch.x || patch.y) this.release(index);
    const updated = this.settings().map((p, i) =>
      i === index ? normalizePlot({ ...p, ...patch }, context) : p,
    );
    this.viewsChange.emit([]);
    this.plotsChange.emit(updated);
  }

  toggleHold(i: number) {
    const view = this.views()[i];
    if (!view) return;
    if (view.held) this.release(i);
    else this.held.update((held) => ({ ...held, [i]: view }));
  }
  private release(index: number) {
    this.held.update((held) => {
      const copy = { ...held };
      delete copy[index];
      return copy;
    });
  }
}
