// Collatz coral: trajectories drawn in reverse from 1, turning by parity.
const KIT = window.KIT;
const $ = (id) => document.getElementById(id);
const canvas = $("c"), ctx = canvas.getContext("2d");
const mobile = matchMedia("(max-width: 760px)").matches;

const PRESETS = [
  { name: "Coral", e: 0.13, o: -0.24, l: 7, n: mobile ? 6000 : 14000 },
  { name: "Kelp", e: 0.06, o: -0.11, l: 9, n: mobile ? 6000 : 12000 },
  { name: "Fern", e: -0.19, o: 0.34, l: 6, n: mobile ? 5000 : 10000 },
  { name: "Whirl", e: 0.215, o: -0.37, l: 5, n: mobile ? 5000 : 12000 },
];
let P = { ...PRESETS[0] };
let view = { x: 0, y: 0, s: 1 };
let traced = null;

function trajectory(n) {
  const seq = [n];
  while (n !== 1) { n = n % 2 ? 3 * n + 1 : n / 2; seq.push(n); }
  return seq;
}

// cache paths (reverse sequences) for the current N
let cache = [], cacheN = 0;
function paths() {
  if (cacheN !== P.n) {
    cache = [];
    for (let i = 2; i <= P.n; i++) cache.push(trajectory(i).reverse());
    cacheN = P.n;
  }
  return cache;
}

let W = 0, H = 0, DPR = 1;
let bounds = null;
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  fit(); regrow();
}

// walk one path in model space (origin at 0,0, growing upwards)
function walk(seq, cb) {
  let x = 0, y = 0, a = -Math.PI / 2;
  cb(x, y, true);
  for (let k = 1; k < seq.length; k++) {
    const v = seq[k];
    a += v % 2 ? P.o : P.e;
    const len = P.l / (1 + Math.log10(v) * 0.12);
    x += Math.cos(a) * len; y += Math.sin(a) * len;
    cb(x, y, false);
  }
}
function fit() {
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  const list = paths();
  for (let i = 0; i < list.length; i += 3) walk(list[i], (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
  bounds = { x0, x1, y0, y1 };
  const padTop = 70, padBot = 90;
  const s = Math.min((W * 0.9) / Math.max(x1 - x0, 1), (H - padTop - padBot) / Math.max(y1 - y0, 1));
  view = { s, x: W / 2 - ((x0 + x1) / 2) * s, y: padTop + (H - padTop - padBot) / 2 - ((y0 + y1) / 2) * s };
}

let job = 0;
function regrow(instant) {
  const id = ++job;
  const light = KIT.theme === "light";
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.fillStyle = KIT.cssVar("--bg");
  ctx.fillRect(0, 0, W, H);
  const list = paths();
  const accent = KIT.cssVar("--k-accent");
  const second = light ? "#1d4ed8" : "#ffd6a5";
  ctx.setTransform(DPR * view.s, 0, 0, DPR * view.s, DPR * view.x, DPR * view.y);
  ctx.globalCompositeOperation = light ? "multiply" : "lighter";
  ctx.lineWidth = 1 / view.s;
  ctx.lineCap = "round";
  const alpha = Math.min(0.5, 12 / Math.sqrt(P.n));
  let i = 0;
  const batch = instant ? 1e9 : Math.max(40, Math.round(P.n / 90));
  const draw = () => {
    if (id !== job) return;
    const end = Math.min(list.length, i + batch);
    for (; i < end; i++) {
      ctx.strokeStyle = i % 3 === 0 ? second : accent;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      walk(list[i], (x, y, first) => (first ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }
    if (i < list.length) requestAnimationFrame(draw);
    else drawTrace();
  };
  draw();
}

function drawTrace() {
  if (!traced) return;
  const seq = trajectory(traced).reverse();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.strokeStyle = KIT.cssVar("--text");
  ctx.lineWidth = 2.2 / view.s;
  let ex = 0, ey = 0;
  ctx.beginPath();
  walk(seq, (x, y, first) => { first ? ctx.moveTo(x, y) : ctx.lineTo(x, y); ex = x; ey = y; });
  ctx.stroke();
  ctx.fillStyle = KIT.cssVar("--text");
  ctx.beginPath(); ctx.arc(ex, ey, 4 / view.s, 0, 7); ctx.fill();
  ctx.font = `500 ${12 / view.s}px 'IBM Plex Mono', monospace`;
  ctx.fillText(String(traced), ex + 8 / view.s, ey + 4 / view.s);
}

function trace(n) {
  if (!(n >= 1) || n > 1e15) return;
  traced = Math.floor(n);
  const seq = trajectory(traced);
  const peak = Math.max(...seq);
  $("seq").classList.add("show");
  $("seq-n").textContent = `${traced} · ${seq.length - 1} steps · peak ${peak.toLocaleString()}`;
  $("seq-p").innerHTML = seq.map((v) => (v === peak ? `<b>${v}</b>` : v)).join(" → ");
  regrow(true);
}

// ---------------------------------------------------------------- pan / zoom
let drag = null; const pts = new Map();
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; hint.hide(); });
canvas.addEventListener("pointermove", (e) => {
  if (!pts.has(e.pointerId)) return;
  if (pts.size === 2) {
    const [a, b] = [...pts.values()]; const d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    pts.set(e.pointerId, e);
    const [c, d] = [...pts.values()]; const d1 = Math.hypot(c.clientX - d.clientX, c.clientY - d.clientY);
    if (d0 > 0) zoomAt((c.clientX + d.clientX) / 2, (c.clientY + d.clientY) / 2, d1 / d0, true);
    return;
  }
  pts.set(e.pointerId, e);
  if (drag) { view.x = drag.vx + e.clientX - drag.x; view.y = drag.vy + e.clientY - drag.y; schedule(); }
});
const up = (e) => { pts.delete(e.pointerId); if (!pts.size) { drag = null; regrow(); } };
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
function zoomAt(cx, cy, f, quick) {
  view.x = cx - (cx - view.x) * f; view.y = cy - (cy - view.y) * f;
  view.s *= f;
  quick ? schedule() : schedule(true);
}
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
let raf = 0, full = false;
function schedule(f) { full = full || f; if (raf) return; raf = requestAnimationFrame(() => { raf = 0; regrow(!full ? true : false); full = false; }); }

// ---------------------------------------------------------------- UI
const sync = () => {
  $("n").value = P.n; $("e").value = P.e; $("o").value = P.o; $("l").value = P.l;
  $("nv").textContent = P.n.toLocaleString(); $("ev").textContent = (+P.e).toFixed(3); $("ov").textContent = (+P.o).toFixed(3); $("lv").textContent = P.l;
};
$("presets").innerHTML = PRESETS.map((p, i) => `<button class="kit-chip${i ? "" : " is-active"}" data-i="${i}">${p.name}</button>`).join("");
$("presets").addEventListener("click", (e) => {
  const b = e.target.closest("[data-i]"); if (!b) return;
  P = { ...PRESETS[+b.dataset.i] }; fit();
  $("presets").querySelectorAll(".kit-chip").forEach((x) => x.classList.toggle("is-active", x === b));
  sync(); regrow();
});
for (const [id, key] of [["n", "n"], ["e", "e"], ["o", "o"], ["l", "l"]]) {
  $(id).addEventListener("input", (e) => { P[key] = +e.target.value; sync(); schedule(); });
  $(id).addEventListener("change", () => { fit(); regrow(); });
}
$("regrow").innerHTML = KIT.icon("reset");
$("params-btn").innerHTML = KIT.icon("spark");
$("shot").innerHTML = KIT.icon("camera");
$("regrow").addEventListener("click", () => { fit(); regrow(); });
$("params-btn").addEventListener("click", () => $("params").classList.toggle("open"));
$("find-btn").addEventListener("click", () => trace(+$("find").value));
$("find").addEventListener("keydown", (e) => { if (e.key === "Enter") trace(+$("find").value); });
$("shot").addEventListener("click", () => { const a = document.createElement("a"); a.download = `collatz-${Date.now()}.png`; a.href = canvas.toDataURL("image/png"); a.click(); });
KIT.onTheme(() => regrow(true));
addEventListener("resize", resize);
sync();
resize();
const hint = KIT.hint("Drag to pan · scroll to zoom · trace a number in the panel", 4500);
