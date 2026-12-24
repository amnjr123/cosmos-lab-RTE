/* COSMOS LAB expert workbench: numerical core.
   Models: Beer-Lambert (order 0) and single scattering (order 1) of the steady, scalar RTE.
   SI units everywhere: metres, watts, radians. No interface code in this file.

   Order 0:  F0 = P Int_S rhoS dS Int_D f(th) cos(th)/d^2 exp(-beta l) dA          [th <= FOV]
   Order 1:  F1 = P Int_S rhoS dS Int_V f(ths)/ds^2 e^(-beta l1) sigma_s Phi/(4 pi)
                  Int_D cos(thd)/dd^2 e^(-beta l2) dA dV                            [thd <= FOV]
   f is the emission pattern per steradian (integral 1). Phi has a spherical mean of 1.
   The integrals use two (order 0) or up to four (order 1) sampling strategies combined with the balance heuristic, so the
   1/d^2 singularities near the source and near the detector are cancelled exactly. */

import { area, density, samplePoint } from './geometry';
import { phaseFn, sampler } from './phase';
import type { Estimate, TransportSetup, TransferOptions, WeightedPath } from './types';

const PI = Math.PI;
interface TransferResult<Histogram> {
  taus: number[];
  vac: Estimate;
  bl: Estimate[];
  ss: Estimate[];
  ang: Histogram;
  angDirect: Histogram;
  depth: Histogram;
  paths: WeightedPath[];
}

/** Estimate uncertainty between independent shifts, not between correlated rays within a shift. */
function summarize(values: number[]): Estimate {
  const count = values.length;
  const mean = values.reduce((sum, value) => sum + value, 0) / count;
  const squaredError = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return [mean, Math.sqrt(squaredError / (count * (count - 1)))];
}
/* ---------- transfer ---------- */
// A 7D low-discrepancy sequence with one independent translation per repetition.
const ALPHA = (() => {
  let p = 1.5;
  for (let i = 0; i < 60; i++) p = Math.pow(1 + p, 1 / 8);
  return Array.from({ length: 7 }, (_, i) => 1 / Math.pow(p, i + 1));
})();
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* c: {source, det:{shape,r,rin,w,h,x,y,fov}, L, z1, z2, omega, phase}; taus: increasing list.
   Returns fluxes for unit source power, with standard errors from independent random shifts. */
export function transfer<B extends number>(
  c: TransportSetup,
  taus: number[],
  o: TransferOptions & { bins: B },
): TransferResult<0 extends B ? 0 | number[] : number[]>;
export function transfer(
  c: TransportSetup,
  taus: number[],
  o?: TransferOptions,
): TransferResult<number[] | 0>;
export function transfer(
  c: TransportSetup,
  taus: number[],
  o: TransferOptions = {},
): TransferResult<number[] | 0> {
  const n = o.n || 8192,
    replicates = o.reps || 8,
    S = c.source,
    D = c.det,
    H = c.z2 - c.z1,
    L = c.L,
    depthCount = taus.length;
  const collimated = S.emission === 'collimated',
    lambertian = S.emission === 'lambert',
    detectorArea = area(D),
    minArrivalCos = Math.cos(D.fov),
    sinSquaredFov = Math.sin(D.fov) ** 2;
  if (collimated && S.shape === 'point')
    throw new Error('A point source cannot be collimated. Use a cone.');
  const minEmissionCos = Math.cos(S.theta0 || 0),
    oneMinus = 2 * Math.sin((S.theta0 || 0) / 2) ** 2,
    fCone = 1 / (2 * PI * oneMinus);
  const f = (emissionCos: number) =>
    lambertian ? Math.max(0, emissionCos) / PI : emissionCos >= minEmissionCos - 1e-15 ? fCone : 0;
  const Phi = phaseFn(c.phase),
    phaseSampler = sampler(Phi),
    rand = rng(o.seed || 20260107),
    binCount = o.bins || 0,
    selectedDepth = o.k0 || 0;
  const directByShift: Float64Array[] = [],
    scatteredByShift: Float64Array[] = [],
    clearByShift: number[] = [],
    ang = new Float64Array(binCount),
    scatteringDepths = new Float64Array(binCount),
    directAngles = new Float64Array(binCount);
  const paths: WeightedPath[] = [],
    u = new Float64Array(7);
  /* depth sampling: half uniform, a quarter concentrated toward each end plane */
  const size = (a: number) => 0.3 * Math.sqrt(a / PI),
    aD = size(detectorArea),
    aS = S.shape === 'point' ? 1e-3 * H : size(S.shape === 'gauss' ? PI * S.r * S.r : area(S));
  const lD = Math.log((L - c.z1 + aD) / (L - c.z2 + aD)),
    lS = Math.log((c.z2 + aS) / (c.z1 + aS));
  const depthOf = (v: number) =>
    v < 0.5
      ? c.z1 + H * 2 * v
      : v < 0.75
        ? L + aD - (L - c.z2 + aD) * Math.exp((4 * v - 2) * lD)
        : (c.z1 + aS) * Math.exp((4 * v - 3) * lS) - aS;
  /* strategy E: scattering point near the straight line from source point to detector point */
  const spread = collimated
      ? 0
      : 2 * Math.asin(Math.sqrt(Math.min(1, phaseSampler.omega(0.5) / 2))) + 1e-6,
    lineSpread = (z: number) => (spread * z * (L - z)) / L + 1e-9 * L;
  const lineDensity = (
    sx: number,
    sy: number,
    px: number,
    py: number,
    pz: number,
    dx: number,
    dy: number,
  ) => {
    const t = pz / L,
      a = px - sx - (dx - sx) * t,
      b = py - sy - (dy - sy) * t,
      g = lineSpread(pz),
      rSquared = a * a + b * b + g * g;
    return (g * g) / (PI * rSquared * rSquared);
  };
  const depthDensity = (z: number) => 0.5 / H + 0.25 / ((L - z + aD) * lD) + 0.25 / ((z + aS) * lS);
  for (let rep = 0; rep < replicates; rep++) {
    const shift = Array.from({ length: 7 }, rand),
      directSum = new Float64Array(depthCount),
      scatteredSum = new Float64Array(depthCount);
    let clearSum = 0;
    const addDirect = (w: number, emissionCos: number) => {
      clearSum += w;
      for (let t = 0; t < depthCount; t++) directSum[t] += w * Math.exp(-taus[t] / emissionCos);
      if (binCount)
        directAngles[
          Math.min(binCount - 1, ((Math.acos(Math.min(1, emissionCos)) / D.fov) * binCount) | 0)
        ] += w * Math.exp(-taus[selectedDepth] / emissionCos);
    };
    // order 1 contribution at scattering point (px,py,pz), detector point (dx,dy)
    const addScattered = (
      sx: number,
      sy: number,
      px: number,
      py: number,
      pz: number,
      depthPdf: number,
      dx: number,
      dy: number,
    ) => {
      let sX = px - sx,
        sY = py - sy,
        inverseSourceDistance = 1,
        emissionCos = 1,
        src,
        pA;
      if (collimated) {
        src = density(S, px, py);
        if (!src) return;
        sX = sY = 0;
        pA = (src * depthPdf) / detectorArea;
      } else {
        const d2 = sX * sX + sY * sY + pz * pz;
        inverseSourceDistance = 1 / Math.sqrt(d2);
        emissionCos = pz * inverseSourceDistance;
        const e = f(emissionCos);
        if (!e) return;
        src = e / d2;
        pA = (src * emissionCos * depthPdf) / detectorArea;
      }
      const eX = dx - px,
        eY = dy - py,
        eZ = L - pz,
        detectorDistanceSquared = eX * eX + eY * eY + eZ * eZ,
        inverseDetectorDistance = 1 / Math.sqrt(detectorDistanceSquared),
        arrivalCos = eZ * inverseDetectorDistance;
      if (arrivalCos < minArrivalCos || arrivalCos <= 0) return;
      const pB =
        (((arrivalCos * arrivalCos) / (PI * sinSquaredFov * detectorDistanceSquared)) * depthPdf) /
        detectorArea;
      let mu = collimated
        ? arrivalCos
        : (sX * eX + sY * eY + pz * eZ) * inverseSourceDistance * inverseDetectorDistance;
      mu = mu > 1 ? 1 : mu < -1 ? -1 : mu;
      // Balance heuristic. The denominator sums all sampling densities at this path
      // (emission, detector, scattered direction, and the straight-line proposal).
      const pC = (pA * detectorArea * phaseSampler.pdf(mu) * arrivalCos) / detectorDistanceSquared;
      const pE = collimated
        ? 0
        : (depthPdf / detectorArea) * lineDensity(sx, sy, px, py, pz, dx, dy);
      const received = (((src * Phi(mu)) / (4 * PI)) * arrivalCos) / detectorDistanceSquared;
      const w = ((received / (pA + pB + pC + pE)) * c.omega) / H;
      // The dimensionless length ℓ counts slab thicknesses along both ray segments.
      const relativeLength = ((pz - c.z1) / emissionCos + (c.z2 - pz) / arrivalCos) / H;
      if (!(w > 0)) return;
      for (let t = 0; t < depthCount; t++)
        scatteredSum[t] += w * taus[t] * Math.exp(-taus[t] * relativeLength);
      if (binCount) {
        const e = w * taus[selectedDepth] * Math.exp(-taus[selectedDepth] * relativeLength);
        ang[Math.min(binCount - 1, ((Math.acos(arrivalCos) / D.fov) * binCount) | 0)] += e;
        scatteringDepths[Math.min(binCount - 1, (((pz - c.z1) / H) * binCount) | 0)] += e;
      }
      if (o.paths && paths.length < o.paths)
        paths.push([
          collimated ? px : sx,
          collimated ? py : sy,
          px,
          py,
          pz,
          dx,
          dy,
          w * taus[selectedDepth] * Math.exp(-taus[selectedDepth] * relativeLength),
        ]);
    };
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 7; k++) u[k] = (shift[k] + (i + 1) * ALPHA[k]) % 1;
      const s = samplePoint(S, u[0], u[1]),
        dp = samplePoint(D, u[2], u[3]),
        dx = dp[0] + D.x,
        dy = dp[1] + D.y,
        pz = Math.min(c.z2, Math.max(c.z1, depthOf(u[4]))),
        depthPdf = depthDensity(pz);
      /* order 0 and order 1, strategy A: follow the emitted direction */
      let emissionCos = 1,
        tx = 0,
        ty = 0;
      if (!collimated) {
        emissionCos = lambertian ? Math.sqrt(1 - u[5]) : 1 - u[5] * oneMinus;
        const tg = Math.sqrt(Math.max(0, 1 - emissionCos * emissionCos)) / emissionCos,
          a = 2 * PI * u[6];
        tx = tg * Math.cos(a);
        ty = tg * Math.sin(a);
      }
      const hx = s[0] + tx * L,
        hy = s[1] + ty * L;
      if (emissionCos > 1e-9 && emissionCos >= minArrivalCos && density(D, hx - D.x, hy - D.y)) {
        const K = collimated ? density(S, hx, hy) : (f(emissionCos) * emissionCos ** 3) / (L * L);
        addDirect(K / (K + 1 / detectorArea), emissionCos);
      }
      if (emissionCos > 1e-9)
        addScattered(s[0], s[1], s[0] + tx * pz, s[1] + ty * pz, pz, depthPdf, dx, dy);
      /* order 1, strategy C: also draw the scattered direction from the phase function */
      if (emissionCos > 1e-9) {
        const om = phaseSampler.omega(u[2]),
          mu = 1 - om,
          st = Math.sqrt(Math.max(0, om * (2 - om))),
          a = 2 * PI * u[3],
          ca = st * Math.cos(a),
          sa = st * Math.sin(a);
        const ix = tx * emissionCos,
          iy = ty * emissionCos,
          sn = Math.hypot(ix, iy);
        let ox, oy, oz;
        if (sn < 1e-9) {
          ox = ca;
          oy = sa;
          oz = mu;
        } else {
          ox = (ca * ix * emissionCos) / sn - (sa * iy) / sn + ix * mu;
          oy = (ca * iy * emissionCos) / sn + (sa * ix) / sn + iy * mu;
          oz = -ca * sn + emissionCos * mu;
        }
        if (oz > 1e-9) {
          const px = s[0] + tx * pz,
            py = s[1] + ty * pz,
            k = (L - pz) / oz,
            ex = px + ox * k,
            ey = py + oy * k;
          if (density(D, ex - D.x, ey - D.y))
            addScattered(s[0], s[1], px, py, pz, depthPdf, ex, ey);
        }
      }
      /* strategy E: sample near the source–detector line */
      if (!collimated) {
        const g = lineSpread(pz) * Math.sqrt(u[5] / (1 - u[5] * (1 - 1e-12))),
          a = 2 * PI * u[6],
          t = pz / L;
        addScattered(
          s[0],
          s[1],
          s[0] + (dx - s[0]) * t + g * Math.cos(a),
          s[1] + (dy - s[1]) * t + g * Math.sin(a),
          pz,
          depthPdf,
          dx,
          dy,
        );
      }
      /* strategy B: start from the detector */
      if (collimated) {
        const K = density(S, dx, dy);
        if (K) addDirect(K / (K + 1 / detectorArea), 1);
      } else {
        const ex = dx - s[0],
          ey = dy - s[1],
          cd0 = L / Math.sqrt(ex * ex + ey * ey + L * L),
          K = (f(cd0) * cd0 ** 3) / (L * L);
        if (K && cd0 >= minArrivalCos) addDirect(K / (K + 1 / detectorArea), cd0);
      }
      const sn2 = u[5] * sinSquaredFov,
        arrivalCos = Math.sqrt(1 - sn2),
        a = 2 * PI * u[6],
        g = (Math.sqrt(sn2) / arrivalCos) * (L - pz);
      if (arrivalCos > 1e-9)
        addScattered(s[0], s[1], dx + g * Math.cos(a), dy + g * Math.sin(a), pz, depthPdf, dx, dy);
    }
    clearByShift.push(clearSum / n);
    directByShift.push(directSum.map((v) => v / n));
    scatteredByShift.push(scatteredSum.map((v) => v / n));
  }
  const scale = binCount && 1 / (n * replicates);
  return {
    taus: Array.from(taus),
    vac: summarize(clearByShift),
    bl: Array.from(taus, (_, t) => summarize(directByShift.map((shift) => shift[t]))),
    ss: Array.from(taus, (_, t) => summarize(scatteredByShift.map((shift) => shift[t]))),
    ang: binCount && Array.from(ang, (v) => v * scale),
    angDirect: binCount && Array.from(directAngles, (v) => v * scale),
    depth: binCount && Array.from(scatteringDepths, (v) => v * scale),
    paths,
  };
}
