/* The optical bench: a 3D drawing driven by the same setup as the calculation.
   Lengths along the path are to scale. Widths are magnified by one common factor, shown on the page.
   Photons are drawn with the real probability laws: free path, albedo, phase function. */

import * as T from 'three';
import { Core, type Phase } from '../physics';
import { along, createTracer, FATE, type Photon, type TracingState } from './photon-paths';

export interface SceneInput {
  c: TracingState['c'];
  tau: number;
  rgb: [number, number, number];
  phase: Phase;
  pick: number[][];
  vac: number;
  rel: number;
}
export type Labels = Record<'source' | 'medium' | 'detector', number[]>;

interface RenderState extends TracingState {
  rel: number;
  color: T.Color;
  R0: number;
  tan: number;
}

export function createScene(canvas: HTMLCanvasElement, onLabels: (labels: Labels) => void) {
  const handlers = new AbortController();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let state: RenderState;
  let tracer: ReturnType<typeof createTracer>;
  let photons: Photon[] = [];
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.setClearColor(0x0b0e10);
  const scene = new T.Scene();
  scene.fog = new T.Fog(0x0b0e10, 15, 34);
  const cam = new T.PerspectiveCamera(30, 2, 0.1, 80),
    sourceY = 0,
    sourceX = -6,
    pathLength = 12;
  let yaw = -0.42,
    pitch = 0.2,
    dist = 20,
    showP = true,
    showD = true,
    t0 = 0,
    vis = true;

  scene.add(new T.HemisphereLight(0x9fb4c4, 0x14181b, 0.55));
  const key = new T.DirectionalLight(0xffffff, 0.75);
  key.position.set(3, 8, 6);
  scene.add(key);
  const rim = new T.DirectionalLight(0x9cc4e6, 0.5);
  rim.position.set(-6, 3, -7);
  scene.add(rim);
  const lampA = new T.PointLight(0xffffff, 1.2, 9),
    lampB = new T.PointLight(0xffffff, 0.6, 6);
  scene.add(lampA, lampB);

  const metal = new T.MeshStandardMaterial({ color: 0x3a434a, roughness: 0.38, metalness: 0.75 }),
    steel = new T.MeshStandardMaterial({ color: 0x9aa5ad, roughness: 0.3, metalness: 0.85 });
  const add = <O extends object>(extra: O) => ({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    ...extra,
  });
  const uniforms = {
    color: { value: new T.Color() },
    tau: { value: 1 },
    z1: { value: 0 },
    z2: { value: 1 },
    R0: { value: 0.1 },
    tan: { value: 0 },
    time: { value: 0 },
    vis: { value: 1 },
    show: { value: 1 },
    gauss: { value: 0 },
    dpr: { value: 1 },
  };
  /* irradiance of the direct beam along the path, compressed (power 0.42) so that weak light stays visible */
  const LAW = `uniform float tau,z1,z2,R0,tan;
    float direct(float s){ float q=clamp((s-z1)/max(1e-6,z2-z1),0.,1.); float r=R0/(R0+s*tan); return pow(exp(-tau*q)*r*r,.42); }`;

  /* beam: nested translucent shells */
  const beamMat = new T.ShaderMaterial(
    add({
      uniforms: uniforms,
      side: T.DoubleSide,
      vertexShader: `attribute float s; attribute float shell; varying float vs,vk; varying vec3 vn,vv; void main(){ vs=s; vk=shell; vec4 p=modelViewMatrix*vec4(position,1.); vn=normalMatrix*normal; vv=-p.xyz; gl_Position=projectionMatrix*p; }`,
      fragmentShader:
        LAW +
        `uniform vec3 color; uniform float vis; varying float vs,vk; varying vec3 vn,vv;
      void main(){ float f=abs(dot(normalize(vn),normalize(vv))); float inside=step(z1-1e-5,vs)*step(vs,z2+1e-5); float b=direct(vs)*mix(.3,vis,inside);
      gl_FragColor=vec4(mix(color,vec3(1.)*max(color.r,color.b),vk*.12*b)*b*pow(f,1.6)*mix(.34,.95,vk),1.); }`,
    }),
  );
  const beam = new T.Mesh(new T.BufferGeometry(), beamMat);
  beam.frustumCulled = false;
  scene.add(beam);

  /* suspended particles, lit by the local direct irradiance */
  const ND = 11000,
    dp = new Float32Array(ND * 3),
    ds = new Float32Array(ND);
  for (let i = 0; i < ND; i++) {
    dp[3 * i] = Math.random();
    dp[3 * i + 1] = Math.random();
    dp[3 * i + 2] = Math.random();
    ds[i] = Math.random();
  }
  const dustGeometry = new T.BufferGeometry();
  dustGeometry.setAttribute('position', new T.BufferAttribute(dp, 3));
  dustGeometry.setAttribute('seed', new T.BufferAttribute(ds, 1));
  const dust = new T.Points(
    dustGeometry,
    new T.ShaderMaterial(
      add({
        uniforms: uniforms,
        vertexShader:
          LAW +
          `attribute float seed; uniform float time,show,dpr,gauss,vis; varying float b; varying float a;
      void main(){ float s=mix(z1,z2,position.x); float y=fract(position.y-time*(.004+.012*seed)); vec3 p=vec3(${sourceX.toFixed(1)}+${pathLength.toFixed(1)}*s, mix(-4.6,4.6,y)+.05*sin(time*.7+seed*40.), mix(-5.5,5.5,position.z)+.07*sin(time*.5+seed*90.));
      float r=length(p.yz), w=R0+s*tan; float in_=gauss>.5?exp(-2.*r*r/(w*w)):1.-smoothstep(w*.92,w*1.06+.015,r); b=direct(s)*in_; a=step(seed,show)*smoothstep(0.,.3,y)*smoothstep(1.,.7,y)*smoothstep(0.,.25,position.z)*smoothstep(1.,.75,position.z);
      vec4 q=modelViewMatrix*vec4(p,1.); gl_PointSize=dpr*(1.7+2.4*fract(seed*7.)+b*2.2)*20./-q.z; gl_Position=projectionMatrix*q; }`,
        fragmentShader: `uniform vec3 color; uniform float vis; varying float b,a; void main(){ float vis2=vis; float d=length(gl_PointCoord-.5)*2.; float k=pow(max(0.,1.-d),1.6); gl_FragColor=vec4((vec3(.55,.62,.68)*.42+color*.10*vis2+mix(color,vec3(1.),.55*b)*b*2.4)*k*a,1.); }`,
      }),
    ),
  );
  dust.frustumCulled = false;
  scene.add(dust);

  /* photons: heads and trails */
  const photonCount = 110,
    segments = 12,
    headPositions = new Float32Array(photonCount * 3),
    headOpacity = new Float32Array(photonCount),
    headSizes = new Float32Array(photonCount),
    headColors = new Float32Array(photonCount * 3),
    trailColors = new Float32Array(photonCount * segments * 6),
    trailPositions = new Float32Array(photonCount * segments * 6),
    trailOpacity = new Float32Array(photonCount * segments * 2);
  const headGeometry = new T.BufferGeometry();
  headGeometry.setAttribute('position', new T.BufferAttribute(headPositions, 3));
  headGeometry.setAttribute('a', new T.BufferAttribute(headOpacity, 1));
  headGeometry.setAttribute('sz', new T.BufferAttribute(headSizes, 1));
  headGeometry.setAttribute('col', new T.BufferAttribute(headColors, 3));
  const heads = new T.Points(
    headGeometry,
    new T.ShaderMaterial(
      add({
        uniforms: uniforms,
        vertexShader: `attribute float a,sz; attribute vec3 col; uniform float dpr; varying float k; varying vec3 color; void main(){ k=a; color=col; vec4 q=modelViewMatrix*vec4(position,1.); gl_PointSize=dpr*sz*20./-q.z; gl_Position=projectionMatrix*q; }`,
        fragmentShader: `varying vec3 color; varying float k; void main(){ float d=length(gl_PointCoord-.5)*2.; float c=pow(max(0.,1.-d),2.2); gl_FragColor=vec4(mix(color,vec3(1.),c*c*.4),min(1.,c*k*1.5)); }`,
      }),
    ),
  );
  heads.material.blending = T.NormalBlending;
  heads.renderOrder = 6;
  heads.frustumCulled = false;
  scene.add(heads);
  const trailGeometry = new T.BufferGeometry();
  trailGeometry.setAttribute('position', new T.BufferAttribute(trailPositions, 3));
  trailGeometry.setAttribute('a', new T.BufferAttribute(trailOpacity, 1));
  trailGeometry.setAttribute('col', new T.BufferAttribute(trailColors, 3));
  const lineMat = new T.ShaderMaterial(
    add({
      uniforms: uniforms,
      vertexShader: `attribute float a; attribute vec3 col; varying float k; varying vec3 color; void main(){ k=a; color=col; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 color; varying float k; void main(){ gl_FragColor=vec4(color,min(1.,k)); }`,
    }),
  );
  lineMat.blending = T.NormalBlending;
  const trails = new T.LineSegments(trailGeometry, lineMat);
  trails.frustumCulled = false;
  trails.renderOrder = 5;
  scene.add(trails);
  const detected = new T.LineSegments(new T.BufferGeometry(), lineMat);
  detected.frustumCulled = false;
  detected.renderOrder = 4;
  scene.add(detected);

  const parts = new T.Group();
  scene.add(parts);
  const flare = new T.Sprite(new T.SpriteMaterial(add({ map: soft() }))),
    spot = new T.Sprite(new T.SpriteMaterial(add({ map: soft() })));
  scene.add(flare, spot);
  function soft() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const q = c.getContext('2d')!,
      r = q.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.18, 'rgba(255,255,255,.55)');
    r.addColorStop(0.5, 'rgba(255,255,255,.12)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    q.fillStyle = r;
    q.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  }

  const shapeOf = (
    s: RenderState['c']['source'] | RenderState['c']['det'],
    k: number,
    grow = 1,
  ) => {
    const p = new T.Shape();
    if (s.shape === 'rect') {
      const w = ((s.w * k) / 2) * grow,
        h = ((s.h * k) / 2) * grow;
      p.moveTo(-w, -h);
      p.lineTo(w, -h);
      p.lineTo(w, h);
      p.lineTo(-w, h);
      p.closePath();
    } else {
      p.absarc(
        0,
        0,
        Math.max(0.012, (s.shape === 'point' ? 0 : s.r) * k * grow),
        0,
        2 * Math.PI,
        false,
      );
      if (s.shape === 'ring') {
        const q = new T.Path();
        q.absarc(0, 0, s.rin * k, 0, 2 * Math.PI, true);
        p.holes.push(q);
      }
    }
    return p;
  };
  const half = (s: RenderState['c']['source'] | RenderState['c']['det']) =>
    s.shape === 'rect' ? Math.max(s.w, s.h) / 2 : s.shape === 'point' ? 0 : s.r;

  // Geometry changes on each edit. Keep the two shared metal materials.
  function clearParts() {
    for (const child of parts.children) {
      const shape = child as T.Mesh<T.BufferGeometry, T.Material>;
      shape.geometry.dispose();
      if (shape.material !== metal && shape.material !== steel) shape.material.dispose();
    }
    parts.clear();
  }
  function build() {
    clearParts();
    const { c, k } = state,
      src = c.source,
      det = c.det,
      put = (
        geo: T.BufferGeometry,
        mat: T.Material,
        px: number,
        py: number,
        pz: number,
        rx = 0,
        ry = 0,
        rz = 0,
      ) => {
        const m = new T.Mesh(geo, mat);
        m.position.set(px, py, pz);
        m.rotation.set(rx || 0, ry || 0, rz || 0);
        parts.add(m);
        return m;
      };
    // source
    const rs = Math.max(0.3, half(src) * k * 1.3),
      laser = src.emission !== 'lambert',
      len = laser ? 1.9 : 0.55;
    if (laser) {
      put(
        new T.CylinderGeometry(rs, rs, len, 48),
        metal,
        sourceX - len / 2 - 0.03,
        sourceY,
        0,
        0,
        0,
        Math.PI / 2,
      );
      put(
        new T.CylinderGeometry(rs * 1.12, rs * 1.12, 0.16, 48),
        steel,
        sourceX - 0.12,
        sourceY,
        0,
        0,
        0,
        Math.PI / 2,
      );
      put(
        new T.CylinderGeometry(rs * 1.05, rs * 1.05, 0.1, 48),
        steel,
        sourceX - len * 0.72,
        sourceY,
        0,
        0,
        0,
        Math.PI / 2,
      );
    } else {
      put(
        new T.CylinderGeometry(rs * 1.25, rs * 1.25, 0.14, 48),
        steel,
        sourceX - 0.1,
        sourceY,
        0,
        0,
        0,
        Math.PI / 2,
      );
      for (let i = 0; i < 5; i++)
        put(
          new T.CylinderGeometry(rs * 1.1, rs * 1.1, 0.05, 40),
          metal,
          sourceX - 0.24 - i * 0.1,
          sourceY,
          0,
          0,
          0,
          Math.PI / 2,
        );
    }
    put(
      new T.ShapeGeometry(shapeOf(src, k), 48),
      new T.MeshBasicMaterial({
        color: state.color.clone().lerp(new T.Color(1, 1, 1), 0.55),
        side: T.DoubleSide,
      }),
      sourceX + 0.004,
      sourceY,
      0,
      0,
      Math.PI / 2,
    );
    // detector, facing the source
    const dy = sourceY + det.y * k,
      dz = -det.x * k,
      rd = Math.max(0.3, half(det) * k * 1.22),
      XD = sourceX + pathLength;
    if (det.shape === 'rect') {
      put(
        new T.BoxGeometry(0.75, det.h * k * 1.2 + 0.16, det.w * k * 1.2 + 0.16),
        metal,
        XD + 0.4,
        dy,
        dz,
      );
    } else {
      put(new T.CylinderGeometry(rd, rd, 0.75, 56), metal, XD + 0.4, dy, dz, 0, 0, Math.PI / 2);
      put(
        new T.CylinderGeometry(rd * 1.06, rd * 1.06, 0.12, 56),
        steel,
        XD + 0.1,
        dy,
        dz,
        0,
        0,
        Math.PI / 2,
      );
    }
    const lit = Math.pow(Math.min(1, state.rel), 0.3);
    put(
      new T.ShapeGeometry(shapeOf(det, k), 56),
      new T.MeshBasicMaterial({
        color: new T.Color(0x24343f).lerp(new T.Color(0x9fb0ba), 0.45 * lit),
        side: T.DoubleSide,
      }),
      XD + 0.02,
      dy,
      dz,
      0,
      Math.PI / 2,
    );
    // field of view: rays that graze the acceptance cone
    const pts: number[] = [],
      reach = 1.7,
      slope = Math.min(3, (Math.tan(Math.min(1.5, det.fov)) * k * c.L) / pathLength),
      hd = det.shape === 'rect' ? [(det.h * k) / 2, (det.w * k) / 2] : [det.r * k, det.r * k];
    for (const s of [-1, 1]) {
      pts.push(
        XD,
        dy + s * hd[0],
        dz,
        XD - reach,
        dy + s * (hd[0] + reach * slope),
        dz,
        XD,
        dy,
        dz + s * hd[1],
        XD - reach,
        dy,
        dz + s * (hd[1] + reach * slope),
      );
    }
    const fg = new T.BufferGeometry();
    fg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    const fl = new T.LineSegments(
      fg,
      new T.LineDashedMaterial({
        color: 0xaebac2,
        dashSize: 0.09,
        gapSize: 0.07,
        transparent: true,
        opacity: 0.6,
      }),
    );
    fl.computeLineDistances();
    parts.add(fl);
    // medium: entrance and exit planes only, because it has no side walls
    const a = sourceX + (pathLength * c.z1) / c.L + 0.02,
      b = sourceX + (pathLength * c.z2) / c.L - 0.02,
      pl: number[] = [];
    for (const x of [a, b])
      for (const [y0, z0, y1, z1] of [
        [1.1, -2.45, 2.31, -2.45],
        [2.31, -2.45, 2.31, -1.2],
        [2.31, 1.2, 2.31, 2.45],
        [2.31, 2.45, 1.1, 2.45],
        [-1.1, 2.45, -2.31, 2.45],
        [-2.31, 2.45, -2.31, 1.2],
        [-2.31, -1.2, -2.31, -2.45],
        [-2.31, -2.45, -1.1, -2.45],
      ])
        pl.push(x, y0, z0, x, y1, z1);
    const pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.Float32BufferAttribute(pl, 3));
    parts.add(
      new T.LineSegments(
        pg,
        new T.LineBasicMaterial({ color: 0x8fa6b5, transparent: true, opacity: 0.45 }),
      ),
    );
  }

  function shells() {
    // beam geometry for the drawn opening angle
    const { c, k } = state,
      s = c.source,
      n = 80,
      m = 40,
      P: number[] = [],
      N: number[] = [],
      Sx: number[] = [],
      K: number[] = [],
      I: number[] = [],
      W = s.shape === 'rect' ? (s.w * k) / 2 : 0,
      Hh = s.shape === 'rect' ? (s.h * k) / 2 : 0,
      sh = s.shape === 'gauss' ? [0.3, 0.6, 1] : s.shape === 'rect' ? [0.55, 1] : [0.5, 1];
    sh.forEach((f, j) => {
      const base = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          g = u * state.tan;
        for (let q = 0; q <= m; q++) {
          const t = (2 * Math.PI * q) / m,
            ct = Math.cos(t),
            st = Math.sin(t);
          let y, z, r;
          if (W) {
            const e = 0.28,
              sy = Math.sign(st) * Math.abs(st) ** e,
              sz = Math.sign(ct) * Math.abs(ct) ** e;
            y = (Hh + g) * sy * f;
            z = (W + g) * sz * f;
          } else {
            r = (state.R0 + g) * f;
            y = r * st;
            z = r * ct;
          }
          const l = Math.hypot(y, z);
          if (l > 6) {
            y *= 6 / l;
            z *= 6 / l;
          }
          P.push(sourceX + pathLength * u, sourceY + y, z);
          N.push(0, st, ct);
          Sx.push(u);
          K.push(sh.length < 2 ? 0 : 1 - j / (sh.length - 1));
        }
      }
      for (let i = 0; i < n; i++)
        for (let q = 0; q < m; q++) {
          const a = base + i * (m + 1) + q,
            b = a + m + 1;
          I.push(a, b, a + 1, b, b + 1, a + 1);
        }
    });
    beam.geometry.dispose();
    const G = new T.BufferGeometry();
    G.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    G.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    G.setAttribute('s', new T.Float32BufferAttribute(Sx, 1));
    G.setAttribute('shell', new T.Float32BufferAttribute(K, 1));
    G.setIndex(I);
    beam.geometry = G;
  }

  function step(dt: number) {
    for (let i = 0; i < photonCount; i++) {
      let p = photons[i];
      if (!p) {
        p = photons[i] = tracer.fresh(i);
        p.s = Math.random() * (p.L[p.L.length - 1] + 5) - 5;
      }
      p.s += p.v * dt;
      const end = p.L[p.L.length - 1],
        over = p.s - end;
      if (over > 1.6) {
        p = photons[i] = tracer.fresh(i);
        p.s = -Math.random() * (i < 30 ? 9 : 1.5);
      }
      const on = showP && p.s > 0,
        h = along(p, p.s),
        fade = over > 0 ? Math.max(0, 1 - over / (p.fate === 'absorbed' ? 1.2 : 0.7)) : 1,
        turned = (p.fate === 'scattered' || p.fate === 'detected') && p.s > p.L[1],
        flash =
          p.fate !== 'direct' && p.fate !== 'missed'
            ? Math.max(0, 1 - Math.abs(p.s - p.L[1]) / 0.35)
            : 0;
      const f = FATE[p.fate];
      headColors.set(f, 3 * i);
      headPositions.set(h, 3 * i);
      headOpacity[i] = on ? fade * (0.8 + flash) : 0;
      headSizes[i] = 7 + 13 * flash + (over > 0 && p.fate === 'absorbed' ? 6 * over : 0);
      for (let k = 0; k < segments; k++) {
        const a = along(p, p.s - k * 0.12),
          b = along(p, p.s - (k + 1) * 0.12);
        trailPositions.set(a, (i * segments + k) * 6);
        trailPositions.set(b, (i * segments + k) * 6 + 3);
        trailColors.set(f, (i * segments + k) * 6);
        trailColors.set(f, (i * segments + k) * 6 + 3);
        const w = on ? fade * (turned ? 0.9 : 0.75) : 0;
        trailOpacity[(i * segments + k) * 2] = w * (1 - k / segments) ** 1.5;
        trailOpacity[(i * segments + k) * 2 + 1] = w * (1 - (k + 1) / segments) ** 1.5;
      }
    }
    for (const q of [
      headGeometry.attributes.position,
      headGeometry.attributes.a,
      headGeometry.attributes.sz,
      headGeometry.attributes.col,
      trailGeometry.attributes.col,
      trailGeometry.attributes.position,
      trailGeometry.attributes.a,
    ])
      q.needsUpdate = true;
  }

  function size() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const px = renderer.getPixelRatio();
    if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) {
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
    dist = Math.max(14.2, 31 / Math.max(0.5, cam.aspect) + 2.6);
  }
  function draw(now: number) {
    const dt = Math.min(0.05, (now - t0) / 1000 || 0.016);
    t0 = now;
    if (!state) return;
    size();
    uniforms.time.value += dt;
    if (!still) step(dt);
    const cx = Math.cos(pitch) * Math.sin(yaw),
      cz = Math.cos(pitch) * Math.cos(yaw);
    cam.position.set(cx * dist, Math.sin(pitch) * dist - 0.2, cz * dist);
    cam.lookAt(0, -0.35, 0);
    uniforms.dpr.value = renderer.getPixelRatio();
    renderer.render(scene, cam);
    const at = (a: number, b: number, c: number) => {
      const v = new T.Vector3(a, b, c).project(cam);
      return [(v.x + 1) / 2, (1 - v.y) / 2];
    };
    const m = (state.c.z1 + state.c.z2) / 2 / state.c.L;
    onLabels({
      source: at(sourceX - 0.7, 1.75, 0),
      medium: at(sourceX + pathLength * m, 2.75, 0),
      detector: at(sourceX + pathLength + 0.3, 1.75, 0),
    });
  }
  let raf = 0;
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    if (vis && !document.hidden) draw(t);
  };
  const io = new IntersectionObserver(
    (e) => {
      vis = e[e.length - 1].isIntersecting;
    },
    { rootMargin: '400px' },
  );
  io.observe(canvas);
  let drag: number[] | null = null;
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      drag = [e.clientX, e.clientY, yaw, pitch];
      canvas.setPointerCapture(e.pointerId);
    },
    { signal: handlers.signal },
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!drag) return;
      yaw = Math.max(-1.45, Math.min(1.45, drag[2] - (e.clientX - drag[0]) * 0.006));
      pitch = Math.max(-0.02, Math.min(1.2, drag[3] + (e.clientY - drag[1]) * 0.005));
      if (still) draw(performance.now());
    },
    { signal: handlers.signal },
  );
  for (const n of ['pointerup', 'pointercancel'])
    canvas.addEventListener(
      n,
      () => {
        drag = null;
      },
      { signal: handlers.signal },
    );
  canvas.addEventListener(
    'keydown',
    (e) => {
      const arrows: Record<string, number[]> = {
        ArrowLeft: [-0.1, 0],
        ArrowRight: [0.1, 0],
        ArrowUp: [0, 0.08],
        ArrowDown: [0, -0.08],
      };
      const d = arrows[e.key];
      if (d) {
        e.preventDefault();
        yaw = Math.max(-1.45, Math.min(1.45, yaw + d[0]));
        pitch = Math.max(-0.02, Math.min(1.2, pitch + d[1]));
        if (still) draw(performance.now());
      }
    },
    { signal: handlers.signal },
  );
  canvas.addEventListener(
    'dblclick',
    () => {
      yaw = -0.42;
      pitch = 0.2;
      if (still) draw(performance.now());
    },
    { signal: handlers.signal },
  );

  return {
    /* o: {c (setup in metres), tau, rgb, phase, pick, rel (signal / signal without medium)} */
    update(o: SceneInput) {
      const c = o.c,
        w = Math.max(
          half(c.source),
          half(c.det),
          Math.hypot(c.det.x, c.det.y) + 0.5 * half(c.det),
          c.L * 1e-5,
        ),
        k = 1.15 / w;
      state = {
        c,
        tan: 0,
        tau: o.tau,
        k,
        rel: o.rel,
        pick: o.pick || [],
        vac: o.vac,
        color: new T.Color(...o.rgb),
        sampler: Core.sampler(Core.phaseFn(o.phase)),
        R0: Math.max(0.028, half(c.source) * k),
      };
      tracer = createTracer(state, sourceX, pathLength, sourceY);
      const th =
        c.source.emission === 'collimated'
          ? 0
          : c.source.emission === 'lambert'
            ? 1.05
            : c.source.theta0;
      state.tan = Math.min(60, Math.tan(th) * c.L * k);
      {
        const v = Math.min(1, Math.max(0, o.vac || 0)) ** 0.5,
          d = (0.07 + 0.2 * v) / (1 + 0.25 * state.tan);
        uniforms.color.value.setRGB(
          ...(FATE.direct.map(
            (q, i) => d * ([0.31, 0.335, 0.35][i] + v * (q - [0.31, 0.335, 0.35][i])),
          ) as [number, number, number]),
        );
      }
      // Update the same optical depth and dimensions in all beam and particle shaders.
      uniforms.tau.value = o.tau;
      uniforms.z1.value = c.z1 / c.L;
      uniforms.z2.value = c.z2 / c.L;
      uniforms.R0.value = state.R0;
      uniforms.tan.value = state.tan;
      uniforms.gauss.value = c.source.shape === 'gauss' ? 1 : 0;
      uniforms.vis.value = 0.42 + 0.58 * (1 - Math.exp(-2.5 * o.tau * c.omega));
      uniforms.show.value = 1 - Math.exp(-0.7 * o.tau);
      dust.visible = o.tau > 0;
      build();
      shells();
      photons = [];
      lampA.color.copy(state.color);
      lampA.position.set(sourceX + 0.7, 0.5, 0.8);
      lampB.color.copy(state.color);
      lampB.position.set(sourceX + pathLength - 0.6, 0.3, 0.7);
      lampB.intensity = 0.9 * Math.pow(Math.min(1, o.rel), 0.4);
      flare.material.color.copy(state.color);
      flare.position.set(sourceX + 0.05, sourceY, 0);
      flare.scale.setScalar(Math.max(1.5, state.R0 * 3.4));
      const fall = Math.exp(-o.tau) * (state.R0 / (state.R0 + state.tan)) ** 2,
        rs = Math.min(5, state.R0 + state.tan);
      spot.material.color.copy(state.color).multiplyScalar(Math.min(1, 1.15 * fall ** 0.42));
      spot.position.set(sourceX + pathLength - 0.03, sourceY, 0);
      spot.scale.setScalar(rs * 2.6);
      const P: number[] = [],
        A: number[] = [],
        C: number[] = [];
      for (const q of o.pick || []) {
        const s = tracer.toScene([q[0], q[1], 0]),
          p = tracer.toScene([q[2], q[3], q[4]]),
          d = tracer.toScene([q[5], q[6], c.L]);
        P.push(...s, ...p, ...p, ...d);
        A.push(0.06, 0.2, 0.5, 0.85);
        for (let i = 0; i < 4; i++) C.push(...FATE.detected);
      }
      for (let i = 0; i < 7 && state.vac > 0; i++) {
        const f = tracer.straight();
        if (f.fate !== 'direct') break;
        P.push(...f.q[0], ...f.q[1]);
        A.push(0.35, 0.8);
        C.push(...FATE.direct, ...FATE.direct);
      }
      detected.geometry.dispose();
      const G = new T.BufferGeometry();
      G.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      G.setAttribute('a', new T.Float32BufferAttribute(A, 1));
      G.setAttribute('col', new T.Float32BufferAttribute(C, 3));
      detected.geometry = G;
      detected.visible = showD;
      if (still) {
        for (let i = 0; i < 40; i++) step(0.2);
        draw(performance.now());
      } else if (!raf) raf = requestAnimationFrame(loop);
      return (k * c.L) / pathLength; // magnification of widths relative to the path
    },
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      handlers.abort();
      clearParts();
      steel.dispose();
      metal.dispose();
      flare.material.map?.dispose();
      spot.material.map?.dispose();
      for (const object of [dust, heads, trails, detected, beam, spot, flare]) {
        object.geometry.dispose();
        object.material.dispose();
      }
      renderer.dispose();
    },
    photons(v: boolean) {
      showP = v;
      if (still && state) {
        step(0);
        draw(performance.now());
      }
    },
    detected(v: boolean) {
      showD = v;
      detected.visible = v;
      if (still && state) draw(performance.now());
    },
    redraw() {
      if (state) draw(performance.now());
    },
  };
}
