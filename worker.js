/* Runs the numerical core away from the page. Every message is a plain setup in SI units. */
importScripts('core.js', 'grains.js');
const mieKey = p => JSON.stringify(p), cache = new Map();
function bulk(p) { const k = mieKey(p); if (!cache.has(k)) { if (cache.size > 60) cache.clear(); cache.set(k, Core.bulk(p)); } return cache.get(k); }

/* Turns a description of the medium into beta, omega, phase function */
/* what the grain sizes give: the averaged Mie phase function, or a simpler function with the same moments */
const momCache = new WeakMap();
function fromSizes(m, lambda, quick) {
  const p = { lambda, nHost: m.nHost, n: m.n, k: m.k, sizes: m.sizes }; if (quick) { p.nSize = 160; p.nAngle = 500; }
  const b = bulk(p); let mom = momCache.get(b); if (!mom) momCache.set(b, mom = Grains.moments(b.phase));
  if (m.want === 'dhg' && !mom.dhg) throw new Error('No double Henyey–Greenstein function has the same moments as these particles. Choose Mie or Henyey–Greenstein.');
  return { b, mom, phase: m.want === 'hg' ? { type: 'hg', g: b.g } : m.want === 'dhg' ? mom.dhg : b.phase };
}
function medium(m, lambda, H, quick) {
  const z = m.sized ? fromSizes(m, lambda, quick) : null;
  if (m.mode !== 'particles') return { beta: m.mode === 'tau' ? m.tau / H : m.mode === 'coef' ? m.kappa + m.sigma : m.mass * m.mec, omega: m.mode === 'coef' ? (m.kappa + m.sigma > 0 ? m.sigma / (m.kappa + m.sigma) : 0) : m.omega, phase: z ? z.phase : m.phase, g: z ? z.b.g : Core.phaseG(m.phase), bulk: z && z.b, mom: z && z.mom };
  const b = z.b, N = m.conc.type === 'number' ? m.conc.v : m.conc.type === 'mass' ? m.conc.v / (m.rho * b.volume) : m.conc.v / b.volume;
  return { beta: N * b.cext, omega: b.omega, phase: z.phase, g: b.g, bulk: b, mom: z.mom, N, fv: N * b.volume, mec: b.cext / (m.rho * b.volume) };
}
const setup = (c, md) => ({ source: c.source, det: c.det, L: c.L, z1: c.z1, z2: c.z2, omega: md.omega, phase: md.phase });

function vary(c, key, v) {               // one parameter changed; beta stays fixed unless the parameter defines it
  const d = structuredClone(c), S = d.source;
  if (key === 'L') { const full = c.z1 === 0 && c.z2 === c.L; d.L = v; if (full) d.z2 = v; }
  else if (key === 'fov') d.det.fov = v; else if (key === 'theta0') S.theta0 = v; else if (key === 'offset') d.det.x = v;
  else if (key === 'detSize') { const k = v / (d.det.shape === 'rect' ? d.det.w : d.det.r); for (const q of ['r', 'rin', 'w', 'h']) if (d.det[q]) d.det[q] *= k; }
  else if (key === 'srcSize') { const k = v / (S.shape === 'rect' ? S.w : S.r); for (const q of ['r', 'rin', 'w', 'h']) if (S[q]) S[q] *= k; }
  else if (key === 'lambda') d.lambda = v; else if (key === 'diameter') d.medium.sizes.d = v; else if (key === 'g') d.medium.phase = { type: 'hg', g: v };
  return d;
}

onmessage = e => {
  const { id, job, c } = e.data;
  try {
    const H = c.z2 - c.z1, md = medium(c.medium, c.lambda, H);
    if (job === 'point') {
      const tau = md.beta * H, r = Core.transfer(setup(c, md), [tau], { n: 16384, reps: 8, bins: 45, k0: 0, paths: 4000 });
      const K = 241, Phi = Core.phaseFn(md.phase), ph = Array.from({ length: K }, (_, i) => { const t = 180 * (i / (K - 1)) ** 1.6; return [t, Phi(Math.cos(t * Math.PI / 180))]; });
      let cum = 0; const c5 = (() => { let s = 0; const M = 3000; for (let i = 0; i < M; i++) { const a = 5 * Math.PI / 180 * (i / M) ** 2, b = 5 * Math.PI / 180 * ((i + 1) / M) ** 2; s += Phi(Math.cos((a + b) / 2)) * 2 * Math.sin((a + b) / 2) * Math.sin((b - a) / 2) / 2; } return s; })();
      // pick arriving paths in proportion to their weight, so the drawing is a fair sample
      const P = r.paths, tot = P.reduce((s, p) => s + p[7], 0), pick = []; if (tot > 0) { let acc = 0, k = 0; for (const p of P) { acc += p[7]; while (k < 24 && acc / tot > (k + 0.5) / 24) { pick.push(p.slice(0, 7)); k++; } } }
      delete r.paths; const { bulk: b, phase, ...rest } = md;
      postMessage({ id, job, r, tau, md: { ...rest, bulk: b && { ...b, phase: undefined } }, phase: md.phase, ph, c5, pick });
    } else if (job === 'sweep') {
      const { key, xs } = e.data, rows = [];
      if (key === 'tau') {
        const T = Core.transfer(setup(c, md), xs, { n: 4096, reps: 8 });
        xs.forEach((x, i) => rows.push({ x, tau: x, beta: x / H, omega: md.omega, g: md.g, vac: T.vac[0], bl: T.bl[i], ss: T.ss[i] }));
      } else for (const x of xs) {
        const d = vary(c, key, x), h = d.z2 - d.z1, mie = key === 'lambda' || key === 'diameter', m = mie ? medium(d.medium, d.lambda, h, true) : { ...md, phase: key === 'g' ? d.medium.phase : md.phase, g: key === 'g' ? x : md.g };
        const t = m.beta * h, T = Core.transfer(setup(d, m), [t], { n: 2048, reps: 8 });
        rows.push({ x, tau: t, beta: m.beta, omega: m.omega, g: m.g, vac: T.vac[0], bl: T.bl[0], ss: T.ss[0] });
      }
      postMessage({ id, job, key, rows });
    } else if (job === 'retrieve') {
      const taus = Array.from({ length: 121 }, (_, i) => 14 * (i / 120) ** 2);
      const T = Core.transfer(setup(c, md), taus, { n: 8192, reps: 8 }), v = T.vac[0];
      postMessage({ id, job, taus, bl: T.bl.map(q => q[0] / v), tot: T.bl.map((q, i) => (q[0] + T.ss[i][0]) / v), ss: T.ss.map(q => q[0] / v), H, vac: v, omega: md.omega, mec: c.medium.mode === 'mass' ? c.medium.mec : md.mec });
    }
  } catch (err) { postMessage({ id, job, error: err.message }); }
};
