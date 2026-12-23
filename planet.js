// The opening: a planet drawn in glowing dots that turns on its tilt like a real one,
// wrapped in a ring of dust and small asteroids, in the site's colours.
// Scrolling flies you toward it, through the dust, and the planet fades as the first line comes in.
import * as THREE from './assets/vendor/three.module.min.js';
import { LAND, COAST } from './assets/land-dots.js';

const dive = document.querySelector('.dive');
const canvas = dive && dive.querySelector('.dive__planet');
const box = dive && dive.querySelector('.dive__pbox');

function decode(b64) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Int16Array(u8.buffer);
}

// small seeded random, so the dust lands the same way on every visit
let seed = 20261222;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += rnd(); return (u - 2) / 0.577; };

function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: (window.devicePixelRatio || 1) < 2, alpha: true, powerPreference: 'default' });
  } catch (e) { return; }
  if (!renderer.getContext()) return;
  dive.classList.add('gl');
  const fx = document.documentElement.classList.contains('fx');
  const still = !fx;
  const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(15));

  // ---------- the planet ----------
  const planet = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.rotation.z = THREE.MathUtils.degToRad(23.4);
  tilt.rotation.x = 0.32;
  tilt.add(planet);
  scene.add(tilt);

  const SUN = new THREE.Vector3(-0.75, 0.45, 0.55).normalize();

  // the night side of the sphere: deep navy with a soft rim of light
  const ocean = new THREE.Mesh(
    new THREE.SphereGeometry(0.992, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { uSun: { value: SUN } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = normalize(mat3(modelMatrix)*position);
          vN = normalize(normalMatrix*normal); vec4 mv = viewMatrix*w; vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main(){ float f = pow(1. - max(dot(vN, vV), 0.), 3.);
          float l = smoothstep(-.2, .9, dot(vW, uSun));
          vec3 c = mix(vec3(.008,.035,.062), vec3(.024,.1,.17), l);
          c += f * mix(vec3(.25,.45,.62), vec3(.95,.82,.55), .25) * (.35 + .65 * l);
          gl_FragColor = vec4(c, 1.); }`,
    }),
  );
  ocean.renderOrder = 0;
  planet.add(ocean);

  // the glow around it
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1.22, 64, 48),
    new THREE.ShaderMaterial({
      uniforms: { uO: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uO; varying vec3 vN; varying vec3 vV;
        void main(){ float d = dot(vN, vV); float g = pow(clamp(.62 + d, 0., 1.), 5.) * .6;
          gl_FragColor = vec4(vec3(.42,.66,.86) * g * uO, g * uO); }`,
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }),
  );
  tilt.add(halo);

  const dotMat = (bright, size) => new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN }, uK: { value: 1 }, uDpr: { value: 1 }, uSize: { value: size }, uB: { value: bright }, uT: { value: 0 } },
    vertexShader: `uniform vec3 uSun; uniform float uK; uniform float uDpr; uniform float uSize; uniform float uB; uniform float uT;
      attribute float aR; varying float vA;
      void main(){ vec4 w = modelMatrix*vec4(position,1.); vec3 n = normalize(w.xyz - (modelMatrix*vec4(0.,0.,0.,1.)).xyz);
        vec4 mv = viewMatrix*w; vec3 toCam = normalize(cameraPosition - w.xyz);
        float face = smoothstep(-.02, .45, dot(n, toCam));
        float lit = .38 + .62 * smoothstep(-.35, .75, dot(n, uSun));
        float tw = .85 + .15 * sin(uT * 1.7 + aR * 40.);
        vA = face * lit * uB * tw;
        gl_PointSize = min(uSize * uK / -mv.z, 14. * uDpr);
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .12, d) * vA;
        if (a < .01) discard; gl_FragColor = vec4(vec3(1., .95, .86) * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const dotsFrom = (b64, r, bright, size) => {
    const q = decode(b64);
    const n = q.length / 2;
    const pos = new Float32Array(n * 3);
    const ar = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const lat = (q[2 * i] / 32767) * Math.PI / 2;
      const lon = (q[2 * i + 1] / 32767) * Math.PI;
      pos[3 * i] = r * Math.cos(lat) * Math.sin(lon);
      pos[3 * i + 1] = r * Math.sin(lat);
      pos[3 * i + 2] = r * Math.cos(lat) * Math.cos(lon);
      ar[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aR', new THREE.BufferAttribute(ar, 1));
    const p = new THREE.Points(g, dotMat(bright, size));
    p.renderOrder = 1;
    return p;
  };
  const land = dotsFrom(LAND, 1.003, 0.62, 0.95);
  const coast = dotsFrom(COAST, 1.006, 1.0, 1.2);
  planet.add(land, coast);

  // ---------- a small moon in dots that circles the planet, and a far planet sitting in the dark ----------
  const fibDots = (n, r) => {
    const pos = new Float32Array(n * 3), ar = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n, rr = Math.sqrt(1 - y * y), th = Math.PI * (1 + Math.sqrt(5)) * i;
      pos[3 * i] = r * rr * Math.cos(th); pos[3 * i + 1] = r * y; pos[3 * i + 2] = r * rr * Math.sin(th);
      ar[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aR', new THREE.BufferAttribute(ar, 1));
    return g;
  };
  const body = (r, dots, bright, size) => {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(r * 0.985, 40, 28), ocean.material);
    const pts = new THREE.Points(fibDots(dots, r), dotMat(bright, size));
    pts.renderOrder = 1;
    grp.add(core, pts);
    return { grp, pts };
  };
  const moon = body(0.2, 900, 0.55, 0.8);
  const moonOrbit = new THREE.Group();
  moonOrbit.rotation.set(0.5, 0, -0.42);
  moonOrbit.add(moon.grp);
  scene.add(moonOrbit);
  const far = body(0.5, 2400, 0.24, 0.7);
  far.grp.position.set(5.2, 2.5, -13);
  far.grp.rotation.z = -0.5;
  scene.add(far.grp);

  // ---------- the dust: a tilted ring around the planet and a thin haze further out ----------
  const PAL = [
    [0.94, 0.90, 0.82], [0.94, 0.90, 0.82], [0.94, 0.90, 0.82], [0.94, 0.90, 0.82],
    [0.96, 0.73, 0.16], [0.94, 0.56, 0.71], [0.62, 0.80, 0.95],
  ];
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 1 }, uDpr: { value: 1 }, uO: { value: 1 } },
    vertexShader: `uniform float uT; uniform float uK; uniform float uDpr;
      attribute vec4 aOrb; attribute float aS; attribute float aA; attribute vec3 aC; varying vec3 vC; varying float vA;
      void main(){ float t = aOrb.y + uT * aOrb.w; vec3 p = vec3(cos(t) * aOrb.x, aOrb.z, sin(t) * aOrb.x);
        vec4 mv = modelViewMatrix*vec4(p,1.);
        float tw = .6 + .4 * sin(uT * 2.3 * (1. + aS) + aOrb.y * 17.);
        vC = aC; vA = aA * tw * smoothstep(.15, .9, -mv.z);
        gl_PointSize = clamp(aS * 2. * uK / -mv.z, .8 * uDpr, 60. * uDpr);
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uO; varying vec3 vC; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d) * vA * uO;
        if (a < .01) discard; gl_FragColor = vec4(vC * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const makeDust = (n, fill) => {
    const orb = new Float32Array(n * 4), s = new Float32Array(n), c = new Float32Array(n * 3), al = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const [r, y, sz, aa] = fill(i);
      al[i] = aa === undefined ? 1 : aa;
      orb[4 * i] = r; orb[4 * i + 1] = rnd() * Math.PI * 2; orb[4 * i + 2] = y;
      orb[4 * i + 3] = 0.16 * Math.pow(r, -1.5) * (0.8 + 0.4 * rnd());
      s[i] = sz;
      const col = PAL[Math.floor(rnd() * PAL.length)];
      const k = 0.55 + 0.45 * rnd();
      c[3 * i] = col[0] * k; c[3 * i + 1] = col[1] * k; c[3 * i + 2] = col[2] * k;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aOrb', new THREE.BufferAttribute(orb, 4));
    g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    g.setAttribute('aA', new THREE.BufferAttribute(al, 1));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 3));
    const p = new THREE.Points(g, dustMat);
    p.frustumCulled = false;
    p.renderOrder = 2;
    return p;
  };
  const ringFrame = new THREE.Group();
  ringFrame.rotation.set(0.36, 0, 0.3);
  scene.add(ringFrame);
  // most of the dust sits in a broad belt, thickest just outside the planet
  const ring = makeDust(6500, () => {
    const r = 1.3 + Math.pow(rnd(), 1.7) * 1.7;
    return [r, gauss() * 0.03 * r, 0.4 + Math.pow(rnd(), 2.6) * 1.8, 1];
  });
  // a soft haze of fine dust that gives the belt its body
  const ringHaze = makeDust(coarse ? 600 : 1100, () => {
    const r = 1.35 + Math.pow(rnd(), 1.2) * 1.5;
    return [r, gauss() * 0.04 * r, 3 + rnd() * 5, 0.07 + rnd() * 0.08];
  });
  ringFrame.add(ringHaze, ring);
  const haze = makeDust(1400, () => {
    const r = 1.4 + Math.pow(rnd(), 0.7) * 4.6;
    return [r, gauss() * 0.9, 0.2 + Math.pow(rnd(), 4) * 1.4];
  });
  scene.add(haze);

  // ---------- asteroids: small rough rocks riding in the dust belt, and a few loose ones drifting further out ----------
  // one rock shape, made lumpy and faceted, shared by every asteroid; each one gets its own stretch and turn
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  {
    const p = rockGeo.attributes.position, tmp = new THREE.Vector3();
    const bumps = Array.from({ length: 5 }, () => new THREE.Vector3(gauss(), gauss(), gauss()).normalize());
    const seen = new Map();
    for (let i = 0; i < p.count; i++) {
      tmp.fromBufferAttribute(p, i);
      const key = tmp.x.toFixed(4) + ',' + tmp.y.toFixed(4) + ',' + tmp.z.toFixed(4);
      let k = seen.get(key);
      if (k === undefined) {
        k = 0.82 + rnd() * 0.3;
        bumps.forEach((d) => { k -= Math.max(0, tmp.dot(d) - 0.55) * 0.5; });
        seen.set(key, k);
      }
      tmp.multiplyScalar(k);
      p.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    rockGeo.computeVertexNormals();
  }
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9a9088, roughness: 0.95, metalness: 0.02, flatShading: true });
  const rocks = [];
  const shape = () => new THREE.Vector3(0.7 + rnd() * 0.6, 0.55 + rnd() * 0.45, 0.7 + rnd() * 0.5);
  for (let i = 0; i < 90; i++) {
    const r = 1.38 + Math.pow(rnd(), 1.4) * 1.5;
    rocks.push({ kind: 0, r, t: rnd() * Math.PI * 2, y: gauss() * 0.04 * r, w: 0.16 * Math.pow(r, -1.5),
      s: 0.008 + Math.pow(rnd(), 2.6) * 0.03, sh: shape(),
      ax: new THREE.Vector3(gauss(), gauss(), gauss()).normalize(), sp: 0.15 + rnd() * 0.5 });
  }
  for (let i = 0; i < 46; i++) {
    const o = new THREE.Vector3(gauss() * 3.4, gauss() * 1.6, -2 - rnd() * 6);
    if (Math.abs(o.x) < 1.6 && Math.abs(o.y) < 1.2) o.x += o.x < 0 ? -1.8 : 1.8;
    rocks.push({ kind: 1, o, s: 0.012 + Math.pow(rnd(), 2.2) * 0.045, sh: shape(),
      ax: new THREE.Vector3(gauss(), gauss(), gauss()).normalize(), sp: 0.05 + rnd() * 0.2, ph: rnd() * 6.28 });
  }
  const inst = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
  inst.frustumCulled = false;
  scene.add(inst);

  scene.add(new THREE.AmbientLight(0xffffff, 0.2));
  const key = new THREE.DirectionalLight(0xfff3e2, 2.2); key.position.set(-3, 2.6, 3.2); scene.add(key);
  const rim = new THREE.DirectionalLight(0xf6b21a, 1.1); rim.position.set(3.5, -1.2, -2.5); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xef8fb6, 0.5); fill.position.set(2, 3, 1); scene.add(fill);

  // ---------- size and place: the planet fills the box that the page lays out for it ----------
  let W = 1, H = 1, cx = 0.5, cy = 0.5, pr = 100, px = 1, laidOut = false;
  const layout = () => {
    const rc = canvas.getBoundingClientRect();
    W = Math.max(1, rc.width); H = Math.max(1, rc.height);
    const pW = W, pH = H, pPx = px, pCx = cx, pCy = cy, pPr = pr;
    px = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
    const b = box && box.getBoundingClientRect();
    if (b && b.width > 0) { cx = b.left + b.width / 2 - rc.left; cy = b.top + b.height / 2 - rc.top; pr = b.width / 2; }
    else { cx = W / 2; cy = H / 2; pr = Math.min(W, H) * 0.17; }
    // the phone's address bar moving changes nothing here: keep the buffer as it is
    if (laidOut && W === pW && H === pH && px === pPx && cx === pCx && cy === pCy && pr === pPr) return;
    laidOut = true;
    renderer.setPixelRatio(px);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    camera.updateProjectionMatrix();
    const K = px * D0() * pr / 100;
    [land, coast, moon.pts, far.pts, { material: dustMat }].forEach((d) => { d.material.uniforms.uK.value = K; d.material.uniforms.uDpr.value = px; });
    frame(performance.now(), true);
  };

  const D0 = () => (H / 2) / (pr * tanHalf);
  let last = performance.now();
  let spin = 0.9;
  const UP = new THREE.Vector3(0, 1, 0);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const readP = () => {
    const s = dive.style.getPropertyValue('--p');
    return s ? Math.min(1, Math.max(0, parseFloat(s))) : 0;
  };
  function frame(now, force) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    const p = fx ? readP() : 0;
    // the same timing the page uses: k, the fly-in; f, the hand-over to the first line
    const k = Math.min(1, Math.max(0, (p - 0.12) / 0.4));
    const ks = k * k * (3 - 2 * k);
    const f = Math.min(1, Math.max(0, (k - 0.25) / 0.6));
    const fs = f * f * (3 - 2 * f);
    if (!still) spin += dt * 0.16;
    planet.rotation.y = spin + p * 2.2;
    ringFrame.rotation.y = t * 0.0 + p * 0.5;
    // fly toward the planet: its centre stays put and it grows 1 + 1.7 times as the page's other layers do
    const d = D0() / (1 + ks * 1.7);
    camera.position.set(0, 0, d);
    camera.lookAt(0, 0, 0);
    const tt = still ? 8 : t;
    dustMat.uniforms.uT.value = tt;
    land.material.uniforms.uT.value = tt; coast.material.uniforms.uT.value = tt;
    moon.pts.material.uniforms.uT.value = tt; far.pts.material.uniforms.uT.value = tt;
    // the moon goes round once in about a minute and turns slowly itself; the far planet barely moves
    const ma = 2.3 + tt * 0.1 + p * 1.2;
    moon.grp.position.set(Math.cos(ma) * 2.05, 0, Math.sin(ma) * 2.05);
    moon.grp.rotation.y = tt * 0.05;
    far.grp.rotation.y = tt * 0.02;
    far.grp.position.x = 5.2 + ks * 1.5;
    dustMat.uniforms.uO.value = 1 - fs * 0.6;
    halo.material.uniforms.uO.value = 1 - fs;
    // asteroids
    const spread = 1 + ks * 1.6;
    for (let i = 0; i < rocks.length; i++) {
      const c = rocks[i];
      if (c.kind === 0) {
        const a = c.t + tt * c.w;
        v.set(Math.cos(a) * c.r, c.y, Math.sin(a) * c.r).applyEuler(ringFrame.rotation);
      } else {
        v.copy(c.o); v.x *= spread; v.y *= spread;
        v.x += Math.sin(tt * 0.11 + c.ph) * 0.06; v.y += Math.cos(tt * 0.09 + c.ph) * 0.05;
        v.applyAxisAngle(UP, tt * 0.015);
      }
      q.setFromAxisAngle(c.ax, tt * c.sp + i);
      const s = c.s * (1 - fs);
      sc.set(s * c.sh.x, s * c.sh.y, s * c.sh.z);
      m4.compose(v, q, sc);
      inst.setMatrixAt(i, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }

  let running = false, visible = true, raf = 0;
  const loop = (now) => { raf = 0; if (!running) return; frame(now); raf = requestAnimationFrame(loop); };
  const update = () => {
    const want = !still && visible && !document.hidden && !dive.classList.contains('clear');
    if (want && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
    else if (!want && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
  };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => { visible = es[0].isIntersecting; update(); }).observe(dive);
  }
  document.addEventListener('visibilitychange', update);
  new MutationObserver(update).observe(dive, { attributes: true, attributeFilter: ['class'] });
  let rT;
  window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(layout, 60); });
  window.addEventListener('vf-measure', () => { clearTimeout(rT); rT = setTimeout(layout, 60); });
  canvas.addEventListener('webglcontextrestored', () => frame(performance.now(), true));
  layout();
  update();
  window.__vfPlanet = { frame: () => frame(performance.now(), true) };
}

if (canvas) start();
