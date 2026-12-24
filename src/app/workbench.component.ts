import { ReportComponent } from './extensions/report/report.component';

import { FitComponent } from './extensions/fit/fit.component';

import { LayersComponent } from './extensions/layers/layers.component';

import { Component, computed, effect, inject, signal, viewChild } from '@angular/core';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { toSignal } from '@angular/core/rxjs-interop';

import { EducationComponent } from './education/education.component';

import { ExperimentService } from './setup/experiment.service';

import { SetupPanelComponent } from './setup/setup-panel.component';

import { presets } from './setup/parameters';

import { SimulationService } from './simulation.service';

import { BenchComponent, PlotsComponent, type ChartView } from './visuals';

import { RetrievalComponent } from './retrieval/retrieval.component';

import { ResultsComponent } from './results/results.component';

import { physicalWarnings } from './results/prediction';

import { record, csv, download, parseSession } from './exports';

@Component({
  selector: 'app-workbench',

  imports: [
    ReportComponent,
    FitComponent,
    LayersComponent,
    RouterLink,
    EducationComponent,
    SetupPanelComponent,
    BenchComponent,
    ResultsComponent,
    PlotsComponent,
    RetrievalComponent,
  ],

  providers: [SimulationService],

  templateUrl: './workbench.component.html',

  styleUrl: './workbench.component.scss',
})
export class WorkbenchComponent {
  readonly tabs = [
    ['home', 'Overview'],
    ['predict', 'Predict the signal'],
    ['retrieve', 'Retrieve extinction'],

    ['fit', 'Fit data'],
    ['layers', 'Layers'],
    ['report', 'Report'],
    ['model', 'The model'],
    ['calc', 'Calculation code'],
    ['method', 'Method and checks'],
  ];

  private readonly route = toSignal(inject(ActivatedRoute).paramMap);

  readonly router = inject(Router);

  readonly mode = computed(() => {
    const mode = this.route()?.get('mode');

    return this.tabs.find(([key]) => key === mode)?.[0] ?? 'home';
  });

  readonly workspace = computed(() => ['predict', 'retrieve'].includes(this.mode()));

  readonly needsPoint = computed(
    () => this.workspace() || ['model', 'calc', 'report'].includes(this.mode()),
  );

  readonly experiment = inject(ExperimentService);

  readonly simulation = inject(SimulationService);

  readonly context = this.simulation.context;

  readonly presets = presets;
  readonly canExport = computed(
    () =>
      !!this.context() &&
      (this.mode() !== 'retrieve' || !Object.keys(this.experiment.prepared().errors).length),
  );

  readonly notes = computed(() => {
    const context = this.context();

    return context ? physicalWarnings(context) : [];
  });

  readonly plots = signal<ChartView[]>([]);

  readonly retrieval = viewChild(RetrievalComponent);

  readonly exportViews = computed(() => {
    if (!this.context()) return [];

    if (this.mode() === 'predict') return this.plots();

    const view = this.retrieval()?.series()?.view;

    return view ? [view] : [];
  });

  readonly feedback = signal('');

  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect((onCleanup) => {
      this.plots.set([]);

      if (!this.needsPoint()) return;

      const stop = this.simulation.calculate(this.mode() === 'retrieve');

      if (stop) onCleanup(stop);
    });
  }

  private announce(message: string) {
    clearTimeout(this.timer);

    this.feedback.set(message);

    this.timer = setTimeout(() => this.feedback.set(''), 5000);
  }

  async copy() {
    const context = this.context();

    if (!context || !this.canExport()) return;

    try {
      await navigator.clipboard.writeText(JSON.stringify(record(context), null, 2));
      this.announce('Setup copied.');
    } catch {
      this.announce('Clipboard unavailable. Save a JSON file instead.');
    }
  }

  saveCSV() {
    const context = this.context(),
      views = this.exportViews();

    if (context && views.length) download('cosmos-workbench.csv', csv(context, views), 'text/csv');
  }

  saveExperiment() {
    const context = this.context(),
      state = this.experiment;

    if (!context || !this.canExport()) return;

    const data = {
      ...record(context),
      preset: state.preset(),
      plots: state.plots(),
      series: state.series(),
      demo: state.demo(),
    };

    download('cosmos-experiment.json', JSON.stringify(data, null, 2), 'application/json');
  }

  async load(file?: File) {
    if (!file) return;

    try {
      if (file.size > 8_000_000) throw new Error('Choose an experiment smaller than 8 MB.');

      const session = parseSession(await file.text());

      this.experiment.load(session);

      this.announce('Settings loaded. Results will be recalculated.');
    } catch (error) {
      this.announce(error instanceof Error ? error.message : 'Could not open this file.');
    }
  }
}
