// Double pendulum: RK4 integration, trails, chaos twin, draggable bobs.
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c"), ctx = canvas.getContext("2d");

const P = { c: 0, mr: 1, lr: 1, g: 9.81, ts: 1 };
const PRESETS = {
  Regular: [0.4, 0.5],
  Chaotic: [2.2, 2.9],
  "Almost upright": [3.1, 3.1],
  Flip: [Math.PI / 2, Math.PI / 2],
};
let sims = [], twin = true, running = true, drag = null, w = 0, h = 0, dpr = 1, scale = 100;
const TRAIL = 700;

function deriv(s) {
  const [t1, t2, w1, w2] = s, m1 = 1, m2 = P.mr, l1 = 1, l2 = P.lr, g = P.g;
  const d = t1 - t2, den = 2 * m1 + m2 - m2 * Math.cos(2 * d);
  const a1 = (-g * (2 * m1 + m2) * Math.sin(t1) - m2 * g * Math.sin(t1 - 2 * t2) - 2 * Math.sin(d) * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * Math.cos(d))) / (l1 * den) - P.c * w1;
  const a2 = (2 * Math.sin(d) * (w1 * w1 * l1 * (m1 + m2) + g * (m1 + m2) * Math.cos(t1) + w2 * w2 * l2 * m2 * Math.cos(d))) / (l2 * den) - P.c * w2;
  return [w1, w2, a1, a2];
}
function rk4(s, dt) {
  const add = (a, b, k) => a.map((v, i) => v + b[i] * k);
  const k1 = deriv(s), k2 = deriv(add(s, k1, dt / 2)), k3 = deriv(add(s, k2, dt / 2)), k4 = deriv(add(s, k3, dt));
  return s.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}
const energy = (s) => {
  const [t1, t2, w1, w2] = s, m1 = 1, m2 = P.mr, l1 = 1, l2 = P.lr;
  const T = 0.5 * (m1 + m2) * l1 * l1 * w1 * w1 + 0.5 * m2 * l2 * l2 * w2 * w2 + m2 * l1 * l2 * w1 * w2 * Math.cos(t1 - t2);
  const V = -(m1 + m2) * P.g * l1 * Math.cos(t1) - m2 * P.g * l2 * Math.cos(t2);
  return T + V;
};
const bobs = (s) => {
  const x1 = Math.sin(s[0]), y1 = Math.cos(s[0]);
  return [[x1, y1], [x1 + P.lr * Math.sin(s[1]), y1 + P.lr * Math.cos(s[1])]];
};

function setup(a1, a2) {
  sims = [{ s: [a1, a2, 0, 0], trail: [], hue: 0 }];
  if (twin) sims.push({ s: [a1 + 1e-6, a2, 0, 0], trail: [], hue: 1 });
  t = 0; maxDiv = 0;
}
let t = 0, maxDiv = 0, lastPreset = "Chaotic";

function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  w = innerWidth; h = innerHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  scale = Math.min(w * 0.42, h * 0.4) / (1 + Math.max(1, P.lr) * 0.5 + 0.5);
}
const pivot = () => [w / 2 + (w > 900 ? 60 : 0), h * 0.4];
const toScreen = ([x, y]) => { const [px, py] = pivot(); return [px + x * scale, py + y * scale]; };

function step(frameDt) {
  if (!running || drag) return;
  const sub = 8, dt = (frameDt * P.ts) / sub;
  for (let i = 0; i < sub; i++) for (const sim of sims) sim.s = rk4(sim.s, dt);
  t += frameDt * P.ts;
  for (const sim of sims) {
    sim.trail.push(bobs(sim.s)[1]);
    if (sim.trail.length > TRAIL) sim.trail.shift();
  }
  if (sims.length === 2) maxDiv = Math.max(maxDiv, Math.hypot(sims[0].s[0] - sims[1].s[0], sims[0].s[1] - sims[1].s[1]));
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = KIT.cssVar("--bg"), text = KIT.cssVar("--text"), acc = KIT.cssVar("--k-accent");
  const light = KIT.theme === "light";
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const [px, py] = pivot();
  // reach guide
  ctx.strokeStyle = KIT.cssVar("--line"); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(px, py, (1 + P.lr) * scale, 0, 7); ctx.stroke();
  const colors = [acc, light ? "#1d4ed8" : "#6ee7ff"];
  sims.forEach((sim, k) => {
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    const n = sim.trail.length;
    for (let i = 1; i < n; i++) {
      const [ax, ay] = toScreen(sim.trail[i - 1]), [bx, by] = toScreen(sim.trail[i]);
      ctx.strokeStyle = colors[k]; ctx.globalAlpha = (i / n) ** 1.6 * 0.9; ctx.lineWidth = 1 + (i / n) * 1.5;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
    ctx.globalAlpha = k ? 0.75 : 1;
    const [b1, b2] = bobs(sim.s).map(toScreen);
    ctx.strokeStyle = text; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(b1[0], b1[1]); ctx.lineTo(b2[0], b2[1]); ctx.stroke();
    ctx.fillStyle = bg; ctx.strokeStyle = colors[k]; ctx.lineWidth = 2.5;
    for (const [i, b] of [b1, b2].entries()) {
      const r = (i ? 9 + 5 * Math.sqrt(P.mr) : 11);
      ctx.beginPath(); ctx.arc(b[0], b[1], r, 0, 7); ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  ctx.fillStyle = text; ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill();

  const e0 = sims[0] ? energy(sims[0].s) : 0;
  let html = `t = <b>${t.toFixed(1)}</b> s · E = <b>${e0.toFixed(3)}</b>`;
  if (sims.length === 2) {
    const dv = Math.hypot(sims[0].s[0] - sims[1].s[0], sims[0].s[1] - sims[1].s[1]);
    html += `<br>twin separation <b>${dv < 1e-3 ? dv.toExponential(1) : dv.toFixed(3)}</b> rad`;
  }
  $("stat").innerHTML = html;
}

let last = performance.now();
function loop(now) { const dt = Math.min((now - last) / 1000, 0.033); last = now; step(dt); draw(); requestAnimationFrame(loop); }

// ---- dragging bobs
function hit(x, y) {
  const s = sims[0].s, [b1, b2] = bobs(s).map(toScreen);
  const d1 = Math.hypot(x - b1[0], y - b1[1]), d2 = Math.hypot(x - b2[0], y - b2[1]);
  if (Math.min(d1, d2) > 34) return -1;
  return d2 <= d1 ? 1 : 0;
}
canvas.addEventListener("pointerdown", (e) => { const k = hit(e.clientX, e.clientY); if (k >= 0) { canvas.setPointerCapture(e.pointerId); drag = { k }; hint.hide(); } });
canvas.addEventListener("pointermove", (e) => {
  if (!drag) { canvas.style.cursor = hit(e.clientX, e.clientY) >= 0 ? "grab" : "default"; return; }
  const [px, py] = pivot(), s = sims[0].s;
  if (drag.k === 0) s[0] = Math.atan2(e.clientX - px, e.clientY - py);
  else { const [b1x, b1y] = toScreen([Math.sin(s[0]), Math.cos(s[0])]); s[1] = Math.atan2(e.clientX - b1x, e.clientY - b1y); }
  s[2] = s[3] = 0; sims[0].trail.length = 0;
});
const release = () => { if (!drag) return; drag = null; const [a1, a2] = sims[0].s; setup(a1, a2); };
canvas.addEventListener("pointerup", release); canvas.addEventListener("pointercancel", release);

// ---- UI
const sync = () => { $("cv").textContent = P.c.toFixed(2); $("mv").textContent = P.mr.toFixed(2); $("lv").textContent = P.lr.toFixed(2); $("gv").textContent = P.g.toFixed(1); $("tv").textContent = P.ts.toFixed(2) + "×"; };
const bind = (id, key, re) => $(id).addEventListener("input", (e) => { P[key] = +e.target.value; sync(); if (re) { resize(); } });
bind("damp", "c"); bind("mr", "mr", true); bind("lr", "lr", true); bind("g", "g"); bind("ts", "ts");
$("presets").innerHTML = Object.keys(PRESETS).map((n) => `<button class="kit-chip${n === lastPreset ? " is-active" : ""}" data-p="${n}">${n}</button>`).join("");
$("presets").addEventListener("click", (e) => {
  const b = e.target.closest("[data-p]"); if (!b) return;
  lastPreset = b.dataset.p; setup(...PRESETS[lastPreset]);
  $("presets").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b));
});
$("twin").classList.add("is-active");
$("twin").addEventListener("click", () => { twin = !twin; $("twin").setAttribute("aria-pressed", twin); $("twin").classList.toggle("is-active", twin); setup(...sims[0].s.slice(0, 2)); });
$("play").innerHTML = KIT.icon("pause"); $("reset").innerHTML = KIT.icon("reset"); $("params-btn").innerHTML = KIT.icon("spark"); $("shot").innerHTML = KIT.icon("camera");
const toggle = () => { running = !running; $("play").innerHTML = KIT.icon(running ? "pause" : "play"); };
$("play").addEventListener("click", toggle);
$("reset").addEventListener("click", () => setup(...PRESETS[lastPreset]));
$("params-btn").addEventListener("click", () => $("params").classList.toggle("open"));
$("shot").addEventListener("click", () => { draw(); const a = document.createElement("a"); a.download = `double-pendulum-${Date.now()}.png`; a.href = canvas.toDataURL("image/png"); a.click(); });
addEventListener("keydown", (e) => { if (e.target.closest("input,select")) return; if (e.key === " ") { e.preventDefault(); toggle(); } else if (e.key === "r") $("reset").click(); });
addEventListener("resize", resize);
sync(); resize(); setup(...PRESETS[lastPreset]);
requestAnimationFrame(loop);
const hint = KIT.hint("Drag a bob to set the start · the cyan twin begins 10⁻⁶ rad away", 5000);
