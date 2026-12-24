import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  afterEveryRender,
} from '@angular/core';
import type { EducationContext } from './education-context';
import { OverviewComponent } from './overview/overview.component';
import { ModelComponent } from './model/model.component';
import { CalculationComponent } from './calculation/calculation.component';
import { MethodComponent } from './method/method.component';

@Component({
  selector: 'app-education',
  imports: [OverviewComponent, ModelComponent, CalculationComponent, MethodComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(click)': 'followCitation($event)' },
  template: `
    @switch (mode()) {
      @case ('home') {
        <app-overview (navigate)="navigate.emit($event)" />
      }
      @case ('method') {
        <app-method />
      }
      @case ('model') {
        @if (context(); as setup) {
          <app-model [context]="setup" />
        }
      }
      @case ('calc') {
        @if (context(); as setup) {
          <app-calculation [context]="setup" />
        }
      }
    }
    @if ((mode() === 'model' || mode() === 'calc') && !context()) {
      <div role="status" style="padding: 2rem">
        <p>
          This page needs a completed calculation. If a result does not appear, check your
          parameters.
        </p>
        <button (click)="navigate.emit('predict')">Check inputs</button>
      </div>
    }
  `,
})
export class EducationComponent {
  readonly mode = input.required<string>();
  readonly context = input<EducationContext | null>();
  readonly navigate = output<string>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private pendingReference: string | undefined;

  constructor() {
    // A citation can change pages while a worker is still computing.
    afterEveryRender(() => {
      if (!this.pendingReference || this.mode() !== 'model') return;
      const list = this.host.nativeElement.querySelectorAll<HTMLElement>('.refs li');
      const target = Array.from(list).find((entry) => entry.id === this.pendingReference);
      if (!target) return;
      list.forEach((entry) => entry.classList.toggle('on', entry === target));
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'center' });
      this.pendingReference = undefined;
    });
  }

  followCitation(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const reference = event.target.closest('a.cite')?.getAttribute('data-ref');
    if (!reference) return;
    event.preventDefault();
    this.pendingReference = 'ref-' + reference;
    if (this.mode() !== 'model') this.navigate.emit('model');
  }
}
