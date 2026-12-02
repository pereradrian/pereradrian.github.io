// The Lab — a ring of floating portals around the viewer. Drag / scroll / arrows to browse, click to fly in.
import * as THREE from "three";

const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (x, m) => (m <= 1 ? 0 : ((((x + m / 2) % m) + m) % m) - m / 2);
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const cv = await fetch("/cv.json").then((r) => r.json());
const projects = cv.projects.filter((p) => p.gallery !== false);
$("count").textContent = projects.length;

// ---------------------------------------------------------------- renderer / scene
const canvas = $("scene");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
} catch (e) {
  openList(true);
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120);
const R = 7.2;         // ring radius (viewer at the centre)
const STEP = 0.52;     // angle between neighbouring portals (rad)
const PW = 2.4, PH = 3.2, PAD = 1.32; // portal size, quad padding for glow

const palette = {};
function readPalette() {
  palette.bg = new THREE.Color(KIT.cssVar("--bg"));
  palette.text = new THREE.Color(KIT.cssVar("--text"));
  palette.light = KIT.theme === "light";
}
readPalette();
scene.background = palette.bg.clone();
scene.fog = new THREE.Fog(palette.bg.clone(), 9, 34);

// ---------------------------------------------------------------- backdrop
const world = new THREE.Group();
scene.add(world);

// dust
const DUST = matchMedia("(max-width: 760px)").matches ? 900 : 1800;
const dustGeo = new THREE.BufferGeometry();
const dpos = new Float32Array(DUST * 3), dseed = new Float32Array(DUST);
for (let i = 0; i < DUST; i++) {
  const r = 4 + Math.random() * 26, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
  dpos.set([r * Math.sin(ph) * Math.cos(th), (r * Math.cos(ph)) * 0.55, r * Math.sin(ph) * Math.sin(th)], i * 3);
  dseed[i] = Math.random();
}
dustGeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3));
dustGeo.setAttribute("seed", new THREE.BufferAttribute(dseed, 1));
const dustMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uTime: { value: 0 }, uColor: { value: palette.text.clone() }, uPR: { value: renderer.getPixelRatio() } },
  vertexShader: `attribute float seed; uniform float uTime; uniform float uPR; varying float vA;
    void main(){ vec3 p = position; p.y += sin(uTime*.2 + seed*30.)*.25;
      vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
      gl_PointSize = (1. + seed*2.2) * uPR * (14. / -mv.z);
      vA = (.25 + .75*fract(seed*7.13)) * (.55 + .45*sin(uTime*.8 + seed*50.)) * smoothstep(34., 8., -mv.z); }`,
  fragmentShader: `uniform vec3 uColor; varying float vA;
    void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor = vec4(uColor, vA*smoothstep(.5,.0,d)*.55); }`,
});
world.add(new THREE.Points(dustGeo, dustMat));

// floor grid
const gridMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uColor: { value: palette.text.clone() }, uAccent: { value: new THREE.Color("#7cc4ff") }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 uColor; uniform vec3 uAccent; uniform float uTime; varying vec2 vP;
    float line(vec2 p, float s){ vec2 g = abs(fract(p/s - .5) - .5)/fwidth(p/s); return 1. - min(min(g.x,g.y),1.); }
    void main(){ float r = length(vP);
      float a = (line(vP, 1.) * .5 + line(vP, 5.) * .5) * smoothstep(26., 3., r);
      float ring = smoothstep(.06,.0,abs(r - ${R.toFixed(1)}))*.6;
      float pulse = smoothstep(.25,.0,abs(r - mod(uTime*2.5, 30.)))*.25*smoothstep(30.,5.,r);
      gl_FragColor = vec4(mix(uColor, uAccent, clamp(ring+pulse,0.,1.)), (a*.10 + ring*.5 + pulse)); }`,
  extensions: { derivatives: true },
});
const grid = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), gridMat);
grid.rotation.x = -Math.PI / 2;
grid.position.y = -2.35;
world.add(grid);

// the old "JS Worlds" torus lives on as the Lab's horizon
const torusMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uAccent: { value: new THREE.Color("#7cc4ff") }, uBg: { value: palette.bg.clone() }, uTime: { value: 0 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uAccent; uniform vec3 uBg; varying vec3 vN; varying vec3 vV;
    void main(){ float f = pow(1. - abs(dot(vN, vV)), 3.2); gl_FragColor = vec4(uAccent, f*.45); }`,
});
const torus = new THREE.Mesh(new THREE.TorusGeometry(16, 1.4, 48, 200), torusMat);
torus.position.set(0, 7, -60);
torus.rotation.set(1.15, 0, 0.2);
world.add(torus);

// ---------------------------------------------------------------- portals
const portalVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const portalFS = `
  precision highp float;
  uniform sampler2D uMap; uniform float uHasMap; uniform float uTexAspect;
  uniform vec3 uAccent; uniform vec3 uBg; uniform float uHover; uniform float uFocus; uniform float uEnter;
  uniform float uTime; uniform float uAlpha; uniform float uLight; uniform float uSeed;
  varying vec2 vUv;
  float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q,0.)) + min(max(q.x,q.y),0.) - r; }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  void main(){
    vec2 size = vec2(${PW.toFixed(2)}, ${PH.toFixed(2)});
    vec2 p = (vUv - .5) * size * ${PAD.toFixed(2)};         // world units on the quad
    float rad = mix(.14, .0, uEnter);
    float d = sdBox(p, size*.5, rad);
    // inside: texture cover-fit with a hover ripple
    vec2 uv = p / size + .5;
    float ripple = sin(length(p)*9. - uTime*4.) * .004 * uHover;
    uv += normalize(p + 1e-4) * ripple;
    float portalAspect = size.x/size.y;
    vec2 tuv = uv - .5;
    if (uTexAspect > portalAspect) tuv.x *= portalAspect / uTexAspect; else tuv.y *= uTexAspect / portalAspect;
    tuv = tuv * mix(1., .92, uHover) + .5;
    vec3 tex = texture2D(uMap, tuv).rgb;
    // fallback: animated nebula in the accent colour
    float n = noise(uv*3. + vec2(uTime*.07, uSeed)) * .6 + noise(uv*7. - uTime*.05) * .4;
    vec3 neb = mix(vec3(.02), uAccent, smoothstep(.25, 1., n) * (1.1 - length(uv-.5)));
    vec3 col = mix(neb, tex, uHasMap);
    float lum = mix(.38, 1., max(uFocus, uHover*.8));
    col *= lum;
    col = mix(col, col*1.15 + uAccent*.06, uFocus);
    float scan = .97 + .03*sin(uv.y*900.);
    col *= scan;
    // vignette + rim
    float inner = smoothstep(0., -.5, d);
    col *= mix(.75, 1., inner);
    float rim = smoothstep(.02, .0, abs(d + .004));
    col = mix(col, uAccent, rim * (.35 + .65*max(uFocus, uHover)));
    float a = smoothstep(.006, -.006, d);
    // outer glow
    float glow = exp(-max(d,0.)*7.) * (.18 + .55*max(uFocus*.8, uHover)) * (1. - a);
    vec4 outC = vec4(col, a);
    outC.rgb = mix(uAccent, outC.rgb, a);
    outC.a = max(a, glow * (uLight > .5 ? .55 : 1.));
    outC.a *= uAlpha;
    if (outC.a < .003) discard;
    gl_FragColor = outC;
  }`;

function labelTexture(p, i) {
  const c = document.createElement("canvas");
  c.width = 640; c.height = 112;
  const g = c.getContext("2d");
  const draw = () => {
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = KIT.cssVar("--text");
    g.font = '500 44px "IBM Plex Sans", system-ui, sans-serif';
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    g.fillText(p.title, 320, 52);
    g.fillStyle = KIT.cssVar("--k-muted");
    g.font = '400 24px "IBM Plex Mono", ui-monospace, monospace';
    g.fillText(`${String(i + 1).padStart(2, "0")} · ${p.category.toUpperCase()}`, 320, 96);
  };
  draw();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { tex: t, redraw: () => { draw(); t.needsUpdate = true; } };
}

const loader = new THREE.TextureLoader();
const ring = new THREE.Group();
scene.add(ring);
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blank.needsUpdate = true;

const items = projects.map((p, i) => {
  const accent = new THREE.Color(p.accent);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uMap: { value: blank }, uHasMap: { value: 0 }, uTexAspect: { value: 4 / 3 },
      uAccent: { value: accent }, uBg: { value: palette.bg.clone() },
      uHover: { value: 0 }, uFocus: { value: 0 }, uEnter: { value: 0 }, uTime: { value: 0 },
      uAlpha: { value: 0 }, uLight: { value: palette.light ? 1 : 0 }, uSeed: { value: i * 3.7 },
    },
    vertexShader: portalVS, fragmentShader: portalFS,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PW * PAD, PH * PAD), mat);
  mesh.userData.index = i;
  const lbl = labelTexture(p, i);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6 * 112 / 640), new THREE.MeshBasicMaterial({ map: lbl.tex, transparent: true, depthWrite: false }));
  label.position.y = -PH / 2 - 0.42;
  const holder = new THREE.Group();
  holder.add(mesh, label);
  ring.add(holder);
  loader.load(`/assets/thumbs/${p.slug}.jpg`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    mat.uniforms.uMap.value = t;
    mat.uniforms.uTexAspect.value = t.image.width / t.image.height;
    mat.uniforms.uHasMap.value = 1;
  }, undefined, () => {});
  return { p, i, mat, mesh, label, lbl, holder, accent, slot: i, vis: 0, visT: 1, hover: 0, focus: 0, bob: Math.random() * 6 };
});

// ---------------------------------------------------------------- state
let visible = items.slice();
let rot = 0, rotTarget = 0, rotVel = 0;
let hovered = -1, focusIdx = -1, entering = false;
const cam = { z: 0, zT: 0, y: 0.15, yaw: 0, yawT: 0, pitch: 0, pitchT: 0 };
const startSlug = decodeURIComponent(location.hash.slice(1));
const startItem = items.find((it) => it.p.slug === startSlug);
if (startItem) { rot = rotTarget = startItem.slot; cam.z = -R + 0.9; }
else { cam.z = 9; } // fly in from behind
cam.zT = 0;

function relayout(keepItem) {
  visible.forEach((it, s) => (it.slot = s));
  items.forEach((it) => (it.visT = visible.includes(it) ? 1 : 0));
  const k = keepItem && visible.includes(keepItem) ? keepItem.slot : 0;
  rot = rotTarget = k;
}

function focused() { return visible.length ? visible[((Math.round(rotTarget) % visible.length) + visible.length) % visible.length] : null; }

// ---------------------------------------------------------------- caption
const cap = $("caption");
function updateCaption(force) {
  const it = focused();
  if (!it) return;
  if (!force && it.i === focusIdx) return;
  focusIdx = it.i;
  cap.classList.add("swap");
  setTimeout(() => {
    const p = it.p;
    $("cap-cat").textContent = p.category;
    $("cap-idx").textContent = `${String(it.slot + 1).padStart(2, "0")} / ${String(visible.length).padStart(2, "0")}`;
    $("cap-title").textContent = p.title;
    $("cap-tag").textContent = p.tagline;
    $("cap-desc").textContent = p.description;
    $("cap-tags").innerHTML = (p.tags || []).map((t) => `<span>${esc(t)}</span>`).join("");
    $("cap-enter").href = p.url;
    document.documentElement.style.setProperty("--k-accent", p.accent);
    cap.classList.remove("swap");
  }, focusIdx === -1 || force ? 0 : 180);
  history.replaceState(null, "", "#" + it.p.slug);
  gridMat.uniforms.uAccent.value.copy(it.accent);
}

// ---------------------------------------------------------------- filters + list
const cats = ["All", ...new Set(projects.map((p) => p.category))];
let activeCat = "All";
$("filters").innerHTML = cats.map((c) => `<button class="kit-chip${c === "All" ? " is-active" : ""}" data-cat="${esc(c)}" aria-pressed="${c === "All"}">${esc(c)}</button>`).join("");
$("filters").addEventListener("click", (e) => {
  const b = e.target.closest("[data-cat]");
  if (!b) return;
  activeCat = b.dataset.cat;
  $("filters").querySelectorAll(".kit-chip").forEach((x) => { const on = x === b; x.classList.toggle("is-active", on); x.setAttribute("aria-pressed", on); });
  const keep = focused();
  visible = items.filter((it) => activeCat === "All" || it.p.category === activeCat);
  relayout(keep);
  updateCaption(true);
});

$("list-grid").innerHTML = projects.map((p) => `
  <a class="g-item" href="${esc(p.url)}" style="--a:${esc(p.accent)}">
    <div class="g-item-img"><img src="/assets/thumbs/${esc(p.slug)}.jpg" alt="" loading="lazy" onerror="this.remove()"></div>
    <div class="g-item-body"><b>${esc(p.title)}</b><span>${esc(p.tagline)}</span></div>
  </a>`).join("");
function openList(open) {
  const l = $("list");
  l.hidden = !open;
  $("list-btn").setAttribute("aria-pressed", String(open));
  $("list-btn").classList.toggle("is-active", open);
}
$("list-btn").addEventListener("click", () => openList($("list").hidden));
$("list-pdf").addEventListener("click", (e) => { e.preventDefault(); location.href = "/#print"; });

$("prev").innerHTML = KIT.icon("back");
$("next").innerHTML = KIT.icon("arrow");
$("list-btn").innerHTML = KIT.icon("grid");
document.querySelector(".g-cv").innerHTML = KIT.icon("file") + "CV";
$("prev").addEventListener("click", () => go(-1));
$("next").addEventListener("click", () => go(1));
$("cap-enter").addEventListener("click", (e) => { e.preventDefault(); enter(); });

function go(d) { rotTarget = Math.round(rotTarget) + d; dismissIntro(); }
function goTo(it) {
  const m = visible.length;
  rotTarget = Math.round(rotTarget) + wrap(it.slot - Math.round(rotTarget), m);
  dismissIntro();
}

// ---------------------------------------------------------------- enter (fly through the portal)
function enter() {
  const it = focused();
  if (!it || entering) return;
  entering = true;
  rotTarget = Math.round(rotTarget);
  hint.hide();
  const t0 = performance.now(), z0 = cam.z;
  const dur = reduceMotion ? 1 : 900;
  const tick = (now) => {
    const k = clamp((now - t0) / dur, 0, 1), e = k * k * (3 - 2 * k);
    cam.zT = cam.z = z0 + (-R + 0.55 - z0) * e;
    it.mat.uniforms.uEnter.value = e;
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  setTimeout(() => KIT.navigate(it.p.url), reduceMotion ? 0 : 520);
}
addEventListener("pageshow", (e) => { if (e.persisted) { entering = false; cam.zT = 0; items.forEach((it) => (it.mat.uniforms.uEnter.value = 0)); document.querySelectorAll(".kit-veil").forEach((v) => v.remove()); } });

// ---------------------------------------------------------------- input
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(x, y) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(visible.map((it) => it.mesh), false);
  for (const h of hits) {
    const it = items[h.object.userData.index];
    // only count hits inside the rounded rectangle (quad has glow padding)
    const u = (h.uv.x - 0.5) * PAD, v = (h.uv.y - 0.5) * PAD;
    if (Math.abs(u) <= 0.5 && Math.abs(v) <= 0.5 && it.vis > 0.5) return it;
  }
  return null;
}

let drag = null;
const PX_PER_ITEM = () => (innerWidth <= 760 ? innerWidth * 0.6 : Math.min(innerWidth * 0.32, 300));
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, x0: e.clientX, t: performance.now(), rot0: rotTarget, moved: 0, last: e.clientX, lastT: performance.now() };
  rotVel = 0;
});
canvas.addEventListener("pointermove", (e) => {
  if (drag) {
    const dx = e.clientX - drag.x0;
    drag.moved = Math.max(drag.moved, Math.abs(dx), Math.abs(e.clientY - drag.y));
    if (drag.moved > 6) {
      rotTarget = drag.rot0 - dx / PX_PER_ITEM();
      const now = performance.now();
      rotVel = -(e.clientX - drag.last) / PX_PER_ITEM() / Math.max((now - drag.lastT) / 1000, 1e-3);
      drag.last = e.clientX; drag.lastT = now;
      dismissIntro();
    }
  } else if (e.pointerType === "mouse") {
    const it = pick(e.clientX, e.clientY);
    hovered = it ? it.i : -1;
    canvas.style.cursor = it ? "pointer" : "grab";
  }
  // subtle parallax
  cam.yawT = -((e.clientX / innerWidth) - 0.5) * 0.06;
  cam.pitchT = -((e.clientY / innerHeight) - 0.5) * 0.04;
});
const endDrag = (e) => {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.moved <= 6 && performance.now() - d.t < 600) {
    const it = pick(e.clientX, e.clientY);
    if (it) { if (it === focused()) enter(); else goTo(it); }
    return;
  }
  // inertia then snap
  rotTarget = Math.round(rotTarget + clamp(rotVel * 0.12, -2, 2));
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", () => { drag = null; rotTarget = Math.round(rotTarget); });
canvas.addEventListener("pointerleave", () => { hovered = -1; });

let wheelAcc = 0, wheelLock = 0;
addEventListener("wheel", (e) => {
  if (!$("list").hidden) return;
  e.preventDefault();
  wheelAcc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  const now = performance.now();
  if (Math.abs(wheelAcc) > 40 && now > wheelLock) { go(Math.sign(wheelAcc)); wheelAcc = 0; wheelLock = now + 260; }
}, { passive: false });

addEventListener("keydown", (e) => {
  if (e.target.closest && e.target.closest("input,textarea,select")) return;
  if (e.key === "ArrowRight" || e.key === "d") go(1);
  else if (e.key === "ArrowLeft" || e.key === "a") go(-1);
  else if (e.key === "Enter" && document.activeElement === document.body) enter();
  else if (e.key === "l") openList($("list").hidden);
  else if (e.key === "Escape") openList(false);
});

// ---------------------------------------------------------------- intro / hints
const hint = KIT.hint(matchMedia("(pointer: coarse)").matches ? "Swipe to browse · tap a portal to enter" : "Drag, scroll or <kbd>←</kbd><kbd>→</kbd> to browse · click to enter", 0);
let introGone = false;
function dismissIntro() {
  if (introGone) return;
  introGone = true;
  $("intro").classList.add("dim");
  hint.hide();
}
setTimeout(() => hint.hide(), 5200);
if (innerWidth <= 760) setTimeout(dismissIntro, 7000);

// ---------------------------------------------------------------- theme
KIT.onTheme(() => {
  readPalette();
  scene.background.copy(palette.bg);
  scene.fog.color.copy(palette.bg);
  dustMat.uniforms.uColor.value.copy(palette.text);
  gridMat.uniforms.uColor.value.copy(palette.text);
  torusMat.uniforms.uBg.value.copy(palette.bg);
  items.forEach((it) => { it.mat.uniforms.uBg.value.copy(palette.bg); it.mat.uniforms.uLight.value = palette.light ? 1 : 0; it.lbl.redraw(); });
  const f = focused(); if (f) document.documentElement.style.setProperty("--k-accent", f.p.accent);
});
document.fonts?.ready.then(() => items.forEach((it) => it.lbl.redraw()));

// ---------------------------------------------------------------- resize
let narrow = false;
function resize() {
  const w = innerWidth, h = innerHeight;
  narrow = w <= 760;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const portrait = w / h < 0.8;
  camera.fov = portrait ? 62 : 50;
  if (w > 760) camera.setViewOffset(w, h, w * 0.11, 0, w, h);      // leave room for the caption on the right
  else camera.setViewOffset(w, h, 0, h * 0.17, w, h);              // and below on phones
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
const tmpCol = new THREE.Color();
updateCaption(true);
// fade the page in
const veil = document.createElement("div");
veil.className = "kit-veil";
document.body.appendChild(veil);
requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add("out")));
setTimeout(() => veil.remove(), 900);

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (!drag) rotTarget += 0; // snapping handled at release
  rot = drag ? damp(rot, rotTarget, 24, dt) : damp(rot, rotTarget, 7, dt);
  cam.z = damp(cam.z, cam.zT, entering ? 30 : 2.4, dt);
  cam.yaw = damp(cam.yaw, cam.yawT, 3, dt);
  cam.pitch = damp(cam.pitch, cam.pitchT, 3, dt);
  camera.position.set(0, cam.y, cam.z);
  camera.rotation.set(cam.pitch, cam.yaw, 0, "YXZ");

  const m = visible.length;
  const f = focused();
  for (const it of items) {
    it.vis = damp(it.vis, it.visT, 6, dt);
    const d = it.visT ? wrap(it.slot - rot, m) : wrap(it.slot - rot, Math.max(m, 1)) * 1.4;
    const a = d * STEP;
    const bob = reduceMotion ? 0 : Math.sin(t * 0.7 + it.bob) * 0.09;
    it.holder.position.set(Math.sin(a) * R, bob + (1 - it.vis) * -1.5, -Math.cos(a) * R);
    it.holder.rotation.set(0, -a, Math.sin(t * 0.5 + it.bob) * 0.012);
    const s = 0.6 + 0.4 * it.vis;
    it.holder.scale.setScalar(s);
    const fade = clamp(1.35 - Math.abs(a) / 1.25, 0, 1);
    const isF = it === f && !drag ? 1 : 0;
    it.focus = damp(it.focus, isF, 6, dt);
    it.hover = damp(it.hover, hovered === it.i ? 1 : 0, 10, dt);
    const u = it.mat.uniforms;
    u.uTime.value = t; u.uFocus.value = it.focus; u.uHover.value = it.hover;
    u.uAlpha.value = fade * it.vis;
    it.label.material.opacity = narrow ? 0 : fade * it.vis * (0.35 + 0.65 * it.focus);
    it.holder.visible = u.uAlpha.value > 0.002;
  }
  if (f) { tmpCol.copy(f.accent); torusMat.uniforms.uAccent.value.lerp(tmpCol, 1 - Math.exp(-2 * dt)); }
  torus.rotation.z += dt * 0.03;
  torus.rotation.x = 1.15 + Math.sin(t * 0.1) * 0.05;
  world.rotation.y = rot * -0.02;
  dustMat.uniforms.uTime.value = t;
  gridMat.uniforms.uTime.value = t;
  if (!drag) updateCaption();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
