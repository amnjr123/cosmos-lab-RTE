import { computed, inject, Injectable, signal } from '@angular/core';
import type { EducationContext } from './education/education-context';
import type { RetrievalResult, SimulationResponse } from './physics';
import { ExperimentService } from './setup/experiment.service';
import { num, sig, watts } from './format';

@Injectable()
export class SimulationService {
  private readonly experiment = inject(ExperimentService);
  private latest = signal<EducationContext | null>(null);
  readonly context = computed(() => {
    const value = this.latest();
    // The user can edit a field before a queued worker reply reaches the browser.
    return value?.S === this.experiment.values() ? value : null;
  });
  readonly curve = signal<RetrievalResult | null>(null);
  readonly failure = signal('');
  private worker?: Worker;
  private sequence = 0;
  private pending = false;

  /** Called from the workbench effect. Keep the Mie cache when a job has finished. */
  calculate(retrieve: boolean) {
    const S = this.experiment.values();
    const { setup: c, grains, message } = this.experiment.prepared();
    const id = ++this.sequence;
    this.failure.set(message);
    this.curve.set(null);
    this.latest.set(null);
    if (this.pending) this.terminate();
    if (!c) return;
    const timer = setTimeout(() => {
      try {
        this.worker ??= new Worker(new URL('./workers/simulation.worker', import.meta.url), {
          type: 'module',
        });
        const fail = (reason: string) => {
          if (id !== this.sequence) return;
          this.failure.set(reason);
          this.terminate();
        };
        this.worker.onerror = () =>
          fail('The calculation worker stopped. Reload the page to try again.');
        this.worker.onmessageerror = () => fail('Could not read the calculation result.');
        this.worker.onmessage = ({ data }: MessageEvent<SimulationResponse>) => {
          if (data.id !== this.sequence) return;
          if ('error' in data) return fail(data.error);
          if (data.job === 'point') {
            this.latest.set({ S, c, grains, m: data, P: num(S.power) * 1e-3, sig, watts });
            this.pending = retrieve;
          } else if (data.job === 'retrieve') {
            this.curve.set(data);
            this.pending = false;
          }
        };
        this.pending = true;
        this.worker.postMessage({ id, job: 'point', c });
        if (retrieve) this.worker.postMessage({ id, job: 'retrieve', c });
      } catch {
        this.failure.set('Unable to start the browser calculation worker.');
        this.terminate();
      }
    }, 90);
    return () => clearTimeout(timer);
  }
  private terminate() {
    this.worker?.terminate();
    this.worker = undefined;
    this.pending = false;
  }
  ngOnDestroy() {
    this.terminate();
  }
}
