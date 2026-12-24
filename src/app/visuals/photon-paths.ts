import { Core, type Setup } from '../physics';

/* colour shows the fate of the light: direct to the detector, scattered into it, scattered elsewhere, or lost */
export const FATE = {
  direct: [0.12, 0.95, 0.3],
  detected: [1, 0.16, 0.12],
  scattered: [0.25, 0.56, 1],
  missed: [1, 0.78, 0.16],
  absorbed: [0.74, 0.3, 1],
};
export interface TracingState {
  c: Setup & { omega: number };
  k: number; // transverse scale, in scene units per metre
  tau: number;
  pick: number[][];
  vac: number;
  sampler: ReturnType<typeof Core.sampler>;
}

export function createTracer(
  state: TracingState,
  sourceX: number,
  pathLength: number,
  sourceY: number,
) {
  const hitsDetector = (p: number[]) => {
    const q = state.c.det,
      x = p[0] - q.x,
      y = p[1] - q.y,
      r = Math.hypot(x, y);
    return q.shape === 'rect'
      ? Math.abs(x) <= q.w / 2 && Math.abs(y) <= q.h / 2
      : r <= q.r && (q.shape !== 'ring' || r >= q.rin);
  };
  /* one photon, traced with the real laws, in metres */
  const toScene = (p: number[]) => [
    sourceX + (pathLength * p[2]) / state.c.L,
    sourceY + p[1] * state.k,
    -p[0] * state.k,
  ];
  function trace() {
    const c = state.c,
      s = c.source,
      o = Core.samplePoint(s, Math.random(), Math.random()),
      rnd = Math.random;
    let cs =
      s.emission === 'collimated'
        ? 1
        : s.emission === 'lambert'
          ? Math.sqrt(1 - rnd())
          : 1 - rnd() * 2 * Math.sin(s.theta0 / 2) ** 2;
    cs = Math.max(cs, 1e-3);
    const a = 2 * Math.PI * rnd(),
      sn = Math.sqrt(1 - cs * cs),
      d = [sn * Math.cos(a), sn * Math.sin(a), cs],
      points = [[o[0], o[1], 0]],
      at = (p: number[], l: number, q = d) => [p[0] + q[0] * l, p[1] + q[1] * l, p[2] + q[2] * l];
    const beta = state.tau / (c.z2 - c.z1),
      l = beta > 0 ? -Math.log(1 - rnd()) / beta : Infinity,
      p1 = at(points[0], c.z1 / cs + l);
    if (!(p1[2] < c.z2)) {
      const e = at(points[0], c.L / cs);
      points.push(e);
      return finish(points, cs >= Math.cos(c.det.fov) && hitsDetector(e) ? 'direct' : 'missed');
    }
    points.push(p1);
    if (rnd() > c.omega) return finish(points, 'absorbed');
    const om = state.sampler.omega(rnd()),
      mu = 1 - om,
      st = Math.sqrt(Math.max(0, om * (2 - om))),
      f = 2 * Math.PI * rnd(),
      ca = st * Math.cos(f),
      sa = st * Math.sin(f);
    const e =
      sn < 1e-6
        ? [ca, sa, mu]
        : [
            (ca * d[0] * cs) / sn - (sa * d[1]) / sn + d[0] * mu,
            (ca * d[1] * cs) / sn + (sa * d[0]) / sn + d[1] * mu,
            -ca * sn + cs * mu,
          ];
    const l2 = -Math.log(1 - rnd()) / beta,
      out = e[2] > 0 ? (c.z2 - p1[2]) / e[2] : (c.z1 - p1[2]) / e[2],
      end = e[2] > 0 ? (c.L - p1[2]) / e[2] : -p1[2] / e[2];
    const z = at(p1, l2 < out ? l2 : Math.min(end, 4 * c.L), e);
    points.push(z);
    if (l2 < out && rnd() > c.omega) return finish(points, 'absorbed'); // absorbed after one deflection
    return finish(
      points,
      l2 >= out && e[2] > 0 && e[2] >= Math.cos(c.det.fov) && hitsDetector(z)
        ? 'detected'
        : 'scattered',
    );
  }
  function finish(points: number[][], fate: keyof typeof FATE) {
    const q = points.map(toScene);
    for (let i = 1; i < q.length; i++) {
      const r = Math.hypot(q[i][1], q[i][2]);
      if (r > 6) {
        const a = q[i - 1],
          ra = Math.hypot(a[1], a[2]),
          t = r > ra ? Math.min(1, Math.max(0.02, (6 - ra) / (r - ra))) : 1;
        q[i] = a.map((v, j) => v + t * (q[i][j] - v));
      }
    }
    const L = [0];
    for (let i = 1; i < q.length; i++)
      L.push(
        L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2]),
      );
    return { q, L, fate, s: 0, v: 5.2 };
  }
  /* light scattered into the detector is rare, so some photons follow the calculated paths that do arrive */
  const arriving = () => {
    const q = state.pick[Math.floor(Math.random() * state.pick.length)];
    return finish(
      [
        [q[0], q[1], 0],
        [q[2], q[3], q[4]],
        [q[5], q[6], state.c.L],
      ],
      'detected',
    );
  };
  const straight = () => {
    for (let n = 0; n < 60; n++) {
      const a = Core.samplePoint(state.c.source, Math.random(), Math.random()),
        b =
          state.c.source.emission === 'collimated'
            ? a
            : Core.samplePoint(state.c.det, Math.random(), Math.random()).map(
                (v, i) => v + (i ? state.c.det.y : state.c.det.x),
              ),
        L = state.c.L,
        cs = L / Math.hypot(b[0] - a[0], b[1] - a[1], L),
        e = state.c.source.emission;
      if (
        cs >= Math.cos(state.c.det.fov) &&
        hitsDetector(b) &&
        (e !== 'cone' || cs >= Math.cos(state.c.source.theta0))
      )
        return finish(
          [
            [a[0], a[1], 0],
            [b[0], b[1], L],
          ],
          'direct',
        );
    }
    return trace();
  };
  const fresh = (i: number) =>
    i < 16 && state.pick.length ? arriving() : i < 30 && state.vac > 0 ? straight() : trace();
  return { fresh, straight, toScene };
}

export type Photon = ReturnType<ReturnType<typeof createTracer>['fresh']>;
export const along = (p: Photon, s: number) => {
  s = Math.max(0, Math.min(s, p.L[p.L.length - 1]));
  let i = 1;
  while (i < p.L.length - 1 && s > p.L[i]) i++;
  const t = (s - p.L[i - 1]) / Math.max(1e-9, p.L[i] - p.L[i - 1]);
  return p.q[i - 1].map((v, j) => v + t * (p.q[i][j] - v));
};
