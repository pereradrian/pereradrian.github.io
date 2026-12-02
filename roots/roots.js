// Stochastic 3-D root growth (port of project-generative/roots).
import * as THREE from "three";
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);

const canvas = $("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
const bg = new THREE.Color(), ink = new THREE.Color(), accent = new THREE.Color();
function readColors() {
  bg.set(KIT.cssVar("--bg")); scene.background = bg;
  ink.set(KIT.theme === "light" ? "#2b2118" : "#f3ece2");
  accent.set(KIT.cssVar("--k-accent"));
}
readColors();

// ---------------------------------------------------------------- parameters
const P = { seeds: 1, branch: 0.12, wander: 0.14, gravity: 0.25, speed: 3 };
const STEP = 0.07, MIN_LEN = 45, MAX_ROOTS = 900, MAX_STEPS = 1100;
const MAX_SEG = 260000;

// ---------------------------------------------------------------- geometry buffers
const pos = new Float32Array(MAX_SEG * 6), wgt = new Float32Array(MAX_SEG * 2);
const geo = new THREE.BufferGeometry();
geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute("w", new THREE.BufferAttribute(wgt, 1).setUsage(THREE.DynamicDrawUsage));
const mat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uInk: { value: ink }, uAcc: { value: accent }, uBg: { value: bg }, uLight: { value: 0 } },
  vertexShader: `attribute float w; varying float vW; varying float vY;
    void main(){ vW = w; vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 uInk; uniform vec3 uAcc; uniform vec3 uBg; uniform float uLight; varying float vW; varying float vY;
    void main(){ vec3 c = mix(uAcc, uInk, smoothstep(.0, 1., vW)); gl_FragColor = vec4(c, mix(.08, .95, vW)); }`,
});
const lines = new THREE.LineSegments(geo, mat);
lines.frustumCulled = false;
scene.add(lines);

const tipGeo = new THREE.BufferGeometry();
const tipPos = new Float32Array(MAX_ROOTS * 3);
tipGeo.setAttribute("position", new THREE.BufferAttribute(tipPos, 3).setUsage(THREE.DynamicDrawUsage));
const tipMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uAcc: { value: accent }, uPR: { value: renderer.getPixelRatio() } },
  vertexShader: `uniform float uPR; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = 26.*uPR / -mv.z; }`,
  fragmentShader: `uniform vec3 uAcc; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(uAcc, smoothstep(.5,.0,d)*.9); }`,
});
const tips = new THREE.Points(tipGeo, tipMat);
tips.frustumCulled = false;
scene.add(tips);

// soil: surface ring + suspended particles
const surface = new THREE.Mesh(new THREE.RingGeometry(0.01, 26, 96, 1), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uC: { value: ink } },
  vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 uC; varying vec2 vP; void main(){ float r = length(vP); float g = abs(fract(r*.5)-.5)/fwidth(r*.5); float l = 1.-min(g,1.);
    gl_FragColor = vec4(uC, (l*.12 + .03) * smoothstep(26., 4., r)); }`,
}));
surface.rotation.x = -Math.PI / 2;
scene.add(surface);
const soilN = 2500, soilPos = new Float32Array(soilN * 3);
for (let i = 0; i < soilN; i++) { const r = Math.sqrt(Math.random()) * 24, a = Math.random() * 7; soilPos.set([Math.cos(a) * r, -Math.random() * 40, Math.sin(a) * r], i * 3); }
const soilGeo = new THREE.BufferGeometry(); soilGeo.setAttribute("position", new THREE.BufferAttribute(soilPos, 3));
const soil = new THREE.Points(soilGeo, new THREE.PointsMaterial({ size: 0.06, color: ink, transparent: true, opacity: 0.18, depthWrite: false }));
scene.add(soil);

// ---------------------------------------------------------------- simulation
let branches, seg, step, running = true;
function plant() {
  branches = [];
  for (let i = 0; i < P.seeds; i++) {
    const x = P.seeds === 1 ? 0 : (i / (P.seeds - 1) - 0.5) * Math.min(14, P.seeds * 3);
    const z = P.seeds === 1 ? 0 : (Math.random() - 0.5) * 3;
    branches.push({ p: [[x, 0, z]], ax: 1.5 * Math.PI, az: Math.random() * Math.PI * 2, order: 0, tree: i, alive: true });
  }
  seg = 0; step = 0;
  geo.setDrawRange(0, 0);
  tipGeo.setDrawRange(0, 0);
}
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => Math.sqrt(-2 * Math.log(Math.random() + 1e-12)) * Math.cos(2 * Math.PI * Math.random());

function grow() {
  if (step >= MAX_STEPS || seg >= MAX_SEG - branches.length) return false;
  step++;
  const amp = P.wander;
  for (let bi = 0; bi < branches.length; bi++) {
    const b = branches[bi];
    if (!b.alive) continue;
    b.ax += amp * rnd(-1, 1);
    b.az += amp * rnd(-1, 1);
    // gravitropism: steer the elevation back towards straight down (weaker for laterals)
    b.ax += (1.5 * Math.PI - b.ax) * P.gravity * (b.order ? 0.025 : 0.08);
    const last = b.p[b.p.length - 1];
    const dx = STEP * Math.cos(b.ax) * Math.cos(b.az);
    const dy = STEP * Math.max(-1, Math.sin(b.ax) * Math.cos(b.az) - P.gravity);
    const dz = STEP * Math.cos(b.ax) * Math.sin(b.az);
    const nx = last[0] + dx, nz = last[2] + dz;
    let ny = last[1] + dy;
    const ub = rnd(-STEP, 0);
    if (ny >= ub) ny = ub;
    b.p.push([nx, ny, nz]);
    if (b.p.length > 2400) b.alive = false;
    // write segment
    const o = seg * 6;
    pos[o] = last[0]; pos[o + 1] = last[1]; pos[o + 2] = last[2];
    pos[o + 3] = nx; pos[o + 4] = ny; pos[o + 5] = nz;
    const w = Math.max(0.05, 1 - b.order * 0.22 - Math.min(0.5, bi / MAX_ROOTS));
    wgt[seg * 2] = wgt[seg * 2 + 1] = w;
    seg++;
  }
  // lateral branching
  if (branches[0].p.length > MIN_LEN) {
    while (Math.random() < P.branch && branches.length < MAX_ROOTS) {
      const depths = branches.map((b) => { const y = -b.p[b.p.length - 1][1]; return y * y + 1e-6; });
      const tot = depths.reduce((a, b) => a + b, 0);
      let r = Math.random() * tot, idx = 0;
      while (r > depths[idx] && idx < depths.length - 1) r -= depths[idx++];
      const parent = branches[idx];
      if (parent.p.length < 6) break;
      const k = Math.floor(rnd(parent.p.length / 2, parent.p.length - 1));
      const off = () => (Math.random() < 0.5 ? -1 : 1) + 0.5 * gauss();
      branches.push({ p: [parent.p[k].slice()], ax: parent.ax + amp * 2 * off(), az: parent.az + amp * 4 * off(), order: Math.min(4, parent.order + 1), tree: parent.tree, alive: true });
    }
  }
  return true;
}

function updateBuffers() {
  geo.setDrawRange(0, seg * 2);
  geo.attributes.position.needsUpdate = true;
  geo.attributes.w.needsUpdate = true;
  let n = 0;
  for (const b of branches) { if (!b.alive) continue; const t = b.p[b.p.length - 1]; tipPos.set(t, n * 3); n++; if (n >= MAX_ROOTS) break; }
  tipGeo.setDrawRange(0, step < MAX_STEPS ? n : 0);
  tipGeo.attributes.position.needsUpdate = true;
  $("stat").innerHTML = `roots <b>${branches.length}</b> · segments <b>${seg.toLocaleString()}</b> · step <b>${step}/${MAX_STEPS}</b>`;
}

// ---------------------------------------------------------------- camera
const cam = { yaw: 0.4, pitch: 0.12, dist: 34, distT: 34, spin: true, target: new THREE.Vector3(0, -11, 0) };
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? 62 : 45;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

let drag = null;
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY }; hint.hide(); });
canvas.addEventListener("pointermove", (e) => {
  if (!drag) return;
  cam.yaw -= (e.clientX - drag.x) * 0.005;
  cam.pitch = Math.max(-0.6, Math.min(1.2, cam.pitch + (e.clientY - drag.y) * 0.004));
  drag = { x: e.clientX, y: e.clientY };
});
["pointerup", "pointercancel"].forEach((t) => canvas.addEventListener(t, () => (drag = null)));
canvas.addEventListener("wheel", (e) => { e.preventDefault(); cam.distT = Math.max(8, Math.min(90, cam.distT * Math.exp(e.deltaY * 0.001))); }, { passive: false });

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (running) { for (let i = 0; i < P.speed; i++) if (!grow()) break; updateBuffers(); }
  // keep the camera centred on the growing system
  let minY = 0;
  for (const b of branches) { const y = b.p[b.p.length - 1][1]; if (y < minY) minY = y; }
  cam.target.y += ((minY / 2 - 1) - cam.target.y) * (1 - Math.exp(-1.5 * dt));
  cam.distT = Math.max(cam.distT, 0);
  cam.dist += (cam.distT - cam.dist) * (1 - Math.exp(-5 * dt));
  if (cam.spin && !drag) cam.yaw += dt * 0.15;
  const fit = Math.max(cam.dist, -minY * 1.6 + 10);
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * fit, cam.target.y + Math.sin(cam.pitch) * fit, cam.target.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * fit);
  camera.lookAt(cam.target);
  mat.uniforms.uLight.value = KIT.theme === "light" ? 1 : 0;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- UI
const sync = () => {
  $("nv").textContent = P.seeds; $("bv").textContent = P.branch.toFixed(3); $("wv").textContent = P.wander.toFixed(2);
  $("gv").textContent = P.gravity.toFixed(2); $("sv").textContent = P.speed + "×";
};
for (const [id, key] of [["n", "seeds"], ["b", "branch"], ["w", "wander"], ["g", "gravity"], ["s", "speed"]]) {
  $(id).addEventListener("input", (e) => { P[key] = +e.target.value; sync(); if (key === "seeds") plant(); });
}
$("play").innerHTML = KIT.icon("pause");
$("spin").innerHTML = KIT.icon("reset");
$("params-btn").innerHTML = KIT.icon("spark");
$("shot").innerHTML = KIT.icon("camera");
$("replant").insertAdjacentHTML("afterbegin", KIT.icon("spark"));
$("replant").addEventListener("click", () => { plant(); running = true; $("play").innerHTML = KIT.icon("pause"); });
$("play").addEventListener("click", () => { running = !running; $("play").innerHTML = KIT.icon(running ? "pause" : "play"); });
$("spin").addEventListener("click", () => { cam.spin = !cam.spin; $("spin").setAttribute("aria-pressed", cam.spin); });
$("params-btn").addEventListener("click", () => $("params").classList.toggle("open"));
$("shot").addEventListener("click", () => { const a = document.createElement("a"); a.download = `roots-${Date.now()}.png`; a.href = canvas.toDataURL("image/png"); a.click(); });
KIT.onTheme(() => { readColors(); soil.material.color.copy(ink); });
sync();
plant();
requestAnimationFrame(frame);
const hint = KIT.hint("Drag to orbit · Replant for a new root system", 4000);
