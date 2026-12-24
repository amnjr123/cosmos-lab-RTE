import { Core } from '../physics';
import type { EducationContext } from '../education/education-context';
import { pct, watts, sig, num } from '../format';
import type { Parameters } from '../setup/parameters';

export const wide = (s: Parameters) =>
  s.emission === 'lambert' || (s.emission === 'cone' && num(s.theta) > 45);

export function interpret({ m, P, c, S }: EducationContext) {
  const direct = m.r.bl[0][0] * P,
    scattered = m.r.ss[0][0] * P;
  const total = direct + scattered;
  const share = total ? scattered / total : 0;
  const vacuum = m.r.vac[0] * P;
  const missing = Core.missing(direct, scattered, m.tau * m.md.omega, wide(S));
  const current = num(S.resp) * total;
  const source = c.source;
  const comparable =
    source.shape === 'disk' &&
    source.emission === 'cone' &&
    c.det.shape === 'disk' &&
    c.z1 === 0 &&
    c.z2 === c.L;
  let message =
    direct === 0
      ? 'Only scattered light arrives.'
      : scattered === 0
        ? 'No scattered light reaches the detector in this calculation.'
        : 'Scattering accounts for at least ' + pct(share) + ' of the signal.';
  if (total === 0)
    message = 'No light reaches the detector in this calculation. Check the alignment.';
  else if (missing < 0.05)
    message +=
      share < 0.01
        ? ' Beer–Lambert is likely sufficient here.'
        : ' Higher orders are estimated below 5%.';
  else if (missing < 0.2)
    message += ' Higher orders could add about ' + pct(missing) + ' of the signal.';
  else message += ' A multiple-scattering model is needed for a reliable estimate.';
  return {
    message,
    warning: !total || missing >= 0.05,
    reference: comparable
      ? 'Disk and cone geometry used in the Nejjari et al. comparison.'
      : 'For checks on this geometry, see Method and checks.',
    direct: watts(direct),
    scattered: watts(scattered),
    total: watts(total),
    depth: sig(m.tau, 4),
    beta: sig(m.md.beta, 4),
    transmission: vacuum ? 'Transmittance ' + sig(direct / vacuum, 4) : 'No direct reference',
    uncertainty: scattered
      ? '± ' + pct((1.96 * m.r.ss[0][1]) / m.r.ss[0][0]) + ' numerical, 95%'
      : '',
    output:
      num(S.resp) > 0
        ? 'Current ' + watts(current).replace('W', 'A')
        : vacuum
          ? 'Transmittance ' + sig(total / vacuum, 4)
          : '',
  };
}

export function physicalWarnings({ m, c, S }: EducationContext) {
  const notes: string[] = [];
  const source = c.source;
  if (source.emission === 'collimated') {
    const radius =
      source.shape === 'rect'
        ? Math.min(source.w, source.h) / 2
        : source.shape === 'ring'
          ? source.r - source.rin
          : source.r;
    const angle = c.lambda / (Math.PI * radius * (S.mode === 'particles' ? num(S.nHost) : 1));
    if (angle * c.L > 0.2 * radius)
      notes.push(
        'Diffraction could widen this beam by about ' +
          sig(angle * c.L * 1000) +
          ' mm. Try a diverging cone with a ' +
          sig((angle * 180) / Math.PI) +
          '° half-angle.',
      );
  }
  if (c.lambda > 3e-6)
    notes.push('Above 3 µm, thermal emission may matter. The calculation excludes this effect.');
  if ((m.md.fv ?? 0) > 0.01)
    notes.push(
      'At a volume fraction of ' + pct(m.md.fv!) + ', independent scattering may be unreliable.',
    );
  if (S.mode === 'particles' && num(S.nHost) > 1)
    notes.push(
      'Angles are inside the host medium. Reflection and refraction at windows are excluded.',
    );
  if (S.mode === 'particles' && num(S.k) > 0 && m.md.omega < 0.5)
    notes.push('Absorption dominates. Check the absorption index k.');
  if (m.tau * m.md.omega < 0.001)
    notes.push('Very little light scatters. The visible beam is a guide.');
  if (c.lambda < 380e-9 || c.lambda > 760e-9)
    notes.push('This wavelength is invisible. The beam uses a marker color.');
  return notes;
}
