import { Component, computed, input } from '@angular/core';
import type { EducationContext } from '../education/education-context';
import { interpret } from './prediction';

@Component({
  selector: 'app-results',
  host: { style: 'display:contents' },
  template: ` @let result = summary();
    <dl class="read" id="read" aria-live="polite">
      <div>
        <dt class="sr-only">Interpretation</dt>
        <dd class="verdict" id="verdict">
          <span aria-hidden="true" [class.warning]="result.warning">{{
            result.warning ? '△' : '✓'
          }}</span>
          <span
            >{{ result.message }}<small>{{ result.reference }}</small></span
          >
        </dd>
      </div>
      <div>
        <dt><i style="background:var(--bl)"></i>Beer–Lambert</dt>
        <dd id="r-bl">{{ result.direct }}</dd>
        <small>{{ result.transmission }}</small>
      </div>
      <div>
        <dt><i style="background:var(--sca)"></i>Scattered once</dt>
        <dd id="r-ss">{{ result.scattered }}</dd>
        <small>{{ result.uncertainty }}</small>
      </div>
      <div>
        <dt><i style="background:var(--tot)"></i>Sum of both</dt>
        <dd id="r-tot">{{ result.total }}</dd>
        <small>{{ result.output }}</small>
      </div>
      <div>
        <dt>Optical depth τ</dt>
        <dd id="r-tau">{{ result.depth }}</dd>
        <small>β = {{ result.beta }} m⁻¹</small>
      </div>
    </dl>`,
})
export class ResultsComponent {
  readonly context = input.required<EducationContext>();
  readonly summary = computed(() => interpret(this.context()));
}
