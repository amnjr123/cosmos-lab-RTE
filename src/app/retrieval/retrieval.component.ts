import { Component, inject, computed, signal } from '@angular/core';
import { SimulationService } from '../simulation.service';
import { ExperimentService } from '../setup/experiment.service';
import { ParameterFieldComponent } from '../setup/parameter-field.component';
import { fields } from '../setup/fields';
import { ChartComponent } from '../visuals';
import { estimate, seriesResults, example } from './retrieval';

@Component({
  selector: 'app-retrieval',
  imports: [ParameterFieldComponent, ChartComponent],
  templateUrl: './retrieval.component.html',
})
export class RetrievalComponent {
  readonly experiment = inject(ExperimentService);
  readonly simulation = inject(SimulationService);
  readonly fields = fields.ret;
  readonly over = signal(false);
  readonly readError = signal('');
  readonly problem = computed(() => {
    if (this.fields.some((f) => this.experiment.prepared().errors[f.key]))
      return 'Check the highlighted measurement fields.';
    const curve = this.simulation.curve();
    if (!curve || !this.simulation.context())
      return this.simulation.failure() || 'Computing the transmission curve…';
    return curve.vac > 0
      ? ''
      : 'No direct light reaches the detector. Align the source and detector for a reference measurement.';
  });
  readonly result = computed(() =>
    this.problem() ? null : estimate(this.simulation.curve()!, this.experiment.values()),
  );
  readonly series = computed(() =>
    this.problem()
      ? null
      : seriesResults(this.simulation.curve()!, this.experiment.values(), this.experiment.series()),
  );
  setSeries(text: string, demo = false) {
    this.readError.set('');
    this.experiment.series.set(text);
    this.experiment.demo.set(demo);
  }
  loadExample() {
    if (!this.problem())
      this.setSeries(example(this.simulation.curve()!, this.experiment.values()), true);
  }
  async read(file?: File) {
    if (!file) return;
    if (file.size > 2_000_000) {
      this.readError.set('Please choose a file smaller than 2 MB.');
      return;
    }
    try {
      this.setSeries(await file.text());
    } catch {
      this.readError.set('The file could not be read.');
    }
  }
  drop(event: DragEvent) {
    event.preventDefault();
    this.over.set(false);
    this.read(event.dataTransfer?.files[0]);
  }
}
