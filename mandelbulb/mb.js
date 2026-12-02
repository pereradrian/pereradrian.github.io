// Ray-marched fractals (WebGL2). Adaptive resolution: low while interacting, sharp when idle.
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c");
const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
if (!gl) { KIT.hint("WebGL2 is not available on this device.", 0); throw new Error("no webgl2"); }

const KINDS = [
  { name: "Mandelbulb", id: 0, p: 8, pr: [2, 12], dist: 2.6 },
  { name: "Mandelbox", id: 1, p: -2.0, pr: [-3, 3], dist: 7.5 },
  { name: "Menger", id: 2, p: 3, pr: [2, 4], dist: 3.6 },
  { name: "Sierpinski", id: 3, p: 2, pr: [1.6, 2.6], dist: 3.4 },
];

const FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform vec3 uEye; uniform mat3 uCam; uniform int uKind; uniform float uP; uniform int uIter;
uniform vec3 uAccent; uniform vec3 uBg; uniform float uGlow; uniform float uLight; uniform float uTime;
out vec4 o;
vec4 trap;

float deBulb(vec3 p){
  vec3 z = p; float dr = 1., r = 0.; trap = vec4(1e9);
  for (int i = 0; i < 16; i++) {
    if (i >= uIter) break;
    r = length(z); if (r > 2.) break;
    float th = acos(clamp(z.z/r,-1.,1.)) * uP, ph = atan(z.y, z.x) * uP;
    dr = pow(r, uP-1.) * uP * dr + 1.;
    z = pow(r, uP) * vec3(sin(th)*cos(ph), sin(th)*sin(ph), cos(th)) + p;
    trap = min(trap, vec4(abs(z), dot(z,z)));
  }
  return .5 * log(r) * r / dr;
}
float deBox(vec3 p){
  vec3 z = p; float dr = 1.; trap = vec4(1e9);
  for (int i = 0; i < 16; i++) {
    if (i >= uIter) break;
    z = clamp(z, -1., 1.) * 2. - z;
    float r2 = dot(z, z);
    if (r2 < .25) { z *= 4.; dr *= 4.; } else if (r2 < 1.) { z /= r2; dr /= r2; }
    z = z * uP + p;
    dr = dr * abs(uP) + 1.;
    trap = min(trap, vec4(abs(z), r2));
  }
  return length(z) / abs(dr);
}
float deMenger(vec3 p){
  float s = 1.; trap = vec4(1e9);
  vec3 z = p;
  float d = 0.;
  vec3 q = abs(z) - 1.; d = length(max(q,0.)) + min(max(q.x,max(q.y,q.z)),0.);
  for (int i = 0; i < 8; i++) {
    if (i >= min(uIter, 6)) break;
    vec3 a = mod(z * s, 2.) - 1.;
    s *= uP;
    vec3 r = abs(1. - uP * abs(a));
    float da = max(r.x, r.y), db = max(r.y, r.z), dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.) / s;
    d = max(d, c);
    trap = min(trap, vec4(abs(a), dot(a,a)));
  }
  return d;
}
float deSier(vec3 z){
  trap = vec4(1e9); float s = 1.;
  for (int i = 0; i < 16; i++) {
    if (i >= uIter) break;
    if (z.x + z.y < 0.) z.xy = -z.yx;
    if (z.x + z.z < 0.) z.xz = -z.zx;
    if (z.y + z.z < 0.) z.zy = -z.yz;
    z = z * uP - vec3(1.) * (uP - 1.);
    s *= uP;
    trap = min(trap, vec4(abs(z), dot(z,z)));
  }
  return (length(z) - 1.5) / s;
}
float de(vec3 p){
  if (uKind == 0) return deBulb(p);
  if (uKind == 1) return deBox(p);
  if (uKind == 2) return deMenger(p);
  return deSier(p);
}
vec3 normalAt(vec3 p, float e){
  vec2 k = vec2(1,-1);
  return normalize(k.xyy*de(p+k.xyy*e) + k.yyx*de(p+k.yyx*e) + k.yxy*de(p+k.yxy*e) + k.xxx*de(p+k.xxx*e));
}
void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes) / uRes.y;
  vec3 rd = normalize(uCam * vec3(uv, .95));
  vec3 ro = uEye;
  float t = 0., d = 0., glow = 0.; int steps = 0;
  float px = 1.2 / uRes.y;
  bool hit = false;
  for (int i = 0; i < 180; i++) {
    vec3 p = ro + rd*t;
    d = de(p);
    glow += exp(-d*24.) * .012;
    if (d < px * t) { hit = true; break; }
    t += d * .9;
    steps = i;
    if (t > 40.) break;
  }
  vec3 col;
  vec2 q = gl_FragCoord.xy / uRes - .5;
  vec3 bg = uBg * (1. - dot(q,q)*(uLight > .5 ? .25 : .9));
  if (hit) {
    vec3 p = ro + rd*t;
    vec3 n = normalAt(p, max(px*t*.5, 1e-4));
    vec4 tr = trap;
    vec3 base = mix(uAccent, vec3(.35,.55,1.), clamp(tr.x*.7, 0., 1.));
    base = mix(base, vec3(1.,.95,.9), clamp(tr.w*.15 - .2, 0., 1.)*.6);
    base = mix(base, uAccent*.3, clamp(tr.y, 0., 1.)*.35);
    vec3 L = normalize(vec3(.6,.8,.4));
    float dif = clamp(dot(n, L), 0., 1.);
    float amb = .5 + .5*n.y;
    float ao = 1. - float(steps)/180.;
    ao = pow(clamp(ao, 0., 1.), 2.2);
    float rim = pow(1. - clamp(dot(n, -rd), 0., 1.), 3.);
    vec3 h = normalize(L - rd);
    float spec = pow(clamp(dot(n, h), 0., 1.), 40.);
    col = base * (.25*amb + .9*dif) * ao + spec*.5*ao + rim*uAccent*.5*ao;
    col = mix(col, bg, smoothstep(6., 30., t));
  } else {
    col = bg;
  }
  col += uAccent * glow * uGlow * (uLight > .5 ? .6 : 1.);
  col = pow(col, vec3(.4545));
  o = vec4(col, 1.);
}`;

function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
const prog = gl.createProgram();
gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
  in vec2 pos; void main(){ gl_Position = vec4(pos,0.,1.); }`));
gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
gl.bindAttribLocation(prog, 0, "pos");
gl.linkProgram(prog);
gl.useProgram(prog);
const U = {};
for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(prog, i).name; U[n] = gl.getUniformLocation(prog, n); }
const vbo = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

// ---------------------------------------------------------------- state
let kind = KINDS[0];
const st = { yaw: 0.6, pitch: 0.35, dist: kind.dist, distT: kind.dist, p: kind.p, iter: 10, glow: 0.35, spin: true, breathe: false };
const mobile = matchMedia("(max-width: 760px)").matches;
let quality = mobile ? 0.5 : 0.85;   // adapts to keep the frame rate up
let moving = 0, needs = true, lastRender = 0, fpsAvg = 60;

function resizeTo(scale) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(64, Math.round(innerWidth * dpr * scale)), h = Math.max(64, Math.round(innerHeight * dpr * scale));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}
addEventListener("resize", () => (needs = true));

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
function camMatrix() {
  const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
  const eye = [st.dist * cp * sy, st.dist * sp, st.dist * cp * cy];
  const f = eye.map((v) => -v / st.dist);
  const r = [f[2], 0, -f[0]]; const rl = Math.hypot(...r); r.forEach((_, i) => (r[i] /= rl));
  const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  return { eye, m: [...r.map((v) => -v), ...u, ...f] };
}

function render(scale) {
  resizeTo(scale);
  gl.viewport(0, 0, canvas.width, canvas.height);
  const { eye, m } = camMatrix();
  gl.uniform2f(U.uRes, canvas.width, canvas.height);
  gl.uniform3fv(U.uEye, eye);
  gl.uniformMatrix3fv(U.uCam, false, m);
  gl.uniform1i(U.uKind, kind.id);
  gl.uniform1f(U.uP, st.p);
  gl.uniform1i(U.uIter, st.iter);
  gl.uniform1f(U.uGlow, st.glow);
  gl.uniform3fv(U.uAccent, hex(KIT.cssVar("--k-accent") || "#ffb347"));
  gl.uniform3fv(U.uBg, hex(KIT.cssVar("--bg")).map((v) => Math.pow(v, 2.2)));
  gl.uniform1f(U.uLight, KIT.theme === "light" ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

let t0 = performance.now(), sharpDone = false;
function loop(now) {
  const dt = Math.min((now - t0) / 1000, 0.1); t0 = now;
  const animating = st.spin || st.breathe || Math.abs(st.dist - st.distT) > 1e-3 || moving > 0;
  if (st.spin && !drag) st.yaw += dt * 0.12;
  if (st.breathe) { st.p = kind.id === 0 ? 6 + 3 * Math.sin(now / 2400) : kind.p + 0.15 * Math.sin(now / 1800); syncP(); }
  st.dist += (st.distT - st.dist) * (1 - Math.exp(-8 * dt));
  moving = Math.max(0, moving - dt);
  if (animating || needs) {
    const start = performance.now();
    render(quality * (moving > 0 ? 0.6 : 1));
    gl.finish?.();
    const ms = performance.now() - start;
    fpsAvg = fpsAvg * 0.9 + (1000 / Math.max(16.7, ms + 4)) * 0.1;
    if (fpsAvg < 30 && quality > 0.3) quality -= 0.03;
    else if (fpsAvg > 55 && quality < (mobile ? 0.7 : 1)) quality += 0.01;
    needs = false; sharpDone = false; lastRender = now;
  } else if (!sharpDone && now - lastRender > 250) {
    render(Math.min(1, quality * 1.4)); // one sharp frame when idle
    sharpDone = true;
  }
  $("stat").innerHTML = `${kind.name} · <b>${canvas.width}×${canvas.height}</b>`;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------------------------------------------------------------- input
let drag = null;
const pointers = new Map();
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY }; hint.hide(); });
canvas.addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId)) return;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const before = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    pointers.set(e.pointerId, e);
    const [c, d] = [...pointers.values()];
    const after = Math.hypot(c.clientX - d.clientX, c.clientY - d.clientY);
    if (before > 0) st.distT = clampDist(st.distT * before / after);
    moving = 0.3; return;
  }
  pointers.set(e.pointerId, e);
  if (!drag) return;
  st.yaw -= (e.clientX - drag.x) * 0.006;
  st.pitch = Math.max(-1.45, Math.min(1.45, st.pitch + (e.clientY - drag.y) * 0.006));
  drag = { x: e.clientX, y: e.clientY };
  moving = 0.3;
});
const up = (e) => { pointers.delete(e.pointerId); if (!pointers.size) drag = null; };
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", up);
const clampDist = (d) => Math.max(kind.dist * 0.25, Math.min(kind.dist * 2.5, d));
canvas.addEventListener("wheel", (e) => { e.preventDefault(); st.distT = clampDist(st.distT * Math.exp(e.deltaY * 0.001)); moving = 0.3; }, { passive: false });

// ---------------------------------------------------------------- UI
const icon = KIT.icon;
$("spin").innerHTML = icon("reset");
$("breathe").innerHTML = icon("spark");
$("params-btn").innerHTML = icon("grid");
$("shot").innerHTML = icon("camera");
$("kinds").innerHTML = KINDS.map((k, i) => `<button class="kit-chip${i ? "" : " is-active"}" data-k="${i}">${k.name}</button>`).join("");
const syncP = () => { $("p").value = st.p; $("pv").textContent = st.p.toFixed(2); };
function setKind(i) {
  kind = KINDS[i];
  st.p = kind.p; st.distT = kind.dist;
  $("p").min = kind.pr[0]; $("p").max = kind.pr[1];
  syncP();
  $("kinds").querySelectorAll(".kit-chip").forEach((b) => b.classList.toggle("is-active", +b.dataset.k === i));
  needs = true;
}
$("kinds").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) setKind(+b.dataset.k); });
$("p").addEventListener("input", (e) => { st.p = +e.target.value; syncP(); moving = 0.3; });
$("d").addEventListener("input", (e) => { st.iter = +e.target.value; $("dv").textContent = st.iter; needs = true; });
$("g").addEventListener("input", (e) => { st.glow = +e.target.value; $("gv").textContent = st.glow.toFixed(2); needs = true; });
$("dv").textContent = st.iter; $("gv").textContent = st.glow.toFixed(2); syncP();
const toggle = (id, key) => { st[key] = !st[key]; $(id).setAttribute("aria-pressed", st[key]); needs = true; };
$("spin").addEventListener("click", () => toggle("spin", "spin"));
$("breathe").addEventListener("click", () => toggle("breathe", "breathe"));
$("params-btn").addEventListener("click", () => $("params").classList.toggle("open"));
$("shot").addEventListener("click", () => {
  render(1);
  const a = document.createElement("a");
  a.download = `${kind.name.toLowerCase()}-${Date.now()}.png`;
  a.href = canvas.toDataURL("image/png");
  a.click();
  needs = true;
});
KIT.onTheme(() => (needs = true));
const hint = KIT.hint("Drag to orbit · scroll or pinch to zoom", 4000);
