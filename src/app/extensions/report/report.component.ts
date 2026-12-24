import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import type { EducationContext } from '../../education/education-context';
import { sig } from '../../format';
import { comparison, MAX_PINS, parsePins, snapshot, STORAGE_KEY, type Snapshot } from './snapshot';

@Component({
  selector: 'app-report',
  imports: [DatePipe],
  templateUrl: './report.component.html',
  styleUrl: './report.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportComponent {
  readonly context = input.required<EducationContext>();
  readonly navigate = output<string>();
  readonly sig = sig;
  readonly limit = MAX_PINS;
  readonly message = signal('');
  readonly pins = signal<Snapshot[]>(this.readPins());
  readonly current = computed(() => snapshot(this.context(), 'Current setup'));
  readonly rows = computed(() => comparison([this.current(), ...this.pins()]));

  private readPins() {
    try {
      return parsePins(localStorage.getItem(STORAGE_KEY));
    } catch {
      this.message.set(
        'Browser storage is unavailable. Leave this page open to keep your comparison.',
      );
      return [];
    }
  }

  private updatePins(next: Snapshot[], confirmation: string) {
    this.pins.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      this.message.set(confirmation);
    } catch {
      this.message.set(
        'The comparison could not be saved in this browser. Print it before leaving this page.',
      );
    }
  }

  pin(input: HTMLInputElement) {
    if (this.pins().length >= MAX_PINS) return;
    const names = this.pins().map((run) => run.name.toLowerCase());
    let suffix = 1;
    while (names.includes('setup ' + suffix)) suffix++;
    const name = input.value.trim() || 'Setup ' + suffix;
    if (names.includes(name.toLowerCase()) || name.toLowerCase() === 'current setup') {
      this.message.set('Choose a unique name so the setups are easy to tell apart.');
      input.focus();
      return;
    }
    this.updatePins(
      [...this.pins(), { ...this.current(), name }],
      name + ' pinned for comparison.',
    );
    input.value = '';
  }

  remove(run: Snapshot) {
    this.updatePins(
      this.pins().filter((item) => item !== run),
      run.name + ' removed.',
    );
  }
  print() {
    window.print();
  }
}
