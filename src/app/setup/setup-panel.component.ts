import { Component, computed, inject, signal } from '@angular/core';
import { ParameterFieldComponent } from './parameter-field.component';
import { ExperimentService } from './experiment.service';
import { fields } from './fields';
import { SimulationService } from '../simulation.service';
import { Core } from '../physics';
import { sig, pct, num } from '../format';

@Component({
  selector: 'app-setup',
  imports: [ParameterFieldComponent],
  templateUrl: './setup-panel.component.html',
})
export class SetupPanelComponent {
  readonly experiment = inject(ExperimentService);
  readonly simulation = inject(SimulationService);
  readonly active = signal('src');
  readonly fields = fields;
  readonly groups = [
    {
      key: 'src',
      tab: 'Source',
      title: 'Source',
      intro: 'Set the color, strength and spread of the light.',
      help: 'Wavelength sets the color. Power is the energy emitted per second. A collimated beam stays parallel. A cone widens by the half-angle on each side. A Lambertian source sends more power forward than sideways.',
    },
    {
      key: 'med',
      tab: 'Medium',
      title: 'Medium',
      intro: 'Describe the cloud between the source and detector.',
      help: 'Optical depth τ is extinction β multiplied by the distance in the cloud. Along a straight axial path, τ = 1 leaves about 37% of the direct light. Albedo ω is the fraction of interactions that scatter light. The rest absorb it. Extinction β = κ + σₛ combines absorption and scattering.',
    },
    {
      key: 'gr',
      tab: 'Particles',
      title: 'Particles and phase function',
      intro: 'Choose how particles redirect light.',
      help: 'A phase function gives the relative chance of scattering in each direction. Positive g favors forward scattering. HG uses one average direction, double HG mixes two lobes, and Mie uses sphere sizes and refractive indices. For a custom formula, enter x in µm and coefficients such as a = 10. For a table, list increasing sizes and their weights.',
    },
    {
      key: 'det',
      tab: 'Detector',
      title: 'Detector',
      intro: 'Set the area and angles that collect light.',
      help: 'A wider field of view accepts rays arriving from farther off axis. Moving the detector sideways can exclude the direct beam. Responsivity converts detected power into electric current in amperes per watt.',
    },
  ] as const;
  hasError(key: Exclude<keyof typeof fields, 'ret'>) {
    return fields[key].some((field) => this.experiment.prepared().errors[field.key]);
  }
  readonly preview = computed(() => {
    const table = this.experiment.prepared().grains;
    if (!table) return null;
    const max = Math.max(...table.y);
    const first = table.x[0],
      last = table.x.at(-1)!;
    const x = (value: number) => 6 + (318 * Math.log(value / first)) / Math.log(last / first);
    const points = table.x.map((v, i) => x(v) + ',' + (83 - (77 * table.y[i]) / max)).join(' ');
    return { points, first: sig(first), last: sig(last) };
  });
  readonly derived = computed(() => {
    const context = this.simulation.context();
    if (!context) return null;
    const { S, c, m } = context;
    const { bulk, mom, omega, beta } = m.md;
    const radius =
      c.source.shape === 'point'
        ? 0
        : c.source.shape === 'rect'
          ? Math.max(c.source.w, c.source.h) / 2
          : c.source.r;
    return {
      src:
        S.emission === 'cone'
          ? 'Full divergence ' +
            sig(2 * c.source.theta0 * 1000) +
            ' mrad. Beam radius at detector ' +
            sig((radius + c.L * Math.tan(c.source.theta0)) * 1000) +
            ' mm.'
          : S.emission === 'collimated'
            ? 'The beam keeps its size along the path.'
            : 'Radiance is the same in every direction.',
      med:
        'κ = ' +
        sig(beta * (1 - omega)) +
        ' m⁻¹, σₛ = ' +
        sig(beta * omega) +
        ' m⁻¹, ω = ' +
        sig(omega) +
        '.' +
        (m.md.mec !== undefined
          ? ' Mass extinction ' +
            sig(m.md.mec / 1000) +
            ' m²/g, ' +
            sig(m.md.N! * 1e-6) +
            ' particles/cm³.'
          : ''),
      gr:
        'g = ' +
        sig(m.md.g) +
        '. ' +
        pct(m.c5) +
        ' of scattered energy lies within 5° of the beam.' +
        (bulk
          ? ' Effective radius ' +
            sig(bulk.reff * 1e6) +
            ' µm. Mie albedo ' +
            sig(bulk.omega) +
            (S.mode !== 'particles' ? ' (using the medium albedo ' + sig(omega) + ').' : '.')
          : '') +
        (mom?.dhg
          ? ' Double HG fit gives g₁ = ' +
            sig(mom.dhg.g1) +
            ', g₂ = ' +
            sig(mom.dhg.g2) +
            ', α = ' +
            sig(mom.dhg.a) +
            '.'
          : ''),
      det:
        'Area ' +
        sig(Core.area(c.det) * 1e6) +
        ' mm². Field of view ' +
        sig(2 * Math.PI * (1 - Math.cos((num(S.fov) * Math.PI) / 180))) +
        ' sr.',
    };
  });
}
