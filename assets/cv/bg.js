// Scroll-driven background for the CV page.
// A boids flock is simulated ahead of time (in a worker) along a guide curve; scrolling scrubs that timeline
// forwards/backwards while the camera flies along its own path, through rings, past drifting dust.
import * as THREE from "three";

const KIT = window.KIT;
const canvas = document.getElementById("bg");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = matchMedia("(max-width: 760px)").matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "low-power" }); }
catch (e) { canvas.remove(); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.25 : 1.6));
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);

const N = small ? 170 : 340, F = 900;

// ------------------------------------------------------------ guide curve (shared by flock target and camera)
const TAU = Math.PI * 2;
function G(u, out = new THREE.Vector3()) {
  u = Math.min(1.08, Math.max(-0.05, u));
  return out.set(16 * Math.sin(TAU * 1.25 * u), 7 * Math.sin(TAU * 1.9 * u + 0.8), -150 * u + 12 * Math.cos(TAU * 2.2 * u));
}

// ------------------------------------------------------------ boids, precomputed in a worker
const targets = new Float32Array(F * 3);
for (let f = 0; f < F; f++) { const v = G(f / (F - 1) + 0.03); targets.set([v.x, v.y, v.z], f * 3); }
const WORKER = `
onmessage = (e) => {
  const { N, F, targets } = e.data, out = new Float32Array(F * N * 3);
  const p = new Float32Array(N * 3), v = new Float32Array(N * 3);
  let s = 12345; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = targets[k] + (rnd() - 0.5) * 14; v[i * 3 + k] = (rnd() - 0.5) * 0.6; } }
  const ax = new Float32Array(N * 3);
  for (let f = 0; f < F; f++) {
    out.set(p, f * N * 3);
    const tx = targets[f * 3], ty = targets[f * 3 + 1], tz = targets[f * 3 + 2];
    for (let i = 0; i < N; i++) {
      const px = p[i * 3], py = p[i * 3 + 1], pz = p[i * 3 + 2];
      let sx = 0, sy = 0, sz = 0, vx = 0, vy = 0, vz = 0, cx = 0, cy = 0, cz = 0, n = 0;
      for (let j = 0; j < N; j++) {
        if (j === i) continue;
        const dx = p[j * 3] - px, dy = p[j * 3 + 1] - py, dz = p[j * 3 + 2] - pz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > 64) continue;
        n++; vx += v[j * 3]; vy += v[j * 3 + 1]; vz += v[j * 3 + 2]; cx += dx; cy += dy; cz += dz;
        if (d2 < 6.25) { const w = 0.9 / (d2 + 0.3); sx -= dx * w; sy -= dy * w; sz -= dz * w; }
      }
      let ex = sx * 0.06, ey = sy * 0.06, ez = sz * 0.06;
      if (n) { ex += (vx / n - v[i * 3]) * 0.05 + (cx / n) * 0.004; ey += (vy / n - v[i * 3 + 1]) * 0.05 + (cy / n) * 0.004; ez += (vz / n - v[i * 3 + 2]) * 0.05 + (cz / n) * 0.004; }
      let gx = tx - px, gy = ty - py, gz = tz - pz; const gl = Math.hypot(gx, gy, gz) || 1, gk = Math.min(gl, 40) / gl * 0.006;
      ex += gx * gk; ey += gy * gk; ez += gz * gk;
      ax[i * 3] = ex; ax[i * 3 + 1] = ey; ax[i * 3 + 2] = ez;
    }
    for (let i = 0; i < N; i++) {
      let vx = v[i * 3] + ax[i * 3], vy = v[i * 3 + 1] + ax[i * 3 + 1], vz = v[i * 3 + 2] + ax[i * 3 + 2];
      const sp = Math.hypot(vx, vy, vz) || 1, c = Math.min(1.05, Math.max(0.3, sp)) / sp;
      vx *= c; vy *= c; vz *= c; v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz;
      p[i * 3] += vx; p[i * 3 + 1] += vy; p[i * 3 + 2] += vz;
    }
  }
  postMessage(out, [out.buffer]);
};`;
let frames = null;
const worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" })));
worker.onmessage = (e) => { frames = e.data; dirty = true; worker.terminate(); };
worker.postMessage({ N, F, targets });

// ------------------------------------------------------------ scene objects
const uniforms = { uA: { value: new THREE.Color("#7cc4ff") }, uB: { value: new THREE.Color("#ff9f5c") }, uMix: { value: 0 }, uLight: { value: 0 }, uPR: { value: renderer.getPixelRatio() } };
const mat = (vs, fs) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms, vertexShader: vs, fragmentShader: fs });

// flock: one segment per boid (tail -> head) + a point at the head
const segPos = new Float32Array(N * 6), segA = new Float32Array(N * 2), segH = new Float32Array(N * 2);
for (let i = 0; i < N; i++) { segA[i * 2] = 0; segA[i * 2 + 1] = 1; segH[i * 2] = segH[i * 2 + 1] = (i * 0.61803) % 1; }
const segGeo = new THREE.BufferGeometry();
segGeo.setAttribute("position", new THREE.BufferAttribute(segPos, 3).setUsage(THREE.DynamicDrawUsage));
segGeo.setAttribute("a", new THREE.BufferAttribute(segA, 1));
segGeo.setAttribute("h", new THREE.BufferAttribute(segH, 1));
const COMMON_FS = `uniform vec3 uA; uniform vec3 uB; uniform float uMix; uniform float uLight; varying float vA; varying float vH;
  vec3 tint(){ vec3 c = mix(mix(uA, uB, uMix), mix(uB, uA, uMix), vH * 0.6); return mix(c, c * 0.55, uLight); }`;
const flockLines = new THREE.LineSegments(segGeo, mat(
  `attribute float a; attribute float h; varying float vA; varying float vH; void main(){ vA = a; vH = h; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  `${COMMON_FS} void main(){ gl_FragColor = vec4(tint(), vA * 0.9); }`));
flockLines.frustumCulled = false; scene.add(flockLines);
const headGeo = new THREE.BufferGeometry();
const headPos = new Float32Array(N * 3);
headGeo.setAttribute("position", new THREE.BufferAttribute(headPos, 3).setUsage(THREE.DynamicDrawUsage));
const hh = new Float32Array(N); for (let i = 0; i < N; i++) hh[i] = (i * 0.61803) % 1;
headGeo.setAttribute("h", new THREE.BufferAttribute(hh, 1));
const flockHeads = new THREE.Points(headGeo, mat(
  `attribute float h; uniform float uPR; varying float vA; varying float vH; void main(){ vA = 1.; vH = h; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(48. * uPR / -mv.z, 1.5, 9.); }`,
  `${COMMON_FS} void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(tint(), smoothstep(.5, .1, d)); }`));
flockHeads.frustumCulled = false; scene.add(flockHeads);

// dust along the corridor (parallax)
const DUST = small ? 1400 : 3200, dust = new Float32Array(DUST * 3), dh = new Float32Array(DUST);
for (let i = 0; i < DUST; i++) {
  const g = G(Math.random() * 1.05), r = 6 + Math.pow(Math.random(), 0.7) * 44, th = Math.random() * TAU, ph = Math.acos(2 * Math.random() - 1);
  dust.set([g.x + r * Math.sin(ph) * Math.cos(th), g.y + r * Math.cos(ph) * 0.7, g.z + r * Math.sin(ph) * Math.sin(th)], i * 3); dh[i] = Math.random();
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute("position", new THREE.BufferAttribute(dust, 3)); dustGeo.setAttribute("h", new THREE.BufferAttribute(dh, 1));
const dustPts = new THREE.Points(dustGeo, mat(
  `attribute float h; uniform float uPR; varying float vA; varying float vH; void main(){ vH = h; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(18. * uPR / -mv.z, 1., 4.); vA = smoothstep(150., 10., -mv.z) * 0.55; }`,
  `${COMMON_FS} void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(tint(), vA * smoothstep(.5, .0, d)); }`));
dustPts.frustumCulled = false; scene.add(dustPts);

// rings the camera flies through
const RINGS = 16, ringGroup = new THREE.Group(); scene.add(ringGroup);
const ringPts = []; for (let i = 0; i < 96; i++) { const a = (i / 96) * TAU; ringPts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0)); }
const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
const ringMat = mat(`varying float vA; varying float vH; void main(){ vH = 0.5; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; vA = smoothstep(120., 15., -mv.z) * 0.5; }`,
  `${COMMON_FS} void main(){ gl_FragColor = vec4(tint(), vA); }`);
for (let i = 0; i < RINGS; i++) {
  const u = (i + 0.5) / RINGS, c = G(u), t = G(u + 0.01).sub(G(u - 0.01)).normalize();
  const ring = new THREE.LineLoop(ringGeo, ringMat); ring.position.copy(c); ring.scale.setScalar(11 + (i % 3) * 3.5);
  ring.lookAt(c.clone().add(t)); ring.frustumCulled = false; ringGroup.add(ring);
}

// ------------------------------------------------------------ colours / theme
function applyTheme() {
  const light = KIT.theme === "light";
  uniforms.uLight.value = light ? 1 : 0;
  uniforms.uA.value.set(light ? "#1d6fd6" : "#7cc4ff"); uniforms.uB.value.set(light ? "#c2570c" : "#ff9f5c");
  for (const m of [flockLines.material, flockHeads.material, dustPts.material, ringMat]) m.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
  canvas.style.opacity = light ? "0.5" : "0.62"; dirty = true;
}

// ------------------------------------------------------------ scroll -> state
let target = 0, cur = 0, dirty = true;
const forced = new URLSearchParams(location.search).get("s"); // ?s=0.4 pins the scene (debug / screenshots)
const readScroll = () => { if (forced !== null) { target = Math.min(1, Math.max(0, +forced)); return; } const h = document.documentElement.scrollHeight - innerHeight; target = h > 0 ? Math.min(1, Math.max(0, scrollY / h)) : 0; };
addEventListener("scroll", () => { readScroll(); schedule(); }, { passive: true });
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 0.8 ? 74 : 62; camera.updateProjectionMatrix(); dirty = true; schedule(); }
addEventListener("resize", () => { readScroll(); resize(); });

const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tmp = new THREE.Vector3();
function draw() {
  const s = cur;
  // camera: a little behind the flock leader, looking ahead along the guide curve
  G(s - 0.03, tA); tA.y += 2.2; tA.x += Math.sin(s * 25) * 0.8;
  G(s + 0.05, tB);
  camera.position.copy(tA); camera.up.set(Math.sin(s * 9) * 0.12, 1, 0).normalize(); camera.lookAt(tB);
  uniforms.uMix.value = 0.5 - 0.5 * Math.cos(s * Math.PI * 2);
  if (frames) {
    const ft = s * (F - 1), f0 = Math.floor(ft), f1 = Math.min(F - 1, f0 + 1), k = ft - f0, tail = Math.max(0, ft - 4), t0 = Math.floor(tail), t1 = Math.min(F - 1, t0 + 1), tk = tail - t0;
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) {
      const a = frames[(f0 * N + i) * 3 + c], b = frames[(f1 * N + i) * 3 + c], head = a + (b - a) * k;
      const ta = frames[(t0 * N + i) * 3 + c], tb = frames[(t1 * N + i) * 3 + c];
      headPos[i * 3 + c] = head; segPos[i * 6 + c] = ta + (tb - ta) * tk; segPos[i * 6 + 3 + c] = head;
    }
    segGeo.attributes.position.needsUpdate = true; headGeo.attributes.position.needsUpdate = true;
  }
  renderer.render(scene, camera);
}
let raf = 0;
function schedule() { if (!raf) raf = requestAnimationFrame(tick); }
function tick() {
  raf = 0;
  const d = target - cur;
  if (reduce) cur = target; else cur += d * 0.085;
  if (Math.abs(target - cur) < 2e-5) cur = target;
  draw(); dirty = false;
  if (cur !== target || dirty) schedule();
}
KIT.onTheme(() => { applyTheme(); schedule(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(); });
const iv = setInterval(() => { if (frames) { clearInterval(iv); schedule(); } }, 120);
applyTheme(); readScroll(); cur = target; resize(); schedule();
