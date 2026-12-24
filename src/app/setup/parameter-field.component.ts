import { Component, computed, inject, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { num } from '../format';
import { ExperimentService } from './experiment.service';
import type { Field } from './fields';

@Component({
  selector: 'app-parameter-field',
  imports: [ReactiveFormsModule],
  templateUrl: './parameter-field.component.html',
})
export class ParameterFieldComponent {
  readonly field = input.required<Field>();
  readonly experiment = inject(ExperimentService);
  readonly label = computed(() => {
    const label = this.field().label;
    return typeof label === 'function' ? label(this.experiment.values()) : label;
  });
  readonly error = computed(() => this.experiment.prepared().errors[this.field().key]);
  readonly control = computed(() => this.experiment.controls[this.field().key]);
  readonly position = computed(() => {
    const range = this.field().range;
    if (!range) return 0;
    const [min, max, log] = range;
    const value = num(this.experiment.values()[this.field().key]) || 0;
    return (
      1000 *
      (log
        ? Math.log(Math.max(min, value) / min) / Math.log(max / min)
        : (value - min) / (max - min))
    );
  });
  slide(position: string) {
    const [min, max, log] = this.field().range!;
    const fraction = Number(position) / 1000;
    const value = log ? min * (max / min) ** fraction : min + (max - min) * fraction;
    this.control().setValue(String(+value.toPrecision(3)));
  }
  step(event: KeyboardEvent) {
    const field = this.field();
    const value = num(this.control().value);
    if (!['ArrowUp', 'ArrowDown'].includes(event.key) || !isFinite(value)) return;
    event.preventDefault();
    const step = 10 ** Math.floor(Math.log10(Math.abs(value) || 1) - 1);
    const next = value + (event.key === 'ArrowUp' ? step : -step);
    this.control().setValue(
      String(+Math.min(field.max!, Math.max(field.min!, next)).toPrecision(6)),
    );
  }
}
