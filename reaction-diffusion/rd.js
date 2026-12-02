// Gray–Scott reaction–diffusion on the GPU (WebGL2, half-float ping-pong).
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c");
const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
if (!gl) { KIT.hint("WebGL2 is not available on this device.", 0); throw new Error("no webgl2"); }
const hasFloat = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
gl.getExtension("OES_texture_float_linear");
if (!hasFloat) { KIT.hint("This GPU cannot render to float textures.", 0); throw new Error("no float rt"); }

const PRESETS = [
  { name: "Coral", F: 0.0545, k: 0.062 },
  { name: "Mitosis", F: 0.0367, k: 0.0649 },
  { name: "Fingerprint", F: 0.055, k: 0.062 * 1.0 + 0.0005 },
  { name: "Worms", F: 0.078, k: 0.061 },
  { name: "Spots", F: 0.035, k: 0.065 },
  { name: "Maze", F: 0.029, k: 0.057 },
  { name: "Solitons", F: 0.03, k: 0.062 },
  { name: "Waves", F: 0.014, k: 0.054 },
  { name: "Parameter map", F: 0.04, k: 0.06, map: true },
];
const PALETTES = {
  Lagoon: { dark: ["#05080a", "#0c3b3a", "#4fe0b6", "#e8fff7"], light: ["#f5f4f0", "#bfe8db", "#0d8f6d", "#05221b"] },
  Ember: { dark: ["#070405", "#4a1208", "#ff7a3d", "#fff0c9"], light: ["#f7f2ea", "#f3c6a5", "#c2410c", "#2a0a02"] },
  Ink: { dark: ["#0a0c0f", "#202630", "#9aa6b8", "#ffffff"], light: ["#f5f4f0", "#c9c6bd", "#3b3a36", "#0b0b0a"] },
};

// ---------------------------------------------------------------- GL helpers
function sh(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function prog(fs) {
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, `#version 300 es
    in vec2 pos; out vec2 vUv; void main(){ vUv = pos*.5+.5; gl_Position = vec4(pos,0.,1.); }`));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, "pos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}
const vbo = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

const simP = prog(`#version 300 es
  precision highp float;
  uniform sampler2D uS; uniform vec2 uPx; uniform float uF; uniform float uK; uniform bool uMap;
  uniform vec3 uBrush; uniform float uErase; uniform float uAspect;
  in vec2 vUv; out vec4 o;
  void main(){
    vec2 c = texture(uS, vUv).rg;
    vec2 lap = -c
      + .2*(texture(uS, vUv+vec2(uPx.x,0)).rg + texture(uS, vUv-vec2(uPx.x,0)).rg + texture(uS, vUv+vec2(0,uPx.y)).rg + texture(uS, vUv-vec2(0,uPx.y)).rg)
      + .05*(texture(uS, vUv+uPx).rg + texture(uS, vUv-uPx).rg + texture(uS, vUv+vec2(uPx.x,-uPx.y)).rg + texture(uS, vUv+vec2(-uPx.x,uPx.y)).rg);
    float F = uF, k = uK;
    if (uMap) { F = mix(.01, .1, vUv.x); k = mix(.045, .07, vUv.y); }
    float a = c.r, b = c.g, abb = a*b*b;
    a += 1.0*lap.r - abb + F*(1.-a);
    b += .5*lap.g + abb - (k+F)*b;
    if (uBrush.z > 0.) {
      vec2 d = vUv - uBrush.xy; d.x *= uAspect;
      float m = smoothstep(uBrush.z, uBrush.z*.6, length(d));
      if (uErase > .5) b = mix(b, 0., m); else { b = mix(b, 1., m*.9); }
    }
    o = vec4(clamp(a,0.,1.), clamp(b,0.,1.), 0., 1.);
  }`);
const seedP = prog(`#version 300 es
  precision highp float;
  uniform float uSeed; uniform float uAspect; in vec2 vUv; out vec4 o;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uSeed)*43758.5453); }
  void main(){
    float b = 0.;
    for (int i = 0; i < 24; i++) {
      vec2 c = vec2(h(vec2(float(i), 1.)), h(vec2(float(i), 7.)));
      vec2 d = vUv - c; d.x *= uAspect;
      float r = .01 + .035*h(vec2(float(i), 3.));
      b = max(b, step(length(d), r) * step(.5, h(floor(vUv*300.) + float(i))));
    }
    o = vec4(1., b, 0., 1.);
  }`);
const drawP = prog(`#version 300 es
  precision highp float;
  uniform sampler2D uS; uniform vec2 uPx; uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform float uLight;
  in vec2 vUv; out vec4 o;
  void main(){
    float b = texture(uS, vUv).g;
    float bx = texture(uS, vUv+vec2(uPx.x,0)).g - texture(uS, vUv-vec2(uPx.x,0)).g;
    float by = texture(uS, vUv+vec2(0,uPx.y)).g - texture(uS, vUv-vec2(0,uPx.y)).g;
    vec3 n = normalize(vec3(-bx*6., -by*6., 1.));
    float diff = clamp(dot(n, normalize(vec3(-.5,.6,.8))), 0., 1.);
    float spec = pow(clamp(dot(reflect(-normalize(vec3(-.5,.6,.8)), n), vec3(0,0,1)), 0., 1.), 24.);
    float t = smoothstep(.0, .42, b);
    vec3 col = t < .33 ? mix(uC0, uC1, t/.33) : t < .66 ? mix(uC1, uC2, (t-.33)/.33) : mix(uC2, uC3, (t-.66)/.34);
    col *= mix(1., .55 + .6*diff, smoothstep(.02,.2,b));
    col += spec * .35 * smoothstep(.05,.3,b) * (1. - uLight*.6);
    vec2 q = vUv - .5; col *= 1. - dot(q,q)*.5*(1.-uLight);
    o = vec4(col, 1.);
  }`);

// ---------------------------------------------------------------- state
let W = 0, H = 0, tex = [], fbo = [], cur = 0;
let P = { ...PRESETS[0] }, steps = 12, running = true, erase = false, rightErase = false, brushPx = 14, paletteName = "Lagoon";
const brush = { x: 0, y: 0, on: false };
const SCALE = matchMedia("(max-width: 760px)").matches ? 2 : 1.6;

function makeTargets() {
  tex.forEach((t) => gl.deleteTexture(t)); fbo.forEach((f) => gl.deleteFramebuffer(f));
  tex = []; fbo = [];
  for (let i = 0; i < 2; i++) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    tex.push(t); fbo.push(f);
  }
  seed();
}
function seed() {
  gl.useProgram(seedP.p);
  gl.uniform1f(seedP.u.uSeed, Math.random() * 100);
  gl.uniform1f(seedP.u.uAspect, W / H);
  gl.viewport(0, 0, W, H);
  for (let i = 0; i < 2; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[i]); gl.drawArrays(gl.TRIANGLES, 0, 3); }
}
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
  const nW = Math.round(innerWidth / SCALE), nH = Math.round(innerHeight / SCALE);
  if (nW !== W || nH !== H) { W = nW; H = nH; makeTargets(); }
}
addEventListener("resize", resize);
resize();

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
function frame() {
  gl.useProgram(simP.p);
  gl.uniform2f(simP.u.uPx, 1 / W, 1 / H);
  gl.uniform1f(simP.u.uF, P.F); gl.uniform1f(simP.u.uK, P.k);
  gl.uniform1i(simP.u.uMap, P.map ? 1 : 0);
  gl.uniform1f(simP.u.uErase, erase || rightErase ? 1 : 0);
  gl.uniform1f(simP.u.uAspect, W / H);
  gl.viewport(0, 0, W, H);
  const n = running ? steps : brush.on ? 1 : 0;
  for (let i = 0; i < n; i++) {
    gl.uniform3f(simP.u.uBrush, brush.x, brush.y, brush.on ? brushPx / innerHeight : 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1 - cur]);
    gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    cur = 1 - cur;
  }
  gl.useProgram(drawP.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
  gl.uniform2f(drawP.u.uPx, 1 / W, 1 / H);
  const pal = PALETTES[paletteName][KIT.theme === "light" ? "light" : "dark"];
  ["uC0", "uC1", "uC2", "uC3"].forEach((u, i) => gl.uniform3fv(drawP.u[u], hex(pal[i])));
  gl.uniform1f(drawP.u.uLight, KIT.theme === "light" ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- input
const setBrush = (e) => { brush.x = e.clientX / innerWidth; brush.y = 1 - e.clientY / innerHeight; };
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); rightErase = e.button === 2 || e.shiftKey; brush.on = true; setBrush(e); hint.hide(); });
canvas.addEventListener("pointermove", (e) => { if (brush.on) setBrush(e); });
["pointerup", "pointercancel"].forEach((t) => canvas.addEventListener(t, () => { brush.on = false; rightErase = false; }));

// ---------------------------------------------------------------- UI
const icon = KIT.icon;
$("play").innerHTML = icon("pause");
$("reset").innerHTML = icon("reset");
$("erase").innerHTML = icon("eraser");
$("params-btn").innerHTML = icon("spark");
$("shot").innerHTML = icon("camera");
$("preset").innerHTML = PRESETS.map((p, i) => `<option value="${i}">${p.name}</option>`).join("");
$("pal").innerHTML = Object.keys(PALETTES).map((n) => `<button class="kit-chip${n === paletteName ? " is-active" : ""}" data-p="${n}">${n}</button>`).join("");

const syncSliders = () => {
  $("f").value = P.F; $("k").value = P.k;
  $("fv").textContent = P.map ? "map" : (+P.F).toFixed(4);
  $("kv").textContent = P.map ? "map" : (+P.k).toFixed(4);
  $("sv").textContent = steps + "×"; $("bv").textContent = brushPx + "px";
};
syncSliders();
$("preset").addEventListener("change", (e) => { P = { ...PRESETS[+e.target.value] }; syncSliders(); seed(); });
$("f").addEventListener("input", (e) => { P.F = +e.target.value; P.map = false; syncSliders(); });
$("k").addEventListener("input", (e) => { P.k = +e.target.value; P.map = false; syncSliders(); });
$("s").addEventListener("input", (e) => { steps = +e.target.value; syncSliders(); });
$("b").addEventListener("input", (e) => { brushPx = +e.target.value; syncSliders(); });
const togglePlay = () => { running = !running; $("play").innerHTML = icon(running ? "pause" : "play"); $("play").title = running ? "Pause (space)" : "Play (space)"; };
$("play").addEventListener("click", togglePlay);
$("reset").addEventListener("click", seed);
const toggleErase = () => { erase = !erase; $("erase").setAttribute("aria-pressed", erase); };
$("erase").addEventListener("click", toggleErase);
$("params-btn").addEventListener("click", () => $("params").classList.toggle("open"));
$("pal").addEventListener("click", (e) => {
  const b = e.target.closest("[data-p]"); if (!b) return;
  paletteName = b.dataset.p;
  $("pal").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b));
});
$("shot").addEventListener("click", () => {
  const a = document.createElement("a");
  a.download = `reaction-diffusion-${Date.now()}.png`;
  a.href = canvas.toDataURL("image/png");
  a.click();
});
addEventListener("keydown", (e) => {
  if (e.target.closest("select,input")) return;
  if (e.key === " ") { e.preventDefault(); togglePlay(); }
  else if (e.key === "r") seed();
  else if (e.key === "e") toggleErase();
});
const hint = KIT.hint("Drag to paint · right-click (or Shift) to erase · try the presets below", 4500);
