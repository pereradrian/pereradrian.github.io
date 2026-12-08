// SmoothLife (Rafler 2011) on the GPU: disk "cell", ring "neighbourhood", smooth birth/survival intervals.
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c");
const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) {
  KIT.hint("This device cannot run the simulation (WebGL2 float textures needed).", 0);
  throw new Error("no webgl2 float");
}

const R = 12; // outer radius in cells; the parameters below are tuned for it
// mode 0: discrete step f' = s;  1: relaxation f += dt (s - f);  2: growth f += dt (2s - 1)
const PRESETS = {
  Creatures: { b: [0.278, 0.365], d: [0.267, 0.445], mode: 0, dt: 1 },
  Labyrinth: { b: [0.278, 0.365], d: [0.267, 0.445], mode: 1, dt: 0.2 },
  Cells: { b: [0.257, 0.336], d: [0.365, 0.549], mode: 1, dt: 0.3 },
  Worms: { b: [0.254, 0.312], d: [0.340, 0.518], mode: 2, dt: 0.1 },
};
let name = "Creatures", P = PRESETS[name], running = true, sps = 24;

const VS = `#version 300 es
in vec2 pos; out vec2 vUv; void main(){ vUv = pos * .5 + .5; gl_Position = vec4(pos, 0., 1.); }`;
function program(fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, "pos");
  gl.linkProgram(p);
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}
const sim = program(`#version 300 es
precision highp float;
#define R ${R}
uniform sampler2D uS; uniform vec2 uPx; uniform vec2 uB; uniform vec2 uD; uniform int uMode; uniform float uDt;
in vec2 vUv; out vec4 o;
float s1(float x, float a, float al){ return 1. / (1. + exp(-4. * (x - a) / al)); }
void main(){
  float m = 0., n = 0., mw = 0., nw = 0., ri = float(R) / 3.;
  for (int y = -R; y <= R; y++) for (int x = -R; x <= R; x++) {
    float d = length(vec2(x, y));
    if (d > float(R) + .5) continue;
    float disk = clamp(ri + .5 - d, 0., 1.), ring = clamp(float(R) + .5 - d, 0., 1.) - disk;
    float v = texture(uS, vUv + vec2(x, y) * uPx).r;
    m += v * disk; mw += disk; n += v * ring; nw += ring;
  }
  m /= mw; n /= nw;
  float k = s1(m, .5, .147);
  float lo = mix(uB.x, uD.x, k), hi = mix(uB.y, uD.y, k);
  float s = s1(n, lo, .028) * (1. - s1(n, hi, .028));
  float f = texture(uS, vUv).r;
  float nf = uMode == 0 ? s : uMode == 1 ? f + uDt * (s - f) : f + uDt * (2. * s - 1.);
  o = vec4(clamp(nf, 0., 1.), 0., 0., 1.);
}`);
const paintP = program(`#version 300 es
precision highp float;
uniform sampler2D uS; uniform vec2 uAt; uniform vec2 uSize; uniform float uR; uniform float uV; uniform float uSeed; uniform bool uRandom; uniform bool uClear;
in vec2 vUv; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
void main(){
  float f = texture(uS, vUv).r;
  vec2 cell = vUv * uSize;
  if (uClear) f = 0.;
  else if (uRandom) {
    // scattered disks of roughly the neighbourhood size
    vec2 g = floor(cell / 18.); f = 0.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = g + vec2(i, j); if (h(c) > .45) continue;
      vec2 p = (c + vec2(h(c + 1.7), h(c + 4.2))) * 18.;
      if (distance(cell, p) < 5. + 8. * h(c + 9.1)) f = 1.;
    }
  } else {
    vec2 d = abs(vUv - uAt); d = min(d, 1. - d);
    if (length(d * uSize) < uR) f = uV;
  }
  o = vec4(f, 0., 0., 1.);
}`);
const show = program(`#version 300 es
precision highp float;
uniform sampler2D uS; uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; in vec2 vUv; out vec4 o;
void main(){ float f = texture(uS, vUv).r; vec3 c = f < .5 ? mix(uC0, uC1, f * 2.) : mix(uC1, uC2, f * 2. - 1.); o = vec4(c, 1.); }`);

const vbo = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

let W = 0, H = 0, tex = [], fbo = [], cur = 0;
function targets() {
  tex.forEach((t) => gl.deleteTexture(t)); fbo.forEach((f) => gl.deleteFramebuffer(f)); tex = []; fbo = [];
  for (let i = 0; i < 2; i++) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    tex.push(t); fbo.push(f);
  }
}
function pass(prog) {
  gl.viewport(0, 0, W, H);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1 - cur]);
  gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  cur = 1 - cur;
}
function paint({ x = 0, y = 0, r = 0, v = 1, random = false, clear = false }) {
  gl.useProgram(paintP.p);
  gl.uniform2f(paintP.u.uAt, x, y); gl.uniform2f(paintP.u.uSize, W, H);
  gl.uniform1f(paintP.u.uR, r); gl.uniform1f(paintP.u.uV, v); gl.uniform1f(paintP.u.uSeed, Math.random() * 100);
  gl.uniform1i(paintP.u.uRandom, random ? 1 : 0); gl.uniform1i(paintP.u.uClear, clear ? 1 : 0);
  pass(paintP);
}
function step() {
  gl.useProgram(sim.p);
  gl.uniform2f(sim.u.uPx, 1 / W, 1 / H);
  gl.uniform2fv(sim.u.uB, P.b); gl.uniform2fv(sim.u.uD, P.d);
  gl.uniform1i(sim.u.uMode, P.mode); gl.uniform1f(sim.u.uDt, P.dt);
  pass(sim);
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
function draw() {
  const light = KIT.theme === "light";
  gl.useProgram(show.p);
  gl.uniform3fv(show.u.uC0, hex(KIT.cssVar("--bg")));
  gl.uniform3fv(show.u.uC1, hex(light ? "#84a83c" : "#2f6b4f"));
  gl.uniform3fv(show.u.uC2, hex(light ? "#1f3a0a" : "#eaffd0"));
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
  const cell = Math.max(2.4, innerWidth / 320);
  const nW = Math.round(innerWidth / cell), nH = Math.round(innerHeight / cell);
  if (nW !== W || nH !== H) { W = nW; H = nH; targets(); paint({ random: true }); }
}

// reseed if everything has died (checked on a tiny copy of the canvas)
const probe = document.createElement("canvas"); probe.width = probe.height = 48;
const pctx = probe.getContext("2d", { willReadFrequently: true });
function extinct() {
  pctx.drawImage(canvas, 0, 0, 48, 48);
  const d = pctx.getImageData(0, 0, 48, 48).data;
  let diff = 0;
  for (let i = 4; i < d.length; i += 4) diff = Math.max(diff, Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]));
  return diff < 12;
}

let acc = 0, last = performance.now(), frames = 0, painting = null;
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  if (painting) paint({ x: painting.x, y: painting.y, r: 10, v: painting.erase ? 0 : 1 });
  if (running) {
    acc += dt * sps;
    for (let i = 0; acc >= 1 && i < 3; i++) { step(); acc -= 1; }
    if (acc > 1) acc = 0;
  }
  draw();
  if (++frames % 180 === 0 && running && !painting && extinct()) paint({ random: true });
  requestAnimationFrame(loop);
}

// ---- input
const at = (e) => ({ x: e.clientX / innerWidth, y: 1 - e.clientY / innerHeight });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); painting = { ...at(e), erase: e.button === 2 || e.shiftKey }; hint.hide(); });
canvas.addEventListener("pointermove", (e) => { if (painting) Object.assign(painting, at(e)); });
["pointerup", "pointercancel"].forEach((t) => canvas.addEventListener(t, () => (painting = null)));

// ---- UI
$("presets").innerHTML = Object.keys(PRESETS).map((n) => `<button class="kit-chip${n === name ? " is-active" : ""}" data-p="${n}">${n}</button>`).join("");
$("presets").addEventListener("click", (e) => {
  const b = e.target.closest("[data-p]"); if (!b) return;
  name = b.dataset.p; P = PRESETS[name]; paint({ random: true });
  $("presets").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b));
});
$("play").innerHTML = KIT.icon("pause"); $("reset").innerHTML = KIT.icon("shuffle"); $("clear").innerHTML = KIT.icon("eraser"); $("shot").innerHTML = KIT.icon("camera");
const toggle = () => { running = !running; $("play").innerHTML = KIT.icon(running ? "pause" : "play"); };
$("play").addEventListener("click", toggle);
$("reset").addEventListener("click", () => paint({ random: true }));
$("clear").addEventListener("click", () => paint({ clear: true }));
$("speed").addEventListener("input", (e) => (sps = +e.target.value));
$("shot").addEventListener("click", () => { draw(); const a = document.createElement("a"); a.download = `smoothlife-${Date.now()}.png`; a.href = canvas.toDataURL("image/png"); a.click(); });
addEventListener("keydown", (e) => { if (e.target.closest("input")) return; if (e.key === " ") { e.preventDefault(); toggle(); } else if (e.key === "r") paint({ random: true }); });
addEventListener("resize", resize);
resize();
requestAnimationFrame(loop);
const hint = KIT.hint("Drag to paint life · right-click to erase", 4500);
