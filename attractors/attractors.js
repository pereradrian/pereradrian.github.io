// Strange attractors: a cloud of particles integrated with RK4 and drawn with a 3-D orbit camera.
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c"), ctx = canvas.getContext("2d");
const mobile = matchMedia("(max-width: 760px)").matches;

const SYSTEMS = {
  Lorenz: { p: ["ρ", 28, 5, 50, 0.1], f: (x, y, z, r) => [10 * (y - x), x * (r - z) - y, x * y - (8 / 3) * z], c: [0, 0, 25], k: 1 / 24, dt: 0.0055, x0: [1, 1, 20] },
  "Rössler": { p: ["c", 5.7, 2, 9, 0.05], f: (x, y, z, c) => [-y - z, x + 0.2 * y, 0.2 + z * (x - c)], c: [0, 0, 8], k: 1 / 11, dt: 0.02, x0: [1, 1, 1] },
  Thomas: { p: ["b", 0.19, 0.12, 0.3, 0.001], f: (x, y, z, b) => [Math.sin(y) - b * x, Math.sin(z) - b * y, Math.sin(x) - b * z], c: [0, 0, 0], k: 1 / 4.5, dt: 0.05, x0: [0.1, 0, 0] },
  Aizawa: { p: ["d", 3.5, 2, 5, 0.05], f: (x, y, z, d) => [(z - 0.7) * x - d * y, d * x + (z - 0.7) * y, 0.6 + 0.95 * z - (z * z * z) / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x * x * x], c: [0, 0, 0.5], k: 1 / 1.6, dt: 0.012, x0: [0.1, 0, 0] },
  Halvorsen: { p: ["a", 1.89, 1.2, 2.6, 0.01], f: (x, y, z, a) => [-a * x - 4 * y - 4 * z - y * y, -a * y - 4 * z - 4 * x - z * z, -a * z - 4 * x - 4 * y - x * x], c: [-2, -2, -2], k: 1 / 8, dt: 0.0065, x0: [-1.48, -1.51, 2.04] },
};
let name = "Lorenz", sys = SYSTEMS[name], par = sys.p[1];
let N = mobile ? 1200 : 2500, fade = 0.12, speed = 1, blob = true, spin = true;
let X = new Float32Array(N * 3), age = new Float32Array(N);
const cam = { yaw: 0.6, pitch: 0.35, zoom: 1 };
let w = 0, h = 0, dpr = 1, time = 0;

function seed() {
  X = new Float32Array(N * 3); age = new Float32Array(N);
  const [x0, y0, z0] = sys.x0, eps = blob ? 1e-3 : 4 / sys.k * 0.02;
  for (let i = 0; i < N; i++) {
    X[i * 3] = x0 + (Math.random() - 0.5) * eps * (blob ? 1 : 30);
    X[i * 3 + 1] = y0 + (Math.random() - 0.5) * eps * (blob ? 1 : 30);
    X[i * 3 + 2] = z0 + (Math.random() - 0.5) * eps * (blob ? 1 : 30);
    age[i] = Math.random();
  }
  clear();
  // burn-in for the non-blob mode so the cloud already sits on the attractor
  if (!blob) for (let k = 0; k < 400; k++) stepAll(sys.dt * 3);
}
function stepAll(dt) {
  const f = sys.f;
  for (let i = 0; i < N; i++) {
    let x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2];
    const a = f(x, y, z, par), b = f(x + a[0] * dt / 2, y + a[1] * dt / 2, z + a[2] * dt / 2, par),
      c = f(x + b[0] * dt / 2, y + b[1] * dt / 2, z + b[2] * dt / 2, par), d = f(x + c[0] * dt, y + c[1] * dt, z + c[2] * dt, par);
    x += (dt / 6) * (a[0] + 2 * b[0] + 2 * c[0] + d[0]);
    y += (dt / 6) * (a[1] + 2 * b[1] + 2 * c[1] + d[1]);
    z += (dt / 6) * (a[2] + 2 * b[2] + 2 * c[2] + d[2]);
    if (!isFinite(x + y + z) || Math.abs(x) + Math.abs(y) + Math.abs(z) > 1e4) { [x, y, z] = sys.x0.map((v) => v + (Math.random() - 0.5) * 0.1); }
    X[i * 3] = x; X[i * 3 + 1] = y; X[i * 3 + 2] = z;
  }
}

function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  w = innerWidth; h = innerHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  clear();
}
function clear() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = KIT.cssVar("--bg"); ctx.fillRect(0, 0, w, h); }

let hueA = [124, 156, 255], hueB = [255, 160, 120];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function tick(dt) {
  time += dt;
  if (spin && !drag) cam.yaw += dt * 0.12;
  const sub = Math.max(1, Math.round(2 * speed));
  for (let s = 0; s < sub; s++) stepAll(sys.dt);
  const light = KIT.theme === "light", bg = KIT.cssVar("--bg");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = fade; ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = light ? "source-over" : "lighter";
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const S = Math.min(w, h) * 0.46 * cam.zoom, [ox, oy, oz] = sys.c, k = sys.k;
  const A = hueA, B = hueB;
  for (let i = 0; i < N; i++) {
    const x = (X[i * 3] - ox) * k, y = (X[i * 3 + 1] - oy) * k, z = (X[i * 3 + 2] - oz) * k;
    const x1 = x * cy - y * sy, y1 = x * sy + y * cy;
    const y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp;
    const persp = 1 / (1 - z2 * 0.18);
    const px = w / 2 + (w > 900 ? 50 : 0) + x1 * S * persp, py = h * 0.47 - y2 * S * persp;
    const m = (i / N + (z2 + 1) * 0.35) % 1;
    const r = A[0] + (B[0] - A[0]) * m, g = A[1] + (B[1] - A[1]) * m, b = A[2] + (B[2] - A[2]) * m;
    ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${light ? 0.55 : 0.8})`;
    const s = (light ? 2.2 : 2) * persp;
    ctx.fillRect(px, py, s, s);
  }
  $("stat").innerHTML = `${name} · ${sys.p[0]} = <b>${par.toFixed(sys.p[4] < 0.01 ? 3 : 2)}</b><br>${N.toLocaleString()} particles`;
  }
function frame(now) {
  const dt = Math.min((now - (frame.t || now)) / 1000, 0.05); frame.t = now;
  tick(dt);
  requestAnimationFrame(frame);
}

// ---- interaction
let drag = null; const pts = new Map();
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY }; hint.hide(); });
canvas.addEventListener("pointermove", (e) => {
  if (!pts.has(e.pointerId)) return;
  if (pts.size === 2) {
    const [a, b] = [...pts.values()], d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    pts.set(e.pointerId, e); const [c, d] = [...pts.values()], d1 = Math.hypot(c.clientX - d.clientX, c.clientY - d.clientY);
    if (d0) cam.zoom = Math.max(0.4, Math.min(4, cam.zoom * d1 / d0)); return;
  }
  pts.set(e.pointerId, e);
  if (!drag) return;
  cam.yaw -= (e.clientX - drag.x) * 0.006; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + (e.clientY - drag.y) * 0.005));
  drag = { x: e.clientX, y: e.clientY };
});
const up = (e) => { pts.delete(e.pointerId); if (!pts.size) drag = null; };
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
canvas.addEventListener("wheel", (e) => { e.preventDefault(); cam.zoom = Math.max(0.4, Math.min(4, cam.zoom * Math.exp(-e.deltaY * 0.0012))); }, { passive: false });

// ---- UI
const syncPar = () => { const [n, v, lo, hi, st] = sys.p; $("pname").textContent = n; $("p").min = lo; $("p").max = hi; $("p").step = st; $("p").value = par; $("pv").textContent = par.toFixed(st < 0.01 ? 3 : 2); };
function pick(n) { name = n; sys = SYSTEMS[n]; par = sys.p[1]; syncPar(); seed(); }
$("systems").innerHTML = Object.keys(SYSTEMS).map((n) => `<button class="kit-chip${n === name ? " is-active" : ""}" data-s="${n}">${n}</button>`).join("");
$("systems").addEventListener("click", (e) => { const b = e.target.closest("[data-s"+"]"); if (!b) return; pick(b.dataset.s); $("systems").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b)); });
$("p").addEventListener("input", (e) => { par = +e.target.value; $("pv").textContent = par.toFixed(sys.p[4] < 0.01 ? 3 : 2); });
$("n").addEventListener("input", (e) => { N = +e.target.value; $("nv").textContent = N; seed(); });
$("t").addEventListener("input", (e) => { fade = +e.target.value; $("tv").textContent = (0.42 - fade).toFixed(2); });
$("s").addEventListener("input", (e) => { speed = +e.target.value; $("sv").textContent = speed.toFixed(2) + "×"; });
$("nv").textContent = N; $("n").value = N; $("tv").textContent = (0.42 - fade).toFixed(2); $("sv").textContent = "1.00×";
$("mode").classList.add("is-active");
$("mode").addEventListener("click", () => { blob = !blob; $("mode").setAttribute("aria-pressed", blob); $("mode").classList.toggle("is-active", blob); $("mode").textContent = blob ? "Tiny blob" : "Spread out"; seed(); });
$("spin").innerHTML = KIT.icon("reset"); $("reseed").innerHTML = KIT.icon("shuffle"); $("params-btn").innerHTML = KIT.icon("spark"); $("shot").innerHTML = KIT.icon("camera");
$("spin").addEventListener("click", () => { spin = !spin; $("spin").setAttribute("aria-pressed", spin); });
$("reseed").addEventListener("click", seed);
$("params-btn").addEventListener("click", () => $("params").classList.toggle("open"));
$("shot").addEventListener("click", () => { const a = document.createElement("a"); a.download = `attractor-${name}-${Date.now()}.png`; a.href = canvas.toDataURL("image/png"); a.click(); });
addEventListener("keydown", (e) => { if (e.target.closest("input")) return; if (e.key === "r") seed(); });
KIT.onTheme(() => { clear(); const light = KIT.theme === "light"; hueA = light ? [30, 60, 200] : rgb("#7c9cff"); hueB = light ? [200, 60, 90] : rgb("#ffa078"); });
addEventListener("resize", resize);
hueA = KIT.theme === "light" ? [30, 60, 200] : rgb("#7c9cff"); hueB = KIT.theme === "light" ? [200, 60, 90] : rgb("#ffa078");
syncPar(); resize(); seed();
requestAnimationFrame(frame);
const hint = KIT.hint("Drag to orbit · the blob starts 10⁻³ wide — watch chaos tear it apart", 5000);
