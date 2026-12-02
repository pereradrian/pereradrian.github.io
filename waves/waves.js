// PDEs on a ring / string: wave, elastic beam, Klein–Gordon, sine-Gordon, heat.
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c"), ctx = canvas.getContext("2d");
const mobile = matchMedia("(max-width: 760px)").matches;

const N = 256, L = 2 * Math.PI, TROWS = 220;
const P = { gamma: 0, c: 1, kappa: 0.1, mass: 1.5, D: 0.1, ts: 1, gain: 1 };
const EQS = {
  Wave: { text: "u_tt = c² u_xx − γ u_t", gain: 1, show: ["c"] },
  "Elastic beam": { text: "u_tt = −κ² u_xxxx − γ u_t", gain: 1, show: ["k"] },
  "Klein–Gordon": { text: "u_tt = c² u_xx − m² u − γ u_t", gain: 1, show: ["c", "m"] },
  "Sine-Gordon": { text: "u_tt = c² u_xx − sin u − γ u_t", gain: 0.12, show: ["c"] },
  Heat: { text: "u_t = D u_xx", gain: 1, show: ["d"] },
};
const BCS = { P: "Ring (periodic)", D: "String · fixed ends", N: "String · free ends" };
const ICS = ["Gaussian pulse", "One-way pulse", "Mode 2", "Mode 6", "Pluck", "Square pulse", "Random", "Kink pair"];

let eq = "Wave", bc = "P", ic = "Gaussian pulse", running = true;
let u = new Float64Array(N), v = new Float64Array(N), a = new Float64Array(N);
let dx = L / N, E0 = 1, scaleU = 1, simT = 0, timeRow = 0;
const lap = { t: 0 };

function setGrid() { dx = bc === "P" ? L / N : L / (N - 1); }
const gi = (arr, i) => {
  if (i < 0) { if (bc === "P") return arr[i + N]; return bc === "D" ? -arr[-i] : arr[-i]; }
  if (i >= N) { if (bc === "P") return arr[i - N]; const j = 2 * (N - 1) - i; return bc === "D" ? -arr[j] : arr[j]; }
  return arr[i];
};

function initial() {
  setGrid(); simT = 0;
  const per = bc === "P", x0 = per ? Math.PI : L / 2, sig = 0.35;
  const X = (i) => i * dx;
  const dist = (x, c0) => { let d = x - c0; if (per) { d = ((d + L / 2) % L + L) % L - L / 2; } return d; };
  const gauss = (x, c0, s) => Math.exp(-((dist(x, c0) / s) ** 2));
  u.fill(0); v.fill(0);
  const mode = (k, i) => (bc === "P" ? Math.cos(k * X(i)) : bc === "D" ? Math.sin((k * X(i)) / 2) : Math.cos((k * X(i)) / 2));
  for (let i = 0; i < N; i++) {
    const x = X(i);
    switch (ic) {
      case "Gaussian pulse": u[i] = gauss(x, x0, sig); break;
      case "One-way pulse": u[i] = gauss(x, x0, sig); break;
      case "Mode 2": u[i] = 0.8 * mode(2, i); break;
      case "Mode 6": u[i] = 0.8 * mode(6, i); break;
      case "Pluck": { const p = 0.3 * L; u[i] = per ? Math.max(0, 1 - Math.abs(dist(x, p)) / 0.9) : (x < p ? x / p : (L - x) / (L - p)); break; }
      case "Square pulse": u[i] = Math.abs(dist(x, x0)) < 0.5 ? 1 : 0; break;
      case "Random": break;
      case "Kink pair": { const w = 0.45; u[i] = 4 * Math.atan(Math.exp((x - L * 0.25) / w)) - 4 * Math.atan(Math.exp((x - L * 0.75) / w)); break; }
    }
  }
  if (ic === "Random") {
    const ph = Array.from({ length: 9 }, () => [Math.random() * 6.28, (Math.random() - 0.5) / 1.8]);
    for (let i = 0; i < N; i++) { let s = 0; ph.forEach(([p, amp], k) => { const m = k + 1; s += amp * (bc === "P" ? Math.cos(m * X(i) + p) : bc === "D" ? Math.sin((m * X(i)) / 2) * Math.cos(p) : Math.cos((m * X(i)) / 2) * Math.cos(p)); }); u[i] = s; }
  }
  if (ic === "One-way pulse") for (let i = 0; i < N; i++) v[i] = -P.c * ((gi(u, i + 1) - gi(u, i - 1)) / (2 * dx));
  if (ic === "Kink pair") {
    const w = 0.45, vel = 0.4;
    for (let i = 0; i < N; i++) { const x = X(i), s1 = 1 / (w * Math.cosh((x - L * 0.25) / w)), s2 = 1 / (w * Math.cosh((x - L * 0.75) / w)); v[i] = -vel * (2 * s1 + 2 * s2); }
  }
  if (bc === "D") { u[0] = u[N - 1] = 0; v[0] = v[N - 1] = 0; }
  scaleU = Math.max(0.35, ...Array.from(u, Math.abs));
  if (eq === "Sine-Gordon") scaleU = 3;
  E0 = Math.max(energy(), 1e-9);
  for (let r = 0; r < TROWS; r++) pushRow(true);
}

function energy() {
  let E = 0;
  for (let i = 0; i < N; i++) {
    const ux = (gi(u, i + 1) - gi(u, i - 1)) / (2 * dx), uxx = (gi(u, i + 1) - 2 * u[i] + gi(u, i - 1)) / (dx * dx);
    if (eq === "Heat") E += 0.5 * u[i] * u[i];
    else if (eq === "Elastic beam") E += 0.5 * v[i] * v[i] + 0.5 * P.kappa * P.kappa * uxx * uxx;
    else if (eq === "Klein–Gordon") E += 0.5 * v[i] * v[i] + 0.5 * P.c * P.c * ux * ux + 0.5 * P.mass * P.mass * u[i] * u[i];
    else if (eq === "Sine-Gordon") E += 0.5 * v[i] * v[i] + 0.5 * P.c * P.c * ux * ux + (1 - Math.cos(u[i]));
    else E += 0.5 * v[i] * v[i] + 0.5 * P.c * P.c * ux * ux;
  }
  return E * dx;
}

function stepOnce(dt) {
  if (eq === "Heat") {
    for (let i = 0; i < N; i++) a[i] = P.D * ((gi(u, i + 1) - 2 * u[i] + gi(u, i - 1)) / (dx * dx));
    for (let i = 0; i < N; i++) u[i] += dt * a[i];
  } else {
    const c2 = P.c * P.c, k2 = P.kappa * P.kappa, m2 = P.mass * P.mass, idx2 = 1 / (dx * dx), idx4 = idx2 * idx2;
    for (let i = 0; i < N; i++) {
      const uxx = (gi(u, i + 1) - 2 * u[i] + gi(u, i - 1)) * idx2;
      let ai;
      if (eq === "Wave") ai = c2 * uxx;
      else if (eq === "Klein–Gordon") ai = c2 * uxx - m2 * u[i];
      else if (eq === "Sine-Gordon") ai = c2 * uxx - Math.sin(u[i]);
      else ai = -k2 * ((gi(u, i + 2) - 4 * gi(u, i + 1) + 6 * u[i] - 4 * gi(u, i - 1) + gi(u, i - 2)) * idx4);
      a[i] = ai - P.gamma * v[i];
    }
    for (let i = 0; i < N; i++) { v[i] += dt * a[i]; u[i] += dt * v[i]; }
  }
  if (bc === "D") { u[0] = u[N - 1] = 0; v[0] = v[N - 1] = 0; }
}
function advance(frameDt) {
  const sim = frameDt * P.ts;
  let dtMax;
  if (eq === "Elastic beam") dtMax = 1.2 / ((P.kappa * 4) / (dx * dx));
  else if (eq === "Heat") dtMax = (0.4 * dx * dx) / P.D;
  else dtMax = (0.4 * dx) / Math.max(P.c, 0.2);
  const n = Math.min(400, Math.max(1, Math.ceil(sim / dtMax))), h = sim / n;
  for (let s = 0; s < n; s++) stepOnce(h);
  simT += sim;
}

// ---- rendering
const strip = document.createElement("canvas"); strip.width = N; strip.height = TROWS;
const sctx = strip.getContext("2d", { willReadFrequently: true });
const rowImg = sctx.createImageData(N, 1);
let W = 0, H = 0, dpr = 1, geo = { cx: 0, cy: 0, R: 100, sx: 0, sw: 100, sy: 0, sh: 100 };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function colorFor(t, bg, pos, neg) { const a = Math.min(1, Math.abs(t)), c = t >= 0 ? pos : neg; return [bg[0] + (c[0] - bg[0]) * a, bg[1] + (c[1] - bg[1]) * a, bg[2] + (c[2] - bg[2]) * a]; }
function palette() {
  const light = KIT.theme === "light";
  return { bg: hex(KIT.cssVar("--bg")), pos: light ? [194, 87, 12] : [255, 160, 90], neg: light ? [15, 118, 110] : [94, 234, 212] };
}
function pushRow(fill) {
  const { bg, pos, neg } = palette();
  if (!fill) sctx.drawImage(strip, 0, 1);
  const d = rowImg.data;
  for (let i = 0; i < N; i++) { const [r, g, b] = colorFor(u[i] / scaleU, bg, pos, neg); d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; }
  sctx.putImageData(rowImg, 0, 0);
  if (fill) sctx.drawImage(strip, 0, 1);
}
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const stripH = mobile ? 90 : 120, bottom = ($("dock").offsetHeight || 60) + 30, avail = H - 64 - stripH - bottom - 24;
  const R = Math.max(60, Math.min(avail * 0.4, W * (mobile ? 0.33 : 0.27)));
  geo = { cx: W / 2 + (W > 900 ? 60 : 0), cy: 64 + (avail + 24) / 2, R, sh: stripH, sy: H - bottom - stripH };
  geo.sw = Math.min(W - 32, Math.max(2 * R * 2.2, 420)); geo.sx = geo.cx - geo.sw / 2; geo.sw = Math.min(geo.sw, W - 32);
  if (geo.sx < 16) geo.sx = 16;
}
const amp = () => geo.R * 0.34 * P.gain;

let frameN = 0;
function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { bg, pos, neg } = palette(), bgS = KIT.cssVar("--bg"), text = KIT.cssVar("--text"), line = KIT.cssVar("--line-strong");
  ctx.fillStyle = bgS; ctx.fillRect(0, 0, W, H);
  const { cx, cy, R } = geo, A = amp();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
  const tc = hex(text), grey = [tc[0] * 0.55 + bg[0] * 0.45, tc[1] * 0.55 + bg[1] * 0.45, tc[2] * 0.55 + bg[2] * 0.45];
  if (bc === "P") {
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < N; i += 3) {
      const th = (i / N) * 2 * Math.PI - Math.PI / 2, r = R + A * u[i], c = Math.cos(th), s = Math.sin(th);
      ctx.strokeStyle = rgb(u[i] >= 0 ? pos : neg); ctx.globalAlpha = Math.min(0.55, Math.abs(u[i] / scaleU) * 0.6 + 0.06); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx + c * R, cy + s * R); ctx.lineTo(cx + c * r, cy + s * r); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineWidth = 3;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, t0 = (i / N) * 2 * Math.PI - Math.PI / 2, t1 = (j / N) * 2 * Math.PI - Math.PI / 2, r0 = R + A * u[i], r1 = R + A * u[j];
      ctx.strokeStyle = rgb(colorFor(((u[i] + u[j]) / 2) / scaleU * 1.6, grey, pos, neg));
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(t0) * r0, cy + Math.sin(t0) * r0); ctx.lineTo(cx + Math.cos(t1) * r1, cy + Math.sin(t1) * r1); ctx.stroke();
    }
  } else {
    const half = Math.min(W * 0.36, R * 2.1), x0 = cx - half, x1 = cx + half;
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x1, cy); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineWidth = 3;
    const px = (i) => x0 + (i / (N - 1)) * (x1 - x0), py = (i) => cy - A * u[i];
    for (let i = 0; i < N - 1; i++) {
      ctx.strokeStyle = rgb(colorFor(((u[i] + u[i + 1]) / 2) / scaleU * 1.6, grey, pos, neg));
      ctx.beginPath(); ctx.moveTo(px(i), py(i)); ctx.lineTo(px(i + 1), py(i + 1)); ctx.stroke();
    }
    ctx.fillStyle = text; ctx.strokeStyle = text; ctx.lineWidth = 2;
    for (const [i, sx] of [[0, x0], [N - 1, x1]]) {
      if (bc === "D") { ctx.beginPath(); ctx.arc(sx, cy, 6, 0, 7); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(sx, cy - 70); ctx.lineTo(sx, cy + 70); ctx.stroke(); ctx.fillStyle = bgS; ctx.beginPath(); ctx.arc(sx, py(i), 6, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = text; }
    }
  }
  // space-time diagram
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(strip, geo.sx, geo.sy, geo.sw, geo.sh);
  ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.strokeRect(geo.sx + 0.5, geo.sy + 0.5, geo.sw - 1, geo.sh - 1);
  ctx.fillStyle = KIT.cssVar("--k-muted"); ctx.font = "10px 'IBM Plex Mono', monospace"; ctx.textBaseline = "bottom";
  ctx.fillText(bc === "P" ? "x: 0 → 2π around the ring     time ↓ (latest at top)" : "x: left → right     time ↓ (latest at top)", geo.sx + 4, geo.sy - 4);
}

function updateStat() {
  const E = energy();
  const decay = P.gamma > 0 && eq !== "Heat" ? ` · γ = ${P.gamma.toFixed(2)}` : "";
  $("stat").innerHTML = `t = <b>${simT.toFixed(1)}</b>${decay}<br>energy <b>${(E / E0 * 100).toFixed(1)}%</b> of initial`;
}

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.033); last = now;
  if (running && !pluck) { advance(dt); }
  else if (pluck) { advance(0.002); }
  if (running && (++frameN % 2 === 0)) pushRow(false);
  if (!isFinite(u[0] + u[N >> 1])) initial();
  draw();
  if (frameN % 6 === 0) updateStat();
  requestAnimationFrame(loop);
}

// ---- plucking
let pluck = null;
function applyPluck(e) {
  const { cx, cy, R } = geo, A = amp(), r0 = canvas.getBoundingClientRect();
  const px = e.clientX - r0.left, py = e.clientY - r0.top;
  let idx, target;
  if (bc === "P") { const th = Math.atan2(py - cy, px - cx) + Math.PI / 2; idx = (((th / (2 * Math.PI)) % 1) + 1) % 1 * N; target = (Math.hypot(px - cx, py - cy) - R) / A; }
  else { const half = Math.min(W * 0.36, R * 2.1), t = (px - (cx - half)) / (2 * half); idx = t * (N - 1); target = (cy - py) / A; if (t < 0 || t > 1) return; }
  const width = 0.35 / dx;
  for (let i = 0; i < N; i++) {
    let d = Math.abs(i - idx); if (bc === "P") d = Math.min(d, N - d);
    const w = Math.exp(-((d / width) ** 2));
    if (w < 0.01) continue;
    u[i] += (target - u[i]) * w * 0.4; if (eq !== "Heat") v[i] *= 1 - 0.6 * w;
  }
  if (bc === "D") { u[0] = u[N - 1] = 0; }
  scaleU = Math.max(scaleU, Math.min(3, Math.abs(target)));
}
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pluck = true; applyPluck(e); hint.hide(); });
canvas.addEventListener("pointermove", (e) => { if (pluck) applyPluck(e); });
const rel = () => { if (pluck) { pluck = null; E0 = Math.max(E0, energy()); } };
canvas.addEventListener("pointerup", rel); canvas.addEventListener("pointercancel", rel);

// ---- UI
function applyEq(name) {
  eq = name; const d = EQS[name];
  P.gain = d.gain; $("gain").value = P.gain;
  $("eqname").textContent = name; $("eqtext").textContent = d.text;
  for (const [id, k] of [["f-c", "c"], ["f-k", "k"], ["f-m", "m"], ["f-d", "d"]]) $(id).style.display = d.show.includes(k) ? "" : "none";
  $("gamma").disabled = name === "Heat"; $("gamma").parentElement.style.opacity = name === "Heat" ? 0.4 : 1;
  syncOut(); initial();
}
const syncOut = () => { $("gv").textContent = P.gamma.toFixed(2); $("cv").textContent = P.c.toFixed(2); $("kv").textContent = P.kappa.toFixed(3); $("mv").textContent = P.mass.toFixed(2); $("dv").textContent = P.D.toFixed(2); $("tv").textContent = P.ts.toFixed(2) + "×"; $("av").textContent = P.gain.toFixed(2); };
$("eqs").innerHTML = Object.keys(EQS).map((n) => `<button class="kit-chip${n === eq ? " is-active" : ""}" data-e="${n}">${n}</button>`).join("");
$("eqs").addEventListener("click", (e) => { const b = e.target.closest("[data-e]"); if (!b) return; $("eqs").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b)); applyEq(b.dataset.e); });
$("bc").innerHTML = Object.entries(BCS).map(([k, t]) => `<option value="${k}">${t}</option>`).join("");
$("ic").innerHTML = ICS.map((t) => `<option>${t}</option>`).join("");
$("bc").addEventListener("change", (e) => { bc = e.target.value; resize(); initial(); });
$("ic").addEventListener("change", (e) => { ic = e.target.value; initial(); });
for (const [id, key] of [["gamma", "gamma"], ["cs", "c"], ["kap", "kappa"], ["mass", "mass"], ["dif", "D"], ["ts", "ts"], ["gain", "gain"]]) $(id).addEventListener("input", (e) => { P[key] = +e.target.value; syncOut(); });
$("play").innerHTML = KIT.icon("pause"); $("reset").innerHTML = KIT.icon("reset"); $("params-btn").innerHTML = KIT.icon("spark"); $("shot").innerHTML = KIT.icon("camera");
const toggle = () => { running = !running; $("play").innerHTML = KIT.icon(running ? "pause" : "play"); };
$("play").addEventListener("click", toggle); $("reset").addEventListener("click", () => initial());
$("params-btn").addEventListener("click", () => $("params").classList.toggle("open"));
$("shot").addEventListener("click", () => { draw(); const a = document.createElement("a"); a.download = `waves-${Date.now()}.png`; a.href = canvas.toDataURL("image/png"); a.click(); });
addEventListener("keydown", (e) => { if (e.target.closest("input,select")) return; if (e.key === " ") { e.preventDefault(); toggle(); } else if (e.key === "r") initial(); });
addEventListener("resize", () => { resize(); });
KIT.onTheme(() => { for (let r = 0; r < TROWS; r++) pushRow(true); });
$("bc").value = bc; $("ic").value = ic;
resize(); syncOut(); applyEq(eq);
requestAnimationFrame(loop);
const hint = KIT.hint("Drag on the ring to pluck it · try the equations and boundary conditions", 5500);
