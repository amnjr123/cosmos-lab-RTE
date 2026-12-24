import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { cartesianGeometry, polarGeometry } from './chart-geometry';
import { type ChartView, significant } from './visual-models';

@Component({
  selector: 'app-chart',
  templateUrl: './chart.component.html',
  styleUrl: './chart.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ChartComponent {
  readonly view = input.required<ChartView>();
  readonly table = input(false);
  readonly width = signal(520);
  readonly significant = significant;
  readonly axes = computed(() =>
    this.view().polar || this.table() ? null : cartesianGeometry(this.view(), this.width()),
  );
  readonly polar = computed(() =>
    this.view().polar && !this.table() ? polarGeometry(this.view(), this.width()) : null,
  );
  readonly position = linkedSignal({ source: this.axes, computation: (): number | null => null });
  readonly hover = computed(() => {
    const pixel = this.position();
    return pixel === null ? null : this.axes()?.hover(pixel);
  });

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement;
    effect((onCleanup) => {
      const observer = new ResizeObserver(([entry]) => {
        const width = entry.contentRect.width;
        if (width > 0) this.width.set(Math.max(260, Math.round(width)));
      });
      observer.observe(host);
      onCleanup(() => observer.disconnect());
    });
  }
  inspect(event: PointerEvent) {
    const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    this.position.set(((event.clientX - rect.left) * this.width()) / rect.width);
  }
}
