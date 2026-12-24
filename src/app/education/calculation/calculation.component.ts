import {
  Component,
  ChangeDetectionStrategy,
  ViewEncapsulation,
  signal,
  computed,
  input,
  inject,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type { EducationContext } from '../education-context';
import { calculationSteps } from './calculation-steps';

@Component({
  selector: 'app-calculation',
  templateUrl: './calculation.component.html',
  styleUrl: './calculation.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalculationComponent {
  readonly context = input.required<EducationContext>();
  readonly example = computed(() => calculationSteps(this.context()));
  private readonly sanitizer = inject(DomSanitizer);
  readonly sections = computed(() => {
    const { direct, scattered } = this.example();
    // Only the two hard-coded MathML expressions need to bypass HTML filtering.
    return [
      { id: 'c-bl', title: 'Beer–Lambert and light that never interacts', ...direct },
      { id: 'c-ss', title: 'Single scattering and light deflected exactly once', ...scattered },
    ].map((section) => ({
      ...section,
      formula: this.sanitizer.bypassSecurityTrustHtml(section.equation),
    }));
  });
  readonly feedback = signal('');
  readonly solver = signal('Loading…');

  async copy() {
    try {
      await navigator.clipboard.writeText(this.example().source);
      this.feedback.set('Copied Python to the clipboard.');
    } catch {
      this.feedback.set(
        'Clipboard access is unavailable. Select the program below or save the file.',
      );
    }
  }
  save() {
    const data = new Blob([this.example().source], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(data);
    link.download = 'detector_flux.py';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  async ngOnInit() {
    try {
      const response = await fetch('assets/transfer.ts');
      if (!response.ok) throw new Error();
      this.solver.set(await response.text());
    } catch {
      this.solver.set(
        'The source could not be loaded. See src/app/physics/transfer.ts in the project.',
      );
    }
  }
}
