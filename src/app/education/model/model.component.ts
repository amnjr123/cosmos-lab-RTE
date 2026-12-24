import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  inject,
  signal,
  ViewEncapsulation,
  OnDestroy,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type { EducationContext } from '../education-context';
import { sizeChart, phaseChart, sizeCaption } from './distributions';
import { drawPath, pathDetails } from './path-diagram';
import {
  type Order,
  derivations,
  formula,
  symbols,
  stepRelation,
  phaseEquation,
  sizeEquation,
} from './equations';

@Component({
  selector: 'app-model',
  templateUrl: './model.component.html',
  styleUrl: './model.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelComponent implements OnDestroy {
  readonly context = input.required<EducationContext>();
  readonly order = signal<Order>('ss');
  readonly step = signal(0);
  readonly angle = signal(42);
  readonly playing = signal(false);
  private timer?: number;

  readonly lesson = computed(() => derivations[this.order()]);
  readonly current = computed(() => this.lesson().steps[this.step()]);
  readonly showAngle = computed(
    () => this.order() === 'ss' && this.step() >= 3 && this.step() <= 6,
  );
  readonly details = computed(() => pathDetails(this.context(), this.angle()));
  readonly symbolTable = computed(() => symbols(this.context()));
  readonly sizes = computed(() => sizeChart(this.context()));
  readonly polar = computed(() => phaseChart(this.context()));
  readonly caption = computed(() => sizeCaption(this.context()));
  readonly phase = computed(() => phaseEquation(this.context().m.phase.type));
  readonly anisotropy = computed(() => {
    const { m, sig } = this.context();
    return m.md.bulk
      ? 'Your particles give g = ' + sig(m.md.bulk.g) + '.'
      : 'The example dust gives g = 0.853.';
  });
  readonly flux = computed(() => {
    const { m, P, watts, sig } = this.context();
    const direct = m.r.bl[0][0] * P;
    const scattered = m.r.ss[0][0] * P;
    return {
      direct: watts(direct),
      scattered: watts(scattered),
      total: watts(direct + scattered),
      uncertainty:
        scattered > 0 ? ' ± ' + sig((196 * m.r.ss[0][1]) / m.r.ss[0][0], 2) + '% (95%)' : '',
    };
  });

  // Angular strips MathML and SVG from HTML. Only use generated diagrams and equations here.
  // Free-text formulas and imported data never become markup.
  private readonly sanitizer = inject(DomSanitizer);
  readonly equation = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(formula(this.lesson(), this.step() + 1)),
  );
  readonly relation = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(stepRelation(this.order(), this.step())),
  );
  readonly diagram = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(drawPath(this.order(), this.step(), this.angle())),
  );
  readonly distribution = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(sizeEquation(this.context())),
  );
  readonly phaseFormula = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.phase().equation),
  );

  select(index: number, order: Order = this.order()) {
    this.stop();
    this.order.set(order);
    this.step.set(index);
  }
  togglePlay() {
    if (this.playing()) return this.stop();
    this.step.set(0);
    this.playing.set(true);
    this.timer = window.setInterval(() => {
      if (this.step() === this.lesson().steps.length - 1) return this.stop();
      this.step.update((value) => value + 1);
    }, 4500);
  }
  private stop() {
    window.clearInterval(this.timer);
    this.playing.set(false);
  }
  ngOnDestroy() {
    this.stop();
  }
}
