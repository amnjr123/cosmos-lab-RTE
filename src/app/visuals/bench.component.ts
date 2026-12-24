import {
  linkedSignal,
  AfterViewInit,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
  viewChildren,
  ViewEncapsulation,
} from '@angular/core';
import type { Source, Detector } from '../physics';
import type { createScene, Labels } from './bench-scene';
import { radians, significant, type VisualContext } from './visual-models';

export function wavelengthColor(nm: number): [number, number, number] {
  // approximate sRGB colour of a wavelength; outside the visible range a marker colour
  if (nm < 380) return [0.5, 0.3, 1];
  if (nm > 760) return [1, 0.12, 0.16];
  const k = (a: number, b: number) => (nm - a) / (b - a);
  const c =
    nm < 440
      ? [k(440, 380), 0, 1]
      : nm < 490
        ? [0, k(440, 490), 1]
        : nm < 510
          ? [0, 1, k(510, 490)]
          : nm < 580
            ? [k(510, 580), 1, 0]
            : nm < 645
              ? [1, k(645, 580), 0]
              : [1, 0, 0];
  const f = nm < 420 ? 0.45 + 0.55 * k(380, 420) : nm > 700 ? 0.5 + 0.5 * k(760, 700) : 1;
  return c.map((v) => Math.max(0.04, v * f)) as [number, number, number];
}

function aperture(shape: Source | Detector) {
  switch (shape.shape) {
    case 'rect':
      return significant(shape.w * 1000) + ' × ' + significant(shape.h * 1000) + ' mm rectangle';
    case 'point':
      return 'Point';
    default:
      return (
        significant(2 * shape.r * 1000) +
        ' mm ' +
        (shape.shape === 'gauss' ? 'Gaussian spot' : shape.shape)
      );
  }
}

@Component({
  selector: 'app-bench',
  templateUrl: './bench.component.html',
  styleUrl: './bench.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class BenchComponent implements AfterViewInit {
  readonly context = input.required<VisualContext | null>();
  // Keep the bench dimensions stable during the calculation debounce. We hide
  // the old drawing while the form and the rendered setup disagree.
  readonly displayed = linkedSignal<VisualContext | null, VisualContext | null>({
    source: this.context,
    computation: (current, previous) => current ?? previous?.value ?? null,
  });
  readonly scene = signal<ReturnType<typeof createScene> | null>(null);
  readonly magnification = signal('');
  readonly ready = computed(() => !!this.displayed() && !!this.scene() && !!this.magnification());
  readonly status = signal('Preparing the 3D bench. You can read the calculations below.');
  readonly labelIds = ['source', 'medium', 'detector'] as const;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly tags = viewChildren<ElementRef<HTMLElement>>('tag');
  private readonly destroy = inject(DestroyRef);

  readonly labels = computed(() => {
    const context = this.displayed();
    if (!context)
      return {
        source: { title: '', detail: '' },
        medium: { title: '', detail: '' },
        detector: { title: '', detail: '' },
      };
    const { c, m } = context;
    return {
      source: {
        title: 'Source',
        detail: aperture(c.source) + ', ' + significant(c.lambda * 1e9, 5) + ' nm',
      },
      medium: {
        title: 'τ = ' + significant(m.tau),
        detail: 'ω = ' + significant(m.md.omega) + ', g = ' + significant(m.md.g),
      },
      detector: {
        title: 'Detector',
        detail: aperture(c.det) + ', ±' + significant(c.det.fov / radians) + '°',
      },
    };
  });
  readonly scatters = computed(() => {
    const m = this.displayed()?.m;
    return !!m && m.tau > 0 && m.md.omega > 0;
  });
  readonly absorbs = computed(() => {
    const m = this.displayed()?.m;
    return !!m && m.tau > 0 && m.md.omega < 1;
  });

  // All direct rays fit only if even the most oblique one reaches the active area.
  readonly misses = computed(() => {
    const c = this.displayed()?.c;
    if (!c) return false;
    const s = c.source,
      d = c.det;
    if (s.shape === 'gauss' || d.shape === 'ring' || s.emission === 'lambert') return true;
    const radius = s.shape === 'point' ? 0 : s.shape === 'rect' ? Math.hypot(s.w, s.h) / 2 : s.r;
    const angle = s.emission === 'cone' ? s.theta0 : 0;
    const clearance = d.shape === 'rect' ? Math.min(d.w, d.h) / 2 : d.r;
    return angle > d.fov || Math.hypot(d.x, d.y) + radius + c.L * Math.tan(angle) > clearance;
  });

  constructor() {
    effect(() => {
      const scene = this.scene(),
        context = this.displayed();
      if (!scene || !context) return;
      const { c, m } = context,
        vac = m.r.vac[0];
      const scale = scene.update({
        c: { ...c, omega: m.md.omega },
        tau: m.tau,
        phase: m.phase,
        pick: m.pick,
        rgb: wavelengthColor(c.lambda * 1e9),
        vac,
        rel: vac > 0 ? (m.r.bl[0][0] + m.r.ss[0][0]) / vac : 0.05,
      });
      this.magnification.set(
        scale >= 10 ? Math.round(scale).toLocaleString('en') : significant(scale, 2),
      );
    });
  }

  async ngAfterViewInit() {
    try {
      const { createScene } = await import('./bench-scene');
      if (this.destroy.destroyed) return;
      const canvas = this.canvas().nativeElement;
      const scene = createScene(canvas, (positions) => this.positionLabels(canvas, positions));
      const resize = new ResizeObserver(() => scene.redraw());
      resize.observe(canvas);
      this.scene.set(scene);
      this.destroy.onDestroy(() => {
        resize.disconnect();
        scene.dispose();
      });
    } catch {
      this.status.set(
        'The 3D view is unavailable in this browser. You can still use the calculations and plots.',
      );
    }
  }

  private positionLabels(canvas: HTMLCanvasElement, positions: Labels) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    this.tags().forEach(({ nativeElement: tag }, index) => {
      const [x, y] = positions[this.labelIds[index]];
      const edge = tag.offsetWidth / 2 + 6;
      tag.style.left = Math.min(w - edge, Math.max(edge, x * w)) + 'px';
      tag.style.top = Math.max(tag.offsetHeight + 6, y * h) + 'px';
    });
  }
}
