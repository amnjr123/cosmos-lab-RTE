import { Component, ChangeDetectionStrategy, computed, signal, output } from '@angular/core';

@Component({
  selector: 'app-overview',
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewComponent {
  readonly navigate = output<string>();
  readonly depth = signal(1);
  readonly percent = computed(() => (100 * Math.exp(-this.depth())).toFixed(1));
}
