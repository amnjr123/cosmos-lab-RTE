/* COSMOS LAB expert workbench: numerical core.
   Models: Beer-Lambert (order 0) and single scattering (order 1) of the steady, scalar RTE.
   SI units everywhere: metres, watts, radians. No interface code in this file.

   Order 0:  F0 = P Int_S rhoS dS Int_D f(th) cos(th)/d^2 exp(-beta l) dA          [th <= FOV]
   Order 1:  F1 = P Int_S rhoS dS Int_V f(ths)/ds^2 e^(-beta l1) sigma_s Phi/(4 pi)
                  Int_D cos(thd)/dd^2 e^(-beta l2) dA dV                            [thd <= FOV]
   f is the emission pattern per steradian (integral 1). Phi has a spherical mean of 1.
   The integrals use two (order 0) or up to four (order 1) sampling strategies combined with the balance heuristic, so the
   1/d^2 singularities near the source and near the detector are cancelled exactly. */
(function (root) {
'use strict';
const PI = Math.PI;

/* ---------- phase functions, spherical mean = 1 ---------- */
const hg = (g, mu) => { const q = 1 + g * g - 2 * g * mu; return (1 - g * g) / (q * Math.sqrt(q)); };
function phaseFn(p) {
  if (p.type === 'iso') return () => 1;
  if (p.type === 'rayleigh') return mu => 0.75 * (1 + mu * mu);
  if (p.type === 'hg') return mu => hg(p.g, mu);
  if (p.type === 'dhg') return mu => p.a * hg(p.g1, mu) + (1 - p.a) * hg(p.g2, mu);
  if (p.type === 'table') {            // nodes at theta = pi t^2, uniform in t; log interpolation
    const L = p.log, n = L.length - 1;
    return mu => {
      const th = mu > 0.999 ? 2 * Math.asin(Math.sqrt(Math.max(0, (1 - mu) / 2))) : Math.acos(Math.max(-1, mu));
      const u = Math.sqrt(th / PI) * n, i = Math.min(n - 1, u | 0);
      return Math.exp(L[i] + (u - i) * (L[i + 1] - L[i]));
    };
  }
  throw new Error('Unknown phase function: ' + p.type);
}
/* Piecewise-constant sampler close to Phi; its own exact pdf is used, so it adds no bias */
function sampler(Phi, n = 2048) {
  const om = Float64Array.from({ length: n + 1 }, (_, i) => 2 * Math.sin(PI * (i / n) ** 2 / 2) ** 2), cdf = new Float64Array(n + 1);   // om = 1 - mu
  for (let i = 0; i < n; i++) cdf[i + 1] = cdf[i] + (Phi(1 - om[i]) + Phi(1 - om[i + 1])) / 2 * (om[i + 1] - om[i]);
  const tot = cdf[n];
  return {
    pdf: mu => { const o = Math.max(0, 1 - mu), i = Math.min(n - 1, Math.sqrt(2 * Math.asin(Math.min(1, Math.sqrt(o / 2))) / PI) * n | 0); return (cdf[i + 1] - cdf[i]) / tot / (2 * PI * (om[i + 1] - om[i])); },
    omega: u => { let a = 0, b = n; const t = u * tot; while (b - a > 1) { const m = (a + b) >> 1; if (cdf[m] <= t) a = m; else b = m; } return om[a] + (t - cdf[a]) / (cdf[a + 1] - cdf[a]) * (om[a + 1] - om[a]); }
  };
}
const phaseG = p => p.type === 'hg' ? p.g : p.type === 'dhg' ? p.a * p.g1 + (1 - p.a) * p.g2 : p.type === 'table' ? p.g : 0;

/* ---------- Mie theory for homogeneous spheres in a non-absorbing host ---------- */
function mie(x, mr, mi, cosines) {     // m = mr + i mi, mi >= 0 absorbs
  const nmax = Math.ceil(x + 4.05 * Math.cbrt(x) + 2), mxr = mr * x, mxi = mi * x;
  const nmx = Math.ceil(Math.max(nmax, Math.hypot(mxr, mxi)) + 16);
  const Dr = new Float64Array(nmx + 1), Di = new Float64Array(nmx + 1), m2 = mxr * mxr + mxi * mxi;
  for (let n = nmx; n > 0; n--) {      // D(n-1) = n/mx - 1/(D(n) + n/mx)
    const ar = n * mxr / m2, ai = -n * mxi / m2, br = Dr[n] + ar, bi = Di[n] + ai, q = br * br + bi * bi;
    Dr[n - 1] = ar - br / q; Di[n - 1] = ai + bi / q;
  }
  const K = cosines ? cosines.length : 0, S1r = new Float64Array(K), S1i = new Float64Array(K), S2r = new Float64Array(K), S2i = new Float64Array(K);
  const p0 = new Float64Array(K), p1 = new Float64Array(K).fill(1);
  let psi0 = Math.cos(x), psi1 = Math.sin(x), chi0 = -Math.sin(x), chi1 = Math.cos(x);
  let qe = 0, qs = 0, gs = 0, par = 0, pai = 0, pbr = 0, pbi = 0;
  const mm = mr * mr + mi * mi;
  for (let n = 1; n <= nmax; n++) {
    const psi = (2 * n - 1) * psi1 / x - psi0, chi = (2 * n - 1) * chi1 / x - chi0;
    // a: t = D/m + n/x ; b: t = D m + n/x ; coefficient = (t psi - psi1)/(t xi - xi1), xi = psi - i chi
    const coef = (tr, ti) => {
      const nr = tr * psi - psi1, ni = ti * psi, dr = tr * psi + ti * chi - psi1, di = ti * psi - tr * chi + chi1, q = dr * dr + di * di;
      return [(nr * dr + ni * di) / q, (ni * dr - nr * di) / q];
    };
    const [ar, ai] = coef((Dr[n] * mr + Di[n] * mi) / mm + n / x, (Di[n] * mr - Dr[n] * mi) / mm);
    const [br, bi] = coef(Dr[n] * mr - Di[n] * mi + n / x, Dr[n] * mi + Di[n] * mr);
    qe += (2 * n + 1) * (ar + br); qs += (2 * n + 1) * (ar * ar + ai * ai + br * br + bi * bi);
    gs += (2 * n + 1) / (n * (n + 1)) * (ar * br + ai * bi);
    if (n > 1) gs += (n - 1) * (n + 1) / n * (par * ar + pai * ai + pbr * br + pbi * bi);
    const f = (2 * n + 1) / (n * (n + 1));
    for (let k = 0; k < K; k++) {
      const c = cosines[k], pi1 = p1[k], tau = n * c * pi1 - (n + 1) * p0[k];
      S1r[k] += f * (ar * pi1 + br * tau); S1i[k] += f * (ai * pi1 + bi * tau);
      S2r[k] += f * (ar * tau + br * pi1); S2i[k] += f * (ai * tau + bi * pi1);
      const nx = ((2 * n + 1) * c * pi1 - (n + 1) * p0[k]) / n; p0[k] = pi1; p1[k] = nx;
    }
    par = ar; pai = ai; pbr = br; pbi = bi; psi0 = psi1; psi1 = psi; chi0 = chi1; chi1 = chi;
  }
  const S = new Float64Array(K);
  for (let k = 0; k < K; k++) S[k] = (S1r[k] ** 2 + S1i[k] ** 2 + S2r[k] ** 2 + S2i[k] ** 2) / 2;
  return { qext: 2 * qe / (x * x), qsca: 2 * qs / (x * x), g: 2 * gs / qs, S };
}

/* Size-averaged properties. sizes: {type:'mono',d} | {type:'lognormal',d,gsd} | {type:'table',d[],w[]} with w = dN/dlnD */
function bulk(o) {
  const lam = o.lambda / o.nHost, N = o.nSize || 400, K = o.nAngle || 1000;
  let D = [], w = [];
  if (o.sizes.type === 'mono') { D = [o.sizes.d]; w = [1]; }
  else if (o.sizes.type === 'lognormal') {
    const s = Math.log(o.sizes.gsd), c = Math.log(o.sizes.d), a = c - 4.5 * s, b = c + 3 * s * s + 4.5 * s;
    for (let i = 0; i < N; i++) { const u = a + (b - a) * i / (N - 1); D.push(Math.exp(u)); w.push(Math.exp(-((u - c) ** 2) / (2 * s * s)) * (i === 0 || i === N - 1 ? 0.5 : 1)); }
  } else {                               // piecewise linear in ln D
    const ld = o.sizes.d.map(Math.log), a = ld[0], b = ld[ld.length - 1]; let j = 0;
    for (let i = 0; i < N; i++) {
      const u = a + (b - a) * i / (N - 1); while (j < ld.length - 2 && u > ld[j + 1]) j++;
      const t = (u - ld[j]) / (ld[j + 1] - ld[j]); D.push(Math.exp(u));
      w.push(Math.max(0, o.sizes.w[j] + t * (o.sizes.w[j + 1] - o.sizes.w[j])) * (i === 0 || i === N - 1 ? 0.5 : 1));
    }
  }
  const cs = o.noPhase ? null : Float64Array.from({ length: K + 1 }, (_, k) => Math.cos(PI * (k / K) ** 2));
  let sw = 0, ce = 0, csca = 0, gg = 0, v = 0, a3 = 0, a2 = 0, xmax = 0; const P = new Float64Array(K + 1);
  for (let i = 0; i < D.length; i++) {
    if (!w[i]) continue;
    const r = D[i] / 2, x = 2 * PI * r / lam, m = mie(x, o.n / o.nHost, o.k / o.nHost, cs), ar = PI * r * r;
    xmax = Math.max(xmax, x); sw += w[i]; ce += w[i] * ar * m.qext; csca += w[i] * ar * m.qsca; gg += w[i] * ar * m.qsca * m.g;
    v += w[i] * 4 / 3 * PI * r ** 3; a3 += w[i] * r ** 3; a2 += w[i] * r * r;
    if (cs) for (let k = 0; k <= K; k++) P[k] += w[i] * m.S[k];
  }
  const res = { cext: ce / sw, csca: csca / sw, volume: v / sw, g: gg / csca, omega: o.k === 0 ? 1 : Math.min(1, csca / ce), reff: a3 / a2, xmax };
  if (cs) {
    const kw = lam / (2 * PI), log = new Float64Array(K + 1);      // Phi = 4 pi k^-2 <S11> / <Csca>
    for (let k = 0; k <= K; k++) log[k] = Math.log(Math.max(1e-300, 4 * PI * kw * kw * P[k] / csca));
    res.phase = { type: 'table', log, g: res.g };
  }
  return res;
}

/* ---------- geometry ---------- */
const area = s => s.shape === 'disk' ? PI * s.r * s.r : s.shape === 'ring' ? PI * (s.r * s.r - s.rin * s.rin) : s.shape === 'rect' ? s.w * s.h : 0;
function samplePoint(s, u, v) {
  if (s.shape === 'point') return [0, 0];
  if (s.shape === 'rect') return [(u - 0.5) * s.w, (v - 0.5) * s.h];
  const a = 2 * PI * v;
  const r = s.shape === 'gauss' ? s.r * Math.sqrt(-Math.log(1 - u * (1 - 1e-12)) / 2) : Math.sqrt((s.shape === 'ring' ? s.rin * s.rin : 0) * (1 - u) + s.r * s.r * u);
  return [r * Math.cos(a), r * Math.sin(a)];
}
function density(s, x, y) {              // probability per m^2 of emission at (x, y)
  const q = x * x + y * y;
  if (s.shape === 'gauss') return 2 / (PI * s.r * s.r) * Math.exp(-2 * q / (s.r * s.r));   // r = 1/e^2 radius
  if (s.shape === 'rect') return Math.abs(x) <= s.w / 2 && Math.abs(y) <= s.h / 2 ? 1 / area(s) : 0;
  return q <= s.r * s.r && (s.shape !== 'ring' || q >= s.rin * s.rin) ? 1 / area(s) : 0;
}

/* ---------- transfer ---------- */
const ALPHA = (() => { let p = 1.5; for (let i = 0; i < 60; i++) p = Math.pow(1 + p, 1 / 8); return Array.from({ length: 7 }, (_, i) => 1 / Math.pow(p, i + 1)); })();
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* c: {source, det:{shape,r,rin,w,h,x,y,fov}, L, z1, z2, omega, phase}; taus: increasing list.
   Returns fluxes for unit source power, with standard errors from independent random shifts. */
function transfer(c, taus, o = {}) {
  const n = o.n || 8192, R = o.reps || 8, S = c.source, D = c.det, H = c.z2 - c.z1, L = c.L, T = taus.length;
  const coll = S.emission === 'collimated', lamb = S.emission === 'lambert', Ad = area(D), cF = Math.cos(D.fov), s2F = Math.sin(D.fov) ** 2;
  if (coll && S.shape === 'point') throw new Error('A point source cannot be collimated. Use a cone.');
  const c0 = Math.cos(S.theta0 || 0), oneMinus = 2 * Math.sin((S.theta0 || 0) / 2) ** 2, fCone = 1 / (2 * PI * oneMinus);
  const f = cs => lamb ? Math.max(0, cs) / PI : cs >= c0 - 1e-15 ? fCone : 0;
  const Phi = phaseFn(c.phase), smp = sampler(Phi), rand = rng(o.seed || 20260107), nb = o.bins || 0, k0 = o.k0 || 0;
  const f0 = [], f1 = [], fv = [], ang = nb ? new Float64Array(nb) : null, dep = nb ? new Float64Array(nb) : null, angD = nb ? new Float64Array(nb) : null;
  const paths = [], u = new Float64Array(7);
  /* depth sampling: half uniform, a quarter concentrated toward each end plane */
  const size = a => 0.3 * Math.sqrt(a / PI), aD = size(Ad), aS = S.shape === 'point' ? 1e-3 * H : size(S.shape === 'gauss' ? PI * S.r * S.r : area(S));
  const lD = Math.log((L - c.z1 + aD) / (L - c.z2 + aD)), lS = Math.log((c.z2 + aS) / (c.z1 + aS));
  const depthOf = v => v < 0.5 ? c.z1 + H * 2 * v : v < 0.75 ? L + aD - (L - c.z2 + aD) * Math.exp((4 * v - 2) * lD) : (c.z1 + aS) * Math.exp((4 * v - 3) * lS) - aS;
  /* strategy E: scattering point near the straight line from source point to detector point */
  const spread = coll ? 0 : 2 * Math.asin(Math.sqrt(Math.min(1, smp.omega(0.5) / 2))) + 1e-6, sE = z => spread * z * (L - z) / L + 1e-9 * L;
  const pE_ = (sx, sy, px, py, pz, dx, dy) => { const t = pz / L, a = px - sx - (dx - sx) * t, b = py - sy - (dy - sy) * t, g = sE(pz), q = a * a + b * b + g * g; return g * g / (PI * q * q); };
  const pz_ = z => 0.5 / H + 0.25 / ((L - z + aD) * lD) + 0.25 / ((z + aS) * lS);
  for (let rep = 0; rep < R; rep++) {
    const sh = Array.from({ length: 7 }, rand), a0 = new Float64Array(T), a1 = new Float64Array(T); let av = 0;
    const add0 = (w, cs) => { av += w; for (let t = 0; t < T; t++) a0[t] += w * Math.exp(-taus[t] / cs); if (nb) angD[Math.min(nb - 1, Math.acos(Math.min(1, cs)) / D.fov * nb | 0)] += w * Math.exp(-taus[k0] / cs); };
    // order 1 contribution at scattering point (px,py,pz), detector point (dx,dy)
    const add1 = (sx, sy, px, py, pz, q, dx, dy) => {
      let sX = px - sx, sY = py - sy, dsI = 1, cs = 1, src, pA;
      if (coll) { src = density(S, px, py); if (!src) return; sX = sY = 0; pA = src * q / Ad; }
      else { const d2 = sX * sX + sY * sY + pz * pz; dsI = 1 / Math.sqrt(d2); cs = pz * dsI; const e = f(cs); if (!e) return; src = e / d2; pA = src * cs * q / Ad; }
      const eX = dx - px, eY = dy - py, eZ = L - pz, dd2 = eX * eX + eY * eY + eZ * eZ, ddI = 1 / Math.sqrt(dd2), cd = eZ * ddI;
      if (cd < cF || cd <= 0) return;
      const pB = cd * cd / (PI * s2F * dd2) * q / Ad;
      let mu = coll ? cd : (sX * eX + sY * eY + pz * eZ) * dsI * ddI; mu = mu > 1 ? 1 : mu < -1 ? -1 : mu;
      const w = src * Phi(mu) / (4 * PI) * cd / dd2 / (pA + pB + pA * Ad * smp.pdf(mu) * cd / dd2 + (coll ? 0 : q / Ad * pE_(sx, sy, px, py, pz, dx, dy))) * c.omega / H, l = ((pz - c.z1) / cs + (c.z2 - pz) / cd) / H;
      if (!(w > 0)) return;
      for (let t = 0; t < T; t++) a1[t] += w * taus[t] * Math.exp(-taus[t] * l);
      if (nb) { const e = w * taus[k0] * Math.exp(-taus[k0] * l); ang[Math.min(nb - 1, Math.acos(cd) / D.fov * nb | 0)] += e; dep[Math.min(nb - 1, (pz - c.z1) / H * nb | 0)] += e; }
      if (o.paths && paths.length < o.paths) paths.push([coll ? px : sx, coll ? py : sy, px, py, pz, dx, dy, w * taus[k0] * Math.exp(-taus[k0] * l)]);
    };
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 7; k++) u[k] = (sh[k] + (i + 1) * ALPHA[k]) % 1;
      const s = samplePoint(S, u[0], u[1]), dp = samplePoint(D, u[2], u[3]), dx = dp[0] + D.x, dy = dp[1] + D.y, pz = Math.min(c.z2, Math.max(c.z1, depthOf(u[4]))), q = pz_(pz);
      /* order 0 and order 1, strategy A: follow the emitted direction */
      let cs = 1, tx = 0, ty = 0;
      if (!coll) { cs = lamb ? Math.sqrt(1 - u[5]) : 1 - u[5] * oneMinus; const tg = Math.sqrt(Math.max(0, 1 - cs * cs)) / cs, a = 2 * PI * u[6]; tx = tg * Math.cos(a); ty = tg * Math.sin(a); }
      const hx = s[0] + tx * L, hy = s[1] + ty * L;
      if (cs > 1e-9 && cs >= cF && density(D, hx - D.x, hy - D.y)) { const K = coll ? density(S, hx, hy) : f(cs) * cs ** 3 / (L * L); add0(K / (K + 1 / Ad), cs); }
      if (cs > 1e-9) add1(s[0], s[1], s[0] + tx * pz, s[1] + ty * pz, pz, q, dx, dy);
      /* order 1, strategy C: also draw the scattered direction from the phase function */
      if (cs > 1e-9) {
        const om = smp.omega(u[2]), mu = 1 - om, st = Math.sqrt(Math.max(0, om * (2 - om))), a = 2 * PI * u[3], ca = st * Math.cos(a), sa = st * Math.sin(a);
        const ix = tx * cs, iy = ty * cs, sn = Math.hypot(ix, iy); let ox, oy, oz;
        if (sn < 1e-9) { ox = ca; oy = sa; oz = mu; } else { ox = ca * ix * cs / sn - sa * iy / sn + ix * mu; oy = ca * iy * cs / sn + sa * ix / sn + iy * mu; oz = -ca * sn + cs * mu; }
        if (oz > 1e-9) { const px = s[0] + tx * pz, py = s[1] + ty * pz, k = (L - pz) / oz, ex = px + ox * k, ey = py + oy * k; if (density(D, ex - D.x, ey - D.y)) add1(s[0], s[1], px, py, pz, q, ex, ey); }
      }
      if (!coll) { const g = sE(pz) * Math.sqrt(u[5] / (1 - u[5] * (1 - 1e-12))), a = 2 * PI * u[6], t = pz / L; add1(s[0], s[1], s[0] + (dx - s[0]) * t + g * Math.cos(a), s[1] + (dy - s[1]) * t + g * Math.sin(a), pz, q, dx, dy); }
      /* strategy B: start from the detector */
      if (coll) { const K = density(S, dx, dy); if (K) add0(K / (K + 1 / Ad), 1); }
      else { const ex = dx - s[0], ey = dy - s[1], cd0 = L / Math.sqrt(ex * ex + ey * ey + L * L), K = f(cd0) * cd0 ** 3 / (L * L); if (K && cd0 >= cF) add0(K / (K + 1 / Ad), cd0); }
      const sn2 = u[5] * s2F, cd = Math.sqrt(1 - sn2), a = 2 * PI * u[6], g = Math.sqrt(sn2) / cd * (L - pz);
      if (cd > 1e-9) add1(s[0], s[1], dx + g * Math.cos(a), dy + g * Math.sin(a), pz, q, dx, dy);
    }
    fv.push(av / n); f0.push(a0.map(v => v / n)); f1.push(a1.map(v => v / n));
  }
  const stat = (A, t) => { let m = 0, q = 0; for (const r of A) m += t < 0 ? r : r[t]; m /= R; for (const r of A) q += ((t < 0 ? r : r[t]) - m) ** 2; return [m, Math.sqrt(q / (R * (R - 1)))]; };
  const scale = nb && 1 / (n * R);
  return {
    taus: Array.from(taus), vac: stat(fv, -1), bl: Array.from(taus, (_, t) => stat(f0, t)), ss: Array.from(taus, (_, t) => stat(f1, t)),
    ang: nb && Array.from(ang, v => v * scale), angDirect: nb && Array.from(angD, v => v * scale), depth: nb && Array.from(dep, v => v * scale), paths
  };
}

/* Size of the orders that are NOT calculated: F2+F3+... estimated as F1 (exp(k omega tau) - 1), k = 0.42, or 0.7 for wide emitters.
   k is the envelope of 180 Monte Carlo runs, then tested on 120 other setups. An indicator, not a result. */
function missing(f0, f1, wt, wide) { if (!(f1 > 0)) return 0; const m = f1 * Math.expm1((wide ? 0.7 : 0.42) * wt); return m / (f0 + f1 + m); }

/* Largest tau with (model/vacuum) = T on a decreasing table; null outside it */
function invert(taus, y, T) {
  if (!(T > 0) || T > y[0] * (1 + 1e-9)) return null;
  for (let i = 1; i < y.length; i++) if (y[i] <= T) { const a = Math.log(y[i - 1]), b = Math.log(y[i]); return taus[i - 1] + (a - Math.log(T)) / (a - b) * (taus[i] - taus[i - 1]); }
  return null;
}
const decreasing = y => y.every((v, i) => !i || v < y[i - 1]);

const api = { hg, sampler, phaseFn, phaseG, mie, bulk, area, density, samplePoint, transfer, missing, invert, decreasing };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
