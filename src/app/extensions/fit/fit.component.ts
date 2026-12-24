import { Component, computed, signal } from '@angular/core';
import { download } from '../../exports';
import { sig } from '../../format';
import { ChartComponent } from '../../visuals/chart.component';
import { demoData, fitCSV, fitExtinction } from './fit';

@Component({
  selector: 'app-fit',
  templateUrl: './fit.component.html',
  styleUrl: './fit.component.scss',
  imports: [ChartComponent],
})
export class FitComponent {
  readonly sig = sig;
  readonly text = signal(demoData);
  readonly demo = computed(() => this.text() === demoData);
  readonly fileError = signal('');
  readonly residualMode = signal(false);
  readonly analysis = computed(() => {
    const text = this.text();
    if (!text.trim()) return { fit: null, error: '' };
    try {
      return { fit: fitExtinction(text), error: '' };
    } catch (e) {
      return { fit: null, error: e instanceof Error ? e.message : 'Check your measurements.' };
    }
  });
  private revision = 0;

  replace(text: string) {
    this.revision++;
    this.fileError.set('');
    this.text.set(text);
  }
  example() {
    this.replace(demoData);
  }

  async load(file?: File) {
    if (!file) return;
    const revision = ++this.revision;
    this.fileError.set('');
    try {
      if (file.size > 2_000_000) throw new Error('Choose a file up to 2 MB.');
      const content = await file.text();
      if (this.revision === revision) this.replace(content);
    } catch (error) {
      if (this.revision === revision)
        this.fileError.set(error instanceof Error ? error.message : 'Cannot read this file.');
    }
  }

  save() {
    const { fit } = this.analysis();
    if (fit) download('cosmos-transmission-fit.csv', fitCSV(fit, this.demo()), 'text/csv');
  }
}
