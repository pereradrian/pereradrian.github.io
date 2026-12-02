// D2Q9 lattice Boltzmann (BGK) flow past obstacles.
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c"), ctx = canvas.getContext("2d");
const mobile = matchMedia("(max-width: 760px)").matches;

const NX = mobile ? 180 : 280, NY = mobile ? 80 : 120, N = NX * NY;
const U0 = 0.08;
const cx = [0, 1, 0, -1, 0, 1, -1, -1, 1], cy = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const wt = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36], opp = [0, 3, 4, 1, 2, 7, 8, 5, 6];
let f = new Float32Array(9 * N), g = new Float32Array(9 * N);
const solid = new Uint8Array(N);
const ux = new Float32Array(N), uy = new Float32Array(N), rho = new Float32Array(N);

let Re = 120, D = 20, omega = 1.6, running = true, walls = true, view = "Vorticity", brush = 3, shape = "Cylinder", steps = 0;
let probe = { prev: 0, crossings: [] };

function eq(i, r, u, v) { const cu = 3 * (cx[i] * u + cy[i] * v); return wt[i] * r * (1 + cu + 0.5 * cu * cu - 1.5 * (u * u + v * v)); }
function setRe(v) {
  Re = v; const nu = (U0 * D) / Re; let tau = 3 * nu + 0.5;
  tau = Math.max(tau, 0.508); omega = 1 / tau; $("rv").textContent = Math.round(Re);
}

function makeShape(name) {
  solid.fill(0);
  const X = Math.round(NX * 0.22), Y = Math.floor(NY / 2);
  const disc = (x0, y0, r) => { for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) if ((x - x0) ** 2 + (y - y0) ** 2 <= r * r) solid[y * NX + x] = 1; };
  const rect = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && x < NX && y >= 0 && y < NY) solid[y * NX + x] = 1; };
  const r = Math.round(NY * 0.085);
  if (name === "Cylinder") { D = 2 * r; disc(X, Y, r); }
  else if (name === "Square") { D = 2 * r; rect(X - r, Y - r, X + r, Y + r); }
  else if (name === "Plate") { D = 2 * r * 1.5; rect(X, Y - Math.round(r * 1.5), X + 1, Y + Math.round(r * 1.5)); }
  else if (name === "Two") { D = 2 * Math.round(r * 0.75); const rr = Math.round(r * 0.75); disc(X, Y - rr * 2, rr); disc(X, Y + rr * 2, rr); }
  else if (name === "Empty") { D = 2 * r; }
  setRe(Re);
}
function init() {
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const j = y * NX + x, v = solid[j] ? 0 : (x > NX * 0.1 ? 0.002 * Math.sin(x * 0.3) * Math.exp(-((y - NY / 2) ** 2) / 200) : 0);
    for (let i = 0; i < 9; i++) f[i * N + j] = eq(i, 1, solid[j] ? 0 : U0, v);
  }
  steps = 0; probe = { prev: 0, crossings: [] };
}

function lbm() {
  // collide + stream (push), bounce-back against solids and (optionally) walls
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const j = y * NX + x;
    if (solid[j]) continue;
    let r = 0, u = 0, v = 0;
    for (let i = 0; i < 9; i++) { const fi = f[i * N + j]; r += fi; u += fi * cx[i]; v += fi * cy[i]; }
    u /= r; v /= r; rho[j] = r; ux[j] = u; uy[j] = v;
    const u2 = 1.5 * (u * u + v * v);
    for (let i = 0; i < 9; i++) {
      const cu = 3 * (cx[i] * u + cy[i] * v);
      const fi = f[i * N + j], post = fi + omega * (wt[i] * r * (1 + cu + 0.5 * cu * cu - u2) - fi);
      let nx = x + cx[i], ny = y + cy[i];
      if (ny < 0 || ny >= NY) { if (walls) { g[opp[i] * N + j] = post; continue; } ny = (ny + NY) % NY; }
      if (nx < 0 || nx >= NX) { g[i * N + j] = post; continue; }
      const k = ny * NX + nx;
      if (solid[k]) g[opp[i] * N + j] = post; else g[i * N + k] = post;
    }
  }
  // inflow (left) and zero-gradient outflow (right)
  for (let y = 0; y < NY; y++) {
    const j = y * NX;
    if (!solid[j]) for (let i = 0; i < 9; i++) g[i * N + j] = eq(i, 1, U0, 0);
    const jr = y * NX + NX - 1, jl = jr - 1;
    if (!solid[jr]) for (let i = 0; i < 9; i++) g[i * N + jr] = g[i * N + jl];
  }
  const t = f; f = g; g = t; steps++;
  // Strouhal probe: vertical velocity a few diameters downstream of the obstacle
  const px = Math.min(NX - 3, Math.round(NX * 0.22 + 2.5 * D)), py = Math.floor(NY / 2) + 2, v = uy[py * NX + px];
  if (probe.prev < 0 && v >= 0 && steps > 800) { probe.crossings.push(steps); if (probe.crossings.length > 8) probe.crossings.shift(); }
  probe.prev = v;
}
function healthy() { const v = f[Math.floor(N / 2) + 5]; return isFinite(v) && Math.abs(v) < 5; }

// ---- rendering
const off = document.createElement("canvas"); off.width = NX; off.height = NY;
const octx = off.getContext("2d"), img = octx.createImageData(NX, NY);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function render() {
  const bg = hex(KIT.cssVar("--bg")), tx = hex(KIT.cssVar("--text")), light = KIT.theme === "light";
  const pos = light ? [217, 70, 20] : [255, 150, 70], neg = light ? [3, 105, 161] : [70, 190, 255];
  const d = img.data;
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const j = y * NX + x, o = j * 4;
    let r, gC, b;
    if (solid[j]) { r = tx[0] * 0.55 + bg[0] * 0.45; gC = tx[1] * 0.55 + bg[1] * 0.45; b = tx[2] * 0.55 + bg[2] * 0.45; }
    else if (view === "Vorticity") {
      const xm = x > 0 ? j - 1 : j, xp = x < NX - 1 ? j + 1 : j, ym = y > 0 ? j - NX : j, yp = y < NY - 1 ? j + NX : j;
      const w = (uy[xp] - uy[xm]) - (ux[yp] - ux[ym]), a = Math.min(1, Math.abs(w) * 14), c = w > 0 ? pos : neg;
      r = bg[0] + (c[0] - bg[0]) * a; gC = bg[1] + (c[1] - bg[1]) * a; b = bg[2] + (c[2] - bg[2]) * a;
    } else {
      const s = Math.min(1, Math.hypot(ux[j], uy[j]) / (U0 * 1.8)), c = pos, c2 = neg;
      r = bg[0] + ((c2[0] * (1 - s) + c[0] * s) - bg[0]) * (0.15 + 0.85 * s); gC = bg[1] + ((c2[1] * (1 - s) + c[1] * s) - bg[1]) * (0.15 + 0.85 * s); b = bg[2] + ((c2[2] * (1 - s) + c[2] * s) - bg[2]) * (0.15 + 0.85 * s);
    }
    d[o] = r; d[o + 1] = gC; d[o + 2] = b; d[o + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  const dpr = canvas.width / innerWidth, cw = canvas.width, ch = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = KIT.cssVar("--bg"); ctx.fillRect(0, 0, cw, ch);
  const sc = Math.min(cw / NX, (ch * 0.9) / NY); view_.w = NX * sc; view_.h = NY * sc; view_.x = (cw - view_.w) / 2; view_.y = (ch - view_.h) / 2; view_.s = sc / dpr;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(off, view_.x, view_.y, view_.w, view_.h);
  ctx.strokeStyle = KIT.cssVar("--line-strong"); ctx.lineWidth = dpr;
  ctx.strokeRect(view_.x, view_.y, view_.w, view_.h);
  if (walls) { ctx.fillStyle = KIT.cssVar("--text"); ctx.globalAlpha = 0.5; ctx.fillRect(view_.x, view_.y - 2 * dpr, view_.w, 2 * dpr); ctx.fillRect(view_.x, view_.y + view_.h, view_.w, 2 * dpr); ctx.globalAlpha = 1; }
}
const view_ = { x: 0, y: 0, w: 1, h: 1, s: 1 };

let last = performance.now(), frames = 0;
function loop(now) {
  last = now;
  if (running) {
    const k = mobile ? 6 : 10;
    for (let i = 0; i < k; i++) lbm();
    if (!healthy()) { makeShape(shape); init(); }
  }
  render(); frames++;
  let st = "—";
  if (probe.crossings.length >= 4) { const c = probe.crossings, per = (c[c.length - 1] - c[0]) / (c.length - 1); st = ((D / per) / U0 * 1).toFixed(3); }
  const nu = (U0 * D) / Re;
  $("stat").innerHTML = `Re = <b>${Math.round(Re)}</b> · τ = <b>${(1 / omega).toFixed(3)}</b><br>Strouhal ≈ <b>${st}</b> ${st === "—" ? "(steady wake)" : ""}`;
  requestAnimationFrame(loop);
}

// ---- painting obstacles
let painting = null;
function cell(e) { const r = canvas.getBoundingClientRect(), dpr = canvas.width / r.width; return [Math.floor(((e.clientX - r.left) * dpr - view_.x) / (view_.w / NX)), Math.floor(((e.clientY - r.top) * dpr - view_.y) / (view_.h / NY))]; }
function paint(e, erase) {
  const [x0, y0] = cell(e);
  for (let y = y0 - brush; y <= y0 + brush; y++) for (let x = x0 - brush; x <= x0 + brush; x++) {
    if (x < 2 || x >= NX - 2 || y < 0 || y >= NY || (x - x0) ** 2 + (y - y0) ** 2 > brush * brush) continue;
    const j = y * NX + x; solid[j] = erase ? 0 : 1;
    if (!erase) for (let i = 0; i < 9; i++) f[i * N + j] = wt[i]; else for (let i = 0; i < 9; i++) f[i * N + j] = eq(i, 1, U0, 0);
  }
}
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); painting = { erase: e.button === 2 || e.shiftKey }; paint(e, painting.erase); hint.hide(); });
canvas.addEventListener("pointermove", (e) => { if (painting) paint(e, painting.erase); });
["pointerup", "pointercancel"].forEach((t) => canvas.addEventListener(t, () => (painting = null)));

// ---- UI
function resize() { const dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; }
$("shapes").innerHTML = ["Cylinder", "Square", "Plate", "Two", "Empty"].map((n) => `<button class="kit-chip${n === shape ? " is-active" : ""}" data-s="${n}">${n}</button>`).join("");
$("shapes").addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (!b) return; shape = b.dataset.s; makeShape(shape); init(); $("shapes").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b)); });
$("bc").innerHTML = ["No-slip walls", "Periodic"].map((n, i) => `<button class="kit-chip${i ? "" : " is-active"}" data-w="${i ? 0 : 1}">${n}</button>`).join("");
$("bc").addEventListener("click", (e) => { const b = e.target.closest("[data-w]"); if (!b) return; walls = b.dataset.w === "1"; $("bc").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b)); init(); });
$("view").innerHTML = ["Vorticity", "Speed"].map((n, i) => `<button class="kit-chip${i ? "" : " is-active"}" data-v="${n}">${n}</button>`).join("");
$("view").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (!b) return; view = b.dataset.v; $("view").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b)); });
$("re").addEventListener("input", (e) => { setRe(+e.target.value); probe.crossings = []; });
$("b").addEventListener("input", (e) => { brush = +e.target.value; $("bv").textContent = brush; });
$("bv").textContent = brush;
$("play").innerHTML = KIT.icon("pause"); $("reset").innerHTML = KIT.icon("reset"); $("params-btn").innerHTML = KIT.icon("spark"); $("shot").innerHTML = KIT.icon("camera");
const toggle = () => { running = !running; $("play").innerHTML = KIT.icon(running ? "pause" : "play"); };
$("play").addEventListener("click", toggle);
$("reset").addEventListener("click", () => init());
$("params-btn").addEventListener("click", () => $("params").classList.toggle("open"));
$("shot").addEventListener("click", () => { const a = document.createElement("a"); a.download = `laminar-${Date.now()}.png`; a.href = canvas.toDataURL("image/png"); a.click(); });
addEventListener("keydown", (e) => { if (e.target.closest("input")) return; if (e.key === " ") { e.preventDefault(); toggle(); } else if (e.key === "r") init(); });
addEventListener("resize", resize);
resize(); makeShape(shape); init();
requestAnimationFrame(loop);
const hint = KIT.hint("Drag to paint obstacles · right-click to erase · try Re ≈ 120", 5000);
