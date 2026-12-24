import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  MAX_ASYMMETRY,
  MAX_COLLISIONS,
  MAX_LAYER_DEPTH,
  MAX_LAYERS,
  type Layer,
  type LayerReply,
  type LayerRequest,
  type LayerResult,
} from './layer-transport';

@Component({
  selector: 'app-layers',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './layers.component.html',
  styleUrl: './layers.component.scss',
})
export class LayersComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private worker?: Worker;
  readonly maxLayers = MAX_LAYERS;
  readonly maxCollisions = MAX_COLLISIONS;
  readonly layers = this.fb.array([
    this.layerControls({ tau: 0.6, omega: 0.95, g: 0.8 }),
    this.layerControls({ tau: 1.2, omega: 0.8, g: 0.3 }),
  ]);
  readonly form = this.fb.group({
    layers: this.layers,
    histories: this.fb.control(20000),
    seed: this.fb.control(42, [
      Validators.required,
      Validators.min(0),
      Validators.max(4294967295),
      Validators.pattern(/^\d+$/),
    ]),
  });
  readonly busy = signal(false);
  readonly result = signal<LayerResult | null>(null);
  readonly failure = signal('');
  readonly outcomes = computed(() => {
    const r = this.result();
    if (!r) return [];
    return [
      { name: 'Transmitted', hint: 'Reached the far side', color: 'var(--beam)', ...r.transmitted },
      { name: 'Reflected', hint: 'Returned to the source side', color: '#70acff', ...r.reflected },
      { name: 'Absorbed', hint: 'Lost inside the layers', color: '#dda7ff', ...r.absorbed },
    ];
  });
  constructor() {
    // Editing any input invalidates both a pending run and its displayed results.
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.clear());
  }
  ngOnInit() {
    this.run();
  }
  ngOnDestroy() {
    this.stop();
  }

  private layerControls({ tau, omega, g }: Layer) {
    const range = (minimum: number, maximum: number) => [
      Validators.required,
      Validators.min(minimum),
      Validators.max(maximum),
    ];
    return this.fb.group({
      tau: this.fb.control(tau, range(0, MAX_LAYER_DEPTH)),
      omega: this.fb.control(omega, range(0, 1)),
      g: this.fb.control(g, range(-MAX_ASYMMETRY, MAX_ASYMMETRY)),
    });
  }
  add() {
    if (this.layers.length < MAX_LAYERS)
      this.layers.push(this.layerControls({ tau: 0.5, omega: 0.9, g: 0.5 }));
  }
  remove(i: number) {
    if (this.layers.length > 1) this.layers.removeAt(i);
  }
  percent(fraction: number) {
    if (fraction > 0 && fraction < 0.00005) return '<0.005%';
    if (fraction < 1 && fraction > 0.99995) return '>99.995%';
    return (100 * fraction).toFixed(2) + '%';
  }

  private stop() {
    this.worker?.terminate();
    this.worker = undefined;
    this.busy.set(false);
  }
  private clear() {
    this.stop();
    this.result.set(null);
    this.failure.set('');
  }
  run() {
    this.clear();
    if (this.form.invalid) return;
    const request: LayerRequest = this.form.getRawValue();
    try {
      const worker = new Worker(new URL('./layers.worker', import.meta.url), { type: 'module' });
      this.worker = worker;
      this.busy.set(true);
      worker.onmessage = ({ data }: MessageEvent<LayerReply>) => {
        if (this.worker !== worker) return;
        this.stop();
        if ('error' in data) this.failure.set(data.error);
        else this.result.set(data);
      };
      worker.onerror = worker.onmessageerror = () => {
        if (this.worker !== worker) return;
        this.stop();
        this.failure.set('The simulation stopped. Run it again or try a smaller photon count.');
      };
      worker.postMessage(request);
    } catch {
      this.stop();
      this.failure.set('The browser could not start the layer simulation.');
    }
  }
}
